/**
 * El dinero se guarda en centavos enteros para evitar errores de punto flotante.
 * Acepta números o textos como "149.99", "$1,234.50" o "". Lo vacío vale 0.
 */
export function toCents(value: unknown): number {
  if (value === null || value === undefined || value === "") return 0;
  const n =
    typeof value === "number" ? value : Number(String(value).replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0) {
    throw new RangeError(`Monto inválido: ${String(value)}`);
  }
  return Math.round(n * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Lee un monto escrito a mano por el agente. Lo vacío vale 0. Acepta "$1,234.50", "50.5"
 * y la coma decimal ("50,50" = 50.50). Devuelve null si no es un monto válido ("diez", "-5").
 */
export function leerMonto(texto: string): number | null {
  const t = texto.trim().replace(/[$\s]/g, "");
  if (t === "") return 0;
  const normal = /^\d+,\d{1,2}$/.test(t)
    ? t.replace(",", ".") // coma decimal
    : t.replace(/,(?=\d{3}(?:\D|$))/g, ""); // separador de miles
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  return Number(normal);
}
