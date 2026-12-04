import fs from "node:fs";
import { NextRequest } from "next/server";
import type Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeTempDir, validBody } from "./helpers/fixtures";

/**
 * Pruebas de las rutas de la API tal como las usa el portal: se llaman los
 * handlers con solicitudes reales (cookies incluidas) sobre una base temporal.
 */
const SECRET = "t".repeat(40);
const PIN = "ideal2026";
const globals = globalThis as unknown as {
  idealDb?: Database.Database;
  idealLoginLimiter?: unknown;
};

let cleanup: () => void;
let routes: {
  agentes: typeof import("@/app/api/agentes/route");
  sesion: typeof import("@/app/api/sesion/route");
  envios: typeof import("@/app/api/envios/route");
  historial: typeof import("@/app/api/historial/route");
  cajas: typeof import("@/app/api/cajas/[id]/route");
  tarifas: typeof import("@/app/api/tarifas/route");
};

beforeEach(async () => {
  const tmp = makeTempDir();
  cleanup = tmp.cleanup;
  process.env.DATA_DIR = tmp.dir;
  process.env.SESSION_SECRET = SECRET;
  globals.idealDb = undefined;
  globals.idealLoginLimiter = undefined;
  const { vi } = await import("vitest");
  vi.resetModules();
  routes = {
    agentes: await import("@/app/api/agentes/route"),
    sesion: await import("@/app/api/sesion/route"),
    envios: await import("@/app/api/envios/route"),
    historial: await import("@/app/api/historial/route"),
    cajas: await import("@/app/api/cajas/[id]/route"),
    tarifas: await import("@/app/api/tarifas/route"),
  };
});

afterEach(() => {
  globals.idealDb?.close();
  globals.idealDb = undefined;
  cleanup();
});

interface Opts {
  cookie?: string;
  body?: unknown;
  rawBody?: string;
  ip?: string;
}

function req(method: string, url: string, opts: Opts = {}): NextRequest {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip) headers["x-real-ip"] = opts.ip;
  let body: string | undefined;
  if (opts.rawBody !== undefined) body = opts.rawBody;
  else if (opts.body !== undefined) body = JSON.stringify(opts.body);
  if (body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`http://localhost${url}`, { method, headers, body });
}

const login = (agentId = "AG-01", pin = PIN, ip?: string) =>
  routes.agentes.POST(req("POST", "/api/agentes", { body: { agentId, pin }, ip }));

async function sessionCookie(agentId = "AG-01", pin = PIN): Promise<string> {
  const res = await login(agentId, pin);
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = /ie_session=([^;]+)/.exec(setCookie);
  expect(match).not.toBeNull();
  return `ie_session=${match![1]}`;
}

const json = async (res: Response) => (await res.json()) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const cajaParams = (id: string) => ({ params: Promise.resolve({ id }) });

