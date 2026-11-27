import type Database from "better-sqlite3";
import type { Shipment } from "@/types";
import { upsertRemitente } from "../db/remitentes";
import type { EnvioHistorico, HojaParseada } from "./parse";

export interface ResultadoImportacion {
  aplicada: boolean;
  envios: number;
  resumenes: number;
  porSucursal: Record<string, number>;
  sinSucursal: number;
  porEstatus: Record<string, number>;
  remitentesNuevos: number;
  enviosSinRemitente: number;
}

class SoloPrueba extends Error {
  constructor(readonly resultado: ResultadoImportacion) {
    super("corrida en seco");
  }
}

/** "MILWAUKEE WI" → ciudad "MILWAUKEE", estado "WI". Si no termina en 2 letras, todo es ciudad. */
function ciudadEstado(v: string | null): { city: string; state: string } {
  const t = (v ?? "").trim();
  const m = t.match(/^(.*\S)\s+([A-Za-z]{2})$/);
  return m ? { city: m[1], state: m[2].toUpperCase() } : { city: t, state: "" };
}

/** Devuelve el id del remitente si el envío trae los nombres necesarios para crearlo. */
function vincularRemitente(db: Database.Database, e: EnvioHistorico): number | null {
  if (!e.remitenteNombre || !e.destinatarioNombre) return null;
  const { city, state } = ciudadEstado(e.remitenteCiudadEstado);
  const sender: Shipment["sender"] = {
    fullName: e.remitenteNombre,
    phone: e.remitenteTelefono ?? "",
    address: e.remitenteDireccion ?? "",
    city,
    state,
    zip: "",
  };
  const direccion = e.destinatarioDireccion ?? "";
  const recipient: Shipment["recipient"] = {
    fullName: e.destinatarioNombre,
    phone: e.destinatarioTelefono ?? "",
    deliveryType: /OFICINA DE ESTAFETA/i.test(direccion) ? "Oficina de Estafeta" : "Domicilio",
    address: direccion,
    city: e.destinatarioCiudad ?? "",
    state: e.destinatarioEstado ?? "",
    zip: e.destinatarioCp ?? "",
  };
  return upsertRemitente(db, sender, recipient, {
    historico: true,
    fecha: e.fechaDejo ? `${e.fechaDejo}T00:00:00.000Z` : undefined,
  });
}

const contar = (db: Database.Database, tabla: string): number =>
  (db.prepare(`SELECT COUNT(*) AS c FROM ${tabla}`).get() as { c: number }).c;

/**
 * Carga el histórico. Reemplaza lo que hubiera de una carga anterior (se puede
 * repetir tras corregir la homologación). Con `aplicar: false` hace todo dentro de
 * una transacción que se deshace: los números son los reales, pero no queda nada.
 */
export function importarHistorico(
  db: Database.Database,
  hojas: HojaParseada[],
  { aplicar }: { aplicar: boolean }
): ResultadoImportacion {
  const insertarEnvio = db.prepare(`
    INSERT INTO envios_historicos (
      hoja, fila, sucursal_id, remitente_id, agente_original, numero_caja, guia, paqueteria,
      fecha_dejo, fecha_salida, fecha_llegada, fecha_entrega, entrega_texto, estatus,
      remitente_nombre, remitente_telefono, remitente_direccion, remitente_ciudad_estado,
      destinatario_nombre, destinatario_telefono, destinatario_direccion, destinatario_ciudad,
      destinatario_estado, destinatario_cp, contenido, cantidad_cajas, medidas, peso,
      costo_envio_cents, sobrepeso_cents, venta_caja_cents, aseguranza_cents, total_cents, fila_json
    ) VALUES (
      @hoja, @fila, @sucursalId, @remitenteId, @agenteOriginal, @numeroCaja, @guia, @paqueteria,
      @fechaDejo, @fechaSalida, @fechaLlegada, @fechaEntrega, @entregaTexto, @estatus,
      @remitenteNombre, @remitenteTelefono, @remitenteDireccion, @remitenteCiudadEstado,
      @destinatarioNombre, @destinatarioTelefono, @destinatarioDireccion, @destinatarioCiudad,
      @destinatarioEstado, @destinatarioCp, @contenido, @cantidadCajas, @medidas, @peso,
      @costoEnvioCents, @sobrepesoCents, @ventaCajaCents, @aseguranzaCents, @totalCents, @filaJson
    )`);
  const insertarResumen = db.prepare(
    "INSERT INTO historico_resumen (hoja, fila, fila_json) VALUES (@hoja, @fila, @filaJson)"
  );

  const transaccion = db.transaction((): ResultadoImportacion => {
    const remitentesAntes = contar(db, "remitentes");
    db.exec("DELETE FROM envios_historicos; DELETE FROM historico_resumen;");

    const r: ResultadoImportacion = {
      aplicada: aplicar,
      envios: 0,
      resumenes: 0,
      porSucursal: {},
      sinSucursal: 0,
      porEstatus: {},
      remitentesNuevos: 0,
      enviosSinRemitente: 0,
    };

    for (const hoja of hojas) {
      for (const e of hoja.envios) {
        const remitenteId = vincularRemitente(db, e);
        if (remitenteId === null) r.enviosSinRemitente++;
        insertarEnvio.run({ ...e, remitenteId });
        r.envios++;
        const clave = e.sucursalId ?? "(sin sucursal)";
        r.porSucursal[clave] = (r.porSucursal[clave] ?? 0) + 1;
        if (!e.sucursalId) r.sinSucursal++;
        r.porEstatus[e.estatus] = (r.porEstatus[e.estatus] ?? 0) + 1;
      }
      for (const s of hoja.resumenes) {
        insertarResumen.run(s);
        r.resumenes++;
      }
    }

    r.remitentesNuevos = contar(db, "remitentes") - remitentesAntes;
    if (!aplicar) throw new SoloPrueba(r);
    return r;
  });

  try {
    return transaccion.immediate();
  } catch (err) {
    if (err instanceof SoloPrueba) return err.resultado;
    throw err;
  }
}
