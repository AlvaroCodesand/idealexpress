import type Database from "better-sqlite3";
import { hashPin } from "../pin";
import { AGENTE_PRUEBA, TARIFAS_CAJA_SEED, buildSucursalesSeed } from "./seed-catalogo";

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

const ESTATUS = [
  "Recibido en Tienda",
  "En Bodega Milwaukee",
  "En Tránsito a Laredo",
  "Cruce Aduanal",
  "En Reparto México",
  "Entregado",
];

function tableExists(db: Database.Database, name: string): boolean {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

/**
 * v1: esquema nuevo (sucursales → agentes → envíos → cajas, remitentes con su
 * libreta de destinatarios, catálogo de tarifas por tamaño de caja).
 * Si existe la base anterior (clientes/envios/agentes), esas tablas se
 * conservan renombradas como legacy_* y no se borra nada.
 */
function v1(db: Database.Database): void {
  if (tableExists(db, "envios") && !tableExists(db, "sucursales")) {
    for (const t of ["clientes", "envios", "agentes"]) {
      if (tableExists(db, t)) db.exec(`ALTER TABLE ${t} RENAME TO legacy_${t}`);
    }
  }

  db.exec(`
    CREATE TABLE sucursales (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      prefijo TEXT NOT NULL UNIQUE,
      tipo TEXT NOT NULL CHECK (tipo IN ('interno', 'externo')),
      contacto TEXT,
      direccion TEXT,
      ciudad TEXT,
      estado TEXT,
      cp TEXT,
      telefono TEXT,
      horario TEXT,
      lat REAL,
      lng REAL,
      activa INTEGER NOT NULL DEFAULT 1,
      visible_directorio INTEGER NOT NULL DEFAULT 1,
      ultimo_folio INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE agentes (
      id TEXT PRIMARY KEY,
      sucursal_id TEXT NOT NULL REFERENCES sucursales(id),
      nombre TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      activo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE INDEX ix_agentes_sucursal ON agentes(sucursal_id);

    CREATE TABLE remitentes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      nombre_norm TEXT NOT NULL,
      telefono TEXT NOT NULL DEFAULT '',
      phone_key TEXT NOT NULL DEFAULT '',
      direccion TEXT NOT NULL DEFAULT '',
      ciudad TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT '',
      cp TEXT NOT NULL DEFAULT '',
      destinatarios_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE INDEX ix_remitentes_phone ON remitentes(phone_key);
    CREATE INDEX ix_remitentes_nombre ON remitentes(nombre_norm);

    CREATE TABLE envios (
      id TEXT PRIMARY KEY,
      sucursal_id TEXT NOT NULL REFERENCES sucursales(id),
      agente_id TEXT REFERENCES agentes(id),
      folio_num INTEGER NOT NULL,
      remitente_id INTEGER REFERENCES remitentes(id),
      fecha TEXT NOT NULL,
      remitente_nombre TEXT NOT NULL,
      remitente_telefono TEXT NOT NULL DEFAULT '',
      destinatario_nombre TEXT NOT NULL,
      destinatario_telefono TEXT NOT NULL DEFAULT '',
      destinatario_ciudad TEXT NOT NULL DEFAULT '',
      destinatario_estado TEXT NOT NULL DEFAULT '',
      tipo_entrega TEXT NOT NULL DEFAULT 'Domicilio',
      servicio TEXT NOT NULL DEFAULT 'Regular',
      medidas TEXT NOT NULL DEFAULT '',
      peso_lbs REAL,
      contenido TEXT NOT NULL,
      cantidad_cajas INTEGER NOT NULL DEFAULT 1 CHECK (cantidad_cajas >= 1),
      asegurado INTEGER NOT NULL DEFAULT 0,
      valor_declarado_cents INTEGER NOT NULL DEFAULT 0,
      envio_cents INTEGER NOT NULL DEFAULT 0,
      caja_cents INTEGER NOT NULL DEFAULT 0,
      aseguranza_cents INTEGER NOT NULL DEFAULT 0,
      sobrepeso_cents INTEGER NOT NULL DEFAULT 0,
      tv_cents INTEGER NOT NULL DEFAULT 0,
      flete_cents INTEGER NOT NULL DEFAULT 0,
      paleta_cents INTEGER NOT NULL DEFAULT 0,
      descuento_cents INTEGER NOT NULL DEFAULT 0,
      total_cents INTEGER NOT NULL,
      terminos_aceptados INTEGER NOT NULL DEFAULT 0,
      terminos_aceptados_en TEXT,
      estatus TEXT NOT NULL DEFAULT 'Recibido en Tienda'
        CHECK (estatus IN (${ESTATUS.map((e) => `'${e}'`).join(", ")})),
      folio_legacy TEXT,
      notas TEXT,
      documento_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (sucursal_id, folio_num)
    );
    CREATE INDEX ix_envios_created ON envios(created_at);
    CREATE INDEX ix_envios_remitente ON envios(remitente_id);

    CREATE TABLE cajas (
      id TEXT PRIMARY KEY,
      envio_id TEXT NOT NULL REFERENCES envios(id) ON DELETE CASCADE,
      secuencia INTEGER NOT NULL,
      guia TEXT,
      paqueteria TEXT,
      fecha_salida_camion TEXT,
      fecha_llegada_laredo TEXT,
      fecha_entrega TEXT,
      UNIQUE (envio_id, secuencia)
    );

    CREATE TABLE tarifas_caja (
      medidas TEXT PRIMARY KEY,
      precio_cents INTEGER NOT NULL CHECK (precio_cents >= 0),
      activa INTEGER NOT NULL DEFAULT 1
    );
  `);

  const insertSucursal = db.prepare(`
    INSERT INTO sucursales
      (id, nombre, prefijo, tipo, contacto, direccion, ciudad, estado, cp, telefono, horario,
       lat, lng, visible_directorio)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const s of buildSucursalesSeed()) {
    insertSucursal.run(
      s.id, s.nombre, s.prefijo, s.tipo, s.contacto, s.direccion, s.ciudad, s.estado, s.cp,
      s.telefono, s.horario, s.lat, s.lng, s.visibleDirectorio ? 1 : 0
    );
  }

  const insertTarifa = db.prepare("INSERT INTO tarifas_caja (medidas, precio_cents) VALUES (?, ?)");
  for (const t of TARIFAS_CAJA_SEED) insertTarifa.run(t.medidas, t.precioCents);

  // Un solo agente de prueba. Los reales se crean con scripts/generate-pins.mjs.
  db.prepare("INSERT INTO agentes (id, sucursal_id, nombre, pin_hash) VALUES (?, ?, ?, ?)").run(
    AGENTE_PRUEBA.id,
    AGENTE_PRUEBA.sucursalId,
    AGENTE_PRUEBA.nombre,
    hashPin(AGENTE_PRUEBA.pin)
  );
}

/** v2: historial de escaneos del QR de cada caja (quién consultó y cuándo). */
function v2(db: Database.Database): void {
  db.exec(`
    CREATE TABLE caja_eventos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caja_id TEXT NOT NULL REFERENCES cajas(id) ON DELETE CASCADE,
      agente_id TEXT REFERENCES agentes(id),
      tipo TEXT NOT NULL DEFAULT 'escaneo',
      creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE INDEX ix_caja_eventos_caja ON caja_eventos(caja_id, id);
  `);
}

export const MIGRATIONS: Migration[] = [
  { version: 1, name: "esquema v2: sucursales, agentes, remitentes, envios, cajas, tarifas", up: v1 },
  { version: 2, name: "historial de escaneos de cajas", up: v2 },
];

export interface MigrationResult {
  from: number;
  to: number;
  backup?: string;
}

/**
 * Aplica las migraciones pendientes, cada una en su propia transacción
 * (si falla, la base queda como estaba). Si la base ya tenía tablas, antes de
 * migrar guarda una copia consistente junto al archivo (*.pre-vN-*.bak).
 */
export function runMigrations(
  db: Database.Database,
  migrations: Migration[] = MIGRATIONS
): MigrationResult {
  const current = db.pragma("user_version", { simple: true }) as number;
  const target = migrations.length ? migrations[migrations.length - 1].version : 0;
  if (current >= target) return { from: current, to: current };

  let backup: string | undefined;
  const tables = db
    .prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .get() as { c: number };
  if (tables.c > 0 && db.name && db.name !== ":memory:") {
    backup = `${db.name}.pre-v${current}-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`;
    db.prepare("VACUUM INTO ?").run(backup);
  }

  for (const m of migrations) {
    db.transaction(() => {
      // Se vuelve a leer dentro de la transacción: si otro proceso migró primero, no se repite.
      const v = db.pragma("user_version", { simple: true }) as number;
      if (v >= m.version) return;
      m.up(db);
      db.pragma(`user_version = ${m.version}`);
    }).immediate();
  }

  return { from: current, to: target, backup };
}
