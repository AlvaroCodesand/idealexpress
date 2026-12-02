/**
 * Homologación de la columna AGENTE del Excel a las sucursales del catálogo.
 * Ver docs/Homologacion_Sucursales.md. Solo decide a qué sucursal pertenece cada
 * envío: el texto original se guarda tal cual en `agente_original`.
 */

/** Sucursal por defecto de cada hoja. La hoja de externos no tiene: se decide por AGENTE. */
export const SUCURSAL_POR_HOJA: Record<string, string | null> = {
  RIVERAS: "AG-02",
  "C.C": "AG-05",
  LUCYS: "AG-14",
  "LA TIENDITA": "AG-16",
  "EXTERNOS Y INTERNOS": null,
  "BREWS CITY": "AG-06",
};

/** Nombre ya normalizado (sin sufijo -N ni paréntesis) → sucursal. */
const SUCURSAL_POR_AGENTE: Record<string, string> = {
  RIVERAS: "AG-02",
  CC: "AG-05",
  "INTERCAMBIOS LUCY": "AG-14",
  "LA TIENDITA": "AG-16",
  "BREWS CITY": "AG-06",
  "LA MEXICANA": "AG-12",
  LUISITOS: "AG-10",
  "TAQUERIA LUISITOS": "AG-10",
  "CLUB HERBALIFE": "AG-17",
  "JIMMYS CREATIONS": "AG-18",
  "DECORACIONES BETTY": "AG-19",
  "BAJ BODEGA": "AG-20",
  "BODEGA BAJ": "AG-20",
};

/** `RIVERAS-2` → `RIVERAS`, `BREWS-CITY` → `BREWS CITY`, `CLUB HERBALIFE(NOV.)` → `CLUB HERBALIFE`. */
export function normalizarAgente(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s*-\s*\d+\s*$/, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sucursalDeAgente(hoja: string, agente: string | null): string | null {
  const porAgente = agente ? SUCURSAL_POR_AGENTE[normalizarAgente(agente)] : undefined;
  return porAgente ?? SUCURSAL_POR_HOJA[hoja.trim()] ?? null;
}
