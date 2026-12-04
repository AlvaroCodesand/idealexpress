export const ACTIVE_AGENT_KEY = "ideal_active_agent";

// Al pulsar "Salir", una consulta que ya iba en camino puede volver con 401: no es una sesión
// vencida, así que en esos segundos no se manda al login con el aviso "Tu sesión terminó".
let saliendoHasta = 0;
export function avisarSalida(): void {
  saliendoHasta = Date.now() + 5000;
}

/**
 * fetch para las rutas protegidas del portal. Si la sesión venció o no existe (401),
 * limpia lo guardado en el navegador y manda al login, que regresa a la misma
 * pantalla después de entrar (por ejemplo al escanear un QR sin sesión).
 */
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, { credentials: "same-origin", ...init });
  if (res.status === 401 && typeof window !== "undefined" && Date.now() >= saliendoHasta) {
    try {
      localStorage.removeItem(ACTIVE_AGENT_KEY);
    } catch {
      /* sin almacenamiento disponible */
    }
    const next = encodeURIComponent(window.location.pathname);
    // Navegación completa a propósito: reinicia el estado de la pantalla.
    window.location.assign(new URL(`/portal?sesion=expirada&next=${next}`, window.location.origin).toString());
  }
  return res;
}

/** Solo se permite volver a rutas internas del portal (evita redirecciones abiertas). */
export function safeNextPath(next: string | null): string | null {
  if (!next) return null;
  if (!next.startsWith("/portal/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}
