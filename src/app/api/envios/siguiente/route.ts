import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession, soloTiendas, unauthorized } from "@/lib/auth";
import { reserveFolioInDb } from "@/lib/db";
import { folioTokenSchema } from "@/lib/validation";

// POST: aparta el número de caja de la sucursal con sesión. Con el mismo token devuelve el mismo número.
export async function POST(request: NextRequest) {
  const session = getSession(request);
  if (!session) return unauthorized();
  if (session.rol !== "tienda") return soloTiendas();

  const body = await request.json().catch(() => null);
  const parsed = z.object({ token: folioTokenSchema }).safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Falta el identificador de la pantalla." }, { status: 400 });
  }

  const apartado = reserveFolioInDb(session.sucursalId, parsed.data.token);
  if (!apartado) {
    return NextResponse.json({ success: false, error: "Sucursal no encontrada" }, { status: 404 });
  }
  return NextResponse.json({ success: true, data: apartado });
}
