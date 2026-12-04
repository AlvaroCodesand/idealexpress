import { afterEach, describe, expect, it } from "vitest";
import { ShipmentError, createShipment, getShipment, listShipments } from "@/lib/db/envios";
import { makeTestDb, validBody, validInput, withBlock, type TestDb } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

describe("C. guardar envíos", () => {
  it("C1: guarda remitente, destinatario, costos en centavos, seguro y términos", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(db, validInput({ agentId: "AG-06" }));

    expect(s.folio).toBe("BC-20001");
    expect(s.packageDetails.boxNumber).toBe("BC-20001");
    expect(s.agentName).toMatch(/BrewCity/);
    expect(s.status).toBe("Recibido en Tienda");
    expect(s.termsAccepted).toBe(true);
    expect(s.boxes).toHaveLength(1);

    const row = db.prepare("SELECT * FROM envios WHERE id = ?").get(s.id) as Record<string, unknown>;
    expect(row).toMatchObject({
      sucursal_id: "AG-06",
      folio_num: 20001,
      fecha: "26/11/2026",
      remitente_nombre: "María Reyes",
      destinatario_nombre: "José Daniel Reyes",
      destinatario_ciudad: "Acámbaro",
      medidas: "18x18x18",
      peso_lbs: 30,
      asegurado: 1,
      valor_declarado_cents: 20000,
      envio_cents: 14900,
      aseguranza_cents: 1000,
      total_cents: 15900,
      terminos_aceptados: 1,
      cantidad_cajas: 1,
    });
    expect(row.terminos_aceptados_en).toBeTruthy();
    // AG-06 todavía no tiene login; AG-01 tiene el agente de prueba.
    expect(row.agente_id).toBeNull();
    const conLogin = createShipment(db, validInput({ agentId: "AG-01" }));
    expect(db.prepare("SELECT agente_id FROM envios WHERE id = ?").get(conLogin.id)).toEqual({
      agente_id: "LG-PRUEBA-AG-01",
    });
  });

  it("guarda si el envío NO se aseguró", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(
      db,
      validInput({ agentId: "AG-06", ...withBlock("packageDetails", { hasInsurance: false, declaredValueUSD: 0, insuranceCostUSD: 0, totalUSD: 149 }) })
    );
    const row = db.prepare("SELECT asegurado, valor_declarado_cents FROM envios WHERE id = ?").get(s.id);
    expect(row).toEqual({ asegurado: 0, valor_declarado_cents: 0 });
  });

  it("guarda el sobrepeso, la paleta y el descuento que antes se perdían", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(
      db,
      validInput({ ...withBlock("packageDetails", { sobrepesoUSD: 17.94, paletaUSD: 25, discountUSD: 5, totalUSD: 186.94 }) })
    );
    const row = db
      .prepare("SELECT sobrepeso_cents, paleta_cents, descuento_cents FROM envios WHERE id = ?")
      .get(s.id);
    expect(row).toEqual({ sobrepeso_cents: 1794, paleta_cents: 2500, descuento_cents: 500 });
  });

  it("C5: el total se guarda tal como se capturó, aunque no cuadre con la suma", () => {
    const { db } = track(makeTestDb());
    // envío 149 + aseguranza 10 = 159, pero el agente escribió 160.
    const s = createShipment(db, validInput({ ...withBlock("packageDetails", { totalUSD: 160 }) }));
    expect(db.prepare("SELECT total_cents FROM envios WHERE id = ?").get(s.id)).toEqual({ total_cents: 16000 });
    expect(s.packageDetails.totalUSD).toBe(160);
  });

  it("cajas múltiples: un recibo, cada caja con su código y su identificador propio", () => {
    const { db } = track(makeTestDb());
    createShipment(db, validInput({ agentId: "AG-06" })); // BC-1
    const s = createShipment(db, validInput({ agentId: "AG-06", cantidadCajas: 3 })); // BC-2

    expect(s.folio).toBe("BC-20002");
    expect(s.boxCount).toBe(3);
    expect(s.boxes?.map((b) => b.code)).toEqual(["BC-20002-1", "BC-20002-2", "BC-20002-3"]);
    expect(new Set(s.boxes?.map((b) => b.id)).size).toBe(3);

    const cajas = db.prepare("SELECT secuencia, guia, fecha_entrega FROM cajas WHERE envio_id = ? ORDER BY secuencia").all(s.id);
    expect(cajas).toEqual([
      { secuencia: 1, guia: null, fecha_entrega: null },
      { secuencia: 2, guia: null, fecha_entrega: null },
      { secuencia: 3, guia: null, fecha_entrega: null },
    ]);
  });

  it("C6: si falla guardar el remitente, no queda un envío a medias", () => {
    const { db } = track(makeTestDb());
    db.exec(`CREATE TRIGGER rompe BEFORE INSERT ON remitentes BEGIN SELECT RAISE(ABORT, 'falla simulada'); END;`);
    expect(() => createShipment(db, validInput({ agentId: "AG-06" }))).toThrow(/falla simulada/);
    expect(db.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: 0 });
    expect(db.prepare("SELECT ultimo_folio FROM sucursales WHERE id = 'AG-06'").get()).toEqual({ ultimo_folio: 0 });
  });

  it("rechaza una sucursal que no existe o está inactiva", () => {
    const { db } = track(makeTestDb());
    expect(() => createShipment(db, validInput({ agentId: "AG-99" }))).toThrow(ShipmentError);
    db.prepare("UPDATE sucursales SET activa = 0 WHERE id = 'AG-06'").run();
    expect(() => createShipment(db, validInput({ agentId: "AG-06" }))).toThrow(/no existe o no está activa/);
  });

  it("C7: textos con SQL, comillas y emoji se guardan tal cual y no dañan la base", () => {
    const { db } = track(makeTestDb());
    const hostile = "Robert'); DROP TABLE envios;-- 🎁 \"ñandú\"";
    const s = createShipment(
      db,
      validInput({
        ...withBlock("sender", { fullName: hostile }),
        ...withBlock("packageDetails", { declaredContent: hostile }),
      })
    );
    const back = getShipment(db, s.id);
    expect(back?.sender.fullName).toBe(hostile);
    expect(back?.packageDetails.declaredContent).toBe(hostile);
    expect(db.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: 1 });
  });
});

