import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { createShipment } from "@/lib/db/envios";
import { formatCaja, formatFolio, parseCodigo } from "@/lib/folio";
import { makeTestDb, validInput, type TestDb } from "./helpers/fixtures";

const run = promisify(execFile);
const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

describe("B. folios por sucursal", () => {
  it("B1: 20 envíos en una sucursal llevan folios consecutivos desde 20001, sin huecos", () => {
    const { db } = track(makeTestDb());
    const folios = Array.from({ length: 20 }, () => createShipment(db, validInput({ agentId: "AG-06" })).folio);
    expect(folios).toEqual(Array.from({ length: 20 }, (_, i) => `BC-${20001 + i}`));
  });

  it("B2: cada sucursal lleva su propia secuencia", () => {
    const { db } = track(makeTestDb());
    const a1 = createShipment(db, validInput({ agentId: "AG-06" })); // BC
    const b1 = createShipment(db, validInput({ agentId: "AG-02" })); // R
    const a2 = createShipment(db, validInput({ agentId: "AG-06" }));
    const b2 = createShipment(db, validInput({ agentId: "AG-02" }));
    expect([a1.folio, a2.folio]).toEqual(["BC-20001", "BC-20002"]);
    expect([b1.folio, b2.folio]).toEqual(["R-20001", "R-20002"]);
  });

  it("B4: la base rechaza un folio repetido en la misma sucursal", () => {
    const { db } = track(makeTestDb());
    createShipment(db, validInput({ agentId: "AG-06" }));
    expect(() =>
      db
        .prepare(
          `INSERT INTO envios (id, sucursal_id, folio_num, fecha, remitente_nombre, destinatario_nombre,
             contenido, total_cents, documento_json, created_at)
           VALUES ('otro', 'AG-06', 20001, 'x', 'a', 'b', 'c', 100, '{}', 'x')`
        )
        .run()
    ).toThrow(/UNIQUE/);
  });

  it("B5: si falla el guardado, el contador de folios no avanza y no queda nada a medias", () => {
    const { db } = track(makeTestDb());
    const input = validInput({ agentId: "AG-06" });
    // cantidad_cajas = 0 viola el CHECK de la tabla, ya con el folio tomado y el remitente guardado.
    expect(() => createShipment(db, { ...input, boxCount: 0 })).toThrow();

    expect(db.prepare("SELECT ultimo_folio FROM sucursales WHERE id = 'AG-06'").get()).toEqual({ ultimo_folio: 0 });
    expect(db.prepare("SELECT COUNT(*) AS c FROM remitentes").get()).toEqual({ c: 0 });
    expect(db.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: 0 });

    // El siguiente envío correcto sigue en el folio 1.
    expect(createShipment(db, input).folio).toBe("BC-20001");
  });

  it("B8: guardar con un id repetido falla y no sobrescribe el envío original", () => {
    const { db } = track(makeTestDb());
    const original = createShipment(db, validInput({ agentId: "AG-06" }));
    expect(() =>
      db
        .prepare(
          `INSERT INTO envios (id, sucursal_id, folio_num, fecha, remitente_nombre, destinatario_nombre,
             contenido, total_cents, documento_json, created_at)
           VALUES (?, 'AG-06', 99, 'x', 'a', 'b', 'c', 100, '{}', 'x')`
        )
        .run(original.id)
    ).toThrow(/UNIQUE|PRIMARY/);
    const row = db.prepare("SELECT remitente_nombre FROM envios WHERE id = ?").get(original.id) as {
      remitente_nombre: string;
    };
    expect(row.remitente_nombre).toBe("María Reyes");
  });

  it("B6: el contador se conserva al cerrar y volver a abrir la base", async () => {
    const t = track(makeTestDb());
    createShipment(t.db, validInput({ agentId: "AG-06" }));
    createShipment(t.db, validInput({ agentId: "AG-06" }));
    t.db.close();

    const { openAndMigrate } = await import("@/lib/db/connection");
    const reopened = openAndMigrate(t.file);
    cleanups.push(() => reopened.close());
    expect(createShipment(reopened, validInput({ agentId: "AG-06" })).folio).toBe("BC-20003");
  });

  it("B7: una sucursal nueva arranca en 20001 y no se puede repetir un prefijo", () => {
    const { db } = track(makeTestDb());
    db.prepare("INSERT INTO sucursales (id, nombre, prefijo, tipo) VALUES ('AG-21', 'Nueva', 'NU', 'externo')").run();
    expect(createShipment(db, validInput({ agentId: "AG-21" })).folio).toBe("NU-20001");
    expect(() =>
      db.prepare("INSERT INTO sucursales (id, nombre, prefijo, tipo) VALUES ('AG-22', 'Otra', 'NU', 'externo')").run()
    ).toThrow(/UNIQUE/);
  });

  it("B9: el formato del código se arma con el prefijo y los enteros", () => {
    expect(formatFolio("BC", 1612)).toBe("BC-1612");
    expect(formatCaja("BC", 1612, 1, 1)).toBe("BC-1612");
    expect(formatCaja("BC", 1612, 2, 4)).toBe("BC-1612-2");
    expect(parseCodigo("bc-1612")).toEqual({ prefijo: "BC", folio: 1612, caja: undefined });
    expect(parseCodigo(" BC-1612-3 ")).toEqual({ prefijo: "BC", folio: 1612, caja: 3 });
    expect(parseCodigo("1612")).toBeNull();
    expect(parseCodigo("'; DROP TABLE envios;--")).toBeNull();
  });

  it("B3: con varios procesos escribiendo a la vez no hay folios repetidos ni huecos", async () => {
    const t = track(makeTestDb());
    t.db.close(); // los procesos hijos abren su propia conexión
    const worker = path.resolve(__dirname, "helpers/worker.ts");
    const jobs: Array<[string, number]> = [
      ["AG-06", 1], ["AG-06", 2], ["AG-06", 3],
      ["AG-02", 4], ["AG-02", 5], ["AG-02", 6],
    ];
    const PER_WORKER = 15;

    await Promise.all(
      jobs.map(([sucursal, id]) =>
        run(process.execPath, ["--import", "tsx", worker, t.file, sucursal, String(PER_WORKER), String(id)], {
          cwd: path.resolve(__dirname, ".."),
        })
      )
    );

    const { openDatabase } = await import("@/lib/db/connection");
    const db = openDatabase(t.file);
    cleanups.push(() => db.close());
    for (const sucursal of ["AG-06", "AG-02"]) {
      const folios = (
        db.prepare("SELECT folio_num FROM envios WHERE sucursal_id = ? ORDER BY folio_num").all(sucursal) as Array<{
          folio_num: number;
        }>
      ).map((r) => r.folio_num);
      expect(folios).toHaveLength(3 * PER_WORKER);
      expect(folios).toEqual(Array.from({ length: 3 * PER_WORKER }, (_, i) => 20001 + i));
    }
  });
});
