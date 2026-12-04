import { NextRequest, NextResponse } from "next/server";
import {
  ShipmentError,
  countShipmentsFromDb,
  createShipmentInDb,
  getAgentByIdFromDb,
  getAllShipmentsFromDb,
  getShipmentFromDb,
} from "@/lib/db";
import { getSession, soloTiendas, unauthorized } from "@/lib/auth";
import { folioTokenSchema, validateShipmentInput } from "@/lib/validation";
import { validarRango } from "@/lib/fechas";

// GET: Consultar un envío específico o buscar en el manifiesto general
/** Envíos por página en la lista del manifiesto. */
const POR_PAGINA = 25;

// Cada tienda ve solo sus envíos (decisión del 2026-12-04): la tienda sale de la sesión
// y lo que pida la URL se ignora. El administrador ve todas y puede filtrar con ?tienda=AG-xx.
// El QR de una caja va aparte (/api/cajas).
export async function GET(request: NextRequest) {
  const session = getSession(request);
  if (!session) return unauthorized();
  try {
    const searchParams = request.nextUrl.searchParams;
    const id = searchParams.get("id");
    const q = searchParams.get("q") || undefined;

    // De qué tienda(s) se consulta: undefined = todas (solo el administrador).
    let sucursal: string | undefined;
    if (session.rol === "tienda") {
      sucursal = session.sucursalId;
    } else {
      const pedida = searchParams.get("tienda");
      if (pedida && pedida !== "todos") {
        if (!getAgentByIdFromDb(pedida)) {
          return NextResponse.json({ success: false, error: "Tienda no encontrada" }, { status: 400 });
        }
        sucursal = pedida;
      }
    }

    if (id) {
      const shipment = getShipmentFromDb(id);
      // El de otra tienda responde igual que uno que no existe: no confirma que exista.
      if (!shipment || (session.rol === "tienda" && shipment.agentId !== session.sucursalId)) {
        return NextResponse.json(
          { success: false, error: "Envío no encontrado" },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, data: shipment });
    }

    // Descarga (?descarga=1): todos los envíos de la tienda, sin tope; con desde/hasta, solo esos días.
    if (searchParams.get("descarga") === "1") {
      const r = validarRango(searchParams.get("desde"), searchParams.get("hasta"));
      if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
      const todos = getAllShipmentsFromDb(undefined, sucursal, { rango: r.rango, limite: null });
      return NextResponse.json({ success: true, total: todos.length, data: todos });
    }

    // Lista en pantalla, de 25 en 25 ("Ver más" pide la siguiente con ?saltar=25, 50…),
    // con el total de envíos y de cajas que cumplen los filtros.
    const r = validarRango(searchParams.get("desde"), searchParams.get("hasta"));
    if (!r.ok) return NextResponse.json({ success: false, error: r.error }, { status: 400 });
    const saltar = Math.max(0, Number.parseInt(searchParams.get("saltar") ?? "0", 10) || 0);
    const shipments = getAllShipmentsFromDb(q, sucursal, { rango: r.rango, limite: POR_PAGINA, saltar });
    const conteo = countShipmentsFromDb(q, sucursal, r.rango);
    return NextResponse.json({
      success: true,
      total: conteo.envios,
      cajas: conteo.cajas,
      data: shipments,
    });
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "digest" in err && (err as { digest?: string }).digest === "NEXT_PRERENDER_INTERRUPTED") {
      throw err;
    }
    console.error("Error en GET /api/envios", err);
    return NextResponse.json(
      { success: false, error: "Error al consultar envíos" },
      { status: 500 }
    );
  }
}

// POST: Registrar un envío. El folio y las cajas los asigna el sistema.
export async function POST(request: NextRequest) {
  // La sucursal y el agente salen de la sesión; lo que diga el cuerpo se ignora.
  const session = getSession(request);
  if (!session) return unauthorized();
  if (session.rol !== "tienda") return soloTiendas();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "La solicitud no es un JSON válido." },
      { status: 400 }
    );
  }

  const parsed = validateShipmentInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, error: parsed.errors[0], errors: parsed.errors },
      { status: 400 }
    );
  }

  const folioToken = folioTokenSchema.safeParse((body as { folioToken?: unknown }).folioToken);

  try {
    const shipment = createShipmentInDb({
      ...parsed.value,
      sucursalId: session.sucursalId,
      agenteId: session.agenteId,
      folioToken: folioToken.success ? folioToken.data : undefined,
    });
    return NextResponse.json({
      success: true,
      message: "Envío registrado con éxito en la base de datos",
      data: shipment,
    });
  } catch (err) {
    if (err instanceof ShipmentError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    console.error("Error en POST /api/envios", err);
    return NextResponse.json(
      { success: false, error: "Error al registrar el envío en la base de datos" },
      { status: 500 }
    );
  }
}
