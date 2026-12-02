/**
 * Importa el Excel `AGENTES 2026` al historial (tablas envios_historicos e historico_resumen).
 *
 *   npx tsx scripts/importar-historico.ts --archivo <xlsx> --db <ideal.db>             (corrida en seco)
 *   npx tsx scripts/importar-historico.ts --archivo <xlsx> --db <ideal.db> --aplicar   (carga real)
 *
 * La corrida en seco trabaja sobre una COPIA de la base y no deja nada. La carga real
 * hace antes un respaldo junto a la base y reemplaza lo que hubiera de una carga previa.
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readSheet } from "read-excel-file/node";
import { openAndMigrate } from "../src/lib/db/connection";
import { importarHistorico } from "../src/lib/historico/importar";
import { parseHoja, type Fila } from "../src/lib/historico/parse";

const HOJAS = ["RIVERAS", "C.C", "LUCYS", "LA TIENDITA", "EXTERNOS Y INTERNOS ", "BREWS CITY"];

function arg(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const archivo = arg("archivo");
  const dbFile = arg("db");
  const aplicar = process.argv.includes("--aplicar");
  if (!archivo || !dbFile) {
    console.error("Uso: importar-historico.ts --archivo <xlsx> --db <ideal.db> [--aplicar]");
    process.exit(1);
  }

  let trabajo = dbFile;
  let limpiar = () => {};
  if (aplicar) {
    const respaldo = `${dbFile}.pre-historico-${new Date().toISOString().replace(/[:.]/g, "-")}.bak`;
    const tmp = openAndMigrate(dbFile);
    tmp.prepare("VACUUM INTO ?").run(respaldo);
    tmp.close();
    console.log(`Respaldo: ${respaldo}`);
  } else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "historico-seco-"));
    trabajo = path.join(dir, "ideal.db");
    if (fs.existsSync(dbFile)) {
      // Solo lectura: la base original no se migra ni se modifica.
      const origen = new Database(dbFile, { readonly: true });
      origen.prepare("VACUUM INTO ?").run(trabajo);
      origen.close();
    }
    limpiar = () => fs.rmSync(dir, { recursive: true, force: true });
  }

  const hojas = [];
  for (const nombre of HOJAS) {
    hojas.push(parseHoja(nombre.trim(), (await readSheet(archivo, nombre)) as Fila[]));
  }

  const db = openAndMigrate(trabajo);
  try {
    const r = importarHistorico(db, hojas, { aplicar });
    console.log(aplicar ? "\nCARGA APLICADA" : "\nCORRIDA EN SECO (sobre una copia, no se guardó nada)");
    console.log(JSON.stringify(r, null, 2));
  } finally {
    db.close();
    limpiar();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
