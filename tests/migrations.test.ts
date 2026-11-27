import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { openAndMigrate, openDatabase } from "@/lib/db/connection";
import { MIGRATIONS, runMigrations } from "@/lib/db/migrations";
import { listTarifasCaja } from "@/lib/db/tarifas";
import { makeTempDir, makeTestDb, type TestDb } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

const LATEST = MIGRATIONS[MIGRATIONS.length - 1].version;

describe("A. migración de esquema", () => {
  it("A1: una base vacía queda en la versión más reciente con su catálogo", () => {
    const { db } = track(makeTestDb());
    expect(db.pragma("user_version", { simple: true })).toBe(LATEST);

    const tables = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>
    ).map((t) => t.name);
    for (const t of ["sucursales", "agentes", "remitentes", "envios", "cajas", "tarifas_caja"]) {
      expect(tables).toContain(t);
    }

    const suc = db.prepare("SELECT COUNT(*) AS c FROM sucursales").get() as { c: number };
    expect(suc.c).toBe(20);
    const agentes = db.prepare("SELECT COUNT(*) AS c FROM agentes").get() as { c: number };
    expect(agentes.c).toBe(1); // solo el agente de prueba
  });

  it("el catálogo tiene 20 sucursales con prefijo único y tipo válido", () => {
    const { db } = track(makeTestDb());
    const rows = db.prepare("SELECT prefijo, tipo FROM sucursales").all() as Array<{
      prefijo: string;
      tipo: string;
    }>;
    expect(new Set(rows.map((r) => r.prefijo)).size).toBe(20);
    expect(rows.every((r) => r.tipo === "interno" || r.tipo === "externo")).toBe(true);
  });

  it("el catálogo de tarifas usa el precio base de cada tamaño, sin variantes de +$5", () => {
    const { db } = track(makeTestDb());
    const tarifas = listTarifasCaja(db);
    expect(tarifas).toHaveLength(8);
    expect(tarifas.find((t) => t.medidas === "24x24x24")?.precioUSD).toBe(259);
    expect(tarifas.find((t) => t.medidas === "18x18x18")?.precioUSD).toBe(149);
    expect(tarifas.find((t) => t.medidas === "10x10x10")?.precioUSD).toBe(69);
  });

  it("A3: correr la migración otra vez no cambia nada", () => {
    const t = track(makeTestDb());
    const before = t.db.prepare("SELECT COUNT(*) AS c FROM sucursales").get() as { c: number };
    const result = runMigrations(t.db);
    expect(result.from).toBe(LATEST);
    expect(result.to).toBe(LATEST);
    expect(result.backup).toBeUndefined();
    const after = t.db.prepare("SELECT COUNT(*) AS c FROM sucursales").get() as { c: number };
    expect(after.c).toBe(before.c);
  });

  it("A4: si una migración falla a la mitad, la base queda exactamente como estaba", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const db = openDatabase(path.join(tmp.dir, "ideal.db"));
    cleanups.push(() => db.close());

    expect(() =>
      runMigrations(db, [
        {
          version: 1,
          name: "falla",
          up: (d) => {
            d.exec("CREATE TABLE a (x INTEGER)");
            d.exec("INSERT INTO a VALUES (1)");
            throw new Error("boom");
          },
        },
      ])
    ).toThrow("boom");

    expect(db.pragma("user_version", { simple: true })).toBe(0);
    const exists = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'a'").get();
    expect(exists).toBeUndefined();
  });

  it("A5: integridad y llaves foráneas sin errores", () => {
    const { db } = track(makeTestDb());
    expect(db.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(db.pragma("foreign_key_check")).toEqual([]);
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("A6: con una base anterior, guarda una copia y conserva sus tablas como legacy_*", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const file = path.join(tmp.dir, "ideal.db");

    // Base con el esquema anterior (clientes / envios / agentes) y datos de demostración.
    const old = new Database(file);
    old.exec(`
      CREATE TABLE clientes (id TEXT PRIMARY KEY, full_name TEXT);
      CREATE TABLE envios (id TEXT PRIMARY KEY, folio TEXT UNIQUE);
      CREATE TABLE agentes (id TEXT PRIMARY KEY, pin TEXT, store_name TEXT);
      CREATE INDEX idx_envios_folio ON envios(folio);
      INSERT INTO clientes VALUES ('CLI-1', 'Demo');
      INSERT INTO envios VALUES ('SHIP-1', 'IE-2026-B101');
      INSERT INTO agentes VALUES ('AG-01', 'ideal2026', 'Demo Store');
    `);
    old.close();

    const db = openAndMigrate(file);
    cleanups.push(() => db.close());

    expect(db.pragma("user_version", { simple: true })).toBe(LATEST);
    const legacyEnvios = db.prepare("SELECT folio FROM legacy_envios").all();
    expect(legacyEnvios).toEqual([{ folio: "IE-2026-B101" }]);
    expect(db.prepare("SELECT COUNT(*) AS c FROM legacy_clientes").get()).toEqual({ c: 1 });
    expect(db.prepare("SELECT COUNT(*) AS c FROM legacy_agentes").get()).toEqual({ c: 1 });
    // Las tablas nuevas existen y están vacías de envíos.
    expect(db.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: 0 });

    // La copia previa existe y contiene los datos anteriores.
    const backups = fs.readdirSync(tmp.dir).filter((f) => f.includes(".pre-v0-") && f.endsWith(".bak"));
    expect(backups).toHaveLength(1);
    const copy = new Database(path.join(tmp.dir, backups[0]), { readonly: true });
    expect(copy.prepare("SELECT folio FROM envios").all()).toEqual([{ folio: "IE-2026-B101" }]);
    copy.close();
  });

  it("A8: una base en la v1 pasa a la v2 sin perder datos y guarda una copia previa", async () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const file = path.join(tmp.dir, "ideal.db");

    const v1 = openDatabase(file);
    runMigrations(v1, [MIGRATIONS[0]]);
    expect(v1.pragma("user_version", { simple: true })).toBe(1);
    // Un envío tal como lo guardaba la v1 (SQL directo: el código actual ya escribe columnas nuevas).
    v1.prepare(
      `INSERT INTO envios (id, sucursal_id, folio_num, fecha, remitente_nombre, destinatario_nombre,
                           contenido, total_cents, documento_json, created_at)
       VALUES ('e1', 'AG-06', 1, '2026-01-05', 'Ana', 'Beto', 'Ropa', 5000, '{}', '2026-01-05T10:00:00Z')`
    ).run();
    v1.prepare("INSERT INTO cajas (id, envio_id, secuencia) VALUES ('c1', 'e1', 1)").run();
    expect(v1.prepare("SELECT name FROM sqlite_master WHERE name = 'caja_eventos'").get()).toBeUndefined();
    v1.close();

    const db = openAndMigrate(file);
    cleanups.push(() => db.close());
    expect(db.pragma("user_version", { simple: true })).toBe(LATEST);
    expect(db.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: 1 });
    expect(db.prepare("SELECT COUNT(*) AS c FROM cajas").get()).toEqual({ c: 1 });
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'caja_eventos'").get()).toBeDefined();

    const backups = fs.readdirSync(tmp.dir).filter((f) => f.includes(".pre-v1-") && f.endsWith(".bak"));
    expect(backups).toHaveLength(1);
    const copy = new Database(path.join(tmp.dir, backups[0]), { readonly: true });
    expect(copy.pragma("user_version", { simple: true })).toBe(1);
    expect(copy.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: 1 });
    copy.close();
  });

  it("A7: si otra conexión ya migró, la segunda no repite la migración", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const file = path.join(tmp.dir, "ideal.db");
    const a = openDatabase(file);
    const b = openDatabase(file);
    cleanups.push(() => a.close(), () => b.close());

    runMigrations(a);
    const second = runMigrations(b);
    expect(second.from).toBe(LATEST);
    expect(a.prepare("SELECT COUNT(*) AS c FROM sucursales").get()).toEqual({ c: 20 });
  });
});
