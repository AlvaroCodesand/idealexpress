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
