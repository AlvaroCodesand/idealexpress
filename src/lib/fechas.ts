import { z } from "zod";

/** Fechas del portal. Las tiendas están en Wisconsin: "hoy" y "un día" son de America/Chicago. */
export const ZONA_TIENDAS = "America/Chicago";

/** Hoy en Wisconsin, como "AAAA-MM-DD" (el formato de <input type="date">). */
export function hoyEnTiendas(ahora: Date = new Date()): string {
  return ahora.toLocaleDateString("en-CA", { timeZone: ZONA_TIENDAS });
}

/** ¿"AAAA-MM-DD" es un día que existe? (rechaza "2026-02-30"). */
export function esDiaValido(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [a, m, d] = texto.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

/** Instante UTC (ISO) en que empieza ese día en Wisconsin, con horario de verano. */
export function inicioDelDiaUtc(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  const mediodia = Date.UTC(a, m - 1, d, 12);
  // Diferencia con UTC ese día (-5 o -6 horas), medida a mediodía para no caer en el cambio de horario.
  const local = new Date(new Date(mediodia).toLocaleString("en-US", { timeZone: ZONA_TIENDAS }));
  const utc = new Date(new Date(mediodia).toLocaleString("en-US", { timeZone: "UTC" }));
  const offset = local.getTime() - utc.getTime();
  return new Date(Date.UTC(a, m - 1, d) - offset).toISOString();
}

/** El día siguiente, "AAAA-MM-DD". */
export function diaSiguiente(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

export type RangoFechas = { desde?: string; hasta?: string };

/** Un día opcional del rango: vacío = sin límite; si viene, debe existir y no ser después de hoy. */
function diaOpcional(campo: "Desde" | "Hasta", hoy: string) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined),
    z
      .string()
      .refine(esDiaValido, { message: `La fecha «${campo}» no es válida.`, abort: true })
      .refine((d) => d <= hoy, `La fecha «${campo}» no puede ser después de hoy.`)
      .optional()
  );
}

/** Rango de la descarga: las dos fechas son opcionales y «Desde» no puede ser después de «Hasta». */
export function rangoFechasSchema(hoy: string = hoyEnTiendas()) {
  return z
    .object({ desde: diaOpcional("Desde", hoy), hasta: diaOpcional("Hasta", hoy) })
    .refine((r) => !r.desde || !r.hasta || r.desde <= r.hasta, "«Desde» no puede ser después de «Hasta».");
}

/** Revisa el rango con el esquema de zod y devuelve el primer motivo de error, listo para mostrar. */
export function validarRango(
  desde: string | null | undefined,
  hasta: string | null | undefined,
  hoy: string = hoyEnTiendas()
): { ok: true; rango: RangoFechas } | { ok: false; error: string } {
  const r = rangoFechasSchema(hoy).safeParse({ desde, hasta });
  return r.success ? { ok: true, rango: r.data } : { ok: false, error: r.error.issues[0].message };
}
