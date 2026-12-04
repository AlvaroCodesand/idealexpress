import { diaSiguiente, inicioDelDiaUtc, type RangoFechas } from "../fechas";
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

/** Lo que el agente capturó (sin lo que agrega el sistema: número de caja y fecha). */
function huella(
  sender: Shipment["sender"],
  recipient: Shipment["recipient"],
  packageDetails: Shipment["packageDetails"],
  boxCount: number | undefined
): string {
  const { boxNumber: _n, date: _d, ...paquete } = packageDetails; // eslint-disable-line @typescript-eslint/no-unused-vars
  return JSON.stringify([sender, recipient, paquete, boxCount]);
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

    // Reintento (se perdió la respuesta de red): mismo token y mismos datos = el envío ya guardado.
    // Mismo token con OTROS datos (pestaña duplicada: el navegador copia el token) es otro envío:
    // se guarda aparte, con su propio número y sin token.
    let folioToken = input.folioToken;
    if (folioToken) {
      const previo = db
        .prepare("SELECT documento_json, estatus, created_at FROM envios WHERE sucursal_id = ? AND folio_token = ?")
        .get(sucursal.id, folioToken) as EnvioRow | undefined;
      if (previo) {
        const guardado = rowToShipment(previo);
        if (huella(guardado.sender, guardado.recipient, guardado.packageDetails, guardado.boxCount) ===
            huella(input.sender, input.recipient, input.packageDetails, input.boxCount)) {
          return guardado;
        }
        folioToken = undefined;
      }
    }

    // El agente viene de la sesión; sin él (importaciones, pruebas) se usa el login de la sucursal.
    const agente = input.agenteId
      ? { id: input.agenteId }
      : (db
          .prepare("SELECT id FROM agentes WHERE sucursal_id = ? AND activo = 1 ORDER BY created_at, id LIMIT 1")
          .get(sucursal.id) as { id: string } | undefined);

    const folioNum = tomarFolio(db, sucursal.id, folioToken);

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
         terminos_aceptados, terminos_aceptados_en, estatus, documento_json, created_at, folio_token
       ) VALUES (
         @id, @sucursal_id, @agente_id, @folio_num, @remitente_id, @fecha,
         @remitente_nombre, @remitente_telefono,
         @destinatario_nombre, @destinatario_telefono, @destinatario_ciudad, @destinatario_estado,
         @tipo_entrega, @servicio, @medidas, @peso_lbs, @contenido, @cantidad_cajas,
         @asegurado, @valor_declarado_cents,
         @envio_cents, @caja_cents, @aseguranza_cents, @sobrepeso_cents, @tv_cents,
         @flete_cents, @paleta_cents, @descuento_cents, @total_cents,
         1, @terminos_aceptados_en, @estatus, @documento_json, @created_at, @folio_token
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
      folio_token: folioToken ?? null,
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

/** Reservas vivas por sucursal: más allá de esto se reasigna la más antigua. */
const MAX_RESERVAS_POR_SUCURSAL = 10;

/**
 * Aparta el siguiente número de caja de la sucursal para que el agente lo vea antes de guardar.
 * `token` identifica la pantalla abierta: si la recarga, recibe el mismo número y no gasta otro.
 * Un número apartado que nunca se usa simplemente se salta.
 */
export function reservarFolio(
  db: Database.Database,
  sucursalId: string,
  token: string
): { codigo: string; prefijo: string; folio: number } | null {
  return db
    .transaction(() => {
      const sucursal = db
        .prepare("SELECT prefijo FROM sucursales WHERE id = ? AND activa = 1")
        .get(sucursalId) as { prefijo: string } | undefined;
      if (!sucursal) return null;

      db.prepare("DELETE FROM folios_reservados WHERE creado_en < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')").run();
      const ya = db
        .prepare("SELECT folio_num FROM folios_reservados WHERE sucursal_id = ? AND token = ?")
        .get(sucursalId, token) as { folio_num: number } | undefined;
      let folio: number;
      if (ya) {
        folio = ya.folio_num;
      } else {
        const vivas = (
          db.prepare("SELECT COUNT(*) AS c FROM folios_reservados WHERE sucursal_id = ?").get(sucursalId) as { c: number }
        ).c;
        if (vivas >= MAX_RESERVAS_POR_SUCURSAL) {
          // Tope (evita quemar la numeración): se reasigna la reserva más antigua en vez de gastar otro número.
          const vieja = db
            .prepare("SELECT token, folio_num FROM folios_reservados WHERE sucursal_id = ? ORDER BY creado_en, rowid LIMIT 1")
            .get(sucursalId) as { token: string; folio_num: number };
          db.prepare(
            "UPDATE folios_reservados SET token = ?, creado_en = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE sucursal_id = ? AND token = ?"
          ).run(token, sucursalId, vieja.token);
          folio = vieja.folio_num;
        } else {
          folio = avanzarContador(db, sucursalId);
          db.prepare("INSERT INTO folios_reservados (token, sucursal_id, folio_num) VALUES (?, ?, ?)").run(
            token,
            sucursalId,
            folio
          );
        }
      }
      return { codigo: formatFolio(sucursal.prefijo, folio), prefijo: sucursal.prefijo, folio };
    })
    .immediate();
}

/** Letras y dígitos pegados, sin ceros a la izquierda del número: "BC-1157-1" → "BC11571". */
const pegado = (codigo: string) =>
  codigo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^([A-Z]*)0+(?=\d)/, "$1");

