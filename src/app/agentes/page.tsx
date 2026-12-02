import React from "react";
import type { Metadata } from "next";
import { getAllAgentsFromDb } from "@/lib/db";
import AgentesClient from "./AgentesClient";

export const metadata: Metadata = {
  title: "Encuentra tu tienda más cercana en Wisconsin | Ideal Express",
  description:
    "Encuentra la tienda más cercana en Wisconsin para entregar tu caja a México: mapa, direcciones, horarios y teléfonos.",
  keywords: [
    "tiendas para enviar cajas a méxico wisconsin",
    "agentes paquetería wisconsin",
    "dónde dejar paquete a méxico racine sheboygan",
    "agencia paquetería ideal express",
    "tiendas hispanas wisconsin paquetería",
  ],
  alternates: {
    canonical: "https://www.idealexpresswi.com/agentes",
  },
  other: {
    "geo.region": "US-WI",
    "geo.placename": "Milwaukee, Racine, Sheboygan, Wisconsin",
  },
};

export default function AgentesPage() {
  // Al navegador solo va lo público de cada tienda: ni el PIN ni el nombre de contacto
  const agents = getAllAgentsFromDb().map((a) => ({ ...a, pin: "", contactName: "" }));
  return <AgentesClient initialAgents={agents} />;
}
