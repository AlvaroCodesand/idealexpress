import { describe, expect, it } from "vitest";
import { csvCell, csvRow } from "@/lib/csv";

describe("K6/K10. celdas de CSV seguras para Excel", () => {
  it("las fórmulas se vuelven texto", () => {
    for (const evil of ["=1+1", "+SUM(A1)", "-2+3", "@cmd", "\t=1", "\r=1", '=HYPERLINK("http://x","clic")']) {
      const cell = csvCell(evil);
      expect(cell.startsWith(`"'`)).toBe(true);
    }
  });

  it("las comillas se duplican y el valor queda envuelto", () => {
    expect(csvCell('TV 55" Samsung')).toBe('"TV 55"" Samsung"');
    expect(csvCell("Peña, José")).toBe('"Peña, José"');
    expect(csvCell("línea 1\nlínea 2")).toBe('"línea 1\nlínea 2"');
  });

  it("los números van sin comillas y lo vacío queda vacío", () => {
    expect(csvCell(149.5)).toBe("149.5");
    expect(csvCell(NaN)).toBe("");
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });

  it("un texto normal no se modifica", () => {
    expect(csvCell("Ropa y zapatos")).toBe('"Ropa y zapatos"');
    expect(csvCell("414-766-3746")).toBe('"414-766-3746"');
  });

  it("una fila completa conserva el número de columnas", () => {
    const row = csvRow(["a,b", '"x"', "=1", 5]);
    expect(row).toBe('"a,b","""x""","\'=1",5');
  });
});
