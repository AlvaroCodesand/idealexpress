import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";

/**
 * Sesión de agente: una cookie firmada (HMAC-SHA256) con el agente, su sucursal,
 * una huella de su PIN y la expiración. Cada lectura vuelve a comprobar en la base
 * que el agente y la sucursal sigan activos y que el PIN no haya cambiado, así que
 * desactivar a alguien o rotar su PIN cierra su sesión al instante.
 */
export const SESSION_COOKIE = "ie_session";
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

export interface SessionInfo {
  agenteId: string;
  sucursalId: string;
  sucursalNombre: string;
}

interface Payload {
  a: string; // agente
  s: string; // sucursal
  f: string; // huella del hash del PIN
  e: number; // expira (segundos desde 1970)
}

const b64 = (v: Buffer | string) => Buffer.from(v).toString("base64url");

/** Huella corta del hash del PIN: cambia cuando se rota el PIN. */
export function pinFingerprint(pinHash: string): string {
  return createHash("sha256").update(pinHash).digest("hex").slice(0, 16);
}

function sign(body: string, secret: Buffer): Buffer {
  return createHmac("sha256", secret).update(body).digest();
}

/** Crea la cookie de sesión de un agente activo. Devuelve null si no puede entrar. */
export function createSessionToken(
  db: Database.Database,
  agenteId: string,
  secret: Buffer,
  nowMs = Date.now()
): string | null {
  const row = db
    .prepare(
      `SELECT a.id, a.sucursal_id, a.pin_hash
         FROM agentes a JOIN sucursales s ON s.id = a.sucursal_id
        WHERE a.id = ? AND a.activo = 1 AND s.activa = 1`
    )
    .get(agenteId) as { id: string; sucursal_id: string; pin_hash: string } | undefined;
  if (!row) return null;

  const payload: Payload = {
    a: row.id,
    s: row.sucursal_id,
    f: pinFingerprint(row.pin_hash),
    e: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS,
  };
  const body = b64(JSON.stringify(payload));
  return `${body}.${b64(sign(body, secret))}`;
}

/** Lee la cookie. Devuelve null si falta, está alterada, venció o ya no es válida. */
export function readSessionToken(
  db: Database.Database,
  token: string | undefined,
  secret: Buffer,
  nowMs = Date.now()
): SessionInfo | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [body, sig] = parts;

  const expected = sign(body, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let payload: Payload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    typeof payload?.a !== "string" ||
    typeof payload.s !== "string" ||
    typeof payload.f !== "string" ||
    typeof payload.e !== "number"
  ) {
    return null;
  }
  if (payload.e * 1000 <= nowMs) return null;

  const row = db
    .prepare(
      `SELECT a.sucursal_id, a.pin_hash, s.nombre
         FROM agentes a JOIN sucursales s ON s.id = a.sucursal_id
        WHERE a.id = ? AND a.activo = 1 AND s.activa = 1`
    )
    .get(payload.a) as { sucursal_id: string; pin_hash: string; nombre: string } | undefined;
  if (!row || row.sucursal_id !== payload.s || pinFingerprint(row.pin_hash) !== payload.f) {
    return null;
  }
  return { agenteId: payload.a, sucursalId: row.sucursal_id, sucursalNombre: row.nombre };
}

/**
 * Secreto para firmar las cookies. Si existe SESSION_SECRET se usa ese; si no, se
 * genera una vez y se guarda junto a la base (session.secret, permisos 600), así
 * sobrevive a los reinicios del contenedor sin pasos extra de configuración.
 */
export function loadSecret(dir: string, env: NodeJS.ProcessEnv = process.env): Buffer {
  const fromEnv = env.SESSION_SECRET;
  if (fromEnv) {
    if (fromEnv.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres.");
    return Buffer.from(fromEnv);
  }

  const file = path.join(dir, "session.secret");
  const read = (): Buffer | null => {
    try {
      const hex = fs.readFileSync(file, "utf8").trim();
      return /^[0-9a-f]{64}$/.test(hex) ? Buffer.from(hex, "hex") : null;
    } catch {
      return null;
    }
  };

  const existing = read();
  if (existing) return existing;

  try {
    fs.writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
  }
  const created = read();
  if (!created) throw new Error(`No se pudo leer el secreto de sesión en ${file}`);
  return created;
}
