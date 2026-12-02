"use client";

import React from "react";
import { AgentMap } from "./AgentMap";
import { APP_CONFIG } from "@/constants/config";
import { Agent } from "@/types";

/** Mapa de la bodega central (Contacto). La dirección y "Cómo llegar" los pone la página. */
export const WarehouseMap: React.FC<{ className?: string }> = ({ className = "h-80 w-full rounded-2xl" }) => {
  const bodega: Agent = {
    id: "BODEGA-01",
    pin: "",
    storeName: "Bodega central Ideal Express",
    contactName: "",
    address: "1565 W Greenfield Ave",
    city: "Milwaukee",
    state: "WI",
    zip: "53204",
    phone: APP_CONFIG.phones[0],
    hours: "",
    lat: APP_CONFIG.warehouseCoords.lat,
    lng: APP_CONFIG.warehouseCoords.lng,
  };

  return <AgentMap agents={[bodega]} selectedAgentId="BODEGA-01" className={className} zoom={14} />;
};
