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
