import type Database from "better-sqlite3";
import type { Agent } from "@/types";
import { hashPin, verifyPin } from "../pin";
import { SUCURSAL_COLUMNS, sucursalToAgent } from "./sucursales";

// Para que tardar lo mismo aunque la sucursal no exista o no tenga agentes.
let dummyHash: string | undefined;

export interface AuthResult {
  /** La sucursal, sin PIN. */
  agent: Agent;
  /** El login (fila de agentes) que coincidió. */
  agenteId: string;
}

/**
 * Valida el PIN de una sucursal (hoy hay un login por sucursal).
 * Devuelve la sucursal y el login que coincidió, o null si algo no coincide.
 */
export function authenticateAgent(
  db: Database.Database,
  sucursalId: string,
  pin: string
): AuthResult | null {
  const logins = db
    .prepare(
      `SELECT a.id, a.pin_hash FROM agentes a
         JOIN sucursales s ON s.id = a.sucursal_id
        WHERE a.sucursal_id = ? AND a.activo = 1 AND s.activa = 1
        ORDER BY a.created_at, a.id`
    )
    .all(sucursalId) as Array<{ id: string; pin_hash: string }>;

  const candidate = pin.trim();
  if (logins.length === 0) {
    dummyHash ??= hashPin("dummy-pin");
    verifyPin(candidate, dummyHash);
    return null;
  }

  let matched: string | null = null;
  for (const l of logins) {
    if (verifyPin(candidate, l.pin_hash) && matched === null) matched = l.id;
  }
  if (matched === null) return null;

  const row = db
    .prepare(`SELECT ${SUCURSAL_COLUMNS} FROM sucursales WHERE id = ?`)
    .get(sucursalId) as Parameters<typeof sucursalToAgent>[0];
  return { agent: sucursalToAgent(row), agenteId: matched };
}

/** Igual que authenticateAgent, pero solo devuelve la sucursal. */
export function verifyAgentCredentials(
  db: Database.Database,
  sucursalId: string,
  pin: string
): Agent | null {
  return authenticateAgent(db, sucursalId, pin)?.agent ?? null;
}
