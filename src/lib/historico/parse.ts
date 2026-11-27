import { sucursalDeAgente } from "./homologacion";

/** Posición de cada columna en las hojas del Excel `AGENTES 2026` (empieza en 0). */
const COL = {
  agente: 0,
  caja: 1,
  guia: 2,
  paqueteria: 3,
  dejo: 4,
  salida: 5,
  llegada: 6,
  entrega: 7,
  remNombre: 8,
  remTel: 9,
  remDir: 10,
  remCiudadEstado: 11,
  destNombre: 12,
  destTel: 13,
  destDir: 14,
  destCiudad: 15,
  destEstado: 16,
  destCp: 17,
  contenido: 18,
  cantidad: 19,
  medidas: 20,
  peso: 21,
  costo: 22,
  sobrepeso: 23,
  ventaCaja: 24,
  aseguranza: 25,
  total: 26,
} as const;

export type Celda = string | number | boolean | Date | null | undefined;
export type Fila = Celda[];

export interface EnvioHistorico {
  hoja: string;
  fila: number;
  sucursalId: string | null;
  agenteOriginal: string | null;
  numeroCaja: string;
  guia: string | null;
  paqueteria: string | null;
  fechaDejo: string | null;
  fechaSalida: string | null;
  fechaLlegada: string | null;
  fechaEntrega: string | null;
  entregaTexto: string | null;
  estatus: string;
  remitenteNombre: string | null;
  remitenteTelefono: string | null;
  remitenteDireccion: string | null;
  remitenteCiudadEstado: string | null;
  destinatarioNombre: string | null;
  destinatarioTelefono: string | null;
  destinatarioDireccion: string | null;
  destinatarioCiudad: string | null;
  destinatarioEstado: string | null;
  destinatarioCp: string | null;
  contenido: string | null;
  cantidadCajas: number | null;
  medidas: string | null;
  peso: string | null;
  costoEnvioCents: number | null;
  sobrepesoCents: number | null;
  ventaCajaCents: number | null;
  aseguranzaCents: number | null;
  totalCents: number | null;
  filaJson: string;
}

export interface ResumenHistorico {
  hoja: string;
  fila: number;
  filaJson: string;
}

export interface HojaParseada {
  envios: EnvioHistorico[];
  resumenes: ResumenHistorico[];
}

const texto = (v: Celda): string | null => {
  if (v === null || v === undefined || v instanceof Date) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

const fecha = (v: Celda): string | null => (v instanceof Date ? v.toISOString().slice(0, 10) : null);

const centavos = (v: Celda): number | null =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : null;

const entero = (v: Celda): number | null => {
  const n = typeof v === "number" ? v : Number(texto(v));
  return Number.isInteger(n) && n >= 1 ? n : null;
};

/**
 * Estatus según lo que trae la fila: cualquier dato en `Entrega` (fecha o texto como
 * "FIRMO …") es Entregado; si no, el último paso con fecha.
 */
export function estatusHistorico(f: {
  entrega: boolean;
  llegada: string | null;
  salida: string | null;
}): string {
  // "llegada" y "salida" pueden ser una fecha o el texto que trae la celda (por ejemplo "2/30/26").
  if (f.entrega) return "Entregado";
  if (f.llegada) return "Cruce Aduanal";
  if (f.salida) return "En Tránsito a Laredo";
  return "Recibido en Tienda";
}

const ETIQUETAS_RESUMEN = new Set(["TOTAL", "COMISIONES", "GANANCIAS"]);

/** Filas de resumen del mes: traen "Total", "Comisiones" o "Ganancias" en la columna de medidas. */
function esResumen(r: Fila): boolean {
  const etiqueta = texto(r[COL.medidas]);
  return r[COL.caja] == null && etiqueta !== null && ETIQUETAS_RESUMEN.has(etiqueta.toUpperCase());
}

/**
 * Separa las filas de una hoja en envíos y resúmenes. Los títulos de mes, los
 * encabezados y las filas vacías no son datos y se ignoran. Un envío es toda fila
 * con número de caja. No corrige nada: lo que no se entiende queda como texto o nulo.
 */
export function parseHoja(hoja: string, filas: Fila[]): HojaParseada {
  const envios: EnvioHistorico[] = [];
  const resumenes: ResumenHistorico[] = [];

  filas.forEach((r, i) => {
    const numero = i + 1;
    if (esResumen(r)) {
      resumenes.push({ hoja, fila: numero, filaJson: JSON.stringify(r) });
      return;
    }
    const caja = texto(r[COL.caja]);
    if (!caja || caja === "N. de Caja") return;

    const llegada = fecha(r[COL.llegada]);
    const salida = fecha(r[COL.salida]);
    const entregaFecha = fecha(r[COL.entrega]);
    const entregaTexto = texto(r[COL.entrega]);
    const agente = texto(r[COL.agente]);

    envios.push({
      hoja,
      fila: numero,
      sucursalId: sucursalDeAgente(hoja, agente),
      agenteOriginal: agente,
      numeroCaja: caja,
      guia: texto(r[COL.guia]),
      paqueteria: texto(r[COL.paqueteria]),
      fechaDejo: fecha(r[COL.dejo]),
      fechaSalida: salida,
      fechaLlegada: llegada,
      fechaEntrega: entregaFecha,
      entregaTexto,
      estatus: estatusHistorico({
        entrega: !!(entregaFecha || entregaTexto),
        llegada: llegada ?? texto(r[COL.llegada]),
        salida: salida ?? texto(r[COL.salida]),
      }),
      remitenteNombre: texto(r[COL.remNombre]),
      remitenteTelefono: texto(r[COL.remTel]),
      remitenteDireccion: texto(r[COL.remDir]),
      remitenteCiudadEstado: texto(r[COL.remCiudadEstado]),
      destinatarioNombre: texto(r[COL.destNombre]),
      destinatarioTelefono: texto(r[COL.destTel]),
      destinatarioDireccion: texto(r[COL.destDir]),
      destinatarioCiudad: texto(r[COL.destCiudad]),
      destinatarioEstado: texto(r[COL.destEstado]),
      destinatarioCp: texto(r[COL.destCp]),
      contenido: texto(r[COL.contenido]),
      cantidadCajas: entero(r[COL.cantidad]),
      medidas: texto(r[COL.medidas]),
      peso: texto(r[COL.peso]),
      costoEnvioCents: centavos(r[COL.costo]),
      sobrepesoCents: centavos(r[COL.sobrepeso]),
      ventaCajaCents: centavos(r[COL.ventaCaja]),
      aseguranzaCents: centavos(r[COL.aseguranza]),
      totalCents: centavos(r[COL.total]),
      filaJson: JSON.stringify(r),
    });
  });

  return { envios, resumenes };
}
