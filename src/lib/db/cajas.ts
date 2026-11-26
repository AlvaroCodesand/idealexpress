import type Database from "better-sqlite3";
import type { Shipment } from "@/types";
import { formatCaja } from "../folio";

export interface CajaEscaneo {
  cuando: string;
  agente: string;
  sucursal: string;
}

export interface CajaDetalle {
  id: string;
  codigo: string;
  secuencia: number;
  totalCajas: number;
  hermanas: Array<{ id: string; codigo: string; secuencia: number }>;
  shipment: Shipment;
  escaneos: CajaEscaneo[];
}

interface CajaRow {
  caja_id: string;
  secuencia: number;
  envio_id: string;
  cantidad_cajas: number;
  prefijo: string;
  folio_num: number;
  documento_json: string;
  estatus: Shipment["status"];
  created_at: string;
}

/**
 * Busca una caja por su identificador (el que lleva el QR). Si se pasa un agente,
 * registra el escaneo: queda guardado quién consultó la caja y cuándo.
 */
export function getCajaDetalle(
  db: Database.Database,
  cajaId: string,
  opts: { registrarPor?: string } = {}
): CajaDetalle | null {
  const row = db
    .prepare(
      `SELECT c.id AS caja_id, c.secuencia, e.id AS envio_id, e.cantidad_cajas,
              s.prefijo, e.folio_num, e.documento_json, e.estatus, e.created_at
         FROM cajas c
         JOIN envios e ON e.id = c.envio_id
         JOIN sucursales s ON s.id = e.sucursal_id
        WHERE c.id = ?`
    )
    .get(cajaId) as CajaRow | undefined;
  if (!row) return null;

  if (opts.registrarPor) {
    db.prepare("INSERT INTO caja_eventos (caja_id, agente_id, tipo) VALUES (?, ?, 'escaneo')").run(
      row.caja_id,
      opts.registrarPor
    );
  }

  const hermanas = (
    db
      .prepare("SELECT id, secuencia FROM cajas WHERE envio_id = ? ORDER BY secuencia")
      .all(row.envio_id) as Array<{ id: string; secuencia: number }>
  ).map((h) => ({
    id: h.id,
    secuencia: h.secuencia,
    codigo: formatCaja(row.prefijo, row.folio_num, h.secuencia, row.cantidad_cajas),
  }));

  const escaneos = (
    db
      .prepare(
        `SELECT ev.creado_en AS cuando, COALESCE(a.nombre, '(sin agente)') AS agente,
                COALESCE(s.nombre, '') AS sucursal
           FROM caja_eventos ev
           LEFT JOIN agentes a ON a.id = ev.agente_id
           LEFT JOIN sucursales s ON s.id = a.sucursal_id
          WHERE ev.caja_id = ? AND ev.tipo = 'escaneo'
          ORDER BY ev.id DESC LIMIT 20`
      )
      .all(row.caja_id) as CajaEscaneo[]
  );

  const shipment = JSON.parse(row.documento_json) as Shipment;
  return {
    id: row.caja_id,
    codigo: formatCaja(row.prefijo, row.folio_num, row.secuencia, row.cantidad_cajas),
    secuencia: row.secuencia,
    totalCajas: row.cantidad_cajas,
    hermanas,
    shipment: { ...shipment, status: row.estatus, createdAt: row.created_at },
    escaneos,
  };
}
