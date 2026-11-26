import { NextRequest, NextResponse } from "next/server";
import { clearSession, getSession, unauthorized } from "@/lib/auth";
import { getAgentByIdFromDb } from "@/lib/db";

// GET: ¿quién tiene la sesión abierta? (para que la pantalla muestre su sucursal)
export async function GET(request: NextRequest) {
  const session = getSession(request);
  if (!session) return unauthorized();
  return NextResponse.json({
    success: true,
    data: getAgentByIdFromDb(session.sucursalId),
  });
}

// DELETE: cerrar sesión
export async function DELETE() {
  const response = NextResponse.json({ success: true });
  clearSession(response);
  return response;
}
