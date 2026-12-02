import { describe, expect, it } from "vitest";
import { fromCents, toCents } from "@/lib/money";
import { phoneKey } from "@/lib/phone";
import { validateShipmentInput } from "@/lib/validation";
import { validBody, withBlock } from "./helpers/fixtures";

function errorsOf(body: unknown): string[] {
  const r = validateShipmentInput(body);
  return r.ok ? [] : r.errors;
}

describe("C. validación de la captura", () => {
  it("un cuerpo completo es válido y se normaliza", () => {
    const r = validateShipmentInput(validBody());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.boxCount).toBe(1);
      expect(r.value.packageDetails.totalUSD).toBe(159);
    }
  });

  describe("correo y teléfono del remitente (opcionales)", () => {
    it("acepta al remitente sin teléfono ni correo", () => {
      expect(errorsOf(validBody(withBlock("sender", { phone: "", email: "" })))).toEqual([]);
    });

    it("acepta un correo válido y lo conserva", () => {
      const r = validateShipmentInput(validBody(withBlock("sender", { email: "ana@correo.com" })));
      expect(r.ok && r.value.sender.email).toBe("ana@correo.com");
    });

    it("rechaza un correo mal escrito", () => {
      const errors = errorsOf(validBody(withBlock("sender", { email: "ana@" })));
      expect(errors.some((e) => /correo/.test(e))).toBe(true);
    });
  });

  describe("C2: campos obligatorios", () => {
    const cases: Array<[string, Record<string, unknown>, RegExp]> = [
      ["nombre del remitente", withBlock("sender", { fullName: "" }), /remitente/],
      ["nombre del destinatario", withBlock("recipient", { fullName: "  " }), /nombre del destinatario/],
      ["teléfono del destinatario", withBlock("recipient", { phone: "" }), /teléfono del destinatario/],
      ["dirección del destinatario", withBlock("recipient", { address: "" }), /dirección del destinatario/],
      ["ciudad del destinatario", withBlock("recipient", { city: "" }), /ciudad del destinatario/],
      ["estado del destinatario", withBlock("recipient", { state: "" }), /estado del destinatario/],
      ["contenido", withBlock("packageDetails", { declaredContent: "" }), /contenido/],
      ["medidas", withBlock("packageDetails", { boxSize: "" }), /medidas/],
      ["total", withBlock("packageDetails", { totalUSD: "" }), /total/],
    ];
    for (const [label, over, pattern] of cases) {
      it(`rechaza si falta ${label}`, () => {
        const errors = errorsOf(validBody(over));
        expect(errors.some((e) => pattern.test(e))).toBe(true);
      });
    }

    it("rechaza medidas sin números (el formulario manda 'xx' si están vacías)", () => {
      expect(errorsOf(validBody(withBlock("packageDetails", { boxSize: "xx" }))).join()).toMatch(/medidas/);
    });

    it("rechaza un teléfono de destinatario que no es un número real", () => {
      expect(errorsOf(validBody(withBlock("recipient", { phone: "123" }))).join()).toMatch(/teléfono del destinatario no es válido/);
    });

    it("rechaza si falta la aceptación de términos y condiciones", () => {
      expect(errorsOf(validBody({ termsAccepted: false })).join()).toMatch(/términos/);
      expect(errorsOf(validBody({ termsAccepted: "true" })).join()).toMatch(/términos/);
      const body = validBody();
      delete body.termsAccepted;
      expect(errorsOf(body).join()).toMatch(/términos/);
    });

    it("devuelve todos los errores juntos, no solo el primero", () => {
      const errors = errorsOf({ sender: {}, recipient: {}, packageDetails: {} });
      expect(errors.length).toBeGreaterThan(5);
    });
  });

  describe("C3: campos opcionales", () => {
    it("acepta sin dirección ni C.P. del remitente, sin C.P. del destinatario y sin peso", () => {
      const body = validBody({
        ...withBlock("sender", { address: "", city: "", state: "", zip: "" }),
        ...withBlock("packageDetails", { weightLbs: "" }),
      });
      (body.recipient as Record<string, unknown>).zip = "";
      expect(validateShipmentInput(body).ok).toBe(true);
    });

    it("acepta un remitente sin teléfono", () => {
      expect(validateShipmentInput(validBody(withBlock("sender", { phone: "" }))).ok).toBe(true);
    });
  });

  describe("C4: dinero en centavos", () => {
    it("convierte sin errores de punto flotante", () => {
      expect(toCents("149.99")).toBe(14999);
      expect(toCents(0.1 + 0.2)).toBe(30);
      expect(toCents("$1,234.50")).toBe(123450);
      expect(toCents("")).toBe(0);
      expect(toCents(undefined)).toBe(0);
      expect(fromCents(14999)).toBe(149.99);
    });
    it("rechaza montos negativos o que no son números", () => {
      expect(() => toCents(-1)).toThrow();
      expect(() => toCents("abc")).toThrow();
      expect(errorsOf(validBody(withBlock("packageDetails", { totalUSD: -5 }))).join()).toMatch(/total/);
    });
  });

  describe("C7: entradas hostiles", () => {
    it("no lanza con valores raros en el cuerpo", () => {
      for (const body of [null, undefined, "texto", 42, [], [1, 2], {}]) {
        expect(() => validateShipmentInput(body)).not.toThrow();
        expect(validateShipmentInput(body).ok).toBe(false);
      }
    });
    it("rechaza campos que no son texto o que son demasiado largos", () => {
      expect(errorsOf(validBody(withBlock("sender", { fullName: { a: 1 } }))).length).toBeGreaterThan(0);
      expect(errorsOf(validBody(withBlock("sender", { fullName: "x".repeat(5000) }))).join()).toMatch(/máximo/);
    });
    it("acepta acentos, ñ, comillas y emoji sin alterarlos", () => {
      const r = validateShipmentInput(
        validBody(withBlock("recipient", { fullName: "Peña \"Niño\" O'Brien 🎁", address: "Calle 5 de Mayo #12, Int. 3" }))
      );
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.recipient.fullName).toBe("Peña \"Niño\" O'Brien 🎁");
    });
  });

  describe("cantidad de cajas", () => {
    it("vale 1 por defecto y acepta de 1 a 50", () => {
      const body = validBody();
      delete body.cantidadCajas;
      const r = validateShipmentInput(body);
      expect(r.ok && r.value.boxCount).toBe(1);
      const r4 = validateShipmentInput(validBody({ cantidadCajas: 4 }));
      expect(r4.ok && r4.value.boxCount).toBe(4);
    });
    it("rechaza 0, negativos, decimales y más de 50", () => {
      for (const n of [0, -1, 1.5, 51, "x"]) {
        expect(errorsOf(validBody({ cantidadCajas: n })).join()).toMatch(/cajas/);
      }
    });
  });

  describe("teléfonos", () => {
    it("la llave de teléfono ignora el formato y usa los últimos 10 dígitos", () => {
      for (const raw of ["(414) 766-3746", "414-766-3746", "4147663746", "+1 414 766 3746", "1-414-766-3746"]) {
        expect(phoneKey(raw)).toBe("4147663746");
      }
      expect(phoneKey("123")).toBe("");
      expect(phoneKey("")).toBe("");
      expect(phoneKey(null)).toBe("");
    });
  });
});

