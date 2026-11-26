import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { openAndMigrate } from "@/lib/db/connection";
import { validateShipmentInput, type ShipmentInput } from "@/lib/validation";

export interface TestDb {
  db: Database.Database;
  file: string;
  dir: string;
  cleanup: () => void;
}

/** Base temporal con el esquema v2 ya migrado. Nunca toca data/ideal.db. */
export function makeTestDb(): TestDb {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ideal-test-"));
  const file = path.join(dir, "ideal.db");
  const db = openAndMigrate(file);
  return {
    db,
    file,
    dir,
    cleanup: () => {
      try {
        db.close();
      } catch {
        /* ya cerrada */
      }
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function makeTempDir(): { dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ideal-test-"));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

type Obj = Record<string, unknown>;

/** Cuerpo válido, tal como lo manda el formulario de captura. */
export function validBody(over: Obj = {}): Obj {
  return {
    sender: {
      fullName: "María Reyes",
      phone: "(414) 766-3746",
      address: "1234 W Mineral St",
      city: "Milwaukee",
      state: "WI",
      zip: "53204",
    },
    recipient: {
      fullName: "José Daniel Reyes",
      phone: "417-186-3027",
      phone2: "417-102-1997",
      deliveryType: "Domicilio",
      address: "Calle Hidalgo 12",
      colonia: "Centro",
      city: "Acámbaro",
      state: "Guanajuato",
      zip: "38600",
    },
    packageDetails: {
      serviceType: "Regular",
      weightLbs: 30,
      boxSize: "18x18x18",
      declaredContent: "Ropa y zapatos",
      hasInsurance: true,
      declaredValueUSD: 200,
      shippingCostUSD: 149,
      insuranceCostUSD: 10,
      boxPriceUSD: 0,
      sobrepesoUSD: 0,
      paletaUSD: 0,
      discountUSD: 0,
      totalUSD: 159,
      date: "26/11/2026",
    },
    cantidadCajas: 1,
    termsAccepted: true,
    ...over,
  };
}

/** Mezcla campos dentro de un bloque del cuerpo (sender, recipient o packageDetails). */
export function withBlock(block: "sender" | "recipient" | "packageDetails", fields: Obj): Obj {
  const base = validBody();
  return { [block]: { ...(base[block] as Obj), ...fields } };
}

/**
 * Envío listo para guardar. `agentId` (opcional) elige la sucursal, como lo haría
 * la sesión en producción; por defecto AG-06.
 */
export function validInput(over: Obj = {}): ShipmentInput {
  const { agentId, ...body } = over;
  const r = validateShipmentInput(validBody(body));
  if (!r.ok) throw new Error(`Cuerpo de prueba inválido: ${r.errors.join(" | ")}`);
  return { ...r.value, sucursalId: typeof agentId === "string" ? agentId : "AG-06" };
}
