import { afterEach, describe, expect, it } from "vitest";
import { MAX_DESTINATARIOS_LIBRETA } from "@/constants/config";
import { createShipment } from "@/lib/db/envios";
import { searchClients } from "@/lib/db/remitentes";
import { makeTestDb, validBody, validInput, withBlock, type TestDb } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

const count = (t: TestDb) =>
  (t.db.prepare("SELECT COUNT(*) AS c FROM remitentes").get() as { c: number }).c;

function save(t: TestDb, sender: Record<string, unknown>, recipient: Record<string, unknown> = {}) {
  const base = validBody();
  return createShipment(
    t.db,
    validInput({
      sender: { ...(base.sender as object), ...sender },
      recipient: { ...(base.recipient as object), ...recipient },
    })
  );
}

describe("D. remitentes y libreta de destinatarios", () => {
  it("D1: el mismo teléfono en distintos formatos es el mismo remitente", () => {
    const t = track(makeTestDb());
    for (const phone of ["(414) 766-3746", "414-766-3746", "4147663746", "+1 414 766 3746"]) {
      save(t, { phone });
    }
    expect(count(t)).toBe(1);
  });

  it("el correo se guarda, se sugiere en la búsqueda y no se borra si el siguiente envío no lo trae", () => {
    const t = track(makeTestDb());
    save(t, { email: "maria@correo.com" });
    save(t, { email: "" });
    expect(count(t)).toBe(1);
    expect(searchClients(t.db, "Maria")[0].email).toBe("maria@correo.com");
  });

  it("D6: el mismo nombre con o sin acentos y mayúsculas es la misma persona", () => {
    const t = track(makeTestDb());
    save(t, { fullName: "María Reyes" });
    save(t, { fullName: "MARIA REYES" });
    expect(count(t)).toBe(1);
  });

  it("nombres casi iguales con el mismo teléfono se unen (error de captura)", () => {
    const t = track(makeTestDb());
    save(t, { fullName: "María Reyes" });
    save(t, { fullName: "Maria Reyez" });
    expect(count(t)).toBe(1);
  });

  it("D2: dos personas distintas con el mismo teléfono quedan separadas y la búsqueda devuelve a las dos", () => {
    const t = track(makeTestDb());
    save(t, { fullName: "María Reyes" });
    save(t, { fullName: "Guillermo Puga" });
    expect(count(t)).toBe(2);
    const found = searchClients(t.db, "4147663746");
    expect(found.map((c) => c.fullName).sort()).toEqual(["Guillermo Puga", "María Reyes"]);
  });

  it("D3: un teléfono nuevo crea un remitente nuevo con sus datos", () => {
    const t = track(makeTestDb());
    save(t, { fullName: "Pedro Nuevo", phone: "262-232-0869", address: "Calle 1", city: "Racine" });
    expect(searchClients(t.db, "262-232-0869")).toMatchObject([
      { fullName: "Pedro Nuevo", street: "Calle 1", city: "Racine" },
    ]);
  });

  it("D7: un remitente sin teléfono se guarda y se reconoce por su nombre", () => {
    const t = track(makeTestDb());
    save(t, { fullName: "Sin Teléfono", phone: "" });
    save(t, { fullName: "sin telefono", phone: "" });
    expect(count(t)).toBe(1);
  });

  it("un remitente sin teléfono no se mezcla con uno que sí tiene", () => {
    const t = track(makeTestDb());
    save(t, { fullName: "María Reyes", phone: "" });
    save(t, { fullName: "María Reyes", phone: "414-766-3746" });
    expect(count(t)).toBe(2);
  });

  it("D4: un destinatario nuevo se agrega a la libreta del remitente", () => {
    const t = track(makeTestDb());
    save(t, {}, { fullName: "José Daniel Reyes", phone: "417-186-3027" });
    save(t, {}, { fullName: "Lino Reyes", phone: "656-203-9151" });
    const [client] = searchClients(t.db, "4147663746");
    expect(client.recipients.map((r) => r.fullName)).toEqual(["Lino Reyes", "José Daniel Reyes"]);
  });

  it("D5: el mismo destinatario (mismo teléfono) se actualiza, no se duplica", () => {
    const t = track(makeTestDb());
    save(t, {}, { fullName: "José Daniel Reyes", phone: "417-186-3027", address: "Calle Vieja 1" });
    save(t, {}, { fullName: "José D. Reyes", phone: "(417) 186-3027", address: "Calle Nueva 2" });
    const [client] = searchClients(t.db, "4147663746");
    expect(client.recipients).toHaveLength(1);
    expect(client.recipients[0]).toMatchObject({ fullName: "José D. Reyes", street: "Calle Nueva 2" });
  });

  it("la libreta conserva el teléfono 2 y la colonia del destinatario", () => {
    const t = track(makeTestDb());
    save(t, {});
    const [client] = searchClients(t.db, "4147663746");
    expect(client.recipients[0]).toMatchObject({
      phone2: "417-102-1997",
      colonia: "Centro",
      deliveryType: "Domicilio",
    });
  });

  it("D8: la libreta guarda solo los más recientes, hasta el máximo configurado", () => {
    const t = track(makeTestDb());
    const total = MAX_DESTINATARIOS_LIBRETA + 3;
    for (let i = 1; i <= total; i++) {
      save(t, {}, { fullName: `Destinatario ${i}`, phone: `417-000-${String(1000 + i)}` });
    }
    const [client] = searchClients(t.db, "4147663746");
    expect(client.recipients).toHaveLength(MAX_DESTINATARIOS_LIBRETA);
    expect(client.recipients[0].fullName).toBe(`Destinatario ${total}`);
    // Los que salieron de la libreta siguen en sus recibos.
    expect(t.db.prepare("SELECT COUNT(*) AS c FROM envios").get()).toEqual({ c: total });
  });

  it("D9: dos capturas seguidas del mismo remitente no pierden destinatarios", () => {
    const t = track(makeTestDb());
    save(t, {}, { fullName: "Uno", phone: "417-000-0001" });
    save(t, {}, { fullName: "Dos", phone: "417-000-0002" });
    save(t, {}, { fullName: "Tres", phone: "417-000-0003" });
    const [client] = searchClients(t.db, "4147663746");
    expect(client.recipients.map((r) => r.fullName)).toEqual(["Tres", "Dos", "Uno"]);
  });

  it("al repetir un remitente se actualizan sus datos de contacto y se conservan los que no se mandaron", () => {
    const t = track(makeTestDb());
    save(t, { address: "Domicilio viejo", zip: "53204" });
    save(t, { address: "Domicilio nuevo", zip: "" });
    const [client] = searchClients(t.db, "4147663746");
    expect(client.street).toBe("Domicilio nuevo");
    expect(client.zip).toBe("53204");
  });
});

