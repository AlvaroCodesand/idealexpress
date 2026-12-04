import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "./db/connection";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionToken,
  loadSecret,
  readSessionToken,
  revokeSessionToken,
  type SessionInfo,
} from "./session";

export type { SessionInfo };

let secretCache: Buffer | undefined;
function secret(): Buffer {
  return (secretCache ??= loadSecret(path.dirname(getDb().name)));
}

/** Sesión válida de la solicitud, o null. */
export function getSession(request: NextRequest): SessionInfo | null {
  return readSessionToken(getDb(), request.cookies.get(SESSION_COOKIE)?.value, secret());
}

export function unauthorized(): NextResponse {
  return NextResponse.json({ success: false, error: "Sesión requerida" }, { status: 401 });
}

/** Pone la cookie de sesión del agente en la respuesta. */
export function attachSession(response: NextResponse, agenteId: string): boolean {
  const token = createSessionToken(getDb(), agenteId, secret());
  if (!token) return false;
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return true;
}

/** "Salir": cierra la sesión también en el servidor y borra la cookie del navegador. */
export function endSession(request: NextRequest, response: NextResponse): void {
  revokeSessionToken(getDb(), request.cookies.get(SESSION_COOKIE)?.value, secret());
  clearSession(response);
}

export function clearSession(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/**
 * IP del cliente. Nginx sobrescribe X-Real-IP con la IP real, por eso es la
 * que se usa; X-Forwarded-For puede traer valores puestos por el cliente.
 */
export function clientIp(request: NextRequest): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",").pop()!.trim();
  return "local";
}
