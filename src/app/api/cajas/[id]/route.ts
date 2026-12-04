import { NextRequest, NextResponse } from "next/server";
import { getSession, unauthorized } from "@/lib/auth";
import { getCajaDetalleFromDb } from "@/lib/db";

// GET: lo que se ve al escanear el QR de una caja. Requiere sesión.
// Fase 2: registrar cada escaneo (quién y cuándo) pasando session.agenteId como segundo argumento.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = getSession(request);
  if (!session) return unauthorized();

  try {
    const { id } = await params;
    const caja = getCajaDetalleFromDb(id);
    if (!caja) {
      return NextResponse.json({ success: false, error: "Caja no encontrada" }, { status: 404 });
    }
    return NextResponse.json({ success: true, data: caja });
  } catch (err) {
    console.error("Error en GET /api/cajas/[id]", err);
    return NextResponse.json(
      { success: false, error: "Error al consultar la caja" },
      { status: 500 }
    );
  }
}
