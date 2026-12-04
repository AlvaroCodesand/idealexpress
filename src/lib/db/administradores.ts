import type Database from "better-sqlite3";
import { hashPin, verifyPin } from "../pin";

// Para tardar lo mismo aunque no haya administradores.
let dummyHash: string | undefined;

/**
 * Valida el PIN del administrador. Revisa todos los activos (normalmente uno) para no
 * revelar cuál coincidió por el tiempo de respuesta. Devuelve su id, o null.
 */
export function authenticateAdmin(db: Database.Database, pin: string): string | null {
  const admins = db
    .prepare("SELECT id, pin_hash FROM administradores WHERE activo = 1 ORDER BY created_at, id")
    .all() as Array<{ id: string; pin_hash: string }>;
  const candidate = pin.trim();
  if (admins.length === 0) {
    dummyHash ??= hashPin("dummy-pin");
    verifyPin(candidate, dummyHash);
    return null;
  }
  let matched: string | null = null;
  for (const a of admins) {
    if (verifyPin(candidate, a.pin_hash) && matched === null) matched = a.id;
  }
  return matched;
}
