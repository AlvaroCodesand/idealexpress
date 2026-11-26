import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { runMigrations } from "./migrations";

const globalForDb = globalThis as unknown as { idealDb?: Database.Database };

export function openDatabase(file: string): Database.Database {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  return db;
}

/** Abre la base y aplica las migraciones pendientes. */
export function openAndMigrate(file: string): Database.Database {
  const db = openDatabase(file);
  runMigrations(db);
  return db;
}

/**
 * Archivo de la base. En producción, si el directorio de datos no se puede
 * escribir, la aplicación NO arranca: caer en silencio a /tmp perdería los
 * datos en el siguiente reinicio del contenedor. Durante `next build` y en
 * desarrollo sí se permite el respaldo en /tmp.
 */
export function resolveDbFile(env: NodeJS.ProcessEnv = process.env): string {
  const dir = env.DATA_DIR || path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o777 });
    }
    const probe = path.join(dir, ".perm-test");
    fs.writeFileSync(probe, "ok");
    fs.unlinkSync(probe);
    return path.join(dir, "ideal.db");
  } catch (err) {
    const isBuild = env.NEXT_PHASE === "phase-production-build";
    if (env.NODE_ENV === "production" && !isBuild) {
      throw new Error(
        `No se puede escribir en el directorio de datos (${dir}). ` +
          `Revisa DATA_DIR y los permisos del volumen. ${String(err)}`
      );
    }
    console.warn("Sin permisos en el directorio de datos, usando /tmp (solo desarrollo):", err);
    return path.join("/tmp", "ideal.db");
  }
}

export function getDb(): Database.Database {
  if (!globalForDb.idealDb) {
    globalForDb.idealDb = openAndMigrate(resolveDbFile());
  }
  return globalForDb.idealDb;
}