describe("phoneKey con varios números", () => {
  it("usa el primero cuando vienen separados por / ; o ,", () => {
    expect(phoneKey("414-335-3469/414-520-2977")).toBe("4143353469");
    expect(phoneKey("(414) 335-3469, 414-520-2977")).toBe("4143353469");
  });
});

describe("teléfonos y códigos postales (libphonenumber-js y postal-codes-js)", () => {
  const ok = (over: Record<string, unknown>) => expect(errorsOf(validBody(over))).toEqual([]);
  const falla = (over: Record<string, unknown>, patron: RegExp) =>
    expect(errorsOf(validBody(over)).join()).toMatch(patron);

  it("acepta teléfonos de EE.UU., de México e internacionales con +", () => {
    ok(withBlock("sender", { phone: "(414) 766-3746" }));
    ok(withBlock("recipient", { phone: "55 1234 5678" }));
    ok(withBlock("recipient", { phone: "+502 3724 8206" }));
  });

  it("rechaza teléfonos que no existen en ningún país, también en los opcionales", () => {
    falla(withBlock("sender", { phone: "414-76" }), /teléfono del remitente/);
    falla(withBlock("recipient", { phone2: "999" }), /teléfono 2/);
  });

  it("C.P. del remitente: 5 dígitos de EE.UU. o ZIP+4", () => {
    ok(withBlock("sender", { zip: "53204" }));
    ok(withBlock("sender", { zip: "53204-1234" }));
    falla(withBlock("sender", { zip: "5320" }), /C\.P\. del remitente/);
  });

  it("C.P. del destinatario: 5 dígitos de México, con su cero inicial", () => {
    ok(withBlock("recipient", { zip: "07460" }));
    falla(withBlock("recipient", { zip: "7460" }), /C\.P\. del destinatario/);
    falla(withBlock("recipient", { zip: "123456" }), /C\.P\. del destinatario/);
  });

  it("los opcionales vacíos no se validan", () => {
    ok(withBlock("sender", { phone: "", zip: "" }));
    ok(withBlock("recipient", { phone2: "", zip: "" }));
  });
});
