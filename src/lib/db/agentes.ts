import type Database from "better-sqlite3";
import type { Agent } from "@/types";
import { hashPin, verifyPin } from "../pin";
import { SUCURSAL_COLUMNS, sucursalToAgent } from "./sucursales";

// Para que tardar lo mismo aunque la sucursal no exista o no tenga agentes.
let dummyHash: string | undefined;

/**
 * Valida el PIN de una sucursal (hoy hay un login por sucursal).
 * Devuelve la sucursal como Agent, sin PIN, o null si algo no coincide.
 */
export function verifyAgentCredentials(
  db: Database.Database,
  sucursalId: string,
  pin: string
): Agent | null {
  const logins = db
    .prepare(
      `SELECT a.pin_hash FROM agentes a
         JOIN sucursales s ON s.id = a.sucursal_id
        WHERE a.sucursal_id = ? AND a.activo = 1 AND s.activa = 1`
    )
    .all(sucursalId) as Array<{ pin_hash: string }>;

  const candidate = pin.trim();
  if (logins.length === 0) {
    dummyHash ??= hashPin("dummy-pin");
    verifyPin(candidate, dummyHash);
    return null;
  }

  let ok = false;
  for (const l of logins) if (verifyPin(candidate, l.pin_hash)) ok = true;
  if (!ok) return null;

  const row = db
    .prepare(`SELECT ${SUCURSAL_COLUMNS} FROM sucursales WHERE id = ?`)
    .get(sucursalId) as Parameters<typeof sucursalToAgent>[0];
  return sucursalToAgent(row);
}
