"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { TARIFF_CONFIG } from "@/constants/config";
import { WhatsAppIcon } from "@/components/common/WhatsAppIcon";

export const WhatsAppFloat: React.FC = () => {
  const pathname = usePathname();

  // Es para los clientes del sitio público: no va en el portal de agentes (tapaba campos de la
  // captura en celular), y en Contacto la página ya tiene su botón grande de WhatsApp.
  if (pathname?.startsWith("/portal") || pathname === "/contacto") {
    return null;
  }

  const waUrl = `https://wa.me/${TARIFF_CONFIG.whatsappNumber}?text=Hola,%20quisiera%20información%20para%20enviar%20un%20paquete%20a%20México.`;

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex items-center justify-center gap-2.5 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold p-3 sm:py-3 sm:px-4.5 rounded-full shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95 group focus:outline-hidden border border-[#7BA029]"
      aria-label="Atención por WhatsApp"
      title="Contactar por WhatsApp"
    >
      <WhatsAppIcon className="w-6 h-6 sm:w-7 sm:h-7 shrink-0 text-[#0E283F]" />
      <span className="hidden sm:inline text-sm font-semibold tracking-wide font-bold">WhatsApp</span>
    </a>
  );
};
