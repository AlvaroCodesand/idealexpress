import type Database from "better-sqlite3";
import type { Client, Recipient, Shipment } from "@/types";
import { MAX_DESTINATARIOS_LIBRETA } from "@/constants/config";
import { phoneKey } from "../phone";
import { SAME_PERSON_THRESHOLD, escapeLike, nameSimilarity, normalizeName } from "../text";

interface RemitenteRow {
  id: number;
  nombre: string;
  nombre_norm: string;
  telefono: string;
  phone_key: string;
  correo: string;
  direccion: string;
  ciudad: string;
  estado: string;
  cp: string;
  destinatarios_json: string;
}

function parseLibreta(json: string): Recipient[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? (v as Recipient[]) : [];
  } catch {
    return [];
  }
}

function rowToClient(r: RemitenteRow): Client {
  return {
    id: String(r.id),
    fullName: r.nombre,
    phone: r.telefono,
    email: r.correo,
    street: r.direccion,
    city: r.ciudad,
    state: r.estado,
    zip: r.cp,
    recipients: parseLibreta(r.destinatarios_json),
  };
}

/**
 * Busca remitentes por teléfono o por nombre. Solo sugiere: nunca une personas.
 * Sin texto, devuelve los más recientes.
 */
export function searchClients(db: Database.Database, query: string): Client[] {
  const q = query.trim();
  let rows: RemitenteRow[];

  if (!q) {
    rows = db
      .prepare("SELECT * FROM remitentes ORDER BY updated_at DESC, id DESC LIMIT 6")
      .all() as RemitenteRow[];
  } else {
    const digits = q.replace(/\D/g, "");
    const norm = normalizeName(q);
    const conds: string[] = [];
    const params: string[] = [];
    if (norm) {
      conds.push("nombre_norm LIKE ? ESCAPE '\\'");
      params.push(`%${escapeLike(norm)}%`);
    }
    if (digits.length >= 3) {
      conds.push("phone_key LIKE ? ESCAPE '\\'");
      params.push(`%${digits}%`);
    }
    if (conds.length === 0) return [];
    rows = db
      .prepare(
        `SELECT * FROM remitentes WHERE ${conds.join(" OR ")}
          ORDER BY updated_at DESC, id DESC LIMIT 8`
      )
      .all(...params) as RemitenteRow[];
  }
  return rows.map(rowToClient);
}

function toLibretaEntry(recipient: Shipment["recipient"]): Recipient {
  const entry: Recipient = {
    fullName: recipient.fullName,
    phone: recipient.phone,
    phone2: recipient.phone2,
    deliveryType: recipient.deliveryType,
    street: recipient.address ?? "",
    colonia: recipient.colonia ?? "",
    city: recipient.city,
    state: recipient.state,
    zip: recipient.zip ?? "",
    references: recipient.references,
  };
  // Quita los campos vacíos para no borrar datos buenos al combinar.
  for (const k of Object.keys(entry) as Array<keyof Recipient>) {
    if (entry[k] === undefined) delete entry[k];
  }
  return entry;
}

/** Agrega o actualiza al destinatario en la libreta (se identifica por teléfono). */
export function mergeLibreta(list: Recipient[], entry: Recipient): Recipient[] {
  const key = phoneKey(entry.phone);
  const norm = normalizeName(entry.fullName);
  const next = [...list];
  const idx = next.findIndex((r) =>
    key ? phoneKey(r.phone) === key : normalizeName(r.fullName) === norm
  );
  if (idx >= 0) {
    const [old] = next.splice(idx, 1);
    next.unshift({ ...old, ...entry });
  } else {
    next.unshift(entry);
  }
  return next.slice(0, MAX_DESTINATARIOS_LIBRETA);
}

/**
 * Encuentra o crea al remitente y guarda al destinatario en su libreta.
 * Mismo teléfono y nombre casi igual = el mismo remitente. Mismo teléfono con
 * otro nombre (familia, teléfono compartido) = otro remitente. Devuelve su id.
 */
export function upsertRemitente(
  db: Database.Database,
  sender: Shipment["sender"],
  recipient: Shipment["recipient"],
  opts: { historico?: boolean; fecha?: string } = {}
): number {
  const key = phoneKey(sender.phone);
  const norm = normalizeName(sender.fullName);

  let existing: RemitenteRow | undefined;
  if (key) {
    const candidates = db
      .prepare("SELECT * FROM remitentes WHERE phone_key = ?")
      .all(key) as RemitenteRow[];
    existing = candidates.find(
      (c) => nameSimilarity(c.nombre, sender.fullName) >= SAME_PERSON_THRESHOLD
    );
  } else {
    existing = db
      .prepare("SELECT * FROM remitentes WHERE phone_key = '' AND nombre_norm = ?")
      .get(norm) as RemitenteRow | undefined;
  }

  const entry = toLibretaEntry(recipient);

  if (existing && opts.historico) {
    // Carga histórica: solo completa lo que falte. No pisa datos reales ni cambia "updated_at".
    const actual = parseLibreta(existing.destinatarios_json);
    const yaEsta = actual.some((r) =>
      entry.phone ? phoneKey(r.phone) === phoneKey(entry.phone) : normalizeName(r.fullName) === normalizeName(entry.fullName)
    );
    const libreta = !yaEsta && actual.length < MAX_DESTINATARIOS_LIBRETA ? [...actual, entry] : actual;
    db.prepare(
      `UPDATE remitentes SET telefono = ?, phone_key = ?, correo = ?, direccion = ?, ciudad = ?,
              estado = ?, cp = ?, destinatarios_json = ? WHERE id = ?`
    ).run(
      existing.telefono || sender.phone,
      existing.phone_key || key,
      existing.correo || sender.email || "",
      existing.direccion || sender.address,
      existing.ciudad || sender.city,
      existing.estado || sender.state,
      existing.cp || sender.zip,
      JSON.stringify(libreta),
      existing.id
    );
    return existing.id;
  }

  if (existing) {
    const libreta = mergeLibreta(parseLibreta(existing.destinatarios_json), entry);
    db.prepare(
      `UPDATE remitentes SET
         nombre = ?, nombre_norm = ?,
         telefono = ?, phone_key = ?, correo = ?,
         direccion = ?, ciudad = ?, estado = ?, cp = ?,
         destinatarios_json = ?,
         updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`
    ).run(
      sender.fullName,
      norm,
      sender.phone || existing.telefono,
      key || existing.phone_key,
      sender.email || existing.correo,
      sender.address || existing.direccion,
      sender.city || existing.ciudad,
      sender.state || existing.estado,
      sender.zip || existing.cp,
      JSON.stringify(libreta),
      existing.id
    );
    return existing.id;
  }

  const result = db
    .prepare(
      `INSERT INTO remitentes
         (nombre, nombre_norm, telefono, phone_key, correo, direccion, ciudad, estado, cp, destinatarios_json,
          created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
               COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))`
    )
    .run(
      sender.fullName,
      norm,
      sender.phone,
      key,
      sender.email ?? "",
      sender.address,
      sender.city,
      sender.state,
      sender.zip,
      JSON.stringify([entry]),
      opts.fecha ?? null,
      opts.fecha ?? null
    );
  return Number(result.lastInsertRowid);
}