describe("E. login y sesión", () => {
  it("E1: PIN correcto → cookie httpOnly firmada y la sucursal, sin PIN en la respuesta", async () => {
    const res = await login();
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^ie_session=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=lax/i);
    expect(setCookie).toMatch(/Path=\//);
    expect(setCookie).toMatch(/Max-Age=43200/);

    const body = await json(res);
    expect(body.success).toBe(true);
    expect(body.data.id).toBe("AG-01");
    expect(body.data.pin).toBe("");
    // El token no viaja en el cuerpo, solo en la cookie.
    expect(JSON.stringify(body)).not.toContain(setCookie.split(";")[0].split("=")[1]);
  });

  it("E2: PIN incorrecto → 401 y sin cookie", async () => {
    const res = await login("AG-01", "INCORRECTO");
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect((await json(res)).error).toMatch(/incorrecta/);
  });

  it("login con datos inválidos → 400, no 500", async () => {
    for (const body of [{}, { agentId: "AG-01" }, { pin: "x" }, { agentId: 5, pin: 6 }, null]) {
      const res = await routes.agentes.POST(req("POST", "/api/agentes", { body }));
      expect(res.status).toBe(400);
    }
    const broken = await routes.agentes.POST(req("POST", "/api/agentes", { rawBody: "{nope" }));
    expect(broken.status).toBe(400);
  });

  it("E9: 5 PINs malos bloquean ese origen y esa sucursal; otros no se afectan", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await login("AG-01", `MALO${i}`, "10.0.0.1")).status).toBe(401);
    }
    const blocked = await login("AG-01", PIN, "10.0.0.1"); // ni el PIN correcto entra bloqueado
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await json(blocked)).error).toMatch(/Demasiados intentos/);

    expect((await login("AG-01", PIN, "10.0.0.2")).status).toBe(200); // otra IP
    expect((await login("AG-02", "MALO", "10.0.0.1")).status).toBe(401); // otra sucursal, sin bloqueo
  });

  it("un acierto reinicia la cuenta de fallos", async () => {
    for (let i = 0; i < 4; i++) await login("AG-01", "MALO", "10.0.0.3");
    expect((await login("AG-01", PIN, "10.0.0.3")).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await login("AG-01", "MALO", "10.0.0.3")).status).toBe(401);
  });

  it("GET /api/sesion devuelve la sucursal con sesión y 401 sin ella", async () => {
    const cookie = await sessionCookie();
    const ok = await routes.sesion.GET(req("GET", "/api/sesion", { cookie }));
    expect(ok.status).toBe(200);
    expect((await json(ok)).data.id).toBe("AG-01");
    expect((await routes.sesion.GET(req("GET", "/api/sesion"))).status).toBe(401);
  });

  it("E10: cerrar sesión borra la cookie", async () => {
    const res = await routes.sesion.DELETE(req("DELETE", "/api/sesion"));
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^ie_session=;/);
    expect(setCookie).toMatch(/Max-Age=0/);
  });

  it("E10b: después de Salir, una copia de la cookie ya no sirve; otra sesión de la misma tienda sigue", async () => {
    const cookie = await sessionCookie();
    const otra = await sessionCookie();
    expect((await routes.sesion.GET(req("GET", "/api/sesion", { cookie }))).status).toBe(200);
    await routes.sesion.DELETE(req("DELETE", "/api/sesion", { cookie }));
    expect((await routes.sesion.GET(req("GET", "/api/sesion", { cookie }))).status).toBe(401);
    expect((await routes.envios.GET(req("GET", "/api/envios", { cookie }))).status).toBe(401);
    expect((await routes.sesion.GET(req("GET", "/api/sesion", { cookie: otra }))).status).toBe(200);
  });

  it("E7: cookie alterada, inventada o de otro secreto → 401", async () => {
    const cookie = await sessionCookie();
    const token = cookie.split("=")[1];
    for (const bad of [`ie_session=${token}x`, `ie_session=${token.slice(0, -3)}AAA`, "ie_session=basura", "ie_session="]) {
      expect((await routes.sesion.GET(req("GET", "/api/sesion", { cookie: bad }))).status).toBe(401);
    }
  });

  it("cambiar el PIN o desactivar al agente cierra la sesión abierta", async () => {
    const cookie = await sessionCookie();
    const db = globals.idealDb!;
    expect((await routes.sesion.GET(req("GET", "/api/sesion", { cookie }))).status).toBe(200);

    const { hashPin } = await import("@/lib/pin");
    db.prepare("UPDATE agentes SET pin_hash = ?").run(hashPin("OTROPIN12"));
    expect((await routes.sesion.GET(req("GET", "/api/sesion", { cookie }))).status).toBe(401);
  });
});

describe("E5/E6. rutas protegidas y públicas", () => {
  it("E5: sin sesión, las rutas con datos responden 401 y no devuelven nada", async () => {
    const checks = await Promise.all([
      routes.envios.GET(req("GET", "/api/envios")),
      routes.envios.GET(req("GET", "/api/envios?id=CM-1")),
      routes.envios.POST(req("POST", "/api/envios", { body: validBody({ termsAccepted: true }) })),
      routes.historial.GET(req("GET", "/api/historial?q=414")),
      routes.cajas.GET(req("GET", "/api/cajas/x"), cajaParams("x")),
      routes.tarifas.GET(req("GET", "/api/tarifas")),
    ]);
    for (const res of checks) {
      expect(res.status).toBe(401);
      const body = await json(res);
      expect(body.success).toBe(false);
      expect(body.data).toBeUndefined();
    }
  });

  it("E6: el directorio de sucursales es público y nunca trae PINs", async () => {
    const res = await routes.agentes.GET(req("GET", "/api/agentes"));
    const body = await json(res);
    expect(res.status).toBe(200);
    expect(body.total).toBe(15);
    expect(body.data.every((a: { pin: string }) => a.pin === "")).toBe(true);
    const all = await json(await routes.agentes.GET(req("GET", "/api/agentes?all=true")));
    expect(all.total).toBe(20);
    expect(JSON.stringify(all)).not.toContain(PIN);
  });
});

