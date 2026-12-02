import { afterEach, describe, expect, it } from "vitest";
import { createShipment, reservarFolio } from "@/lib/db/envios";
import { importarHistorico } from "@/lib/historico/importar";
import { parseHoja, type Fila } from "@/lib/historico/parse";
import { makeTestDb, validInput, type TestDb } from "./helpers/fixtures";

/** Carga al histórico cajas con estos números (solo importa la columna N. de Caja). */
function historicoCon(numeros: string[]) {
  const filas: Fila[] = numeros.map((n) => {
    const f: Fila = Array(27).fill(null);
    f[0] = "BREWS CITY";
    f[1] = n;
    return f;
  });
  importarHistorico(t!.db, [parseHoja("BREWS CITY", filas)], { aplicar: true });
}

let t: TestDb | undefined;
afterEach(() => t?.cleanup());

const guardar = (token?: string) =>
  createShipment(t!.db, { ...validInput({ agentId: "AG-06" }), folioToken: token });

describe("número de caja apartado antes de guardar", () => {
  it("el envío guardado recibe exactamente el número que se vio", () => {
    t = makeTestDb();
    const visto = reservarFolio(t.db, "AG-06", "pantalla-1")!;
    expect(guardar("pantalla-1").folio).toBe(visto.codigo);
  });

  it("recargar la pantalla (mismo token) devuelve el mismo número y no gasta otro", () => {
    t = makeTestDb();
    const a = reservarFolio(t.db, "AG-06", "pantalla-1")!;
    const b = reservarFolio(t.db, "AG-06", "pantalla-1")!;
    expect(b.folio).toBe(a.folio);
  });

  it("dos pantallas de la misma sucursal ven números distintos y cada una guarda el suyo", () => {
    t = makeTestDb();
    const a = reservarFolio(t.db, "AG-06", "pantalla-A")!;
    const b = reservarFolio(t.db, "AG-06", "pantalla-B")!;
    expect(b.folio).toBe(a.folio + 1);
    expect(guardar("pantalla-B").folio).toBe(b.codigo);
    expect(guardar("pantalla-A").folio).toBe(a.codigo);
  });

  it("un número apartado que no se usa se salta: el siguiente apartado sigue adelante", () => {
    t = makeTestDb();
    const abandonado = reservarFolio(t.db, "AG-06", "pantalla-abandonada")!;
    const siguiente = reservarFolio(t.db, "AG-06", "pantalla-nueva")!;
    expect(siguiente.folio).toBe(abandonado.folio + 1);
  });

  it("guardar dos veces con el mismo token (reintento) devuelve el mismo envío y no duplica", () => {
    t = makeTestDb();
    reservarFolio(t.db, "AG-06", "pantalla-1");
    const a = guardar("pantalla-1");
    const b = guardar("pantalla-1");
    expect(b.id).toBe(a.id);
    expect(b.folio).toBe(a.folio);
    expect((t.db.prepare("SELECT COUNT(*) AS c FROM envios").get() as { c: number }).c).toBe(1);
  });

  it("pestaña duplicada: mismo token con OTRO cliente guarda un segundo envío con su propio número", () => {
    t = makeTestDb();
    reservarFolio(t.db, "AG-06", "token-compartido");
    const a = guardar("token-compartido");
    const otro = validInput({ agentId: "AG-06" });
    const b = createShipment(t.db, {
      ...otro,
      recipient: { ...otro.recipient, fullName: "OTRO CLIENTE" },
      folioToken: "token-compartido",
    });
    expect(b.id).not.toBe(a.id);
    expect(b.folio).not.toBe(a.folio);
    expect(b.recipient.fullName).toBe("OTRO CLIENTE");
    expect((t.db.prepare("SELECT COUNT(*) AS c FROM envios").get() as { c: number }).c).toBe(2);
    // Y un reintento real del segundo no lo duplica... ni le roba el envío al primero.
    expect(guardar("token-compartido").id).toBe(a.id);
  });

  it("la limpieza borra reservas de más de 7 días (formato de fecha correcto) y conserva las recientes", () => {
    t = makeTestDb();
    reservarFolio(t.db, "AG-06", "vieja-token");
    reservarFolio(t.db, "AG-06", "reciente-token");
    const hace = (horas: number) => new Date(Date.now() - horas * 3600 * 1000).toISOString();
    t.db.prepare("UPDATE folios_reservados SET creado_en = ? WHERE token = 'vieja-token'").run(hace(7 * 24 + 2));
    t.db.prepare("UPDATE folios_reservados SET creado_en = ? WHERE token = 'reciente-token'").run(hace(6 * 24 + 22));
    reservarFolio(t.db, "AG-06", "dispara-limpieza");
    const tokens = (t.db.prepare("SELECT token FROM folios_reservados ORDER BY token").all() as { token: string }[]).map((r) => r.token);
    expect(tokens).toEqual(["dispara-limpieza", "reciente-token"]);
  });

  it("guardar sin token sigue funcionando y toma el siguiente número", () => {
    t = makeTestDb();
    const a = guardar();
    const b = guardar();
    expect(b.folio).not.toBe(a.folio);
  });

  it("el mismo token en dos sucursales no se pisa: cada una conserva su reserva", () => {
    t = makeTestDb();
    const a = reservarFolio(t.db, "AG-06", "mismo-navegador")!;
    const b = reservarFolio(t.db, "AG-02", "mismo-navegador")!;
    expect(b.prefijo).toBe("R");
    expect(reservarFolio(t.db, "AG-06", "mismo-navegador")!.folio).toBe(a.folio);
    expect(guardar("mismo-navegador").folio).toBe(a.codigo);
  });

  it("pedir muchas reservas no quema la numeración: tope de 10 por sucursal", () => {
    t = makeTestDb();
    for (let i = 0; i < 200; i++) reservarFolio(t.db, "AG-06", `token-abuso-${i}`);
    const contador = t.db.prepare("SELECT ultimo_folio AS n FROM sucursales WHERE id = 'AG-06'").get() as { n: number };
    const filas = t.db.prepare("SELECT COUNT(*) AS c FROM folios_reservados").get() as { c: number };
    expect(contador.n).toBe(20010);
    expect(filas.c).toBe(10);
    // Y el siguiente envío legítimo sigue recibiendo un número válido.
    expect(guardar().folio).toMatch(/^BC-\d+$/);
  });

  it("una sucursal que no existe devuelve null", () => {
    t = makeTestDb();
    expect(reservarFolio(t.db, "AG-999", "x-token-1")).toBeNull();
  });

  it("la serie del sistema nuevo arranca en 20001 en todas las sucursales, sin saltos", () => {
    t = makeTestDb();
    const bc = [1, 2, 3].map((i) => reservarFolio(t!.db, "AG-06", `s-${i}`)!.codigo);
    expect(bc).toEqual(["BC-20001", "BC-20002", "BC-20003"]);
    expect(reservarFolio(t.db, "AG-19", "s-db")!.codigo).toBe("DB-20001");
  });

  describe("red de seguridad: nunca repite un número del histórico", () => {
    it("un número que ya existe en el histórico se salta", () => {
      t = makeTestDb();
      historicoCon(["BC-20002", "BC-20003", "BC-20005"]);
      const numeros = [1, 2, 3, 4].map((i) => reservarFolio(t!.db, "AG-06", `p-${i}`)!.codigo);
      expect(numeros).toEqual(["BC-20001", "BC-20004", "BC-20006", "BC-20007"]);
    });

    it("también al guardar sin reserva", () => {
      t = makeTestDb();
      historicoCon(["BC-20001", "BC-20002"]);
      expect(guardar().folio).toBe("BC-20003");
    });

    it("reconoce el número sin guion, con ceros, con texto pegado o como caja 1 (BC200031)", () => {
      t = makeTestDb();
      historicoCon(["BC20002", "BC200031", "BC-020004", "BC-20005(36)"]);
      const numeros = [1, 2].map((i) => reservarFolio(t!.db, "AG-06", `v-${i}`)!.codigo);
      expect(numeros).toEqual(["BC-20001", "BC-20006"]);
    });

    it("un número histórico de otra tienda con otro prefijo no estorba", () => {
      t = makeTestDb();
      historicoCon(["R-20001", "DB-20001"]);
      expect(reservarFolio(t.db, "AG-06", "x")!.codigo).toBe("BC-20001");
    });
  });
});
