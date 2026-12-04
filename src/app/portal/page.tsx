"use client";

import React, { useState, useEffect, Suspense } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ACTIVE_AGENT_KEY, safeNextPath } from "@/lib/apiClient";
import { Agent } from "@/types";
import { Store, KeyRound, ArrowRight } from "lucide-react";

// El año se calcula en cada visita, no al compilar (Cache Components).
function AnioActual() {
  return <>{new Date().getFullYear()}</>;
}

export default function PortalLoginPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [pin, setPin] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const expired = new URLSearchParams(window.location.search).get("sesion") === "expirada";
    // Todas las sucursales activas (también las que no salen en el directorio público).
    fetch("/api/agentes?all=true")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setAgents(json.data);
        }
        if (expired) setError("Tu sesión terminó. Ingresa de nuevo.");
      })
      .catch(() => setError("No se pudo cargar la lista de sucursales."));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/agentes", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: selectedAgentId, pin: pin.trim() }),
      });

      const json = await res.json();
      if (!json.success || !json.data) {
        setError(json.error || "Clave o PIN incorrecto.");
        return;
      }

      localStorage.setItem(ACTIVE_AGENT_KEY, JSON.stringify(json.data));
      const next = safeNextPath(new URLSearchParams(window.location.search).get("next"));
      // El administrador no captura: entra al manifiesto de todas las tiendas.
      router.push(next ?? (json.rol === "admin" ? "/portal/envios" : "/portal/captura"));
    } catch {
      setError("Error de conexión al validar credenciales.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center py-12 px-4 sm:px-6">
      <div className="max-w-md w-full space-y-8 bg-white p-8 sm:p-10 rounded-2xl border border-stone-200 shadow-xl">
        {/* Cabecera */}
        <div className="text-center space-y-3">
          <div className="relative h-12 w-48 mx-auto mb-2">
            <Image
              src="/logo.png"
              alt="Ideal Express"
              width={192}
              height={40}
              priority
              className="h-10 w-auto object-contain mx-auto"
            />
          </div>
          <h1 className="text-2xl font-black text-[#1E3A5F] tracking-tight">
            Portal de Agentes
          </h1>
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3.5 rounded-xl font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Store size={15} className="text-[#1E3A5F]" />
              <span>Tienda / Agente Autorizado:</span>
            </label>
            <select
              value={selectedAgentId}
              onChange={(e) => {
                setSelectedAgentId(e.target.value);
                setError("");
              }}
              required
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-stone-300 rounded-xl focus:ring-2 focus:ring-[#1E3A5F] bg-white"
            >
              <option value="">Selecciona tu sucursal</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.storeName}
                  {agent.city ? ` (${agent.city})` : ""}
                </option>
              ))}
              <option value="ADMIN">Ideal Express (Administración)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <KeyRound size={15} className="text-[#1E3A5F]" />
              <span>Clave de Acceso (PIN):</span>
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError("");
              }}
              placeholder="Ingresa la clave del agente..."
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm border border-stone-300 rounded-xl focus:ring-2 focus:ring-[#1E3A5F]"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 py-3.5 px-4 bg-[#1E3A5F] hover:bg-[#152B47] disabled:opacity-50 text-white font-bold rounded-xl text-xs sm:text-sm uppercase tracking-wider transition shadow-md active:scale-95"
          >
            <span>{isSubmitting ? "Validando..." : "Ingresar al Sistema de Captura"}</span>
            <ArrowRight size={16} />
          </button>
        </form>

        <p className="text-center text-[11px] text-slate-400">
          © <Suspense fallback={null}><AnioActual /></Suspense> Ideal Express
        </p>
      </div>
    </div>
  );
}
