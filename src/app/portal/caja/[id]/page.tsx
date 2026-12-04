"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CajaDetalle } from "@/lib/db/cajas";
import { apiFetch } from "@/lib/apiClient";
import { Boxes, History, MapPin, Package, Printer, User } from "lucide-react";

// Fase 2: guardar cada escaneo y mostrar su historial. Hoy la caja solo muestra su registro de origen.
const MOSTRAR_HISTORIAL = false;

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">{label}</span>
      <div className="text-sm text-slate-900">{children}</div>
    </div>
  );
}

function CajaContent() {
  const params = useParams();
  const cajaId = params?.id as string;

  const [caja, setCaja] = useState<CajaDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"not-found" | "network" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch(`/api/cajas/${encodeURIComponent(cajaId)}`);
        if (res.status === 401) return; // apiFetch manda al login y regresa aquí
        if (res.status === 404) {
          if (alive) setError("not-found");
          return;
        }
        const json = await res.json();
        if (!alive) return;
        if (json.success) setCaja(json.data);
        else setError("network");
      } catch {
        if (alive) setError("network");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [cajaId, attempt]);

  if (loading) {
    return <div className="min-h-[60vh] flex items-center justify-center p-6 text-slate-600">Consultando caja...</div>;
  }

  if (!caja) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 space-y-4 text-center">
        <p className="text-slate-800 font-bold">
          {error === "not-found"
            ? "No se encontró esta caja."
            : "No se pudo consultar la caja. Revisa tu conexión e inténtalo de nuevo."}
        </p>
        <div className="flex gap-3">
          {error !== "not-found" && (
            <button
              onClick={() => setAttempt((n) => n + 1)}
              className="px-4 py-2 bg-[#0E283F] text-white rounded-xl text-xs font-bold"
            >
              Reintentar
            </button>
          )}
          <Link href="/portal/envios" className="px-4 py-2 bg-stone-200 text-slate-800 rounded-xl text-xs font-bold">
            Ir al manifiesto
          </Link>
        </div>
      </div>
    );
  }

  const s = caja.shipment;
  const multi = caja.totalCajas > 1;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
      {/* Cabecera: la caja que se escaneó */}
      <div className="bg-[#0E283F] text-white rounded-2xl p-5 space-y-1">
        <span className="text-[11px] font-mono uppercase tracking-widest text-[#8FB838]">Caja escaneada</span>
        <div className="text-3xl font-mono font-black tracking-tight">{caja.codigo}</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-200">
          {multi && (
            <span>
              Caja {caja.secuencia} de {caja.totalCajas}
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md bg-white/15 text-xs font-bold">{s.status}</span>
        </div>
      </div>

      {/* Destino */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0E283F] uppercase tracking-wide">
          <MapPin size={16} className="text-[#7BA029]" /> Destino
        </h2>
        <div className="text-2xl font-black text-slate-900">
          {s.recipient.city}, {s.recipient.state}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Recibe">{s.recipient.fullName}</Field>
          <Field label="Entrega en">{s.recipient.deliveryType ?? "Domicilio"}</Field>
          <Field label="Teléfonos">
            <span className="font-mono">
              {s.recipient.phone}
              {s.recipient.phone2 ? ` · ${s.recipient.phone2}` : ""}
            </span>
          </Field>
          <Field label="Dirección">
            {s.recipient.address}
            {s.recipient.colonia ? `, Col. ${s.recipient.colonia}` : ""}
            {s.recipient.zip ? ` · C.P. ${s.recipient.zip}` : ""}
          </Field>
        </div>
      </section>

      {/* Remitente y paquete */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5 grid sm:grid-cols-2 gap-5">
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-[#0E283F] uppercase tracking-wide">
            <User size={16} className="text-[#7BA029]" /> Remitente
          </h2>
          <Field label="Nombre">{s.sender.fullName}</Field>
          <Field label="Teléfono">
            <span className="font-mono">{s.sender.phone || "—"}</span>
          </Field>
          <Field label="Tienda de recepción">
            {s.agentName} · {formatDate(s.createdAt)}
          </Field>
        </div>
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-[#0E283F] uppercase tracking-wide">
            <Package size={16} className="text-[#7BA029]" /> Paquete
          </h2>
          <Field label="Contenido">{s.packageDetails.declaredContent}</Field>
          <Field label="Medidas y peso">
            <span className="font-mono">
              {s.packageDetails.boxSize}&quot;
              {s.packageDetails.weightLbs > 0 ? ` · ${s.packageDetails.weightLbs} lbs` : ""}
            </span>
          </Field>
          <Field label="Seguro">{s.packageDetails.hasInsurance ? "Asegurado" : "Sin seguro"}</Field>
        </div>
      </section>

      {/* Otras cajas del mismo recibo */}
      {multi && (
        <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-black text-[#0E283F] uppercase tracking-wide">
            <Boxes size={16} className="text-[#7BA029]" /> Cajas de este recibo
          </h2>
          <div className="flex flex-wrap gap-2">
            {caja.hermanas.map((h) => (
              <Link
                key={h.id}
                href={`/portal/caja/${h.id}`}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border ${
                  h.id === caja.id
                    ? "bg-[#0E283F] text-white border-[#0E283F]"
                    : "bg-stone-50 text-slate-800 border-stone-300 hover:bg-stone-100"
                }`}
              >
                {h.codigo}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Historial de escaneos: fase 2 (hoy no se registran los escaneos) */}
      {MOSTRAR_HISTORIAL && (
      <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-black text-[#0E283F] uppercase tracking-wide">
          <History size={16} className="text-[#7BA029]" /> Historial de escaneos
        </h2>
        <ul className="divide-y divide-stone-100 text-sm">
          {caja.escaneos.map((e, i) => (
            <li key={`${e.cuando}-${i}`} className="py-2 flex flex-wrap justify-between gap-x-4">
              <span className="font-mono text-slate-700">{formatDate(e.cuando)}</span>
              <span className="text-slate-900">
                {e.agente}
                {e.sucursal ? <span className="text-slate-500"> · {e.sucursal}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      </section>
      )}

      <div className="flex flex-wrap gap-3 pt-2">
        <Link
          href={`/portal/impresion/${s.id}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E283F] text-white rounded-xl text-xs font-bold"
        >
          <Printer size={14} className="text-[#8FB838]" /> Ver o reimprimir hojas
        </Link>
        <Link href="/portal/envios" className="px-4 py-2.5 bg-stone-200 text-slate-800 rounded-xl text-xs font-bold">
          Manifiesto
        </Link>
      </div>
    </div>
  );
}

export default function CajaPage() {
  return (
    <Suspense
      fallback={<div className="min-h-[60vh] flex items-center justify-center p-6 text-slate-600">Cargando...</div>}
    >
      <CajaContent />
    </Suspense>
  );
}
