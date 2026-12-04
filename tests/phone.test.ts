import { describe, expect, it } from "vitest";
import { separarTelefonos } from "@/lib/phone";

describe("separarTelefonos (libreta del Excel)", () => {
  it("separa dos o más números escritos con /", () => {
    expect(separarTelefonos("417-186-3027/417-102-1997")).toEqual(["417-186-3027", "417-102-1997"]);
    expect(separarTelefonos("951-478-3733 / 4144354265")).toEqual(["951-478-3733", "4144354265"]);
    expect(separarTelefonos("414-394-0221/414-392-0921/414-394-0921")).toHaveLength(3);
  });

  it("deja igual un solo número, con o sin notas, y quita la diagonal sobrante", () => {
    expect(separarTelefonos("953-104-5911 (whats app)")).toEqual(["953-104-5911 (whats app)"]);
    expect(separarTelefonos("414-243-8667/")).toEqual(["414-243-8667"]);
    expect(separarTelefonos("")).toEqual([]);
    expect(separarTelefonos(undefined)).toEqual([]);
  });
});