describe("captura con sesión", () => {
  it("E8: la sucursal y el agente salen de la sesión, no del cuerpo", async () => {
    const cookie = await sessionCookie("AG-01");
    const body = validBody({ agentId: "AG-02", sucursalId: "AG-02", agenteId: "otro" });
    const res = await routes.envios.POST(req("POST", "/api/envios", { cookie, body }));
    expect(res.status).toBe(200);

    const data = (await json(res)).data;
    expect(data.folio).toBe("CM-20001"); // prefijo de AG-01, no de AG-02
    expect(data.agentId).toBe("AG-01");
    const row = globals.idealDb!
      .prepare("SELECT sucursal_id, agente_id FROM envios WHERE id = ?")
      .get(data.id);
    expect(row).toEqual({ sucursal_id: "AG-01", agente_id: "LG-PRUEBA-AG-01" });
  });

  it("rechaza sin términos o con un JSON roto, con 400 y el motivo", async () => {
    const cookie = await sessionCookie();
    const noTerms = await routes.envios.POST(
      req("POST", "/api/envios", { cookie, body: validBody({ termsAccepted: false }) })
    );
    expect(noTerms.status).toBe(400);
    expect((await json(noTerms)).error).toMatch(/términos/);
    const broken = await routes.envios.POST(req("POST", "/api/envios", { cookie, rawBody: "{nope" }));
    expect(broken.status).toBe(400);
  });

  it("all=true sirve para los menús: incluye tiendas ocultas pero sin contacto, domicilio ni teléfono", async () => {
    const publico = await json(await routes.agentes.GET(req("GET", "/api/agentes")));
    const menu = await json(await routes.agentes.GET(req("GET", "/api/agentes?all=true")));
    const oculta = (lista: Record<string, any>) => (lista.data as { id: string }[]).find((a) => a.id === "AG-16");  // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(oculta(publico)).toBeUndefined();
    expect(oculta(menu)).toMatchObject({ storeName: "La Tiendita", phone: "", address: "", contactName: "", hours: "" });
    for (const a of menu.data) expect(a).toMatchObject({ phone: "", address: "", pin: "" });
  });

  it("un agentId o PIN enorme se rechaza con 400 antes de registrarlo", async () => {
    const res = await routes.agentes.POST(
      req("POST", "/api/agentes", { body: { agentId: "A".repeat(5000), pin: "x" } })
    );
    expect(res.status).toBe(400);
  });

  it("el historial sugiere remitentes y destinatarios previos", async () => {
    const cookie = await sessionCookie();
    await routes.envios.POST(req("POST", "/api/envios", { cookie, body: validBody() }));
    const res = await json(await routes.historial.GET(req("GET", "/api/historial?q=4147663746", { cookie })));
    expect(res.total).toBe(1);
    expect(res.data[0].recipients[0].fullName).toBe("José Daniel Reyes");
  });

  it("el catálogo de tarifas responde con los 8 tamaños", async () => {
    const cookie = await sessionCookie();
    const res = await json(await routes.tarifas.GET(req("GET", "/api/tarifas", { cookie })));
    expect(res.total).toBe(8);
    expect(res.data.find((t: { medidas: string }) => t.medidas === "18x18x18").precioUSD).toBe(149);
  });
});

describe("cada tienda ve solo sus envíos", () => {
  it("el manifiesto y la consulta por id no entregan envíos de otra tienda; el QR sí abre", async () => {
    const db = globals.idealDb ?? (await import("@/lib/db/connection")).getDb();
    const { hashPin } = await import("@/lib/pin");
    db.prepare("INSERT INTO agentes (id, sucursal_id, nombre, pin_hash) VALUES (?, ?, ?, ?)").run(
      "LG-PRUEBA-AG-02", "AG-02", "Prueba AG-02", hashPin("otra2026")
    );
    const c1 = await sessionCookie("AG-01");
    const c2 = await sessionCookie("AG-02", "otra2026");
    const propio = (await json(await routes.envios.POST(req("POST", "/api/envios", { cookie: c1, body: validBody() })))).data;
    const ajeno = (await json(await routes.envios.POST(req("POST", "/api/envios", { cookie: c2, body: validBody() })))).data;

    // Pedir "todas" o la otra tienda en la URL no sirve: solo sale lo de la sesión.
    const ids = async (url: string) =>
      (await json(await routes.envios.GET(req("GET", url, { cookie: c1 })))).data.map((s: { id: string }) => s.id);
    for (const url of ["/api/envios", "/api/envios?agentId=todos", "/api/envios?agentId=AG-02"]) {
      expect(await ids(url)).toEqual([propio.id]);
    }
    expect(await ids(`/api/envios?q=${ajeno.folio}`)).toEqual([]);
    // Por id o por folio, el de otra tienda es 404 (igual que uno que no existe).
    expect((await routes.envios.GET(req("GET", `/api/envios?id=${propio.id}`, { cookie: c1 }))).status).toBe(200);
    expect((await routes.envios.GET(req("GET", `/api/envios?id=${ajeno.id}`, { cookie: c1 }))).status).toBe(404);
    expect((await routes.envios.GET(req("GET", `/api/envios?id=${ajeno.folio}`, { cookie: c1 }))).status).toBe(404);
    // El QR de una caja de otra tienda sí se puede consultar (bodega, camión).
    const cajaAjena = db.prepare("SELECT id FROM cajas WHERE envio_id = ?").get(ajeno.id) as { id: string };
    expect((await routes.cajas.GET(req("GET", `/api/cajas/${cajaAjena.id}`, { cookie: c1 }), cajaParams(cajaAjena.id))).status).toBe(200);
  });
});

