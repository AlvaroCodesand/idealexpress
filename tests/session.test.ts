import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AttemptLimiter } from "@/lib/rate-limit";
import {
  SESSION_TTL_SECONDS,
  createAdminSessionToken,
  createSessionToken,
  loadSecret,
  readSessionToken,
} from "@/lib/session";
import { hashPin } from "@/lib/pin";
import { makeTempDir, makeTestDb, type TestDb } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()!();
});
function track(t: TestDb): TestDb {
  cleanups.push(t.cleanup);
  return t;
}

const SECRET = Buffer.from("s".repeat(40));
const AGENTE = "LG-PRUEBA-AG-01";

describe("sesión firmada", () => {
  it("una sesión recién creada se lee y trae la sucursal y el agente", () => {
    const { db } = track(makeTestDb());
    const token = createSessionToken(db, AGENTE, SECRET)!;
    expect(readSessionToken(db, token, SECRET)).toEqual({
      rol: "tienda",
      agenteId: AGENTE,
      sucursalId: "AG-01",
      sucursalNombre: "El Correcaminos Multiservicios",
    });
  });

  it("no se crea sesión para un agente inexistente o inactivo", () => {
    const { db } = track(makeTestDb());
    expect(createSessionToken(db, "no-existe", SECRET)).toBeNull();
    db.prepare("UPDATE agentes SET activo = 0").run();
    expect(createSessionToken(db, AGENTE, SECRET)).toBeNull();
  });

  it("E7: una cookie alterada, sin firma o inventada se rechaza", () => {
    const { db } = track(makeTestDb());
    const token = createSessionToken(db, AGENTE, SECRET)!;
    const [body, sig] = token.split(".");

    expect(readSessionToken(db, undefined, SECRET)).toBeNull();
    expect(readSessionToken(db, "", SECRET)).toBeNull();
    expect(readSessionToken(db, "basura", SECRET)).toBeNull();
    expect(readSessionToken(db, `${body}.`, SECRET)).toBeNull();
    expect(readSessionToken(db, `${body}.${sig}.extra`, SECRET)).toBeNull();
    // Firma cambiada
    expect(readSessionToken(db, `${body}.${sig.slice(0, -2)}AA`, SECRET)).toBeNull();
    // Contenido cambiado (otra sucursal) con la firma original
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), s: "AG-02" })
    ).toString("base64url");
    expect(readSessionToken(db, `${forged}.${sig}`, SECRET)).toBeNull();
    // Firmada con otro secreto
    expect(readSessionToken(db, token, Buffer.from("otro".repeat(10)))).toBeNull();
  });

  it("una sesión vencida se rechaza", () => {
    const { db } = track(makeTestDb());
    const now = Date.now();
    const token = createSessionToken(db, AGENTE, SECRET, now)!;
    expect(readSessionToken(db, token, SECRET, now + (SESSION_TTL_SECONDS - 60) * 1000)).not.toBeNull();
    expect(readSessionToken(db, token, SECRET, now + (SESSION_TTL_SECONDS + 1) * 1000)).toBeNull();
  });

  it("rotar el PIN cierra las sesiones abiertas", () => {
    const { db } = track(makeTestDb());
    const token = createSessionToken(db, AGENTE, SECRET)!;
    db.prepare("UPDATE agentes SET pin_hash = ? WHERE id = ?").run(hashPin("NUEVOPIN"), AGENTE);
    expect(readSessionToken(db, token, SECRET)).toBeNull();
  });

  it("desactivar al agente o a la sucursal cierra las sesiones abiertas", () => {
    const { db } = track(makeTestDb());
    const token = createSessionToken(db, AGENTE, SECRET)!;
    db.prepare("UPDATE agentes SET activo = 0 WHERE id = ?").run(AGENTE);
    expect(readSessionToken(db, token, SECRET)).toBeNull();
    db.prepare("UPDATE agentes SET activo = 1 WHERE id = ?").run(AGENTE);
    expect(readSessionToken(db, token, SECRET)).not.toBeNull();
    db.prepare("UPDATE sucursales SET activa = 0 WHERE id = 'AG-01'").run();
    expect(readSessionToken(db, token, SECRET)).toBeNull();
  });
});