/**
 * Números que ocupa una caja del histórico, como los leería una persona:
 * "DB-002" y "BB-046(36)" ocupan DB-2 y BB-46 (prefijo + primer número, sin ceros), y
 * "BC11571" (caja 1 de BC-1157 escrita pegada) se reconoce comparando todo pegado.
 */
function clavesHistoricas(codigo: string): string[] {
  const m = /^[^A-Z0-9]*([A-Z]*)\D*?0*(\d+)/.exec(codigo.toUpperCase());
  return m ? [`${m[1]}${Number(m[2])}`, pegado(codigo)] : [pegado(codigo)];
}

/**
 * Primer número de la serie del sistema nuevo en todas las sucursales. El número más alto del
 * Excel histórico es 12793, así que la serie nueva (BC-20001, BC-20002, …) nunca se mezcla con
 * la vieja y se distingue a simple vista.
 */
export const INICIO_SERIE = 20001;

/**
 * Siguiente número libre de la sucursal. Los envíos nuevos tienen su propia serie, pero nunca
 * repiten un número de la carga histórica (si no, la misma caja se contaría dos veces): si el
 * número ya existe en el histórico (con o sin guion, con ceros a la izquierda o como caja 1 de un
 * envío escrita pegada; ver clavesHistoricas), se salta al siguiente. Con la serie desde
 * INICIO_SERIE esto no debería pasar nunca: es la red de seguridad.
 */
function avanzarContador(db: Database.Database, sucursalId: string): number {
  const { prefijo, ultimo_folio } = db
    .prepare("SELECT prefijo, ultimo_folio FROM sucursales WHERE id = ?")
    .get(sucursalId) as { prefijo: string; ultimo_folio: number };
  const historicos = new Set(
    (db.prepare("SELECT numero_caja FROM envios_historicos").all() as { numero_caja: string }[]).flatMap((r) =>
      clavesHistoricas(r.numero_caja)
    )
  );
  let n = Math.max(ultimo_folio, INICIO_SERIE - 1) + 1;
  while (historicos.has(`${prefijo}${n}`) || historicos.has(pegado(`${prefijo}-${n}-1`))) n++;
  db.prepare("UPDATE sucursales SET ultimo_folio = ? WHERE id = ?").run(n, sucursalId);
  return n;
}

/** Número del envío: el apartado por esa pantalla, o el siguiente si no hay reserva. */
function tomarFolio(db: Database.Database, sucursalId: string, token?: string): number {
  if (token) {
    const apartado = db
      .prepare("SELECT folio_num FROM folios_reservados WHERE sucursal_id = ? AND token = ?")
      .get(sucursalId, token) as { folio_num: number } | undefined;
    if (apartado) {
      db.prepare("DELETE FROM folios_reservados WHERE sucursal_id = ? AND token = ?").run(sucursalId, token);
      return apartado.folio_num;
    }
  }
  return avanzarContador(db, sucursalId);
}

export type OpcionesLista = {
  /** Días de Wisconsin "AAAA-MM-DD"; vacío = sin límite de ese lado. */
  rango?: RangoFechas;
  /** Máximo de resultados; null = todos (la descarga). Por omisión, 100. */
  limite?: number | null;
};

/** FROM y WHERE de los envíos del sistema con los filtros del manifiesto (lo comparten la lista y el conteo). */
export function filtroEnvios(
  query?: string,
  sucursalId?: string,
  rango: RangoFechas = {}
): { desde: string; params: string[] } {
  let sql = "FROM envios e JOIN sucursales s ON s.id = e.sucursal_id WHERE 1 = 1";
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
      e.destinatario_estado LIKE ? ESCAPE '\\' OR
      -- El código de cada caja, como sale en su etiqueta (BC-20001-2)
      EXISTS (SELECT 1 FROM cajas c WHERE c.envio_id = e.id
                AND (s.prefijo || '-' || e.folio_num || '-' || c.secuencia) LIKE ? ESCAPE '\\')
    )`;
    params.push(like, like, like, like, like, like);
  }

  // created_at está en UTC: el día se cuenta de medianoche a medianoche en Wisconsin.
  if (rango.desde) {
    sql += " AND e.created_at >= ?";
    params.push(inicioDelDiaUtc(rango.desde));
  }
  if (rango.hasta) {
    sql += " AND e.created_at < ?";
    params.push(inicioDelDiaUtc(diaSiguiente(rango.hasta)));
  }
  return { desde: sql, params };
}

export function listShipments(
  db: Database.Database,
  query?: string,
  sucursalId?: string,
  { rango = {}, limite = 100 }: OpcionesLista = {}
): Shipment[] {
  const f = filtroEnvios(query, sucursalId, rango);
  let sql = `SELECT e.documento_json, e.estatus, e.created_at ${f.desde} ORDER BY e.created_at DESC, e.rowid DESC`;
  if (limite !== null) sql += ` LIMIT ${Math.max(1, Math.floor(limite))}`;
  return (db.prepare(sql).all(...f.params) as EnvioRow[]).map(rowToShipment);
}