describe("administrador", () => {
  async function adminCookie(pin = "admin-prueba-2026"): Promise<string> {
    const res = await login("ADMIN", pin);
    expect(res.status).toBe(200);
    return `ie_session=${/ie_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]}`;
  }
  async function preparar() {
    const db = globals.idealDb ?? (await import("@/lib/db/connection")).getDb();
    const { hashPin } = await import("@/lib/pin");
    db.prepare("INSERT INTO administradores (id, nombre, pin_hash) VALUES ('ADM-01', 'Lawrence', ?)").run(hashPin("admin-prueba-2026"));
    db.prepare("INSERT INTO agentes (id, sucursal_id, nombre, pin_hash) VALUES ('LG-PRUEBA-AG-02', 'AG-02', 'Prueba AG-02', ?)").run(hashPin("otra2026"));
    const c1 = await sessionCookie("AG-01");
    const c2 = await sessionCookie("AG-02", "otra2026");
    const e1 = (await json(await routes.envios.POST(req("POST", "/api/envios", { cookie: c1, body: validBody() })))).data;
    const e2 = (await json(await routes.envios.POST(req("POST", "/api/envios", { cookie: c2, body: validBody() })))).data;
    return { c1, e1, e2 };
  }

  it("entra con su PIN; con un PIN de tienda o uno equivocado no", async () => {
    await preparar();
    expect((await login("ADMIN", PIN)).status).toBe(401); // el PIN de prueba de la tienda no abre el administrador
    expect((await login("ADMIN", "nada-que-ver")).status).toBe(401);
    const res = await login("ADMIN", "admin-prueba-2026");
    expect((await json(res)).rol).toBe("admin");
    const sesion = await json(await routes.sesion.GET(req("GET", "/api/sesion", { cookie: await adminCookie() })));
    expect(sesion).toMatchObject({ rol: "admin", data: { id: "ADMIN", storeName: "Ideal Express (Administración)" } });
  });

  it("ve todas las tiendas, filtra por una y abre cualquier envío", async () => {
    const { e1, e2 } = await preparar();
    const cookie = await adminCookie();
    const ids = async (qs: string) =>
      (await json(await routes.envios.GET(req("GET", `/api/envios${qs}`, { cookie })))).data.map((s: { id: string }) => s.id).sort();
    expect(await ids("")).toEqual([e1.id, e2.id].sort());
    expect(await ids("?tienda=todos")).toEqual([e1.id, e2.id].sort());
    expect(await ids("?tienda=AG-02")).toEqual([e2.id]);
    expect((await routes.envios.GET(req("GET", "/api/envios?tienda=NO-EXISTE", { cookie }))).status).toBe(400);
    const desc = await json(await routes.envios.GET(req("GET", "/api/envios?descarga=1&tienda=AG-01", { cookie })));
    expect(desc.data.map((s: { id: string }) => s.id)).toEqual([e1.id]);
    for (const e of [e1, e2]) {
      expect((await routes.envios.GET(req("GET", `/api/envios?id=${e.id}`, { cookie }))).status).toBe(200);
    }
  });

  it("no captura ni aparta números (403)", async () => {
    await preparar();
    const cookie = await adminCookie();
    const post = await routes.envios.POST(req("POST", "/api/envios", { cookie, body: validBody() }));
    expect(post.status).toBe(403);
    const sig = await import("@/app/api/envios/siguiente/route");
    expect((await sig.POST(req("POST", "/api/envios/siguiente", { cookie, body: { token: "token-de-prueba-1" } }))).status).toBe(403);
  });

  it("una tienda no puede pedir otra con ?tienda=; Salir cierra la sesión del administrador", async () => {
    const { c1, e1 } = await preparar();
    const ids = (await json(await routes.envios.GET(req("GET", "/api/envios?tienda=AG-02", { cookie: c1 })))).data.map(
      (s: { id: string }) => s.id
    );
    expect(ids).toEqual([e1.id]);
    const cookie = await adminCookie();
    await routes.sesion.DELETE(req("DELETE", "/api/sesion", { cookie }));
    expect((await routes.envios.GET(req("GET", "/api/envios", { cookie }))).status).toBe(401);
  });
});

