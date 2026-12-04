"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { Shipment } from "@/types";
import { apiFetch } from "@/lib/apiClient";
import { csvRow } from "@/lib/csv";
import { hoyEnTiendas, validarRango } from "@/lib/fechas";
import {
  Search,
  Plus,
  Printer,
  FileSpreadsheet,
  Package,
  Store,
  ExternalLink,
  MessageCircle,
} from "lucide-react";

export default function ManifiestoEnviosPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);

  // Cada tienda ve solo sus envíos: la tienda la pone el servidor según la sesión.
  const loadShipments = async (q = "") => {
    setLoading(true);
    try {
      const url = `/api/envios?q=${encodeURIComponent(q)}`;
      const res = await apiFetch(url);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setShipments(json.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadShipments(searchQuery);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* HEADER PRINCIPAL */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#3E5C10]"></span>
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#0E283F]">
              CONTROL CENTRAL DE CARGA
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-black text-[#0E283F]">
            Manifiesto y Cajas Registradas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <Link
            href="/portal/captura"
            className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#0E283F] hover:bg-[#183D61] text-white font-bold rounded-xl text-xs uppercase tracking-wider transition shadow-sm active:scale-95"
          >
            <Plus size={16} className="text-[#8FB838]" />
            <span>+ Nueva Captura</span>
          </Link>

        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row items-center gap-4">
          <div className="relative flex-1 w-full">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por Número de Caja (ej. BC-1306), Folio, Remitente, Destinatario, Ciudad..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-3 text-xs sm:text-sm border-2 border-stone-200 focus:border-[#0E283F] rounded-xl bg-[#FAF8F5] focus:outline-hidden font-medium text-slate-900 placeholder:text-slate-600"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400 hover:text-black"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <Suspense fallback={<div className="h-[74px] pt-3 border-t border-stone-100" />}>
          <DescargaExcel />
        </Suspense>

        {/* Contador y Estatus de Base de Datos */}
        <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-stone-100">
          <span>
            Mostrando <strong>{shipments.length}</strong> caja(s) registradas
            {shipments.length >= 100 && " (máximo 100: escribe en el buscador para ver las demás)"}
          </span>
        </div>
      </div>

      {/* LISTADO DE CAJAS REGISTRADAS */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-2xl p-12 text-center text-slate-500 border border-stone-200">
            <div className="w-8 h-8 border-3 border-[#0E283F] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
            <p className="text-xs font-bold">Consultando cajas en la base de datos...</p>
          </div>
        ) : shipments.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 text-center text-slate-500 border border-stone-200 space-y-3">
            <Package size={40} className="text-slate-300 mx-auto" />
            <h3 className="font-display font-bold text-lg text-slate-800">
              No se encontraron cajas con ese criterio
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Intenta con otro número de caja, folio o nombre de destinatario.
            </p>
          </div>
        ) : (
          shipments.map((s) => {
            const boxCode = s.packageDetails?.boxNumber || s.folio;
            const dateStr = s.packageDetails?.date || new Date(s.createdAt).toLocaleDateString("es-MX");
            const deliveryType = s.recipient.deliveryType || "Domicilio";

            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl p-5 sm:p-6 border border-stone-200 shadow-2xs hover:shadow-md transition-all group space-y-4"
              >
                {/* Fila 1: Encabezado de la Caja y Estatus */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
                  <div className="flex items-center gap-3">
                    {/* Recuadro de Número de Caja Oficial */}
                    <div className="border-2 border-black px-3.5 py-1 bg-amber-50 rounded-lg font-mono font-black text-lg text-black tracking-wider shadow-2xs">
                      {boxCode}
                    </div>
                    {s.historico && (
                      <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-stone-100 text-stone-700 border border-stone-300">
                        Carga histórica
                      </span>
                    )}

                    <div>
                      <span className="font-mono text-xs font-bold text-slate-500 block">
                        Folio: {s.folio} · Fecha: {dateStr}
                      </span>
                      <span className="text-xs text-slate-700 flex items-center gap-1 mt-0.5">
                        <Store size={13} className="text-[#7BA029]" />
                        <strong>{s.agentName}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-full text-xs font-bold font-mono bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {s.status}
                    </span>
                    <span className="font-mono font-black text-xl text-[#0E283F]">
                      ${s.packageDetails.totalUSD?.toFixed(2)}{" "}
                      <span className="text-xs font-normal text-slate-500">USD</span>
                    </span>
                  </div>
                </div>

                {/* Fila 2: Ruta y Datos del Paquete Desanidados */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 py-2 text-xs">
                  {/* Remitente */}
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-bold uppercase text-slate-500 block">
                      Quién Envía (Origen):
                    </span>
                    <strong className="block text-sm text-slate-900">{s.sender.fullName}</strong>
                    <span className="text-slate-600 block">
                      Tel: {s.sender.phone || "—"}
                      {[s.sender.city, s.sender.state].filter(Boolean).length > 0 &&
                        ` · ${[s.sender.city, s.sender.state].filter(Boolean).join(", ")}`}
                    </span>
                  </div>

                  {/* Destinatario */}
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-bold uppercase text-slate-500 block">
                      Quién Recibe ({deliveryType}):
                    </span>
                    <strong className="block text-sm text-slate-900">{s.recipient.fullName}</strong>
                    <span className="text-slate-600 block">
                      {[s.recipient.city, s.recipient.state].filter(Boolean).join(", ") || "—"} · Tel:{" "}
                      {s.recipient.phone || "—"}
                    </span>
                    <span className="text-xs text-slate-500 block truncate">
                      {s.recipient.address}{s.recipient.colonia ? `, Col. ${s.recipient.colonia}` : ""}
                    </span>
                  </div>

                  {/* Paquete */}
                  <div className="space-y-1">
                    <span className="text-xs font-mono font-bold uppercase text-slate-500 block">
                      Detalles del Bulto:
                    </span>
                    <strong className="block text-sm font-mono text-[#0E283F]">
                      {s.historico
                        ? `${s.historico.peso ?? "—"} · ${s.packageDetails.boxSize || "—"}`
                        : `${s.packageDetails.weightLbs} lbs · ${s.packageDetails.boxSize}"`}
                    </strong>
                    <span className="text-xs text-slate-600 block truncate">
                      {s.packageDetails.declaredContent}
                    </span>
                    {s.packageDetails.hasInsurance && (
                      <span className="text-xs font-bold text-[#3E5C10] block">
                        {s.historico
                          ? `✓ Con aseguranza ($${s.packageDetails.insuranceCostUSD.toFixed(2)})`
                          : "✓ Con Aseguranza al 5%"}
                      </span>
                    )}
                  </div>
                </div>

                {/* Fila 3: Botones de Acción */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                  <div className="text-xs text-slate-500 font-mono">
                    {s.historico
                      ? `Excel: ${s.historico.hoja} · fila ${s.historico.fila}` +
                        (s.historico.agenteOriginal ? ` · Agente: ${s.historico.agenteOriginal}` : "") +
                        (s.historico.entrega ? ` · Entrega: ${s.historico.entrega}` : "")
                      : `ID Interno: ${s.id}`}
                  </div>

                  {!s.historico && (
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Botón WhatsApp al cliente */}
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `Hola ${s.sender.fullName}, tu caja con número ${boxCode} (Folio ${s.folio}) ha sido registrada en Ideal Express con destino a ${s.recipient.city}, ${s.recipient.state}. Puedes consultar el estatus aquí: https://idealexpress.codesand.online/portal/impresion/${s.id}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg text-xs transition border border-emerald-200"
                    >
                      <MessageCircle size={14} />
                      <span>Notificar por WhatsApp</span>
                    </a>

                    {/* Botón Reimprimir Hoja 1 y 2 */}
                    <Link
                      href={`/portal/impresion/${s.id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#0E283F] hover:bg-[#183D61] text-white font-bold rounded-lg text-xs transition shadow-2xs"
                    >
                      <Printer size={14} className="text-[#8FB838]" />
                      <span>Ver / Reimprimir Forma y QR</span>
                      <ExternalLink size={12} className="opacity-70 ml-0.5" />
                    </Link>
                  </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/** Descarga a Excel por fechas. Usa la fecha de hoy, así que se arma al abrir la página, no al compilar. */
function DescargaExcel() {
  // Descarga: vacío = todo lo de la tienda; con fechas, solo esos días. Tope: hoy.
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [descargando, setDescargando] = useState(false);
  const [avisoDescarga, setAvisoDescarga] = useState<string | null>(null);
  const hoy = hoyEnTiendas();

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
      const params = new URLSearchParams({ descarga: "1", desde, hasta });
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
      `Manifiesto_Ideal_Express_${desde || hasta ? `${desde || "inicio"}_a_${hasta || hoy}` : `completo_${hoy}`}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-wrap items-end gap-3 pt-3 border-t border-stone-100">
      <label className="text-xs font-bold text-slate-700">
        Desde
        <input
          type="date"
          value={desde}
          max={hasta || hoy}
          onChange={(e) => setDesde(e.target.value)}
          className="block mt-1 px-3 py-2 border border-stone-300 rounded-xl bg-white font-mono text-xs"
        />
      </label>
      <label className="text-xs font-bold text-slate-700">
        Hasta
        <input
          type="date"
          value={hasta}
          min={desde || undefined}
          max={hoy}
          onChange={(e) => setHasta(e.target.value)}
          className="block mt-1 px-3 py-2 border border-stone-300 rounded-xl bg-white font-mono text-xs"
        />
      </label>
      <button
        type="button"
        onClick={handleExportCSV}
        disabled={descargando}
        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#EBF3DC] hover:bg-[#d8e8c0] text-[#3E5C10] font-bold rounded-xl text-xs uppercase tracking-wider transition border border-[#7BA029]/40 cursor-pointer shadow-xs active:scale-95 disabled:opacity-60"
      >
        <FileSpreadsheet size={16} />
        <span>{descargando ? "Descargando…" : "Descargar Excel"}</span>
      </button>
      <span className="text-[11px] text-slate-500">Sin fechas baja todos los envíos de tu tienda.</span>
      {avisoDescarga && (
        <p role="alert" className="basis-full text-xs font-bold text-rose-700">
          {avisoDescarga}
        </p>
      )}
    </div>
  );
}
