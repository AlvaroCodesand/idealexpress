/**
 * Fachada de la base de datos: lo que usan las rutas de la API y las páginas.
 * La lógica vive en src/lib/db/* y recibe la conexión como parámetro, para
 * poder probarla con bases temporales.
 */
import { authenticateAdmin } from "./db/administradores";
import type { Agent, Client, Shipment } from "@/types";
import type { ShipmentInput } from "./validation";
import { authenticateAgent, verifyAgentCredentials as verifyCredentials, type AuthResult } from "./db/agentes";
import { getCajaDetalle, type CajaDetalle } from "./db/cajas";
import { getDb } from "./db/connection";
import { createShipment, getShipment, reservarFolio, type OpcionesLista } from "./db/envios";
import { contarManifiesto, listManifiesto } from "./historico/consulta";
import type { RangoFechas } from "./fechas";
import { searchClients } from "./db/remitentes";
import { getSucursal, listSucursales } from "./db/sucursales";
import { listTarifasCaja, type TarifaCaja } from "./db/tarifas";

export { getDb };
export { ShipmentError } from "./db/envios";

export function getAllAgentsFromDb(onlyActive = true): Agent[] {
  return listSucursales(getDb(), onlyActive);
}

/** El "agentId" que manda el portal es el id de la sucursal (un login por sucursal). */
export function verifyAgentCredentials(agentId: string, pin: string): Agent | null {
  return verifyCredentials(getDb(), agentId, pin);
}

export function authenticateAdminInDb(pin: string): string | null {
  return authenticateAdmin(getDb(), pin);
}

export function authenticateAgentInDb(agentId: string, pin: string): AuthResult | null {
  return authenticateAgent(getDb(), agentId, pin);
}

export function getAgentByIdFromDb(id: string): Agent | null {
  return getSucursal(getDb(), id);
}

export function searchClientsFromDb(query: string): Client[] {
  return searchClients(getDb(), query);
}

export function createShipmentInDb(input: ShipmentInput): Shipment {
  return createShipment(getDb(), input);
}

export function getShipmentFromDb(idOrCode: string): Shipment | null {
  return getShipment(getDb(), idOrCode);
}

export function reserveFolioInDb(sucursalId: string, token: string) {
  return reservarFolio(getDb(), sucursalId, token);
}

export function getAllShipmentsFromDb(
  query?: string,
  agentId?: string,
  opciones?: OpcionesLista & { saltar?: number }
): Shipment[] {
  return listManifiesto(getDb(), query, agentId, opciones);
}

export function countShipmentsFromDb(query?: string, agentId?: string, rango?: RangoFechas) {
  return contarManifiesto(getDb(), query, agentId, rango);
}

export function getTarifasCajaFromDb(): TarifaCaja[] {
  return listTarifasCaja(getDb());
}

/** Detalle de una caja por el id de su QR. Con `registrarPor`, guarda el escaneo. */
export function getCajaDetalleFromDb(cajaId: string, registrarPor?: string): CajaDetalle | null {
  return getCajaDetalle(getDb(), cajaId, { registrarPor });
}
