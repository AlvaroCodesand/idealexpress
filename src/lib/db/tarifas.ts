import type Database from "better-sqlite3";

export interface TarifaCaja {
  medidas: string;
  precioUSD: number;
}

/** Precio de envío por tamaño de caja. Sirve para sugerir el precio; el total sigue a mano. */
export function listTarifasCaja(db: Database.Database): TarifaCaja[] {
  const rows = db
    .prepare("SELECT medidas, precio_cents FROM tarifas_caja WHERE activa = 1 ORDER BY precio_cents")
    .all() as Array<{ medidas: string; precio_cents: number }>;
  return rows.map((r) => ({ medidas: r.medidas, precioUSD: r.precio_cents / 100 }));
}
