import { NextRequest, NextResponse } from "next/server";
import { getSession, unauthorized } from "@/lib/auth";
import { getTarifasCajaFromDb } from "@/lib/db";

// GET: precio sugerido por tamaño de caja (el total sigue capturándose a mano)
export async function GET(request: NextRequest) {
  if (!getSession(request)) return unauthorized();
  try {
    const data = getTarifasCajaFromDb();
    return NextResponse.json({ success: true, total: data.length, data });
  } catch (err) {
    console.error("Error en GET /api/tarifas", err);
    return NextResponse.json({ success: false, error: "Error al consultar tarifas" }, { status: 500 });
  }
}