describe("secreto de sesión", () => {
  it("se genera una vez, queda en un archivo con permisos 600 y se reutiliza", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const env = {} as NodeJS.ProcessEnv;
    const first = loadSecret(tmp.dir, env);
    const file = path.join(tmp.dir, "session.secret");
    expect(first).toHaveLength(32);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(loadSecret(tmp.dir, env).equals(first)).toBe(true); // sobrevive a un reinicio
  });

  it("SESSION_SECRET tiene prioridad y debe tener al menos 32 caracteres", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const long = "x".repeat(40);
    expect(loadSecret(tmp.dir, { SESSION_SECRET: long } as unknown as NodeJS.ProcessEnv).toString()).toBe(long);
    expect(() => loadSecret(tmp.dir, { SESSION_SECRET: "corto" } as unknown as NodeJS.ProcessEnv)).toThrow(/32/);
    expect(fs.existsSync(path.join(tmp.dir, "session.secret"))).toBe(false);
  });

  it("un archivo de secreto dañado no se acepta en silencio", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    fs.writeFileSync(path.join(tmp.dir, "session.secret"), "no es hex");
    expect(() => loadSecret(tmp.dir, {} as NodeJS.ProcessEnv)).toThrow(/secreto de sesión/);
  });
});

describe("E9. límite de intentos de login", () => {
  it("bloquea al llegar al máximo y se libera al pasar la ventana", () => {
    let t = 1_000_000;
    const limiter = new AttemptLimiter(5, 15 * 60 * 1000, () => t);
    for (let i = 0; i < 4; i++) {
      limiter.fail("k");
      expect(limiter.check("k").blocked).toBe(false);
    }
    limiter.fail("k");
    const lock = limiter.check("k");
    expect(lock.blocked).toBe(true);
    expect(lock.retryAfterSec).toBe(15 * 60);

    t += 14 * 60 * 1000;
    expect(limiter.check("k").blocked).toBe(true);
    t += 61 * 1000;
    expect(limiter.check("k").blocked).toBe(false);
  });

  it("las claves son independientes y un acierto reinicia la cuenta", () => {
    const limiter = new AttemptLimiter(3);
    limiter.fail("a");
    limiter.fail("a");
    limiter.reset("a");
    limiter.fail("a");
    limiter.fail("a");
    expect(limiter.check("a").blocked).toBe(false);
    limiter.fail("a");
    expect(limiter.check("a").blocked).toBe(true);
    expect(limiter.check("b").blocked).toBe(false);
  });
});

describe("sesión del administrador", () => {
  const nuevoAdmin = (db: TestDb["db"], pin = "admin-2026") =>
    db.prepare("INSERT INTO administradores (id, nombre, pin_hash) VALUES ('ADM-01', 'Lawrence', ?)").run(hashPin(pin));

  it("se lee con rol admin y sin sucursal", () => {
    const { db } = track(makeTestDb());
    nuevoAdmin(db);
    const token = createAdminSessionToken(db, "ADM-01", SECRET)!;
    expect(readSessionToken(db, token, SECRET)).toEqual({ rol: "admin", adminId: "ADM-01", nombre: "Lawrence" });
  });

  it("deja de servir si se desactiva o se le cambia el PIN", () => {
    const { db } = track(makeTestDb());
    nuevoAdmin(db);
    const token = createAdminSessionToken(db, "ADM-01", SECRET)!;
    db.prepare("UPDATE administradores SET pin_hash = ?").run(hashPin("otro-pin-99"));
    expect(readSessionToken(db, token, SECRET)).toBeNull();
    const token2 = createAdminSessionToken(db, "ADM-01", SECRET)!;
    db.prepare("UPDATE administradores SET activo = 0").run();
    expect(readSessionToken(db, token2, SECRET)).toBeNull();
    expect(createAdminSessionToken(db, "ADM-01", SECRET)).toBeNull();
  });

  it("una cookie de tienda no se vuelve de administrador ni al revés", () => {
    const { db } = track(makeTestDb());
    nuevoAdmin(db);
    // Un agente de tienda con el mismo id que el administrador no sirve como admin (ni existe como agente).
    expect(createSessionToken(db, "ADM-01", SECRET)).toBeNull();
    expect(createAdminSessionToken(db, AGENTE, SECRET)).toBeNull();
  });
});
