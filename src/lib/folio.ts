/**
 * Nomenclatura de cajas: PREFIJO-FOLIO, o PREFIJO-FOLIO-N cuando un mismo recibo
 * lleva varias cajas (cada una con su propio QR). Ej.: BC-1612, BC-1612-2.
 * En la base se guardan solo enteros; el texto se arma al mostrarlo.
 */
export function formatFolio(prefijo: string, folioNum: number): string {
  return `${prefijo}-${folioNum}`;
}

export function formatCaja(
  prefijo: string,
  folioNum: number,
  secuencia: number,
  totalCajas: number
): string {
  return totalCajas > 1
    ? `${prefijo}-${folioNum}-${secuencia}`
    : formatFolio(prefijo, folioNum);
}

export interface CodigoCaja {
  prefijo: string;
  folio: number;
  caja?: number;
}

/** Lee "BC-1612" o "BC-1612-2". Devuelve null si no tiene ese formato. */
export function parseCodigo(input: string): CodigoCaja | null {
  const m = /^([A-Z]{1,4})-(\d{1,9})(?:-(\d{1,3}))?$/.exec(input.trim().toUpperCase());
  if (!m) return null;
  return {
    prefijo: m[1],
    folio: Number(m[2]),
    caja: m[3] ? Number(m[3]) : undefined,
  };
}
