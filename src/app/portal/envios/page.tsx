"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { Shipment } from "@/types";
import { useRouter } from "next/navigation";
import { ACTIVE_AGENT_KEY, apiFetch, avisarSalida } from "@/lib/apiClient";
import { csvRow } from "@/lib/csv";
import { hoyEnTiendas, validarRango } from "@/lib/fechas";
import {
  Search,
  Plus,
  LogOut,
  Printer,
  FileSpreadsheet,
  Package,
} from "lucide-react";

export default function ManifiestoEnviosPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [total, setTotal] = useState({ envios: 0, cajas: 0 });
  const [loading, setLoading] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  // Las fechas filtran la lista en pantalla y la descarga (vacío = sin límite; tope: hoy).
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  // El administrador ve todas las tiendas y puede elegir una; la tienda solo ve la suya.
  const [rol, setRol] = useState<"tienda" | "admin" | null>(null);
  const [tienda, setTienda] = useState("todos");
  const [tiendas, setTiendas] = useState<Array<{ id: string; storeName: string; city: string }>>([]);
  const router = useRouter();

  useEffect(() => {
    apiFetch("/api/sesion")
      .then((r) => r.json())
      .then((json) => {
        if (json.rol !== "admin") {
          setRol("tienda");
          return;
        }
        setRol("admin");
        fetch("/api/agentes?all=true")
          .then((r) => r.json())
          .then((a) => Array.isArray(a.data) && setTiendas(a.data))
          .catch(() => {});
      })
      .catch(() => {});
  }, []);

  // Cada tienda ve solo sus envíos: la tienda la pone el servidor según la sesión.
  // Llega de 25 en 25; "Ver más" pide la siguiente página y la agrega abajo.
  const loadShipments = async (q: string, d: string, h: string, t: string, saltar = 0) => {
    if (saltar === 0) setLoading(true);
    else setCargandoMas(true);
    try {
      const url = `/api/envios?${new URLSearchParams({ q, desde: d, hasta: h, tienda: t, saltar: String(saltar) })}`;
      const res = await apiFetch(url);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setShipments((prev) => (saltar === 0 ? json.data : [...prev, ...json.data]));
        setTotal({ envios: json.total ?? 0, cajas: json.cajas ?? 0 });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setCargandoMas(false);
    }
  };

  useEffect(() => {
    // Con un rango inválido no se consulta; el aviso lo muestra el bloque de fechas.
    if (!validarRango(desde, hasta).ok) return;
    const timer = setTimeout(() => {
      loadShipments(searchQuery, desde, hasta, tienda);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery, desde, hasta, tienda]);

  const salir = async () => {
    avisarSalida();
    try {
      await fetch("/api/sesion", { method: "DELETE", credentials: "same-origin" });
    } finally {
      localStorage.removeItem(ACTIVE_AGENT_KEY);
      router.push("/portal");
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-3 sm:space-y-6">
      {/* HEADER PRINCIPAL */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-stone-200 shadow-xs flex flex-row items-center justify-between gap-3">
        <div>
          <div className="hidden sm:flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3E5C10]"></span>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0E283F]">
              CONTROL CENTRAL DE CARGA
            </span>
          </div>
          <h1 className="text-lg leading-tight sm:text-3xl font-display font-black text-[#0E283F]">
            Manifiesto y Cajas Registradas
          </h1>
        </div>

        <div className="shrink-0">
          {rol === "tienda" && (
            <Link
              href="/portal/captura"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3 bg-[#0E283F] hover:bg-[#183D61] text-white font-bold rounded-xl text-xs uppercase tracking-wider transition shadow-sm active:scale-95"
            >
              <Plus size={16} className="text-[#8FB838]" />
              <span>Nueva Captura</span>
            </Link>
          )}
          {rol === "admin" && (
            <button
              type="button"
              onClick={salir}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 sm:px-6 sm:py-3 border border-stone-300 bg-white hover:bg-stone-50 text-[#0E283F] font-bold rounded-xl text-xs uppercase tracking-wider transition"
            >
              <LogOut size={16} />
              <span>Salir</span>
            </button>
          )}
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-stone-200 shadow-xs space-y-3 sm:space-y-4">
        <div className="flex flex-col md:flex-row items-center gap-4">
          <div className="relative flex-1 w-full">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar caja, nombre o ciudad"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 sm:py-3 text-xs sm:text-sm border-2 border-stone-200 focus:border-[#0E283F] rounded-xl bg-[#FAF8F5] focus:outline-hidden font-medium text-slate-900 placeholder:text-slate-600"
            />
            {searchQuery && (
              <button
                aria-label="Borrar búsqueda"
                onClick={() => setSearchQuery("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400 hover:text-black"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {rol === "admin" && (
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
            Tienda
            <select
              value={tienda}
              onChange={(e) => setTienda(e.target.value)}
              className="flex-1 sm:flex-none min-w-0 px-3 py-2 border border-stone-300 rounded-xl bg-white text-xs font-bold text-slate-800"
            >
              <option value="todos">Todas las tiendas</option>
              {tiendas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.storeName}
                  {t.city ? ` (${t.city})` : ""}
                </option>
              ))}
            </select>
          </label>
        )}

        <Suspense fallback={<div className="h-[74px] pt-3 border-t border-stone-100" />}>
          <FiltroFechasYDescarga desde={desde} hasta={hasta} setDesde={setDesde} setHasta={setHasta} tienda={tienda} nombreTienda={tiendas.find((t) => t.id === tienda)?.storeName} />
        </Suspense>

        {/* Contador: envíos (recibos) y cajas que cumplen los filtros */}
        <div className="text-xs text-slate-600 pt-1 border-t border-stone-100">
          <strong>{total.envios}</strong> {total.envios === 1 ? "envío" : "envíos"} ·{" "}
          <strong>{total.cajas}</strong> {total.cajas === 1 ? "caja" : "cajas"}
        </div>
      </div>

      {/* LISTADO: tabla en computadora, tarjetas cortas en celular */}
      {loading ? (
        <div className="bg-white rounded-2xl p-12 text-center text-slate-500 border border-stone-200">
          <div className="w-8 h-8 border-3 border-[#0E283F] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-xs font-bold">Consultando envíos…</p>
        </div>
      ) : shipments.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center text-slate-500 border border-stone-200 space-y-3">
          <Package size={40} className="text-slate-300 mx-auto" />
          <h3 className="font-display font-bold text-lg text-slate-800">No se encontraron envíos</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Intenta con otro número de caja, nombre o fechas.
          </p>
        </div>
      ) : (
        <>
          {/* Computadora */}
          <div className="hidden md:block bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-stone-50 text-left font-mono uppercase text-[11px] text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Caja</th>
                  <th className="px-3 py-3 font-bold">Fecha</th>
                  <th className="px-3 py-3 font-bold">Tienda</th>
                  <th className="px-3 py-3 font-bold">Envía</th>
                  <th className="px-3 py-3 font-bold">Recibe</th>
                  <th className="px-3 py-3 font-bold text-center">Cajas</th>
                  <th className="px-3 py-3 font-bold text-right">Total</th>
                  <th className="px-4 py-3 font-bold text-right"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {shipments.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAF8F5] align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="font-mono font-black text-sm text-[#0E283F]">{codigo(s)}</span>
                      {s.historico && <span className="block text-[10px] font-bold text-stone-500">Carga histórica</span>}
                    </td>
                    <td className="px-3 py-3 font-mono whitespace-nowrap text-slate-700">{fecha(s)}</td>
                    <td className="px-3 py-3 text-slate-700">{s.agentName}</td>
                    <td className="px-3 py-3 font-bold text-slate-900">{s.sender.fullName}</td>
                    <td className="px-3 py-3">
                      <span className="block font-bold text-slate-900">{s.recipient.fullName}</span>
                      <span className="block text-slate-500">{destino(s)}</span>
                    </td>
                    <td className="px-3 py-3 text-center font-mono">{s.boxCount ?? 1}</td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-[#0E283F] whitespace-nowrap">
                      ${s.packageDetails.totalUSD?.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {!s.historico && <BotonReimprimir id={s.id} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular */}
          <ul className="md:hidden space-y-2">
            {shipments.map((s) => (
              <li key={s.id} className="bg-white rounded-xl border border-stone-200 p-3.5 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono font-black text-base text-[#0E283F] whitespace-nowrap">{codigo(s)}</span>
                  <span className="font-mono font-bold text-sm text-[#0E283F] whitespace-nowrap">
                    ${s.packageDetails.totalUSD?.toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-slate-900">
                  <strong>{s.sender.fullName}</strong> → <strong>{s.recipient.fullName}</strong>
                </p>
                <p className="text-[11px] text-slate-500">
                  {destino(s)} · {fecha(s)} · {s.boxCount ?? 1} {(s.boxCount ?? 1) === 1 ? "caja" : "cajas"}
                </p>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-slate-500 truncate">
                    {s.agentName}
                    {s.historico && " · Carga histórica"}
                  </span>
                  {!s.historico && <BotonReimprimir id={s.id} />}
                </div>
              </li>
            ))}
          </ul>

          {shipments.length < total.envios && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => loadShipments(searchQuery, desde, hasta, tienda, shipments.length)}
                disabled={cargandoMas}
                className="px-6 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-bold text-[#0E283F] hover:bg-stone-50 disabled:opacity-60"
              >
                {cargandoMas ? "Cargando…" : `Ver más (${shipments.length} de ${total.envios})`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Fechas (filtran la lista y la descarga) y botón de descarga a Excel. Usa la fecha de hoy,
 * así que se arma al abrir la página, no al compilar.
 */
function FiltroFechasYDescarga({
  desde,
  hasta,
  setDesde,
  setHasta,
  tienda,
  nombreTienda,
}: {
  desde: string;
  hasta: string;
  setDesde: (v: string) => void;
  setHasta: (v: string) => void;
  /** Solo cuenta para el administrador; el servidor ignora este filtro en una tienda. */
  tienda: string;
  /** Para el nombre del archivo cuando el administrador elige una tienda. */
  nombreTienda?: string;
}) {
  const [descargando, setDescargando] = useState(false);
  const [avisoDescarga, setAvisoDescarga] = useState<string | null>(null);
  const hoy = hoyEnTiendas();
  const rango = validarRango(desde, hasta, hoy);
  const aviso = avisoDescarga ?? (rango.ok ? null : rango.error);

  // Descarga a Excel / CSV (UTF-8 con BOM): la arma el servidor con TODOS los envíos de la
  // tienda en el rango, no solo los que se ven en pantalla.
  const handleExportCSV = async () => {
    const r = validarRango(desde, hasta, hoy);
    if (!r.ok) {
      setAvisoDescarga(r.error);
      return;
    }
    setAvisoDescarga(null);
    setDescargando(true);
    let envios: Shipment[];
    try {
      const params = new URLSearchParams({ descarga: "1", desde, hasta, tienda });
      const res = await apiFetch(`/api/envios?${params}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setAvisoDescarga(json.error || "No se pudo descargar. Intenta de nuevo.");
        return;
      }
      envios = json.data;
    } catch {
      setAvisoDescarga("Sin conexión con el servidor. Intenta de nuevo.");
      return;
    } finally {
      setDescargando(false);
    }
    if (envios.length === 0) {
      setAvisoDescarga("No hay envíos en esas fechas.");
      return;
    }

    const headers = [
      "Número de Caja",
      "Folio",
      "Fecha",
      "Tienda / Agente",
      "Remitente",
      "Tel Remitente",
      "Destinatario",
      "Tel Destinatario 1",
      "Tel Destinatario 2",
      "Dirección México",
      "Colonia",
      "Ciudad",
      "Estado",
      "C.P.",
      "Tipo Entrega",
      "Peso (lbs)",
      "Medidas",
      "Contenido",
      "Flete (USD)",
      "Caja (USD)",
      "Aseguranza (USD)",
      "Total (USD)",
      "Estatus",
      "Origen",
    ];

    const rows = envios.map((s) => [
      s.packageDetails?.boxNumber || s.folio,
      s.folio,
      s.packageDetails?.date || new Date(s.createdAt).toLocaleDateString("es-MX"),
      s.agentName,
      s.sender.fullName,
      s.sender.phone,
      s.recipient.fullName,
      s.recipient.phone,
      s.recipient.phone2 || "",
      s.recipient.address,
      s.recipient.colonia || "",
      s.recipient.city,
      s.recipient.state,
      s.recipient.zip,
      s.recipient.deliveryType || "Domicilio",
      s.packageDetails.weightLbs,
      s.packageDetails.boxSize,
      s.packageDetails.declaredContent,
      s.packageDetails.shippingCostUSD,
      s.packageDetails.boxPriceUSD || 0,
      s.packageDetails.insuranceCostUSD || 0,
      s.packageDetails.totalUSD,
      s.status,
      s.historico ? "Carga histórica" : "Sistema",
    ]);

    const csvContent = "\uFEFF" + [csvRow(headers), ...rows.map((r) => csvRow(r))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `Manifiesto_Ideal_Express_${tienda !== "todos" ? `${paraArchivo(nombreTienda ?? tienda)}_` : ""}${desde || hasta ? `${desde || "inicio"}_a_${hasta || hoy}` : `completo_${hoy}`}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-end gap-2 sm:gap-3 pt-3 border-t border-stone-100">
      <label className="text-xs font-bold text-slate-700">
        Desde
        <input
          type="date"
          value={desde}
          max={hasta || hoy}
          onChange={(e) => {
            setDesde(e.target.value);
            setAvisoDescarga(null);
          }}
          className="block w-full mt-1 px-2.5 py-2 border border-stone-300 rounded-xl bg-white font-mono text-xs"
        />
      </label>
      <label className="text-xs font-bold text-slate-700">
        Hasta
        <input
          type="date"
          value={hasta}
          min={desde || undefined}
          max={hoy}
          onChange={(e) => {
            setHasta(e.target.value);
            setAvisoDescarga(null);
          }}
          className="block w-full mt-1 px-2.5 py-2 border border-stone-300 rounded-xl bg-white font-mono text-xs"
        />
      </label>
      <button
        type="button"
        onClick={handleExportCSV}
        disabled={descargando}
        className="col-span-2 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#EBF3DC] hover:bg-[#d8e8c0] text-[#3E5C10] font-bold rounded-xl text-xs uppercase tracking-wider transition border border-[#7BA029]/40 cursor-pointer shadow-xs active:scale-95 disabled:opacity-60"
      >
        <FileSpreadsheet size={16} />
        <span>{descargando ? "Descargando…" : desde || hasta ? "Descargar fechas elegidas" : "Descargar todo"}</span>
      </button>
      {aviso && (
        <p role="alert" className="col-span-2 basis-full text-xs font-bold text-rose-700">
          {aviso}
        </p>
      )}
    </div>
  );
}

function codigo(s: Shipment): string {
  return s.packageDetails?.boxNumber || s.folio;
}

function fecha(s: Shipment): string {
  return s.packageDetails?.date || new Date(s.createdAt).toLocaleDateString("es-MX");
}

function destino(s: Shipment): string {
  return [s.recipient.city, s.recipient.state].filter(Boolean).join(", ") || "—";
}

function BotonReimprimir({ id }: { id: string }) {
  return (
    <Link
      href={`/portal/impresion/${id}`}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0E283F] hover:bg-[#183D61] text-white font-bold rounded-lg text-[11px] transition"
    >
      <Printer size={13} className="text-[#8FB838]" />
      <span>Reimprimir</span>
    </Link>
  );
}

/** "BrewCity Airbrush & Prints" → "BrewCity_Airbrush_Prints" (sin acentos ni símbolos, para el nombre del archivo). */
function paraArchivo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
