/**
 * Celda de CSV segura para abrir en Excel.
 * - Duplica las comillas y envuelve el valor, para que comas, comillas y saltos de
 *   línea no desplacen las columnas.
 * - Si el texto empieza con = + - @ (o tabulador / retorno), Excel lo ejecutaría como
 *   fórmula: se le antepone una comilla simple para que se muestre como texto.
 *   Los números se dejan tal cual.
 */
export function csvCell(value: unknown): string {
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function csvRow(values: unknown[]): string {
  return values.map(csvCell).join(",");
}
