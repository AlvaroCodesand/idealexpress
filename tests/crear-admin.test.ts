import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "@/lib/db/connection";
import { authenticateAdmin } from "@/lib/db/administradores";
import { makeTestDb, type TestDb } from "./helpers/fixtures";
import { run } from "../scripts/crear-admin.mjs";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
const quiet = () => {};

function base(): TestDb {
  const t = makeTestDb();
  cleanups.push(t.cleanup);
  t.db.close();
  return t;
}
const abrir = (file: string) => {
  const db = openDatabase(file);
  cleanups.push(() => db.close());
  return db;
};

describe("scripts/crear-admin.mjs", () => {
  it("el simulacro no crea nada; --apply crea uno con un PIN que sí funciona", () => {
    const t = base();
    expect(run({ db: t.file, nombre: "Lawrence", apply: false }, quiet).pin).toBe("(simulacro)");
    expect(abrir(t.file).prepare("SELECT count(*) AS n FROM administradores").get()).toEqual({ n: 0 });

    const r = run({ db: t.file, nombre: "Lawrence", apply: true }, quiet);
    expect(r.pin).toMatch(/^[2-9A-HJKMNP-Z]{10}$/);
    const db = abrir(t.file);
    expect(authenticateAdmin(db, r.pin)).toBe("ADM-01");
    expect(authenticateAdmin(db, "otro-pin")).toBeNull();
  });

  it("si ya existe no lo toca; con --rotate cambia el PIN y el anterior deja de servir", () => {
    const t = base();
    const primero = run({ db: t.file, nombre: "Lawrence", apply: true, pin: "primero-2026" }, quiet);
    expect(run({ db: t.file, nombre: "Otro", apply: true }, quiet).accion).toBe("nada");
    const segundo = run({ db: t.file, apply: true, rotate: true }, quiet);
    const db = abrir(t.file);
    expect(authenticateAdmin(db, primero.pin)).toBeNull();
    expect(authenticateAdmin(db, segundo.pin)).toBe("ADM-01");
  });

  it("rechaza un PIN corto y pide nombre para crear", () => {
    const t = base();
    expect(() => run({ db: t.file, nombre: "X", apply: true, pin: "corto" }, quiet)).toThrow(/8 caracteres/);
    expect(() => run({ db: t.file, apply: true }, quiet)).toThrow(/--nombre/);
  });
});
