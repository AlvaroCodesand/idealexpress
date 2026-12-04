#!/usr/bin/env node
/**
 * Crea el acceso de administrador de Ideal Express, o le cambia el PIN.
 * El administrador entra en el portal eligiendo "Ideal Express (Administración)": consulta y
 * descarga los envíos de todas las tiendas y no captura.
 *
 *   node scripts/crear-admin.mjs --nombre "Lawrence"            simulacro (no cambia nada)
 *   node scripts/crear-admin.mjs --nombre "Lawrence" --apply    lo crea (si ya existe, no hace nada)
 *   node scripts/crear-admin.mjs --apply --rotate               le cambia el PIN
 *   --pin <valor>      usar ese PIN en vez de uno al azar (mínimo 8 caracteres; para pruebas locales)
 *   --db <ruta>        archivo de la base (por defecto $DATA_DIR/ideal.db o ./data/ideal.db)
 *
 * El PIN se muestra UNA sola vez; en la base solo queda su hash (scrypt, mismo formato que src/lib/pin.ts).
 */
import Database from "better-sqlite3";
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const ADMIN_ID = "ADM-01";
const PIN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function hashPin(pin) {
  const salt = randomBytes(16);
  const hash = scryptSync(pin.normalize("NFKC"), salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function generatePin(length = 10) {
  let pin = "";
  for (let i = 0; i < length; i++) pin += PIN_ALPHABET[randomInt(PIN_ALPHABET.length)];
  return pin;
}

function parseArgs(argv) {
  const opts = { apply: false, rotate: false, nombre: null, pin: null, db: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") opts.apply = true;
    else if (a === "--rotate") opts.rotate = true;
    else if (a === "--nombre") opts.nombre = argv[++i];
    else if (a === "--pin") opts.pin = argv[++i];
    else if (a === "--db") opts.db = argv[++i];
    else throw new Error(`Opción desconocida: ${a}`);
  }
  return opts;
}

/** Devuelve { id, nombre, pin, accion } con lo que se hizo (o se haría). */
export function run(opts, log = console.log) {
  const dbFile = opts.db || path.join(process.env.DATA_DIR || path.join(process.cwd(), "data"), "ideal.db");
  if (!fs.existsSync(dbFile)) {
    throw new Error(`No existe la base: ${dbFile}. Arranca la aplicación una vez para crearla.`);
  }
  if (opts.pin != null && opts.pin.trim().length < 8) throw new Error("El PIN debe tener al menos 8 caracteres.");

  const db = new Database(dbFile);
  db.pragma("busy_timeout = 5000");
  try {
    if (db.pragma("user_version", { simple: true }) < 8) {
      throw new Error("La base no tiene la tabla de administradores (v8). Arranca la aplicación una vez para migrarla.");
    }
    const existente = db.prepare("SELECT id, nombre FROM administradores WHERE id = ?").get(ADMIN_ID);
    if (existente && !opts.rotate) {
      log(`Ya existe el administrador (${existente.nombre}). Usa --rotate para cambiarle el PIN.`);
      return { id: ADMIN_ID, nombre: existente.nombre, pin: null, accion: "nada" };
    }
    if (!existente && !opts.nombre) throw new Error("Falta --nombre para crear el administrador.");

    const nombre = opts.nombre || existente.nombre;
    const accion = existente ? "cambiar PIN" : "crear";
    if (!opts.apply) {
      const que = existente ? `cambiar el PIN del administrador "${nombre}"` : `crear el administrador "${nombre}"`;
      log(`SIMULACRO (no se cambió nada). Se haría: ${que}. Para aplicar, agrega --apply.`);
      return { id: ADMIN_ID, nombre, pin: "(simulacro)", accion };
    }

    const pin = opts.pin?.trim() || generatePin();
    if (existente) {
      db.prepare("UPDATE administradores SET pin_hash = ?, activo = 1, nombre = ? WHERE id = ?").run(hashPin(pin), nombre, ADMIN_ID);
    } else {
      db.prepare("INSERT INTO administradores (id, nombre, pin_hash) VALUES (?, ?, ?)").run(ADMIN_ID, nombre, hashPin(pin));
    }
    log(`Administrador: ${nombre}\nEn el login: "Ideal Express (Administración)"\nPIN: ${pin}`);
    log("\nGuárdalo ahora: no se puede volver a consultar.");
    return { id: ADMIN_ID, nombre, pin, accion };
  } finally {
    db.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    run(parseArgs(process.argv.slice(2)));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
