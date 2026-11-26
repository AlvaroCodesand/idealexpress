import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveDbFile } from "@/lib/db/connection";
import { makeTempDir } from "./helpers/fixtures";

const cleanups: Array<() => void> = [];
afterEach(() => {
  vi.restoreAllMocks();
  while (cleanups.length) cleanups.pop()!();
});

/** Un DATA_DIR que no se puede crear: cuelga de un archivo normal. */
function unwritableDir(): string {
  const tmp = makeTempDir();
  cleanups.push(tmp.cleanup);
  const file = path.join(tmp.dir, "es-un-archivo");
  fs.writeFileSync(file, "x");
  return path.join(file, "datos");
}

describe("I3. directorio de datos", () => {
  it("con un directorio escribible usa DATA_DIR/ideal.db", () => {
    const tmp = makeTempDir();
    cleanups.push(tmp.cleanup);
    const dir = path.join(tmp.dir, "datos");
    expect(resolveDbFile({ NODE_ENV: "production", DATA_DIR: dir } as NodeJS.ProcessEnv)).toBe(
      path.join(dir, "ideal.db")
    );
    expect(fs.existsSync(dir)).toBe(true);
    // No deja archivos de prueba.
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it("en producción, si no se puede escribir, la aplicación falla en lugar de usar /tmp", () => {
    expect(() =>
      resolveDbFile({ NODE_ENV: "production", DATA_DIR: unwritableDir() } as NodeJS.ProcessEnv)
    ).toThrow(/No se puede escribir en el directorio de datos/);
  });

  it("en desarrollo cae a /tmp con una advertencia", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const file = resolveDbFile({ NODE_ENV: "development", DATA_DIR: unwritableDir() } as NodeJS.ProcessEnv);
    expect(file).toBe(path.join("/tmp", "ideal.db"));
    expect(warn).toHaveBeenCalled();
  });

  it("durante `next build` se permite el respaldo en /tmp aunque NODE_ENV sea production", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const file = resolveDbFile({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-build",
      DATA_DIR: unwritableDir(),
    } as NodeJS.ProcessEnv);
    expect(file).toBe(path.join("/tmp", "ideal.db"));
  });
});
