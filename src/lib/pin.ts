import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

/**
 * PINs de agentes: nunca se guardan en claro. Formato guardado:
 *   scrypt$<sal en hex>$<hash en hex>
 * El script scripts/generate-pins.mjs usa exactamente el mismo formato
 * (hay una prueba que lo verifica).
 */
const KEY_LENGTH = 32;
const PREFIX = "scrypt";

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pin.normalize("NFKC"), salt, KEY_LENGTH);
  return `${PREFIX}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [prefix, saltHex, hashHex] = stored.split("$");
  if (prefix !== PREFIX || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length !== KEY_LENGTH) return false;
  const actual = scryptSync(pin.normalize("NFKC"), Buffer.from(saltHex, "hex"), KEY_LENGTH);
  return timingSafeEqual(actual, expected);
}

// Sin 0/O, 1/I/L para que se lea bien en un papel.
const PIN_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export function generatePin(length = 8): string {
  let pin = "";
  for (let i = 0; i < length; i++) pin += PIN_ALPHABET[randomInt(PIN_ALPHABET.length)];
  return pin;
}
