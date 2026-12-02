"use client";

import React, { useState } from "react";
import { Agent } from "@/types";
import { SEED_AGENTS } from "@/constants/seedData";
import { TARIFF_CONFIG } from "@/constants/config";
import { AgentMap } from "@/components/maps/AgentMap";
import { FranjasLogo } from "@/components/common/FranjasLogo";
import { ArrowRight, Clock, LocateFixed, MapPin, Navigation, Phone, Search } from "lucide-react";

interface AgentesClientProps {
  initialAgents?: Agent[];
}

type Ubicacion = { lat: number; lng: number };
type EstadoUbicacion = "inicial" | "buscando" | "lista" | "error";

/** Distancia en línea recta, en millas (fórmula del haversine). */
function millas(a: Ubicacion, b: Ubicacion): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

export default function AgentesClient({ initialAgents }: AgentesClientProps) {
  const allAgents = initialAgents && initialAgents.length > 0 ? initialAgents : SEED_AGENTS;
  const [filterCity, setFilterCity] = useState<string>("todas");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(allAgents[0]?.id || null);
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null);
  const [estadoUbicacion, setEstadoUbicacion] = useState<EstadoUbicacion>("inicial");

  const query = searchQuery.toLowerCase().trim();
  const filtradas = allAgents.filter((agent) => {
    const matchesCity = filterCity === "todas" || agent.city.toLowerCase() === filterCity.toLowerCase();
    const matchesSearch =
      !query ||
      agent.storeName.toLowerCase().includes(query) ||
      agent.address.toLowerCase().includes(query) ||
      agent.city.toLowerCase().includes(query) ||
      agent.zip.includes(query);
    return matchesCity && matchesSearch;
  });

  // Con la ubicación de la clienta, de la más cercana a la más lejana
  const conDistancia = filtradas.map((agent) => ({
    agent,
    distancia: ubicacion ? millas(ubicacion, { lat: agent.lat, lng: agent.lng }) : null,
  }));
  if (ubicacion) conDistancia.sort((a, b) => (a.distancia ?? 0) - (b.distancia ?? 0));
  const filteredAgents = conDistancia.map((c) => c.agent);

  const cities = Array.from(new Set(allAgents.map((a) => a.city))).sort((a, b) => a.localeCompare(b, "es"));
  const waAgentUrl = `https://wa.me/${TARIFF_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    "Hola, tengo un negocio y me gustaría ser agente de Ideal Express."
  )}`;

  const usarMiUbicacion = () => {
    if (!("geolocation" in navigator)) {
      setEstadoUbicacion("error");
      return;
    }
    setEstadoUbicacion("buscando");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const aqui = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUbicacion(aqui);
        setEstadoUbicacion("lista");
        setFilterCity("todas");
        setSearchQuery("");
        const cercana = [...allAgents].sort(
          (a, b) => millas(aqui, { lat: a.lat, lng: a.lng }) - millas(aqui, { lat: b.lat, lng: b.lng })
        )[0];
        if (cercana) setSelectedAgentId(cercana.id);
      },
      () => setEstadoUbicacion("error"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  };

  const chip = (activo: boolean) =>
    `shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-colors duration-150 ${
      activo ? "bg-[#0E283F] text-white" : "bg-white text-[#0E283F] border border-[#E8E1D5] hover:border-[#0E283F]/40"
    }`;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-12 sm:py-16 space-y-10 sm:space-y-12">
      {/* 1. Título: cumple lo que promete el botón que trajo a la clienta */}
      <header className="max-w-2xl space-y-4">
        <FranjasLogo />
        <h1 className="font-display italic text-4xl sm:text-5xl font-black text-[#0E283F] tracking-[-0.015em] leading-[1.08] text-balance">
          Encuentra tu tienda más cercana
        </h1>
        <p className="text-base sm:text-lg text-slate-700 leading-relaxed text-pretty">
          Lleva tu caja a cualquiera de nuestras {allAgents.length} tiendas en Wisconsin.
        </p>
      </header>

      {/* 2. Buscador: un campo, la ubicación y las ciudades en un renglón */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <label className="relative flex-1">
            <span className="sr-only">Buscar tienda</span>
            <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              placeholder="Ciudad, tienda o código postal"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 text-base bg-white border border-[#D9D0C1] rounded-xl text-[#0E283F] placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-[#0E283F]"
            />
          </label>
          <button
            type="button"
            onClick={usarMiUbicacion}
            disabled={estadoUbicacion === "buscando"}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#0E283F] hover:bg-[#183D61] disabled:opacity-70 text-white text-base font-bold rounded-xl transition-colors duration-150"
          >
            <LocateFixed size={18} className="text-[#8FB838]" />
            <span>{estadoUbicacion === "buscando" ? "Buscando…" : "Usar mi ubicación"}</span>
          </button>
        </div>

        <p aria-live="polite" className="text-sm text-slate-600 empty:hidden">
          {estadoUbicacion === "lista" && "Ordenadas de la más cercana a la más lejana (distancia en línea recta)."}
          {estadoUbicacion === "error" && "No pudimos ver tu ubicación. Busca por ciudad o código postal."}
        </p>

        <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto sm:flex-wrap pb-1" role="group" aria-label="Filtrar por ciudad">
          <button type="button" aria-pressed={filterCity === "todas"} onClick={() => setFilterCity("todas")} className={chip(filterCity === "todas")}>
            Todas
          </button>
          {cities.map((city) => (
            <button
              key={city}
              type="button"
              aria-pressed={filterCity === city}
              onClick={() => setFilterCity(city)}
              className={chip(filterCity === city)}
            >
              {city}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Lista y mapa: en celular el mapa arriba y más bajo; en computadora el mapa se queda fijo al bajar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-7 lg:order-2 lg:sticky lg:top-28">
          <AgentMap
            agents={filteredAgents}
            selectedAgentId={selectedAgentId}
            onSelectAgent={(agent) => setSelectedAgentId(agent.id)}
            className="h-72 sm:h-96 lg:h-[calc(100vh-9rem)] lg:max-h-[640px] w-full rounded-2xl border border-[#E8E1D5]"
            zoom={11}
          />
        </div>

        <ul className="lg:col-span-5 lg:order-1 space-y-3">
          {conDistancia.map(({ agent, distancia }) => {
            const isSelected = selectedAgentId === agent.id;
            return (
              <li
                key={agent.id}
                onClick={() => setSelectedAgentId(agent.id)}
                className={`p-5 rounded-2xl bg-white border transition-colors duration-150 cursor-pointer ${
                  isSelected ? "border-[#0E283F] ring-2 ring-[#8FB838]/40" : "border-[#E8E1D5] hover:border-[#0E283F]/40"
                }`}
              >
                <div className="flex items-baseline justify-between gap-3 mb-3">
                  <h2 className="font-display font-bold text-lg text-[#0E283F] leading-snug">{agent.storeName}</h2>
                  {distancia !== null && (
                    <span className="shrink-0 text-sm font-bold text-[#3E5C10] tabular-nums">
                      a {distancia < 10 ? distancia.toFixed(1) : Math.round(distancia)} mi
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-[0.9375rem] text-slate-700 mb-4">
                  <p className="flex items-start gap-2.5">
                    <MapPin size={17} className="text-[#3E5C10] shrink-0 mt-0.5" />
                    <span>
                      {agent.address}, {agent.city}, {agent.state} {agent.zip}
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <Clock size={17} className="text-slate-500 shrink-0 mt-0.5" />
                    <span>{agent.hours}</span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(
                      `${agent.storeName} ${agent.address} ${agent.city} ${agent.state}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="py-2.5 bg-[#F4EFE6] hover:bg-[#ECE4D6] text-[#0E283F] rounded-xl text-sm font-bold transition-colors duration-150 flex items-center justify-center gap-1.5"
                  >
                    <Navigation size={15} className="text-[#3E5C10]" />
                    <span>Cómo llegar</span>
                  </a>
                  <a
                    href={`tel:+1${agent.phone.replace(/\D/g, "")}`}
                    onClick={(e) => e.stopPropagation()}
                    className="py-2.5 bg-[#0E283F] hover:bg-[#183D61] text-white rounded-xl text-sm font-bold transition-colors duration-150 flex items-center justify-center gap-1.5"
                    aria-label={`Llamar a ${agent.storeName}, ${agent.phone}`}
                  >
                    <Phone size={15} />
                    <span className="tabular-nums">{agent.phone}</span>
                  </a>
                </div>
              </li>
            );
          })}

          {filteredAgents.length === 0 && (
            <li className="p-8 bg-white rounded-2xl text-center text-base text-slate-600 border border-[#E8E1D5]">
              No encontramos tiendas con esa búsqueda. Prueba con tu ciudad o tu código postal.
            </li>
          )}
        </ul>
      </div>

      {/* 4. Para negocios: sumarse a la red */}
      <section className="bg-[#0E283F] text-white rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="space-y-4 max-w-xl">
          <FranjasLogo />
          <h2 className="font-display italic text-3xl sm:text-4xl font-black tracking-[-0.015em] leading-[1.1] text-balance">
            ¿Tienes un negocio en Wisconsin?
          </h2>
          <p className="text-base text-slate-300 leading-relaxed text-pretty">
            Súmate a la red de tiendas de Ideal Express. Atrae clientes a tu tienda y gana una comisión por cada caja que registres en tu mostrador.
          </p>
        </div>

        <a
          href={waAgentUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group shrink-0 inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold rounded-xl text-base transition-colors duration-150 active:scale-95"
        >
          <span>Quiero ser agente</span>
          <ArrowRight size={18} className="stroke-[2.5] transition-transform duration-150 group-hover:translate-x-1" />
        </a>
      </section>
    </div>
  );
}
