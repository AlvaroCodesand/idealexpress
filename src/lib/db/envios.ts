import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type { Shipment, ShipmentBox } from "@/types";
import { formatCaja, formatFolio, parseCodigo } from "../folio";
import { toCents } from "../money";
import { escapeLike } from "../text";
import type { ShipmentInput } from "../validation";
import { upsertRemitente } from "./remitentes";

export class ShipmentError extends Error {
  constructor(
    readonly code: "SUCURSAL_INVALIDA",
    message: string
  ) {
    super(message);
    this.name = "ShipmentError";
  }
}

function todayInChicago(): string {
  return new Date().toLocaleDateString("es-MX", {
    timeZone: "America/Chicago",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/**
 * Registra un envío (el recibo) con sus cajas. Todo ocurre en UNA transacción:
 * toma el siguiente folio de la sucursal, guarda al remitente y su libreta de
 * destinatarios, el envío y una fila por caja. Si algo falla, nada se guarda
 * y el contador de folios no avanza.
 */
export function createShipment(db: Database.Database, input: ShipmentInput): Shipment {
  const run = db.transaction((): Shipment => {
    const sucursal = db
      .prepare("SELECT id, nombre, prefijo FROM sucursales WHERE id = ? AND activa = 1")
      .get(input.sucursalId) as { id: string; nombre: string; prefijo: string } | undefined;
    if (!sucursal) {
      throw new ShipmentError("SUCURSAL_INVALIDA", "La sucursal no existe o no está activa.");
    }

    // El agente viene de la sesión; sin él (importaciones, pruebas) se usa el login de la sucursal.
    const agente = input.agenteId
      ? { id: input.agenteId }
      : (db
          .prepare("SELECT id FROM agentes WHERE sucursal_id = ? AND activo = 1 ORDER BY created_at, id LIMIT 1")
          .get(sucursal.id) as { id: string } | undefined);

    const { ultimo_folio: folioNum } = db
      .prepare("UPDATE sucursales SET ultimo_folio = ultimo_folio + 1 WHERE id = ? RETURNING ultimo_folio")
      .get(sucursal.id) as { ultimo_folio: number };

    const remitenteId = upsertRemitente(db, input.sender, input.recipient);

    const createdAt = new Date().toISOString();
    const fecha = input.packageDetails.date || todayInChicago();
    const folio = formatFolio(sucursal.prefijo, folioNum);
    const boxes: ShipmentBox[] = Array.from({ length: input.boxCount }, (_, i) => ({
      id: randomUUID(),
      code: formatCaja(sucursal.prefijo, folioNum, i + 1, input.boxCount),
    }));

    const shipment: Shipment = {
      id: randomUUID(),
      folio,
      createdAt,
      agentId: sucursal.id,
      agentName: sucursal.nombre,
      sender: input.sender,
      recipient: input.recipient,
      packageDetails: { ...input.packageDetails, boxNumber: folio, date: fecha },
      status: "Recibido en Tienda",
      termsAccepted: true,
      termsAcceptedAt: createdAt,
      boxCount: input.boxCount,
      boxes,
    };

    const p = input.packageDetails;
    db.prepare(
      `INSERT INTO envios (
         id, sucursal_id, agente_id, folio_num, remitente_id, fecha,
         remitente_nombre, remitente_telefono,
         destinatario_nombre, destinatario_telefono, destinatario_ciudad, destinatario_estado,
         tipo_entrega, servicio, medidas, peso_lbs, contenido, cantidad_cajas,
         asegurado, valor_declarado_cents,
         envio_cents, caja_cents, aseguranza_cents, sobrepeso_cents, tv_cents,
         flete_cents, paleta_cents, descuento_cents, total_cents,
         terminos_aceptados, terminos_aceptados_en, estatus, documento_json, created_at
       ) VALUES (
         @id, @sucursal_id, @agente_id, @folio_num, @remitente_id, @fecha,
         @remitente_nombre, @remitente_telefono,
         @destinatario_nombre, @destinatario_telefono, @destinatario_ciudad, @destinatario_estado,
         @tipo_entrega, @servicio, @medidas, @peso_lbs, @contenido, @cantidad_cajas,
         @asegurado, @valor_declarado_cents,
         @envio_cents, @caja_cents, @aseguranza_cents, @sobrepeso_cents, @tv_cents,
         @flete_cents, @paleta_cents, @descuento_cents, @total_cents,
         1, @terminos_aceptados_en, @estatus, @documento_json, @created_at
       )`
    ).run({
      id: shipment.id,
      sucursal_id: sucursal.id,
      agente_id: agente?.id ?? null,
      folio_num: folioNum,
      remitente_id: remitenteId,
      fecha,
      remitente_nombre: input.sender.fullName,
      remitente_telefono: input.sender.phone,
      destinatario_nombre: input.recipient.fullName,
      destinatario_telefono: input.recipient.phone,
      destinatario_ciudad: input.recipient.city,
      destinatario_estado: input.recipient.state,
      tipo_entrega: input.recipient.deliveryType ?? "Domicilio",
      servicio: p.serviceType ?? "Regular",
      medidas: p.boxSize,
      peso_lbs: p.weightLbs > 0 ? p.weightLbs : null,
      contenido: p.declaredContent,
      cantidad_cajas: input.boxCount,
      asegurado: p.hasInsurance ? 1 : 0,
      valor_declarado_cents: toCents(p.declaredValueUSD),
      envio_cents: toCents(p.shippingCostUSD),
      caja_cents: toCents(p.boxPriceUSD),
      aseguranza_cents: toCents(p.insuranceCostUSD),
      sobrepeso_cents: toCents(p.sobrepesoUSD),
      tv_cents: toCents(p.tvPriceUSD),
      flete_cents: toCents(p.fleteUSD),
      paleta_cents: toCents(p.paletaUSD),
      descuento_cents: toCents(p.discountUSD),
      total_cents: toCents(p.totalUSD), // el total se guarda tal cual se capturó
      terminos_aceptados_en: createdAt,
      estatus: shipment.status,
      documento_json: JSON.stringify(shipment),
      created_at: createdAt,
    });

    const insertCaja = db.prepare("INSERT INTO cajas (id, envio_id, secuencia) VALUES (?, ?, ?)");
    boxes.forEach((b, i) => insertCaja.run(b.id, shipment.id, i + 1));

    return shipment;
  });

  return run.immediate();
}

interface EnvioRow {
  documento_json: string;
  estatus: Shipment["status"];
  created_at: string;
}

/** Reconstruye el envío desde la copia guardada; el estatus siempre sale de la columna. */
function rowToShipment(r: EnvioRow): Shipment {
  const doc = JSON.parse(r.documento_json) as Shipment;
  return { ...doc, status: r.estatus, createdAt: r.created_at };
}

/** Busca por id interno o por código (BC-1612, y también BC-1612-2). */
export function getShipment(db: Database.Database, ref: string): Shipment | null {
  const value = ref.trim();
  if (!value) return null;

  let row = db
    .prepare("SELECT documento_json, estatus, created_at FROM envios WHERE id = ?")
    .get(value) as EnvioRow | undefined;

  if (!row) {
    const codigo = parseCodigo(value);
    if (codigo) {
      row = db
        .prepare(
          `SELECT e.documento_json, e.estatus, e.created_at
             FROM envios e JOIN sucursales s ON s.id = e.sucursal_id
            WHERE s.prefijo = ? AND e.folio_num = ?`
        )
        .get(codigo.prefijo, codigo.folio) as EnvioRow | undefined;
    }
  }
  return row ? rowToShipment(row) : null;
}

export function listShipments(
  db: Database.Database,
  query?: string,
  sucursalId?: string
): Shipment[] {
  let sql = `SELECT e.documento_json, e.estatus, e.created_at
               FROM envios e JOIN sucursales s ON s.id = e.sucursal_id WHERE 1 = 1`;
  const params: string[] = [];

  if (sucursalId && sucursalId !== "todos") {
    sql += " AND e.sucursal_id = ?";
    params.push(sucursalId);
  }

  const q = query?.trim();
  if (q) {
    const like = `%${escapeLike(q)}%`;
    sql += ` AND (
      (s.prefijo || '-' || e.folio_num) LIKE ? ESCAPE '\\' OR
      e.remitente_nombre LIKE ? ESCAPE '\\' OR
      e.destinatario_nombre LIKE ? ESCAPE '\\' OR
      e.destinatario_ciudad LIKE ? ESCAPE '\\' OR
      e.destinatario_estado LIKE ? ESCAPE '\\'
    )`;
    params.push(like, like, like, like, like);
  }

  sql += " ORDER BY e.created_at DESC, e.rowid DESC LIMIT 100";
  return (db.prepare(sql).all(...params) as EnvioRow[]).map(rowToShipment);
}
