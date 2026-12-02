"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X, Lock } from "lucide-react";

export const Navbar: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  if (pathname?.startsWith("/portal/impresion")) {
    return null;
  }

  const navLinks = [
    { href: "/", label: "Inicio" },
    { href: "/agentes", label: "Tiendas y sucursales" },
    { href: "/contacto", label: "Contacto" },
    // Preservadas en código (ocultas temporalmente de la navegación pública):
    // { href: "/como-enviar", label: "Cómo enviar" },
    // { href: "/tarifas", label: "Servicios y Tarifas" },
    // { href: "/calendario", label: "Calendario Navideño" },
  ];

  return (
    <nav className="bg-[#FAF8F5]/95 backdrop-blur-md border-b border-[#E8E1D5] sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between gap-4 h-[4.5rem] sm:h-20">
          <div className="flex items-center gap-10">
            {/* Logo sin fondo (recortado del PNG; cambiar por el original en alta cuando llegue) */}
            <Link href="/" className="shrink-0 py-1">
              <Image
                src="/images/brand/logo-transparente.png"
                alt="Ideal Express, inicio"
                width={190}
                height={84}
                priority
                className="h-10 sm:h-11 w-auto"
              />
            </Link>

            <div className="hidden lg:flex items-center gap-7">
              {navLinks.map((link) => {
                const active = pathname === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative py-2 text-[0.9375rem] font-semibold transition-colors duration-150 ${
                      active ? "text-[#0E283F]" : "text-slate-600 hover:text-[#0E283F]"
                    }`}
                  >
                    {link.label}
                    {active && <span className="absolute -bottom-0.5 left-0 right-0 h-0.5 bg-[#7BA029] rounded-full" />}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-5">
            <Link
              href="/portal"
              className="hidden lg:inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#0E283F] transition-colors duration-150"
            >
              <Lock size={14} className="text-[#3E5C10]" />
              <span>Portal de agentes</span>
            </Link>
            <Link
              href="/agentes"
              className="group hidden sm:inline-flex items-center gap-2 px-4 py-2.5 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] text-sm font-bold rounded-lg transition-colors duration-150 active:scale-95"
            >
              <span>Envía tu paquete</span>
              <ArrowRight size={16} className="stroke-[2.5] transition-transform duration-150 group-hover:translate-x-0.5" />
            </Link>

            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="lg:hidden p-2 -mr-2 rounded-lg text-[#0E283F] hover:bg-[#F4EFE6] transition-colors"
              aria-label={isOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={isOpen}
              aria-controls="menu-movil"
            >
              {isOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {isOpen && (
        <div id="menu-movil" className="lg:hidden bg-[#FAF8F5] border-t border-[#E8E1D5] px-4 pt-3 pb-6 shadow-lg">
          <div className="flex flex-col gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setIsOpen(false)}
                aria-current={pathname === link.href ? "page" : undefined}
                className={`px-3 py-3 rounded-lg text-base font-semibold transition-colors ${
                  pathname === link.href ? "bg-[#0E283F] text-white" : "text-[#0E283F] hover:bg-[#F4EFE6]"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="mt-3 pt-4 border-t border-[#E8E1D5] flex flex-col gap-3">
            <Link
              href="/agentes"
              onClick={() => setIsOpen(false)}
              className="sm:hidden flex items-center justify-center gap-2 py-3 px-4 bg-[#8FB838] text-[#0E283F] text-base font-bold rounded-lg"
            >
              <span>Envía tu paquete</span>
              <ArrowRight size={18} className="stroke-[2.5]" />
            </Link>
            <Link
              href="/portal"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-slate-600"
            >
              <Lock size={14} className="text-[#3E5C10]" />
              <span>Portal de agentes</span>
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
};
