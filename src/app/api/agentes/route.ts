import { NextRequest, NextResponse } from "next/server";
import { attachSession, clientIp } from "@/lib/auth";
import { authenticateAdminInDb, authenticateAgentInDb, getAllAgentsFromDb } from "@/lib/db";
import { ADMIN_LOGIN_ID, ADMIN_NOMBRE_PANTALLA } from "@/lib/session";
import { getLoginLimiter } from "@/lib/rate-limit";

// GET: directorio público de sucursales (nunca incluye PINs)
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const onlyActive = searchParams.get("all") !== "true";

    // `all=true` es para los menús de sucursal (login y filtros): incluye las que no salen en el
    // directorio público, así que solo se devuelve lo que un menú necesita, sin contacto ni domicilio.
    const agents = onlyActive
      ? getAllAgentsFromDb(true)
      : getAllAgentsFromDb(false).map((a) => ({
          id: a.id,
          pin: "",
          storeName: a.storeName,
          contactName: "",
          address: "",
          city: a.city,
          state: a.state,
          zip: "",
          phone: "",
          hours: "",
          lat: 0,
          lng: 0,
        }));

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

  // Un agentId o PIN enorme solo puede ser un abuso: se rechaza antes de registrarlo o contarlo.
  if (agentId.length > 64 || pin.length > 128) {
    return NextResponse.json({ success: false, error: "Credenciales inválidas" }, { status: 400 });
  }

  try {
    const limiter = getLoginLimiter();
    const key = `${clientIp(request)}|${agentId}`;
    const lock = limiter.check(key);
    if (lock.blocked) {
      console.warn(JSON.stringify({ evento: "login_bloqueado", agente: agentId, ip: clientIp(request) }));
      const minutes = Math.ceil(lock.retryAfterSec / 60);
      return NextResponse.json(
        { success: false, error: `Demasiados intentos. Intenta de nuevo en ${minutes} min.` },
        { status: 429, headers: { "Retry-After": String(lock.retryAfterSec) } }
      );
    }

    // El administrador entra eligiendo "Ideal Express (Administración)" con su propio PIN.
    if (agentId === ADMIN_LOGIN_ID) {
      const adminId = authenticateAdminInDb(pin);
      if (!adminId) {
        limiter.fail(key);
        console.warn(JSON.stringify({ evento: "login_fallido", agente: agentId, ip: clientIp(request) }));
        return NextResponse.json({ success: false, error: "Clave de acceso (PIN) incorrecta" }, { status: 401 });
      }
      limiter.reset(key);
      console.info(JSON.stringify({ evento: "login_ok", admin: adminId, ip: clientIp(request) }));
      const response = NextResponse.json({
        success: true,
        message: "Autenticación exitosa",
        rol: "admin",
        data: { id: ADMIN_LOGIN_ID, storeName: ADMIN_NOMBRE_PANTALLA },
      });
      if (!attachSession(response, adminId, "admin")) {
        return NextResponse.json({ success: false, error: "No se pudo abrir la sesión" }, { status: 500 });
      }
      return response;
    }

    const auth = authenticateAgentInDb(agentId, pin);
    if (!auth) {
      limiter.fail(key);
      console.warn(JSON.stringify({ evento: "login_fallido", agente: agentId, ip: clientIp(request) }));
      return NextResponse.json(
        { success: false, error: "Clave de acceso (PIN) incorrecta" },
        { status: 401 }
      );
    }
    limiter.reset(key);
    console.info(JSON.stringify({ evento: "login_ok", agente: auth.agenteId, ip: clientIp(request) }));

    const response = NextResponse.json({
      success: true,
      message: "Autenticación exitosa",
      rol: "tienda",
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
