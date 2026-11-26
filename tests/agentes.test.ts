import { afterEach, describe, expect, it } from "vitest";
import { verifyAgentCredentials } from "@/lib/db/agentes";
import { getSucursal, listSucursales } from "@/lib/db/sucursales";
import { generatePin, hashPin, verifyPin } from "@/lib/pin";
import { AGENTE_PRUEBA } from "@/lib/db/seed-catalogo";
import { makeTestDb, type TestDb } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

describe("PINs", () => {
  it("el hash verifica el PIN correcto y rechaza los demás", () => {
    const h = hashPin("ABCD2345");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(verifyPin("ABCD2345", h)).toBe(true);
    expect(verifyPin("abcd2345", h)).toBe(false);
    expect(verifyPin("", h)).toBe(false);
  });

  it("dos hashes del mismo PIN son distintos (sal aleatoria)", () => {
    expect(hashPin("ideal2026")).not.toBe(hashPin("ideal2026"));
  });

  it("rechaza hashes mal formados sin lanzar", () => {
    for (const bad of ["", "x", "scrypt$", "scrypt$ab$cd", "bcrypt$a$b", "scrypt$zz$zz"]) {
      expect(verifyPin("lo que sea", bad)).toBe(false);
    }
  });

  it("generatePin da 8 caracteres legibles (sin 0, O, 1, I, L)", () => {
    for (let i = 0; i < 200; i++) {
      const pin = generatePin();
      expect(pin).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
    }
    expect(new Set(Array.from({ length: 50 }, () => generatePin())).size).toBe(50);
  });
});

describe("E. login por sucursal", () => {
  it("E1: el PIN correcto devuelve la sucursal, sin PIN", () => {
    const { db } = track(makeTestDb());
    const agent = verifyAgentCredentials(db, AGENTE_PRUEBA.sucursalId, AGENTE_PRUEBA.pin);
    expect(agent).not.toBeNull();
    expect(agent?.id).toBe("AG-01");
    expect(agent?.storeName).toMatch(/Correcaminos/);
    expect(agent?.pin).toBe("");
  });

  it("E2: PIN incorrecto, vacío o de otra sucursal devuelve null", () => {
    const { db } = track(makeTestDb());
    expect(verifyAgentCredentials(db, "AG-01", "incorrecto")).toBeNull();
    expect(verifyAgentCredentials(db, "AG-01", "")).toBeNull();
    expect(verifyAgentCredentials(db, "AG-02", AGENTE_PRUEBA.pin)).toBeNull();
    expect(verifyAgentCredentials(db, "AG-99", AGENTE_PRUEBA.pin)).toBeNull();
  });

  it("ignora espacios alrededor del PIN", () => {
    const { db } = track(makeTestDb());
    expect(verifyAgentCredentials(db, "AG-01", `  ${AGENTE_PRUEBA.pin} `)).not.toBeNull();
  });

  it("un agente desactivado o una sucursal inactiva no pueden entrar", () => {
    const { db } = track(makeTestDb());
    db.prepare("UPDATE agentes SET activo = 0").run();
    expect(verifyAgentCredentials(db, "AG-01", AGENTE_PRUEBA.pin)).toBeNull();
    db.prepare("UPDATE agentes SET activo = 1").run();
    db.prepare("UPDATE sucursales SET activa = 0 WHERE id = 'AG-01'").run();
    expect(verifyAgentCredentials(db, "AG-01", AGENTE_PRUEBA.pin)).toBeNull();
  });

  it("E3: ningún PIN queda en claro en la base", () => {
    const { db } = track(makeTestDb());
    const rows = db.prepare("SELECT * FROM agentes").all() as Array<Record<string, unknown>>;
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      for (const value of Object.values(row)) {
        expect(String(value)).not.toContain(AGENTE_PRUEBA.pin);
      }
      expect(String(row.pin_hash).startsWith("scrypt$")).toBe(true);
    }
    // Ninguna otra tabla guarda el PIN.
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>;
    for (const { name } of tables) {
      const dump = JSON.stringify(db.prepare(`SELECT * FROM "${name}"`).all());
      if (name !== "agentes") expect(dump).not.toContain(AGENTE_PRUEBA.pin);
    }
  });
});

describe("directorio de sucursales", () => {
  it("el directorio público muestra las 15 oficiales y nunca incluye PINs", () => {
    const { db } = track(makeTestDb());
    const list = listSucursales(db, true);
    expect(list).toHaveLength(15);
    expect(list.every((a) => a.pin === "")).toBe(true);
    expect(list.every((a) => a.address && a.lat !== 0)).toBe(true);
  });

  it("la lista completa para filtros del portal trae las 20", () => {
    const { db } = track(makeTestDb());
    expect(listSucursales(db, false)).toHaveLength(20);
  });

  it("una sucursal inactiva no sale en ninguna lista", () => {
    const { db } = track(makeTestDb());
    db.prepare("UPDATE sucursales SET activa = 0 WHERE id = 'AG-02'").run();
    expect(listSucursales(db, true)).toHaveLength(14);
    expect(listSucursales(db, false)).toHaveLength(19);
  });

  it("getSucursal devuelve la sucursal sin PIN, o null", () => {
    const { db } = track(makeTestDb());
    expect(getSucursal(db, "AG-06")?.storeName).toMatch(/BrewCity/);
    expect(getSucursal(db, "AG-06")?.pin).toBe("");
    expect(getSucursal(db, "AG-99")).toBeNull();
  });
});