describe("descarga del manifiesto por fechas", () => {
  it("sin fechas baja todo lo de la tienda (sin tope de 100); con fechas, solo esos días; valida el rango", async () => {
    const cookie = await sessionCookie("AG-01");
    const db = globals.idealDb!;
    const ins = db.prepare(
      "INSERT INTO envios_historicos (hoja, fila, sucursal_id, numero_caja, fecha_dejo, estatus, fila_json) VALUES ('P', ?, ?, ?, ?, 'Entregado', '{}')"
    );
    for (let i = 1; i <= 130; i++) ins.run(i, "AG-01", `CM-${i}`, `2026-0${1 + (i % 3)}-15`); // ene, feb y mar
    ins.run(500, "AG-01", "CM-500", null); // sin fecha
    ins.run(501, "AG-02", "R-501", "2026-01-15"); // otra tienda
    const propio = (await json(await routes.envios.POST(req("POST", "/api/envios", { cookie, body: validBody() })))).data;

    const bajar = async (qs: string) => routes.envios.GET(req("GET", `/api/envios?descarga=1${qs}`, { cookie }));
    const todo = await json(await bajar(""));
    expect(todo.total).toBe(132); // 130 + sin fecha + el de hoy; nada de AG-02
    // En pantalla va de 25 en 25, con el total de envíos y de cajas; "Ver más" pide la siguiente página.
    const p1 = await json(await routes.envios.GET(req("GET", "/api/envios", { cookie })));
    expect(p1.data).toHaveLength(25);
    expect(p1.total).toBe(132);
    expect(p1.cajas).toBe(132); // el del sistema lleva 1 caja; los del Excel sin cantidad cuentan 1
    const ultima = await json(await routes.envios.GET(req("GET", "/api/envios?saltar=125", { cookie })));
    expect(ultima.data).toHaveLength(7);
    const vistos = new Set<string>();
    for (let saltar = 0; saltar < 132; saltar += 25) {
      const pag = await json(await routes.envios.GET(req("GET", `/api/envios?saltar=${saltar}`, { cookie })));
      pag.data.forEach((s: { id: string }) => vistos.add(s.id));
    }
    expect(vistos.size).toBe(132); // sin repetir ni saltarse ninguno

    const enero = await json(await bajar("&desde=2026-01-01&hasta=2026-01-31"));
    expect(enero.total).toBe(43);
    expect(enero.data.every((s: { agentId: string }) => s.agentId === "AG-01")).toBe(true);
    const { hoyEnTiendas } = await import("@/lib/fechas");
    const hoy = await json(await bajar(`&desde=${hoyEnTiendas()}`));
    expect(hoy.data.map((s: { id: string }) => s.id)).toEqual([propio.id]);

    // La lista en pantalla usa las mismas fechas (con su tope de 100) y se combina con el buscador.
    const lista = async (qs: string) => json(await routes.envios.GET(req("GET", `/api/envios?${qs}`, { cookie })));
    const ene = await lista("desde=2026-01-01&hasta=2026-01-31");
    expect(ene.data).toHaveLength(25);
    expect(ene.total).toBe(43);
    expect((await lista("desde=2026-01-01&hasta=2026-01-31&q=CM-3")).data.map((s: { folio: string }) => s.folio)).toContain("CM-3");
    expect((await lista("desde=2026-02-01&hasta=2026-02-28&q=CM-3")).data.map((s: { folio: string }) => s.folio)).not.toContain("CM-3");
    expect((await routes.envios.GET(req("GET", "/api/envios?desde=2999-01-01", { cookie }))).status).toBe(400);

    for (const [qs, msg] of [
      ["&desde=2999-01-01", /después de hoy/],
      ["&hasta=2999-01-01", /después de hoy/],
      ["&desde=2026-03-01&hasta=2026-01-01", /Desde.*Hasta/],
      ["&desde=2026-02-30", /no es válida/],
      ["&desde=basura", /no es válida/],
    ] as const) {
      const res = await bajar(qs);
      expect(res.status).toBe(400);
      expect((await json(res)).error).toMatch(msg);
    }
  });
});

