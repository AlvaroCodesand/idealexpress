import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyAgentCredentials } from "@/lib/db/agentes";
import { openDatabase } from "@/lib/db/connection";
import { verifyPin } from "@/lib/pin";
import { AGENTE_PRUEBA } from "@/lib/db/seed-catalogo";
import { makeTestDb, type TestDb } from "./helpers/fixtures";
import { run } from "../scripts/generate-pins.mjs";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

const quiet = () => {};
type Row = { id: string; sucursal: string; prefijo: string; pin: string };

describe("scripts/generate-pins.mjs", () => {
  it("el simulacro no cambia nada en la base", () => {
    const t = track(makeTestDb());
    t.db.close();
    const before = fs.readFileSync(t.file);
    const rows = run({ db: t.file, apply: false }, quiet) as Row[];
    expect(rows.length).toBe(20); // ninguna sucursal tiene login real todavía
    expect(fs.readFileSync(t.file).equals(before)).toBe(true);
  });

  it("--apply crea un login por sucursal con un PIN que sí funciona y desactiva el de prueba", () => {
    const t = track(makeTestDb());
    t.db.close();
    const rows = run({ db: t.file, apply: true }, quiet) as Row[];
    expect(rows).toHaveLength(20);

    const db = openDatabase(t.file);
    cleanups.push(() => db.close());

    for (const r of rows) {
      expect(r.pin).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
      // El hash del script lo valida el código de la aplicación (mismo formato).
      expect(verifyAgentCredentials(db, r.id, r.pin)?.id).toBe(r.id);
      expect(verifyAgentCredentials(db, r.id, "PINMALO1")).toBeNull();
    }
    expect(new Set(rows.map((r) => r.pin)).size).toBe(20);

    // El agente de prueba y su PIN ya no entran.
    expect(db.prepare("SELECT activo FROM agentes WHERE id = ?").get(AGENTE_PRUEBA.id)).toEqual({ activo: 0 });
    // Ningún PIN queda en claro.
    const dump = JSON.stringify(db.prepare("SELECT * FROM agentes").all());
    for (const r of rows) expect(dump).not.toContain(r.pin);
    const hashes = db.prepare("SELECT pin_hash FROM agentes WHERE activo = 1").all() as Array<{ pin_hash: string }>;
    expect(hashes).toHaveLength(20);
    expect(hashes.every((h) => verifyPin("x", h.pin_hash) === false)).toBe(true);
  });

  it("es idempotente: volver a correrlo no cambia los PINs existentes", () => {
    const t = track(makeTestDb());
    t.db.close();
    const first = run({ db: t.file, apply: true }, quiet) as Row[];
    const second = run({ db: t.file, apply: true }, quiet) as Row[];
    expect(first).toHaveLength(20);
    expect(second).toHaveLength(0);

    const db = openDatabase(t.file);
    cleanups.push(() => db.close());
    expect(verifyAgentCredentials(db, first[0].id, first[0].pin)).not.toBeNull();
  });

  it("--rotate cambia solo el PIN de las sucursales indicadas", () => {
    const t = track(makeTestDb());
    t.db.close();
    const first = run({ db: t.file, apply: true }, quiet) as Row[];
    const rotated = run({ db: t.file, apply: true, rotate: ["AG-02"] }, quiet) as Row[];
    expect(rotated.map((r) => r.id)).toEqual(["AG-02"]);

    const db = openDatabase(t.file);
    cleanups.push(() => db.close());
    const old = first.find((r) => r.id === "AG-02")!;
    const untouched = first.find((r) => r.id === "AG-05")!;
    expect(verifyAgentCredentials(db, "AG-02", old.pin)).toBeNull();
    expect(verifyAgentCredentials(db, "AG-02", rotated[0].pin)).not.toBeNull();
    expect(verifyAgentCredentials(db, "AG-05", untouched.pin)).not.toBeNull();
  });

  it("rechaza sucursales desconocidas y bases que no existen", () => {
    const t = track(makeTestDb());
    t.db.close();
    expect(() => run({ db: t.file, apply: true, rotate: ["AG-99"] }, quiet)).toThrow(/desconocidas/);
    expect(() => run({ db: path.join(t.dir, "no-existe.db"), apply: true }, quiet)).toThrow(/No existe la base/);
  });

  it("--out guarda la tabla con permisos 600 y no sobrescribe un archivo existente", () => {
    const t = track(makeTestDb());
    t.db.close();
    const out = path.join(t.dir, "pins.txt");
    run({ db: t.file, apply: true, out }, quiet);
    expect(fs.statSync(out).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(out, "utf8")).toContain("PREFIJO");
    // Si el archivo ya existe, falla ANTES de cambiar ningún PIN.
    const before = fs.readFileSync(t.file);
    expect(() => run({ db: t.file, apply: true, rotate: ["AG-02"], out }, quiet)).toThrow(/ya existe/);
    expect(fs.readFileSync(t.file).equals(before)).toBe(true);
  });
});