describe("búsqueda de remitentes", () => {
  function seed(t: TestDb) {
    save(t, { fullName: "María Reyes", phone: "414-766-3746" });
    save(t, { fullName: "Guillermo Puga", phone: "414-875-0390" });
    save(t, { fullName: "Daniel Martínez", phone: "262-232-0869" });
  }

  it("busca por teléfono parcial, con o sin formato", () => {
    const t = track(makeTestDb());
    seed(t);
    expect(searchClients(t.db, "766").map((c) => c.fullName)).toEqual(["María Reyes"]);
    expect(searchClients(t.db, "(414)").map((c) => c.fullName).sort()).toEqual(["Guillermo Puga", "María Reyes"]);
    expect(searchClients(t.db, "232-0869").map((c) => c.fullName)).toEqual(["Daniel Martínez"]);
  });

  it("busca por nombre sin importar acentos ni mayúsculas", () => {
    const t = track(makeTestDb());
    seed(t);
    expect(searchClients(t.db, "maria").map((c) => c.fullName)).toEqual(["María Reyes"]);
    expect(searchClients(t.db, "MARTINEZ").map((c) => c.fullName)).toEqual(["Daniel Martínez"]);
  });

  it("sin texto devuelve los más recientes; con texto sin coincidencias, nada", () => {
    const t = track(makeTestDb());
    seed(t);
    expect(searchClients(t.db, "")).toHaveLength(3);
    expect(searchClients(t.db, "zzzz")).toEqual([]);
  });

  it("los comodines y el SQL en la búsqueda no devuelven todo ni rompen", () => {
    const t = track(makeTestDb());
    seed(t);
    expect(searchClients(t.db, "%")).toEqual([]);
    expect(searchClients(t.db, "_")).toEqual([]);
    expect(searchClients(t.db, "' OR 1=1 --")).toEqual([]);
  });

  it("el id del cliente es un texto estable", () => {
    const t = track(makeTestDb());
    seed(t);
    const [c] = searchClients(t.db, "maria");
    expect(typeof c.id).toBe("string");
    expect(c.id).toMatch(/^\d+$/);
  });

  it("usa el cuerpo del formulario sin teléfono 2 ni colonia sin fallar", () => {
    const t = track(makeTestDb());
    createShipment(
      t.db,
      validInput({ ...withBlock("recipient", { phone2: "", colonia: "" }) })
    );
    const [client] = searchClients(t.db, "4147663746");
    expect(client.recipients[0].colonia).toBe("");
    expect(client.recipients[0].phone2).toBeUndefined();
  });
});
