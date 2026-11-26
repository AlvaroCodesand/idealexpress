import type Database from "better-sqlite3";
import type { Agent } from "@/types";

interface SucursalRow {
  id: string;
  nombre: string;
  contacto: string | null;
  direccion: string | null;
  ciudad: string | null;
  estado: string | null;
  cp: string | null;
  telefono: string | null;
  horario: string | null;
  lat: number | null;
  lng: number | null;
}

export const SUCURSAL_COLUMNS =
  "id, nombre, contacto, direccion, ciudad, estado, cp, telefono, horario, lat, lng";

/** La interfaz sigue usando el tipo Agent para una sucursal. El PIN nunca viaja. */
export function sucursalToAgent(r: SucursalRow): Agent {
  return {
    id: r.id,
    pin: "",
    storeName: r.nombre,
    contactName: r.contacto ?? "",
    address: r.direccion ?? "",
    city: r.ciudad ?? "",
    state: r.estado ?? "",
    zip: r.cp ?? "",
    phone: r.telefono ?? "",
    hours: r.horario ?? "",
    lat: r.lat ?? 0,
    lng: r.lng ?? 0,
  };
}

/**
 * onlyActive = true: el directorio público (activas y con domicilio).
 * onlyActive = false: todas las sucursales activas, para filtros del portal.
 */
export function listSucursales(db: Database.Database, onlyActive = true): Agent[] {
  const where = onlyActive ? "activa = 1 AND visible_directorio = 1" : "activa = 1";
  const rows = db
    .prepare(`SELECT ${SUCURSAL_COLUMNS} FROM sucursales WHERE ${where} ORDER BY (ciudad IS NULL), ciudad, nombre`)
    .all() as SucursalRow[];
  return rows.map(sucursalToAgent);
}

export function getSucursal(db: Database.Database, id: string): Agent | null {
  const r = db
    .prepare(`SELECT ${SUCURSAL_COLUMNS} FROM sucursales WHERE id = ?`)
    .get(id) as SucursalRow | undefined;
  return r ? sucursalToAgent(r) : null;
}
