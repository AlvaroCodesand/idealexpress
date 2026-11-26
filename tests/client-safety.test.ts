import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SEED_AGENTS } from "@/constants/seedData";
import { safeNextPath } from "@/lib/apiClient";

const ROOT = path.resolve(__dirname, "..");

/** PINs de demostración que antes viajaban en el código del navegador. */
const OLD_DEMO_PINS = [
  "ideal2026", "rivera4249", "angie4200", "money9646", "corre1693", "brew8030", "lock1559",
  "fair3486", "jimenez6840", "luisito2100", "lupita3039", "mex0584", "sanluis0855", "lucy0446", "saul3716",
];

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return walk(full);
    return /\.(ts|tsx|css)$/.test(e.name) ? [full] : [];
  });
}

describe("E4. ningún PIN llega al navegador", () => {
  it("los datos sembrados no traen PINs", () => {
    expect(SEED_AGENTS).toHaveLength(15);
    expect(SEED_AGENTS.every((a) => a.pin === "")).toBe(true);
  });

  it("ningún PIN de demostración aparece en el código de pantallas, componentes o constantes", () => {
    const files = ["src/app", "src/components", "src/constants", "src/utils", "src/data"]
      .map((d) => path.join(ROOT, d))
      .filter((d) => fs.existsSync(d))
      .flatMap(walk);
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      for (const pin of OLD_DEMO_PINS) {
        expect(text.includes(pin), `${path.relative(ROOT, file)} contiene el PIN ${pin}`).toBe(false);
      }
    }
  });

  it("el QR impreso ya no usa un formato con datos personales", () => {
    expect(fs.existsSync(path.join(ROOT, "src/utils/qrPayload.ts"))).toBe(false);
    const print = fs.readFileSync(path.join(ROOT, "src/app/portal/impresion/[id]/page.tsx"), "utf8");
    expect(print).not.toMatch(/INITIAL_SHIPMENTS|encodeShipmentToQR|decodeShipmentFromQR/);
    expect(print).toMatch(/\/portal\/caja\//);
  });
});

describe("regreso después de iniciar sesión", () => {
  it("solo acepta rutas internas del portal", () => {
    expect(safeNextPath("/portal/caja/abc-123")).toBe("/portal/caja/abc-123");
    expect(safeNextPath("/portal/captura")).toBe("/portal/captura");
  });

  it("rechaza redirecciones a otros sitios o rutas raras", () => {
    for (const bad of [
      null, "", "//evil.com", "https://evil.com", "/portal", "/portalx/a", "/otra/ruta",
      "/portal/\\evil", "javascript:alert(1)", "/\\evil.com",
    ]) {
      expect(safeNextPath(bad as string | null)).toBeNull();
    }
  });
});
