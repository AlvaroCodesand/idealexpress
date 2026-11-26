import { NextRequest, NextResponse } from "next/server";
import { attachSession, clientIp } from "@/lib/auth";
import { authenticateAgentInDb, getAllAgentsFromDb } from "@/lib/db";
import { getLoginLimiter } from "@/lib/rate-limit";

// GET: directorio público de sucursales (nunca incluye PINs)
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const onlyActive = searchParams.get("all") !== "true";

    const agents = getAllAgentsFromDb(onlyActive);

    return NextResponse.json({
      success: true,
      total: agents.length,
      data: agents,
    });
  } catch (err: unknown) {
    if (
      typeof err === "object" &&
      err !== null &&
      "digest" in err &&
      (err as { digest?: string }).digest === "NEXT_PRERENDER_INTERRUPTED"
    ) {
      throw err;
    }
    console.error("Error en GET /api/agentes", err);
    return NextResponse.json(
      { success: false, error: "Error al consultar agentes" },
      { status: 500 }
    );
  }
}

// POST: login. Valida el PIN en el servidor y abre la sesión con una cookie httpOnly.
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "La solicitud no es un JSON válido." },
      { status: 400 }
    );
  }

  const { agentId, pin } = (body ?? {}) as { agentId?: unknown; pin?: unknown };
  if (typeof agentId !== "string" || typeof pin !== "string" || !agentId || !pin.trim()) {
    return NextResponse.json(
      { success: false, error: "Faltan credenciales requeridas" },
      { status: 400 }
    );
  }

  try {
    const limiter = getLoginLimiter();
    const key = `${clientIp(request)}|${agentId}`;
    const lock = limiter.check(key);
    if (lock.blocked) {
      const minutes = Math.ceil(lock.retryAfterSec / 60);
      return NextResponse.json(
        { success: false, error: `Demasiados intentos. Intenta de nuevo en ${minutes} min.` },
        { status: 429, headers: { "Retry-After": String(lock.retryAfterSec) } }
      );
    }

    const auth = authenticateAgentInDb(agentId, pin);
    if (!auth) {
      limiter.fail(key);
      return NextResponse.json(
        { success: false, error: "Clave de acceso (PIN) incorrecta" },
        { status: 401 }
      );
    }
    limiter.reset(key);

    const response = NextResponse.json({
      success: true,
      message: "Autenticación exitosa",
      data: auth.agent,
    });
    if (!attachSession(response, auth.agenteId)) {
      return NextResponse.json(
        { success: false, error: "No se pudo abrir la sesión" },
        { status: 500 }
      );
    }
    return response;
  } catch (err: unknown) {
    console.error("Error en POST /api/agentes", err);
    return NextResponse.json(
      { success: false, error: "Error en el servidor de autenticación" },
      { status: 500 }
    );
  }
}
