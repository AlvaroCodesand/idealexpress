import { describe, expect, it } from "vitest";
import { diaSiguiente, esDiaValido, hoyEnTiendas, inicioDelDiaUtc, validarRango } from "@/lib/fechas";

describe("fechas de las tiendas (Wisconsin)", () => {
  it("hoy es el día de Wisconsin, no el de UTC", () => {
    // 4 dic 2026, 03:00 UTC = 3 dic, 21:00 en Wisconsin
    expect(hoyEnTiendas(new Date("2026-12-04T03:00:00Z"))).toBe("2026-12-03");
    expect(hoyEnTiendas(new Date("2026-12-04T18:00:00Z"))).toBe("2026-12-04");
  });

  it("el día empieza a medianoche de Wisconsin, en invierno y en verano", () => {
    expect(inicioDelDiaUtc("2026-12-04")).toBe("2026-12-04T06:00:00.000Z");
    expect(inicioDelDiaUtc("2026-07-04")).toBe("2026-07-04T05:00:00.000Z");
    expect(diaSiguiente("2026-12-31")).toBe("2027-01-01");
  });

  it("solo acepta días que existen", () => {
    expect(esDiaValido("2026-02-28")).toBe(true);
    expect(esDiaValido("2026-02-30")).toBe(false);
    expect(esDiaValido("04/12/2026")).toBe(false);
  });

  it("valida el rango: opcional, no después de hoy y desde ≤ hasta", () => {
    const hoy = "2026-12-04";
    expect(validarRango("", "", hoy)).toEqual({ ok: true, rango: { desde: undefined, hasta: undefined } });
    expect(validarRango("2026-01-01", "2026-12-04", hoy)).toEqual({ ok: true, rango: { desde: "2026-01-01", hasta: "2026-12-04" } });
    expect(validarRango("2026-12-01", null, hoy).ok).toBe(true);
    expect(validarRango("2026-12-05", "", hoy)).toMatchObject({ ok: false, error: expect.stringMatching(/después de hoy/) });
    expect(validarRango("", "2027-01-01", hoy)).toMatchObject({ ok: false, error: expect.stringMatching(/después de hoy/) });
    expect(validarRango("2026-12-03", "2026-12-01", hoy)).toMatchObject({ ok: false, error: expect.stringMatching(/Desde.*Hasta/) });
    expect(validarRango("2026-02-30", "", hoy)).toMatchObject({ ok: false, error: expect.stringMatching(/no es válida/) });
  });
});
