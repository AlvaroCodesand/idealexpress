import { afterEach, describe, expect, it } from "vitest";
import { createShipment } from "@/lib/db/envios";
import { listManifiesto } from "@/lib/historico/consulta";
import { importarHistorico } from "@/lib/historico/importar";
import { normalizarAgente, sucursalDeAgente } from "@/lib/historico/homologacion";
import { estatusHistorico, parseHoja, type Fila } from "@/lib/historico/parse";
import { makeTestDb, validInput, type TestDb } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** Una fila con las 27 columnas del Excel. */
function fila(over: Record<number, string | number | Date | null> = {}): Fila {
  const base: Fila = Array(27).fill(null);
  Object.assign(base, {
    0: "BREWS CITY", 1: "BC-1153", 2: "1175277962/", 3: "ESTAFETA",
    4: d("2026-01-05"), 5: d("2026-01-09"), 6: d("2026-01-15"),
    8: "MARIA I CRUZ", 9: "414-491-2536", 10: "2221 S 26TH ST", 11: "MILWAUKEE WI",
    12: "AGUSTINA CRUZ", 13: "502-3724-8206", 14: "OFICINA DE ESTAFETA CALLE CENTRO",
    15: "PALENQUE", 16: "CHIAPAS", 17: 29960, 18: "ROPA", 19: 1, 20: "16x17x22",
    22: 194, 25: 5, 26: 199,
    ...over,
  });
  return base;
}

describe("homologación de AGENTE", () => {
  it("quita el sufijo -N, los paréntesis y unifica guiones", () => {
    expect(normalizarAgente("RIVERAS-2")).toBe("RIVERAS");
    expect(normalizarAgente("CLUB HERBALIFE(NOV.)")).toBe("CLUB HERBALIFE");
    expect(normalizarAgente("BREWS-CITY")).toBe("BREWS CITY");
  });

  it("une variantes del mismo nombre", () => {
    expect(sucursalDeAgente("EXTERNOS Y INTERNOS", "BODEGA BAJ")).toBe("AG-20");
    expect(sucursalDeAgente("EXTERNOS Y INTERNOS", "TAQUERIA LUISITOS")).toBe("AG-10");
  });

  it("si el agente no coincide, toma la sucursal de la hoja", () => {
    expect(sucursalDeAgente("C.C", "ALGO RARO")).toBe("AG-05");
    expect(sucursalDeAgente("EXTERNOS Y INTERNOS", "ALGO RARO")).toBeNull();
  });
});

describe("parseo de una hoja", () => {
  const filas: Fila[] = [
    ["ENERO"],
    ["Envío", null, null, null, null, null, null, null, "Cliente"],
    ["AGENTE", "N. de Caja", "N. Rastreo/Guía"],
    fila(),
    [],
    [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, "Total", null, 4913, 89.7, 0, 335, 5332.7],
    ["1", null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, "Comisiones", null, 10],
  ];

  it("separa envíos y resúmenes e ignora títulos, encabezados y filas vacías", () => {
    const r = parseHoja("BREWS CITY", filas);
    expect(r.envios).toHaveLength(1);
    expect(r.resumenes.map((s) => s.fila)).toEqual([6, 7]);
  });

  it("lee los campos tal cual y guarda la fila original", () => {
    const e = parseHoja("BREWS CITY", filas).envios[0];
    expect(e).toMatchObject({
      fila: 4, numeroCaja: "BC-1153", sucursalId: "AG-06", destinatarioCp: "29960",
      totalCents: 19900, fechaDejo: "2026-01-05", remitenteCiudadEstado: "MILWAUKEE WI",
    });
    expect(JSON.parse(e.filaJson)[1]).toBe("BC-1153");
  });

  it("el texto de Entrega no se convierte: queda como texto", () => {
    const e = parseHoja("BREWS CITY", [fila({ 7: "2/10 N.L FIRMO JUAN" })]).envios[0];
    expect(e.entregaTexto).toBe("2/10 N.L FIRMO JUAN");
    expect(e.fechaEntrega).toBeNull();
    expect(e.estatus).toBe("Entregado");
  });
});

describe("estatus del histórico", () => {
  it("Entregado si trae algo en Entrega; si no, el último paso con fecha", () => {
    expect(estatusHistorico({ entrega: true, llegada: null, salida: null })).toBe("Entregado");
    expect(estatusHistorico({ entrega: false, llegada: "2026-01-15", salida: "2026-01-09" })).toBe("Cruce Aduanal");
    expect(estatusHistorico({ entrega: false, llegada: null, salida: "2026-01-09" })).toBe("En Tránsito a Laredo");
    expect(estatusHistorico({ entrega: false, llegada: null, salida: null })).toBe("Recibido en Tienda");
  });
});

describe("importación", () => {
  const cuenta = (t: TestDb, tabla: string) =>
    (t.db.prepare(`SELECT COUNT(*) AS c FROM ${tabla}`).get() as { c: number }).c;
  const hojas = () => [parseHoja("BREWS CITY", [fila(), fila({ 1: "BC-1154", 8: "OTRA PERSONA", 9: "414-000-1111" })])];

  it("la corrida en seco da los números reales y no guarda nada", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    const r = importarHistorico(t.db, hojas(), { aplicar: false });
    expect(r).toMatchObject({ aplicada: false, envios: 2, remitentesNuevos: 2, sinSucursal: 0 });
    expect(cuenta(t, "envios_historicos")).toBe(0);
    expect(cuenta(t, "remitentes")).toBe(0);
  });

  it("la carga real guarda envíos y remitentes, y repetirla no duplica", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, hojas(), { aplicar: true });
    importarHistorico(t.db, hojas(), { aplicar: true });
    expect(cuenta(t, "envios_historicos")).toBe(2);
    expect(cuenta(t, "remitentes")).toBe(2);
  });

  it("no toca los envíos del sistema nuevo", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, hojas(), { aplicar: true });
    expect(cuenta(t, "envios")).toBe(0);
  });

  it("un envío sin nombre de remitente se importa sin vincular remitente", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    const r = importarHistorico(t.db, [parseHoja("BREWS CITY", [fila({ 8: null })])], { aplicar: true });
    expect(r).toMatchObject({ envios: 1, enviosSinRemitente: 1, remitentesNuevos: 0 });
  });
});

