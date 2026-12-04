import { describe, expect, it } from "vitest";
import { leerMonto } from "@/lib/money";

describe("leerMonto (montos escritos en la captura)", () => {
  it("acepta punto, coma decimal, signo de pesos y miles", () => {
    expect(leerMonto("50.50")).toBe(50.5);
    expect(leerMonto("50,50")).toBe(50.5);
    expect(leerMonto("50,5")).toBe(50.5);
    expect(leerMonto("$ 149")).toBe(149);
    expect(leerMonto("1,234.50")).toBe(1234.5);
    expect(leerMonto("1,234")).toBe(1234);
  });

  it("lo vacío vale 0 y lo que no es monto regresa null", () => {
    expect(leerMonto("")).toBe(0);
    expect(leerMonto("   ")).toBe(0);
    expect(leerMonto("diez")).toBeNull();
    expect(leerMonto("-5")).toBeNull();
    expect(leerMonto("5.5.5")).toBeNull();
    expect(leerMonto("12abc")).toBeNull();
  });
});
