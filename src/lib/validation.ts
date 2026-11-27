import { isValidPhoneNumber } from "libphonenumber-js/min";
import * as postalCodes from "postal-codes-js";
import { z } from "zod";
import type { PackageDetails, Shipment } from "@/types";
import { fromCents, toCents } from "./money";

/** Datos del envío ya validados y normalizados (lo que manda el formulario). */
export interface ShipmentFields {
  sender: Shipment["sender"];
  recipient: Shipment["recipient"];
  packageDetails: PackageDetails;
  boxCount: number;
  termsAccepted: true;
}

/**
 * Lo que se guarda: los datos del formulario más quién los captura. La sucursal y
 * el agente salen de la sesión, nunca del cuerpo de la solicitud.
 */
export interface ShipmentInput extends ShipmentFields {
  sucursalId: string;
  agenteId?: string;
  /** Identifica la pantalla que apartó el número de caja; ver reservarFolio. */
  folioToken?: string;
}

export const folioTokenSchema = z.string().min(8).max(64);

export type ValidationResult =
  | { ok: true; value: ShipmentFields }
  | { ok: false; errors: string[] };

const MAX_SHORT = 200;
const MAX_LONG = 1000;
export const MAX_BOXES_PER_SHIPMENT = 50;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

function text(
  errors: string[],
  label: string,
  value: unknown,
  opts: { required?: boolean; max?: number } = {}
): string {
  const max = opts.max ?? MAX_SHORT;
  if (value === undefined || value === null) {
    if (opts.required) errors.push(`Falta ${label}.`);
    return "";
  }
  if (typeof value !== "string" && typeof value !== "number") {
    errors.push(`${label}: debe ser texto.`);
    return "";
  }
  const s = String(value).trim();
  if (opts.required && !s) errors.push(`Falta ${label}.`);
  if (s.length > max) {
    errors.push(`${label}: máximo ${max} caracteres.`);
    return "";
  }
  return s;
}

function money(errors: string[], label: string, value: unknown, required = false): number {
  if (value === undefined || value === null || value === "") {
    if (required) errors.push(`Falta ${label}.`);
    return 0;
  }
  try {
    return fromCents(toCents(value));
  } catch {
    errors.push(`${label}: monto inválido.`);
    return 0;
  }
}

/** Teléfono de EE.UU. o de México, o internacional con "+" (reglas de libphonenumber). */
function telefonoValido(raw: string): boolean {
  return isValidPhoneNumber(raw, "US") || isValidPhoneNumber(raw, "MX");
}

/** Código postal con el formato del país (postal-codes-js). */
function cpValido(pais: "US" | "MX", cp: string): boolean {
  return postalCodes.validate(pais, cp) === true;
}

