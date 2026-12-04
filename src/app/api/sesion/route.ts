import { NextRequest, NextResponse } from "next/server";
import { endSession, getSession, unauthorized } from "@/lib/auth";
import { ADMIN_LOGIN_ID, ADMIN_NOMBRE_PANTALLA } from "@/lib/session";
import { getAgentByIdFromDb } from "@/lib/db";

// GET: ¿quién tiene la sesión abierta? (para que la pantalla muestre su sucursal o, al
// administrador, el filtro de tiendas y sin captura)
export async function GET(request: NextRequest) {
  const session = getSession(request);
  if (!session) return unauthorized();
  if (session.rol === "admin") {
    return NextResponse.json({
      success: true,
      rol: "admin",
      data: { id: ADMIN_LOGIN_ID, storeName: ADMIN_NOMBRE_PANTALLA, nombre: session.nombre },
    });
  }
  return NextResponse.json({
    success: true,
    rol: "tienda",
    data: getAgentByIdFromDb(session.sucursalId),
  });
}

// DELETE: cerrar sesión
export async function DELETE(request: NextRequest) {
  const response = NextResponse.json({ success: true });
  endSession(request, response);
  return response;
}
