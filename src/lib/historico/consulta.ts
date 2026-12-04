import type Database from "better-sqlite3";
import type { Shipment } from "@/types";
import { listShipments, type OpcionesLista } from "../db/envios";
import { escapeLike } from "../text";

interface HistoricoRow {
  id: number;
  hoja: string;
  fila: number;
  sucursal_id: string | null;
  sucursal_nombre: string | null;
  agente_original: string | null;
  numero_caja: string;
  fecha_dejo: string | null;
  fecha_entrega: string | null;
  entrega_texto: string | null;
  estatus: Shipment["status"];
  remitente_nombre: string | null;
  remitente_telefono: string | null;
  remitente_direccion: string | null;
  remitente_ciudad_estado: string | null;
  destinatario_nombre: string | null;
  destinatario_telefono: string | null;
  destinatario_direccion: string | null;
  destinatario_ciudad: string | null;
  destinatario_estado: string | null;
  destinatario_cp: string | null;
  contenido: string | null;
  cantidad_cajas: number | null;
  medidas: string | null;
  peso: string | null;
  aseguranza_cents: number | null;
  total_cents: number | null;
}

/**
 * Excel guarda los códigos postales como número y les quita el cero inicial (07460 → 7460).
 * Tanto en México como en Estados Unidos tienen 5 dígitos, así que solo para mostrarlos se
 * rellenan; lo guardado queda tal cual vino.
 */
const mostrarCp = (cp: string | null): string => (cp && /^\d{1,4}$/.test(cp) ? cp.padStart(5, "0") : cp ?? "");

const usd = (cents: number | null) => (cents ?? 0) / 100;

/** Un envío de la carga histórica, con la forma que ya usa el manifiesto. */
function rowToShipment(r: HistoricoRow): Shipment {
  return {
    id: `h-${r.id}`,
    folio: r.numero_caja,
    // Sin fecha: va al final del orden y se muestra como "Sin fecha" (nunca 1970).
    createdAt: r.fecha_dejo ? `${r.fecha_dejo}T00:00:00.000Z` : "0000-01-01T00:00:00.000Z",
    agentId: r.sucursal_id ?? "",
    agentName: r.sucursal_nombre ?? r.agente_original ?? "Sin sucursal",
    sender: {
      fullName: r.remitente_nombre ?? "",
      phone: r.remitente_telefono ?? "",
      address: r.remitente_direccion ?? "",
      city: r.remitente_ciudad_estado ?? "",
      state: "",
      zip: "",
    },
    recipient: {
      fullName: r.destinatario_nombre ?? "",
      phone: r.destinatario_telefono ?? "",
      address: r.destinatario_direccion ?? "",
      city: r.destinatario_ciudad ?? "",
      state: r.destinatario_estado ?? "",
      zip: mostrarCp(r.destinatario_cp),
    },
    packageDetails: {
      weightLbs: 0,
      boxSize: r.medidas ?? "",
      declaredContent: r.contenido ?? "",
      hasInsurance: usd(r.aseguranza_cents) > 0,
      declaredValueUSD: 0,
      shippingCostUSD: 0,
      insuranceCostUSD: usd(r.aseguranza_cents),
      boxNumber: r.numero_caja,
      date: r.fecha_dejo ?? "Sin fecha",
      totalUSD: usd(r.total_cents),
    },
    status: r.estatus,
    boxCount: r.cantidad_cajas ?? undefined,
    historico: {
      hoja: r.hoja,
      fila: r.fila,
      agenteOriginal: r.agente_original,
      entrega: r.fecha_entrega ?? r.entrega_texto,
      peso: r.peso,
    },
  };
}

export function listHistorico(
  db: Database.Database,
  query?: string,
  sucursalId?: string,
  { rango = {}, limite = 100 }: OpcionesLista = {}
): Shipment[] {
  let sql = `SELECT h.*, s.nombre AS sucursal_nombre
               FROM envios_historicos h LEFT JOIN sucursales s ON s.id = h.sucursal_id
              WHERE 1 = 1`;
  const params: string[] = [];

  if (sucursalId && sucursalId !== "todos") {
    sql += " AND h.sucursal_id = ?";
    params.push(sucursalId);
  }

  const q = query?.trim();
  if (q) {
    const like = `%${escapeLike(q)}%`;
    sql += ` AND (
      h.numero_caja LIKE ? ESCAPE '\\' OR
      h.remitente_nombre LIKE ? ESCAPE '\\' OR
      h.destinatario_nombre LIKE ? ESCAPE '\\' OR
      h.destinatario_ciudad LIKE ? ESCAPE '\\' OR
      h.destinatario_estado LIKE ? ESCAPE '\\'
    )`;
    params.push(like, like, like, like, like);
  }

  // fecha_dejo ("Cliente dejó caja") ya es "AAAA-MM-DD". Con rango, los que no la traen no entran.
  if (rango.desde) {
    sql += " AND h.fecha_dejo >= ?";
    params.push(rango.desde);
  }
  if (rango.hasta) {
    sql += " AND h.fecha_dejo <= ?";
    params.push(rango.hasta);
  }

  sql += " ORDER BY h.fecha_dejo DESC, h.id DESC";
  if (limite !== null) sql += ` LIMIT ${Math.max(1, Math.floor(limite))}`;
  return (db.prepare(sql).all(...params) as HistoricoRow[]).map(rowToShipment);
}

/** Manifiesto: envíos del sistema y de la carga histórica juntos, del más reciente al más antiguo. */
export function listManifiesto(
  db: Database.Database,
  query?: string,
  sucursalId?: string,
  opciones: OpcionesLista = {}
): Shipment[] {
  const limite = opciones.limite === undefined ? 100 : opciones.limite;
  const todos = [...listShipments(db, query, sucursalId, opciones), ...listHistorico(db, query, sucursalId, opciones)]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return limite === null ? todos : todos.slice(0, limite);
}