describe("cajas y escaneo del QR", () => {
  async function crearEnvio(cookie: string, cajas: number) {
    const res = await routes.envios.POST(
      req("POST", "/api/envios", { cookie, body: validBody({ cantidadCajas: cajas }) })
    );
    return (await json(res)).data as { id: string; boxes: Array<{ id: string; code: string }> };
  }

  it("el QR es un identificador opaco: no contiene datos personales", async () => {
    const cookie = await sessionCookie();
    const envio = await crearEnvio(cookie, 2);
    for (const b of envio.boxes) {
      expect(b.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      for (const secret of ["Reyes", "4147663746", "Mineral", "Hidalgo", "Acámbaro"]) {
        expect(b.id).not.toContain(secret);
      }
    }
  });

  it("al escanear con sesión se ve el detalle y no se guarda el escaneo (historial: fase 2)", async () => {
    const cookie = await sessionCookie();
    const envio = await crearEnvio(cookie, 3);
    const segunda = envio.boxes[1];

    const first = await json(await routes.cajas.GET(req("GET", `/api/cajas/${segunda.id}`, { cookie }), cajaParams(segunda.id)));
    expect(first.success).toBe(true);
    expect(first.data.codigo).toBe("CM-20001-2");
    expect(first.data.secuencia).toBe(2);
    expect(first.data.totalCajas).toBe(3);
    expect(first.data.hermanas.map((h: { codigo: string }) => h.codigo)).toEqual(["CM-20001-1", "CM-20001-2", "CM-20001-3"]);
    expect(first.data.shipment.recipient.fullName).toBe("José Daniel Reyes");
    // Registro de origen: la tienda donde se capturó.
    expect(first.data.shipment.agentName).toBeTruthy();
    expect(first.data.escaneos).toHaveLength(0);

    await routes.cajas.GET(req("GET", `/api/cajas/${segunda.id}`, { cookie }), cajaParams(segunda.id));
    expect(globals.idealDb!.prepare("SELECT COUNT(*) AS c FROM caja_eventos").get()).toEqual({ c: 0 });
  });

  it("una caja que no existe responde 404 y no registra nada", async () => {
    const cookie = await sessionCookie();
    const res = await routes.cajas.GET(req("GET", "/api/cajas/no-existe", { cookie }), cajaParams("no-existe"));
    expect(res.status).toBe(404);
    expect(globals.idealDb!.prepare("SELECT COUNT(*) AS c FROM caja_eventos").get()).toEqual({ c: 0 });
  });

  it("sin sesión no se ve nada ni se registra el escaneo", async () => {
    const cookie = await sessionCookie();
    const envio = await crearEnvio(cookie, 1);
    const res = await routes.cajas.GET(req("GET", `/api/cajas/${envio.boxes[0].id}`), cajaParams(envio.boxes[0].id));
    expect(res.status).toBe(401);
    expect(JSON.stringify(await json(res))).not.toContain("Reyes");
    expect(globals.idealDb!.prepare("SELECT COUNT(*) AS c FROM caja_eventos").get()).toEqual({ c: 0 });
  });
});

describe("secreto de sesión generado automáticamente", () => {
  it("sin SESSION_SECRET se crea session.secret junto a la base y la sesión funciona", async () => {
    delete process.env.SESSION_SECRET;
    const { vi } = await import("vitest");
    vi.resetModules();
    globals.idealDb?.close();
    globals.idealDb = undefined;
    const agentes = await import("@/app/api/agentes/route");
    const sesion = await import("@/app/api/sesion/route");

    const res = await agentes.POST(req("POST", "/api/agentes", { body: { agentId: "AG-01", pin: PIN } }));
    expect(res.status).toBe(200);
    const cookie = `ie_session=${/ie_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "")![1]}`;
    expect((await sesion.GET(req("GET", "/api/sesion", { cookie }))).status).toBe(200);
    expect(fs.existsSync(`${process.env.DATA_DIR}/session.secret`)).toBe(true);
  });
});
