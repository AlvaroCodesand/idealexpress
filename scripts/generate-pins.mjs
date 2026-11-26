#!/usr/bin/env node
/**
 * Genera los logins reales de las sucursales para producción.
 * Guía completa: scripts/pins-produccion.md
 *
 *   node scripts/generate-pins.mjs                      simulacro (no cambia nada)
 *   node scripts/generate-pins.mjs --apply              crea el login de cada sucursal que no tenga
 *   node scripts/generate-pins.mjs --apply --rotate AG-02,AG-05   cambia el PIN de esas sucursales
 *   node scripts/generate-pins.mjs --apply --rotate all           cambia el PIN de todas
 *   node scripts/generate-pins.mjs --apply --out pins.txt         además guarda la tabla en un archivo (modo 600)
 *   --db <ruta>        archivo de la base (por defecto $DATA_DIR/ideal.db o ./data/ideal.db)
 *   --keep-test        no desactiva el agente de prueba
 *
 * Los PINs se muestran UNA sola vez; en la base solo queda su hash (scrypt).
 * El formato del hash es el mismo de src/lib/pin.ts (una prueba lo verifica).
 */
import Database from "better-sqlite3";
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const TEST_AGENT_NAME = "Agente de prueba";
const PIN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function hashPin(pin) {
  const salt = randomBytes(16);
  const hash = scryptSync(pin.normalize("NFKC"), salt, 32);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function generatePin(length = 8) {
  let pin = "";
  for (let i = 0; i < length; i++) pin += PIN_ALPHABET[randomInt(PIN_ALPHABET.length)];
  return pin;
}

function parseArgs(argv) {
  const opts = { apply: false, keepTest: false, rotate: null, out: null, db: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") opts.apply = true;
    else if (a === "--keep-test") opts.keepTest = true;
    else if (a === "--rotate") opts.rotate = (argv[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--out") opts.out = argv[++i];
    else if (a === "--db") opts.db = argv[++i];
    else throw new Error(`Opción desconocida: ${a}`);
  }
  return opts;
}

/** Devuelve las filas { sucursal, prefijo, pin } generadas (o que se generarían). */
export function run(opts, log = console.log) {
  const dbFile = opts.db || path.join(process.env.DATA_DIR || path.join(process.cwd(), "data"), "ideal.db");
  if (!fs.existsSync(dbFile)) {
    throw new Error(`No existe la base: ${dbFile}. Arranca la aplicación una vez para crearla.`);
  }
  const db = new Database(dbFile);
  db.pragma("busy_timeout = 5000");
  db.pragma("foreign_keys = ON");

  try {
    if (db.pragma("user_version", { simple: true }) < 1) {
      throw new Error("La base no tiene el esquema v2. Arranca la aplicación una vez para migrarla.");
    }

    const sucursales = db
      .prepare("SELECT id, nombre, prefijo FROM sucursales WHERE activa = 1 ORDER BY id")
      .all();
    const realLogins = new Set(
      db
        .prepare("SELECT DISTINCT sucursal_id FROM agentes WHERE activo = 1 AND nombre <> ?")
        .all(TEST_AGENT_NAME)
        .map((r) => r.sucursal_id)
    );

    const rotateAll = opts.rotate?.includes("all");
    const rotateIds = new Set(opts.rotate ?? []);
    const unknown = [...rotateIds].filter((id) => id !== "all" && !sucursales.some((s) => s.id === id));
    if (unknown.length) throw new Error(`Sucursales desconocidas o inactivas: ${unknown.join(", ")}`);

    const targets = sucursales.filter((s) =>
      opts.rotate ? rotateAll || rotateIds.has(s.id) : !realLogins.has(s.id)
    );

    const rows = targets.map((s) => ({ id: s.id, sucursal: s.nombre, prefijo: s.prefijo, pin: generatePin() }));

    if (!opts.apply) {
      log("SIMULACRO (no se cambió nada). Para aplicar, agrega --apply.\n");
      for (const r of rows) log(`  ${r.id}  ${r.prefijo.padEnd(3)}  ${r.sucursal}`);
      log(`\n${rows.length} sucursal(es) recibirían un PIN nuevo.`);
      return rows.map((r) => ({ ...r, pin: "(simulacro)" }));
    }

    // Se valida ANTES de cambiar nada: no debe quedar un PIN nuevo sin poder guardarlo.
    if (opts.out && fs.existsSync(opts.out)) {
      throw new Error(`El archivo ${opts.out} ya existe. Elige otro nombre o bórralo; no se cambió ningún PIN.`);
    }

    if (rows.length === 0) {
      log("Nada que hacer: todas las sucursales ya tienen login. Usa --rotate para cambiar un PIN.");
      return rows;
    }

    db.transaction(() => {
      for (const r of rows) {
        const loginId = `LG-${r.id}`;
        const hash = hashPin(r.pin);
        const existing = db.prepare("SELECT id FROM agentes WHERE id = ?").get(loginId);
        if (existing) {
          db.prepare("UPDATE agentes SET pin_hash = ?, activo = 1 WHERE id = ?").run(hash, loginId);
        } else {
          db.prepare("INSERT INTO agentes (id, sucursal_id, nombre, pin_hash) VALUES (?, ?, ?, ?)").run(
            loginId, r.id, `Login ${r.sucursal}`, hash
          );
        }
      }
      if (!opts.keepTest) {
        db.prepare("UPDATE agentes SET activo = 0 WHERE nombre = ?").run(TEST_AGENT_NAME);
      }
    }).immediate();

    const header = "SUCURSAL                                   PREFIJO  ID       PIN";
    const lines = rows.map(
      (r) => `${r.sucursal.padEnd(42)} ${r.prefijo.padEnd(8)} ${r.id.padEnd(8)} ${r.pin}`
    );
    const table = [header, ...lines].join("\n");
    log(table);
    log(`\n${rows.length} PIN(s) generados. Guárdalos ahora: no se pueden volver a consultar.`);
    if (!opts.keepTest) log("El agente de prueba quedó desactivado.");

    if (opts.out) {
      fs.writeFileSync(opts.out, table + "\n", { mode: 0o600, flag: "wx" });
      log(`Tabla guardada en ${opts.out} (permisos 600). Bórrala cuando ya la hayas entregado.`);
    }
    return rows;
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run(parseArgs(process.argv.slice(2)));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