/** Valida el cuerpo que manda el formulario de captura. Nunca lanza. */
export function validateShipmentInput(body: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObj(body)) return { ok: false, errors: ["Solicitud inválida."] };

  const s = isObj(body.sender) ? body.sender : {};
  const r = isObj(body.recipient) ? body.recipient : {};
  const p = isObj(body.packageDetails) ? body.packageDetails : {};
  if (!isObj(body.sender)) errors.push("Falta el remitente.");
  if (!isObj(body.recipient)) errors.push("Falta el destinatario.");
  if (!isObj(body.packageDetails)) errors.push("Faltan los datos del paquete.");

  const sender: Shipment["sender"] = {
    fullName: text(errors, "el nombre del remitente", s.fullName, { required: true }),
    phone: text(errors, "el teléfono del remitente", s.phone),
    email: text(errors, "el correo del remitente", s.email) || undefined,
    address: text(errors, "la dirección del remitente", s.address),
    city: text(errors, "la ciudad del remitente", s.city),
    state: text(errors, "el estado del remitente", s.state),
    zip: text(errors, "el C.P. del remitente", s.zip),
  };
  if (sender.email && !z.email().safeParse(sender.email).success) {
    errors.push("El correo del remitente no es válido.");
  }

  const deliveryType = r.deliveryType === "Oficina de Estafeta" ? "Oficina de Estafeta" : "Domicilio";
  const recipient: Shipment["recipient"] = {
    fullName: text(errors, "el nombre del destinatario", r.fullName, { required: true }),
    phone: text(errors, "el teléfono del destinatario", r.phone, { required: true }),
    phone2: text(errors, "el teléfono 2 del destinatario", r.phone2) || undefined,
    deliveryType,
    address: text(errors, "la dirección del destinatario", r.address, { required: true }),
    colonia: text(errors, "la colonia del destinatario", r.colonia) || undefined,
    city: text(errors, "la ciudad del destinatario", r.city, { required: true }),
    state: text(errors, "el estado del destinatario", r.state, { required: true }),
    zip: text(errors, "el C.P. del destinatario", r.zip),
    references: text(errors, "las referencias", r.references, { max: MAX_LONG }) || undefined,
  };
  // El remitente está en EE.UU. y el destinatario en México; un teléfono puede ser de
  // cualquiera de los dos países (o internacional con +código). Los opcionales solo se
  // validan si traen algo.
  if (sender.phone && !telefonoValido(sender.phone)) {
    errors.push("El teléfono del remitente no es válido: usa 10 dígitos de EE.UU. o México, o +código de país.");
  }
  if (sender.zip && !cpValido("US", sender.zip)) {
    errors.push("El C.P. del remitente no es válido: 5 dígitos de EE.UU. (o 5+4).");
  }
  if (recipient.phone && !telefonoValido(recipient.phone)) {
    errors.push("El teléfono del destinatario no es válido: usa 10 dígitos de México o EE.UU., o +código de país.");
  }
  if (recipient.phone2 && !telefonoValido(recipient.phone2)) {
    errors.push("El teléfono 2 del destinatario no es válido.");
  }
  if (recipient.zip && !cpValido("MX", recipient.zip)) {
    errors.push("El C.P. del destinatario no es válido: 5 dígitos de México.");
  }

  const boxSize = text(errors, "las medidas de la caja", p.boxSize, { required: true });
  if (boxSize && !/\d/.test(boxSize)) errors.push("Las medidas de la caja deben incluir números.");

  const declaredContent = text(errors, "el contenido del paquete", p.declaredContent, {
    required: true,
    max: MAX_LONG,
  });

  let weightLbs = 0;
  if (p.weightLbs !== undefined && p.weightLbs !== null && p.weightLbs !== "") {
    const w = Number(p.weightLbs);
    if (!Number.isFinite(w) || w < 0) errors.push("El peso es inválido.");
    else weightLbs = w;
  }

  const serviceType =
    p.serviceType === "Plus" || p.serviceType === "Express" ? p.serviceType : "Regular";

  const packageDetails: PackageDetails = {
    serviceType,
    weightLbs,
    boxSize,
    declaredContent,
    hasInsurance: p.hasInsurance === true,
    declaredValueUSD: money(errors, "el valor declarado", p.declaredValueUSD),
    shippingCostUSD: money(errors, "el costo de envío", p.shippingCostUSD),
    insuranceCostUSD: money(errors, "la aseguranza", p.insuranceCostUSD),
    boxPriceUSD: money(errors, "el precio de la caja", p.boxPriceUSD),
    tvSizeInches: text(errors, "el tamaño de la TV", p.tvSizeInches, { max: 20 }) || undefined,
    tvPriceUSD: money(errors, "el costo de la TV", p.tvPriceUSD),
    sobrepesoUSD: money(errors, "el sobrepeso", p.sobrepesoUSD),
    fleteUSD: money(errors, "el flete", p.fleteUSD),
    paletaUSD: money(errors, "la paleta", p.paletaUSD),
    discountUSD: money(errors, "el descuento", p.discountUSD),
    date: text(errors, "la fecha", p.date, { max: 20 }) || undefined,
    totalUSD: money(errors, "el total", p.totalUSD, true),
  };

  let boxCount = 1;
  if (body.cantidadCajas !== undefined && body.cantidadCajas !== null && body.cantidadCajas !== "") {
    const n = Number(body.cantidadCajas);
    if (!Number.isInteger(n) || n < 1 || n > MAX_BOXES_PER_SHIPMENT) {
      errors.push(`La cantidad de cajas debe ser un entero entre 1 y ${MAX_BOXES_PER_SHIPMENT}.`);
    } else boxCount = n;
  }

  if (body.termsAccepted !== true) {
    errors.push("Falta la aceptación de términos y condiciones.");
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { sender, recipient, packageDetails, boxCount, termsAccepted: true },
  };
}
