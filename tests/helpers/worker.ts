/**
 * Proceso de apoyo para la prueba de concurrencia: abre SU PROPIA conexión a la
 * misma base y registra N envíos. Uso: node --import tsx worker.ts <archivo> <sucursal> <n> <id>
 */
import { openDatabase } from "@/lib/db/connection";
import { createShipment } from "@/lib/db/envios";
import { validInput, validBody } from "./fixtures";

const [file, sucursal, count, workerId] = process.argv.slice(2);
const db = openDatabase(file);
const base = validBody();

for (let i = 0; i < Number(count); i++) {
  // Teléfono distinto por envío para no depender del remitente.
  const phone = `414555${String(Number(workerId) * 100 + i).padStart(4, "0")}`;
  createShipment(
    db,
    validInput({
      agentId: sucursal,
      sender: { ...(base.sender as object), fullName: `Cliente ${workerId}-${i}`, phone },
    })
  );
}
db.close();
