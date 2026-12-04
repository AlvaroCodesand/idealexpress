/**
 * Llave de búsqueda de un teléfono: los últimos 10 dígitos.
 * Sirve para encontrar al mismo cliente aunque lo escriban como
 * "(414) 766-3746", "414-766-3746", "4147663746" o "+1 414 766 3746".
 * Devuelve "" si no hay suficientes dígitos para identificar a alguien.
 */
export function phoneKey(raw: string | null | undefined): string {
  // Si vienen varios números ("414-335-3469/414-520-2977"), el primero es el principal.
  const first = (raw ?? "").split(/[/;,]/)[0];
  const digits = first.replace(/\D/g, "");
  if (digits.length < 7) return "";
  return digits.slice(-10);
}

/**
 * Separa un campo con varios teléfonos, como vienen del Excel ("417-186-3027/417-102-1997"),
 * en una lista sin vacíos. Un teléfono solo, con o sin notas ("953-104-5911 (whats app)"),
 * regresa tal cual.
 */
export function separarTelefonos(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split("/")
    .map((t) => t.trim())
    .filter(Boolean);
}