describe("manifiesto unificado", () => {
  const hoja = () => [parseHoja("BREWS CITY", [fila(), fila({ 1: "BC-1154", 8: "OTRA PERSONA", 12: "LUPE", 15: "TOLUCA" })])];

  it("muestra juntos los envíos del sistema y los históricos, y marca los históricos", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, hoja(), { aplicar: true });
    createShipment(t.db, validInput({ agentId: "AG-06" }));
    const lista = listManifiesto(t.db);
    expect(lista).toHaveLength(3);
    expect(lista[0].historico).toBeUndefined(); // el nuevo va primero
    const h = lista.filter((s) => s.historico);
    expect(h).toHaveLength(2);
    expect(h[0]).toMatchObject({ folio: expect.stringMatching(/^BC-115[34]$/), status: "Cruce Aduanal" });
  });

  it("la búsqueda encuentra el histórico por número de caja original, nombre o ciudad", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, hoja(), { aplicar: true });
    expect(listManifiesto(t.db, "BC-1154").map((s) => s.folio)).toEqual(["BC-1154"]);
    expect(listManifiesto(t.db, "OTRA PERSONA")).toHaveLength(1);
    expect(listManifiesto(t.db, "toluca")).toHaveLength(1);
  });

  it("el filtro por tienda aplica a los dos orígenes", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, hoja(), { aplicar: true });
    expect(listManifiesto(t.db, undefined, "AG-06")).toHaveLength(2);
    expect(listManifiesto(t.db, undefined, "AG-02")).toHaveLength(0);
  });
});

describe("casos borde de la carga histórica", () => {
  const cuenta = (t: TestDb, tabla: string) =>
    (t.db.prepare(`SELECT COUNT(*) AS c FROM ${tabla}`).get() as { c: number }).c;

  it("importar no pisa los datos de un cliente real ni cambia su fecha de actualización", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    t.db.prepare(
      `INSERT INTO remitentes (nombre, nombre_norm, telefono, phone_key, direccion, updated_at)
       VALUES ('Maria I Cruz', 'MARIA I CRUZ', '414-491-2536', '4144912536', 'CALLE NUEVA 999', '2026-11-01T00:00:00.000Z')`
    ).run();
    importarHistorico(t.db, [parseHoja("BREWS CITY", [fila()])], { aplicar: true });
    const r = t.db.prepare("SELECT direccion, updated_at FROM remitentes").get() as { direccion: string; updated_at: string };
    expect(r.direccion).toBe("CALLE NUEVA 999");
    expect(r.updated_at).toBe("2026-11-01T00:00:00.000Z");
    expect(cuenta(t, "remitentes")).toBe(1);
  });

  it("un cliente nuevo del histórico queda con la fecha de su envío, no con la de hoy", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, [parseHoja("BREWS CITY", [fila()])], { aplicar: true });
    const r = t.db.prepare("SELECT updated_at FROM remitentes").get() as { updated_at: string };
    expect(r.updated_at).toBe("2026-01-05T00:00:00.000Z");
  });

  it("una fecha de llegada escrita como texto cuenta como paso con dato para el estatus", () => {
    const e = parseHoja("BREWS CITY", [fila({ 5: null, 6: "2/30/26" })]).envios[0];
    expect(e.fechaLlegada).toBeNull();
    expect(e.estatus).toBe("Cruce Aduanal");
  });

  it("un envío sin fecha no se muestra como 1970 y va al final", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, [parseHoja("BREWS CITY", [fila({ 4: null }), fila({ 1: "BC-1154" })])], { aplicar: true });
    const lista = listManifiesto(t.db);
    expect(lista[lista.length - 1].packageDetails.date).toBe("Sin fecha");
    // Con fecha, se muestra como los envíos del sistema: dd/mm/aaaa.
    expect(lista.filter((s) => s.packageDetails.date !== "Sin fecha").every((s) => /^\d{2}\/\d{2}\/\d{4}$/.test(s.packageDetails.date!))).toBe(true);
    expect(lista.some((s) => s.createdAt.startsWith("1970"))).toBe(false);
  });

  it("un código postal de 4 dígitos (cero perdido por Excel) se muestra a 5, pero se guarda como vino", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, [parseHoja("BREWS CITY", [fila({ 17: 7460 })])], { aplicar: true });
    expect(listManifiesto(t.db)[0].recipient.zip).toBe("07460");
    const guardado = t.db.prepare("SELECT destinatario_cp AS cp FROM envios_historicos").get() as { cp: string };
    expect(guardado.cp).toBe("7460");
  });

  it("un código postal normal o con texto no se toca", () => {
    const t = makeTestDb();
    cleanups.push(t.cleanup);
    importarHistorico(t.db, [parseHoja("BREWS CITY", [fila({ 17: 29960 }), fila({ 1: "BC-1", 17: "53204-1234" })])], { aplicar: true });
    expect(listManifiesto(t.db).map((s) => s.recipient.zip).sort()).toEqual(["29960", "53204-1234"]);
  });
});
