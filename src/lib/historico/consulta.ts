import type Database from "better-sqlite3";
import type { Shipment } from "@/types";
import { filtroEnvios, listShipments, type OpcionesLista } from "../db/envios";
import type { RangoFechas } from "../fechas";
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
      // Mismo formato que los envíos del sistema (dd/mm/aaaa); en la base se queda "AAAA-MM-DD".
      date: r.fecha_dejo ? r.fecha_dejo.split("-").reverse().join("/") : "Sin fecha",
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

/** FROM y WHERE de los envíos del Excel con los filtros del manifiesto (lo comparten la lista y el conteo). */
function filtroHistorico(
  query?: string,
  sucursalId?: string,
  rango: RangoFechas = {}
): { desde: string; params: string[] } {
  let sql = "FROM envios_historicos h LEFT JOIN sucursales s ON s.id = h.sucursal_id WHERE 1 = 1";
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
  return { desde: sql, params };
}

export function listHistorico(
  db: Database.Database,
  query?: string,
  sucursalId?: string,
  { rango = {}, limite = 100 }: OpcionesLista = {}
): Shipment[] {
  const f = filtroHistorico(query, sucursalId, rango);
  let sql = `SELECT h.*, s.nombre AS sucursal_nombre ${f.desde} ORDER BY h.fecha_dejo DESC, h.id DESC`;
  if (limite !== null) sql += ` LIMIT ${Math.max(1, Math.floor(limite))}`;
  return (db.prepare(sql).all(...f.params) as HistoricoRow[]).map(rowToShipment);
}

/**
 * Manifiesto: envíos del sistema y de la carga histórica juntos, del más reciente al más
 * antiguo. Con `saltar` se pide la siguiente página (la pantalla muestra de 25 en 25).
 */
export function listManifiesto(
  db: Database.Database,
  query?: string,
  sucursalId?: string,
  opciones: OpcionesLista & { saltar?: number } = {}
): Shipment[] {
  const limite = opciones.limite === undefined ? 100 : opciones.limite;
  const saltar = Math.max(0, Math.floor(opciones.saltar ?? 0));
  // Cada fuente trae lo suficiente para cubrir hasta el final de la página pedida.
  const porFuente = { ...opciones, limite: limite === null ? null : saltar + limite };
  const todos = [...listShipments(db, query, sucursalId, porFuente), ...listHistorico(db, query, sucursalId, porFuente)]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return limite === null ? todos.slice(saltar) : todos.slice(saltar, saltar + limite);
}

/** Cuántos envíos y cuántas cajas hay con esos filtros (para "N envíos · M cajas"). */
export function contarManifiesto(
  db: Database.Database,
  query?: string,
  sucursalId?: string,
  rango: RangoFechas = {}
): { envios: number; cajas: number } {
  const e = filtroEnvios(query, sucursalId, rango);
  const h = filtroHistorico(query, sucursalId, rango);
  const a = db
    .prepare(`SELECT count(*) AS n, coalesce(sum(e.cantidad_cajas), 0) AS c ${e.desde}`)
    .get(...e.params) as { n: number; c: number };
  // En el Excel la cantidad de cajas puede venir vacía: cuenta como 1.
  const b = db
    .prepare(`SELECT count(*) AS n, coalesce(sum(coalesce(h.cantidad_cajas, 1)), 0) AS c ${h.desde}`)
    .get(...h.params) as { n: number; c: number };
  return { envios: a.n + b.n, cajas: a.c + b.c };
}
