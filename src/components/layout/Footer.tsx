"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { APP_CONFIG } from "@/constants/config";
import { Clock, Lock, Mail, MapPin, Phone } from "lucide-react";

const DIRECCION = APP_CONFIG.warehouseAddress;

export const Footer: React.FC = () => {
  const pathname = usePathname();

  if (pathname?.startsWith("/portal/impresion")) {
    return null;
  }

  const enlaces = [
    { href: "/", label: "Inicio" },
    { href: "/agentes", label: "Tiendas y sucursales" },
    { href: "/contacto", label: "Contacto" },
  ];

  const titulo = "font-display font-bold text-white text-base mb-4";
  const enlace = "hover:text-white transition-colors duration-150";

  return (
    // pb extra: el botón flotante de WhatsApp no tapa la última línea
    <footer className="bg-[#0F2438] text-slate-300 pt-14 pb-24 text-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,4fr)] lg:gap-16 pb-10">
          {/* Marca: sobre azul el logo va en su recuadro blanco (el PNG tiene letras azul marino) */}
          <div className="space-y-4">
            <div className="bg-white inline-block p-2.5 rounded-xl">
              <Image src="/logo.png" alt="Ideal Express" width={199} height={96} className="h-9 w-auto" />
            </div>
            <p className="text-slate-400 leading-relaxed max-w-xs text-pretty">
              Envíos de Wisconsin a todo México, con trato de familia a familia.
            </p>
          </div>

          <nav aria-label="Pie de página">
            <h2 className={titulo}>Navegación</h2>
            <ul className="space-y-3">
              {enlaces.map((e) => (
                <li key={e.href}>
                  <Link href={e.href} className={enlace}>{e.label}</Link>
                </li>
              ))}
              <li>
                <Link href="/portal" className={`inline-flex items-center gap-1.5 ${enlace}`}>
                  <Lock size={14} className="text-[#8FB838]" />
                  <span>Portal de agentes</span>
                </Link>
              </li>
            </ul>
          </nav>

          <div>
            <h2 className={titulo}>Bodega central</h2>
            <ul className="space-y-3.5">
              <li className="flex items-start gap-3">
                <MapPin size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(DIRECCION)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={enlace}
                >
                  {DIRECCION}
                </a>
              </li>
              <li className="flex items-start gap-3">
                <Phone size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  {APP_CONFIG.phones.map((tel) => (
                    <a key={tel} href={`tel:+1${tel.replace(/\D/g, "")}`} className={`tabular-nums ${enlace}`}>
                      {tel}
                    </a>
                  ))}
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Mail size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <a href={`mailto:${APP_CONFIG.email}`} className={enlace}>{APP_CONFIG.email}</a>
              </li>
              <li className="flex items-start gap-3">
                <Clock size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p>Bodega: lunes a viernes, 9 a. m. a 5 p. m.</p>
                  <p>Atención: lunes a viernes, 10 a. m. a 6 p. m.</p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[0.8125rem] text-slate-400">
          <p>© {new Date().getFullYear()} Ideal Express. Todos los derechos reservados.</p>
          <p>
            Transformación Digital e Imagen de Marca por <strong className="text-slate-200">Codesand</strong>.
          </p>
        </div>
      </div>
    </footer>
  );
};