describe("consultar envíos", () => {
  it("se encuentra por id, por código y por código de una caja", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(db, validInput({ agentId: "AG-06", cantidadCajas: 2 }));
    expect(getShipment(db, s.id)?.id).toBe(s.id);
    expect(getShipment(db, "BC-20001")?.id).toBe(s.id);
    expect(getShipment(db, "bc-20001")?.id).toBe(s.id);
    expect(getShipment(db, "BC-20001-2")?.id).toBe(s.id);
    expect(getShipment(db, "R-20001")).toBeNull();
    expect(getShipment(db, "")).toBeNull();
    expect(getShipment(db, "no-existe")).toBeNull();
  });

  it("F2: el recibo guardado no cambia aunque después se edite al remitente", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(db, validInput({ agentId: "AG-06" }));
    db.prepare("UPDATE remitentes SET nombre = 'Otra Persona', direccion = 'Otro domicilio'").run();
    const back = getShipment(db, s.id);
    expect(back?.sender.fullName).toBe("María Reyes");
    expect(back?.sender.address).toBe("1234 W Mineral St");
  });

  it("el estatus sale siempre de la columna actual", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(db, validInput({ agentId: "AG-06" }));
    db.prepare("UPDATE envios SET estatus = 'Entregado' WHERE id = ?").run(s.id);
    expect(getShipment(db, s.id)?.status).toBe("Entregado");
  });

  it("la base rechaza un estatus que no existe", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(db, validInput({ agentId: "AG-06" }));
    expect(() => db.prepare("UPDATE envios SET estatus = 'Inventado' WHERE id = ?").run(s.id)).toThrow(/CHECK/);
  });

  it("G: cualquier sucursal ve todos los envíos; el filtro por sucursal es opcional", () => {
    const { db } = track(makeTestDb());
    createShipment(db, validInput({ agentId: "AG-06" }));
    createShipment(db, validInput({ agentId: "AG-02" }));
    expect(listShipments(db)).toHaveLength(2);
    expect(listShipments(db, undefined, "todos")).toHaveLength(2);
    expect(listShipments(db, undefined, "AG-06")).toHaveLength(1);
  });

  it("G2: busca por código, remitente, destinatario y ciudad; el comodín % no cuenta", () => {
    const { db } = track(makeTestDb());
    createShipment(db, validInput({ agentId: "AG-06" }));
    createShipment(
      db,
      validInput({
        agentId: "AG-02",
        ...withBlock("sender", { fullName: "Beto Lara", phone: "414-555-0001" }),
        ...withBlock("recipient", { fullName: "Ana Soto", city: "Puerto Escondido", state: "Oaxaca" }),
      })
    );
    expect(listShipments(db, "BC-20001")).toHaveLength(1);
    expect(listShipments(db, "r-20001")).toHaveLength(1);
    expect(listShipments(db, "beto")).toHaveLength(1);
    expect(listShipments(db, "ana soto")).toHaveLength(1);
    expect(listShipments(db, "escondido")).toHaveLength(1);
    expect(listShipments(db, "oaxaca")).toHaveLength(1);
    expect(listShipments(db, "%")).toHaveLength(0);
    expect(listShipments(db, "_")).toHaveLength(0);
    expect(listShipments(db, "' OR 1=1 --")).toHaveLength(0);
  });

  it("G2b: busca por el código de una caja, como sale en su etiqueta", () => {
    const { db } = track(makeTestDb());
    createShipment(db, validInput({ agentId: "AG-06", cantidadCajas: 3 }));
    createShipment(db, validInput({ agentId: "AG-06" }));
    expect(listShipments(db, "BC-20001-2").map((s) => s.folio)).toEqual(["BC-20001"]);
    expect(listShipments(db, "bc-20001-3")).toHaveLength(1);
    expect(listShipments(db, "BC-20001-4")).toHaveLength(0);
    expect(listShipments(db, "BC-20002-1").map((s) => s.folio)).toEqual(["BC-20002"]);
  });

  it("G4: el listado devuelve lo más reciente primero y se limita a 100", () => {
    const { db } = track(makeTestDb());
    for (let i = 0; i < 105; i++) createShipment(db, validInput({ agentId: "AG-06" }));
    const list = listShipments(db);
    expect(list).toHaveLength(100);
    expect(list[0].folio).toBe("BC-20105");
  });

  it("un cuerpo completo del formulario pasa por la validación y se guarda de punta a punta", () => {
    const { db } = track(makeTestDb());
    const s = createShipment(db, validInput(validBody()));
    expect(s.folio).toBe("BC-20001");
  });
});
