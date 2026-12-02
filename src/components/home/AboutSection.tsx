import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, HeartHandshake } from "lucide-react";
import { getAllAgentsFromDb } from "@/lib/db";

export const AboutSection: React.FC = () => {
  // Las mismas tiendas que muestra el mapa de /agentes (activas y visibles en el directorio).
  // Igual que el directorio, se lee al compilar: un cambio en las tiendas se ve en el siguiente despliegue.
  const totalTiendas = getAllAgentsFromDb().length;

  return (
    <section className="py-14 sm:py-24 border-b border-[#E8E1D5] bg-[#FAF8F5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
          {/* Columna Editorial Narrativa */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8FB838]/15 border border-[#8FB838]/30 text-[#0E283F] font-mono text-xs font-semibold">
              <HeartHandshake size={14} className="text-[#3E5C10]" />
              <span>Sobre nosotros · De familia a familia</span>
            </div>

            {/* TEXTO PROPUESTO por Codesand con lo que contó Toño en las reuniones; Toño lo valida antes de publicar. */}
            <div className="space-y-3">
              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0E283F] tracking-tight leading-[1.15] text-balance">
                Más de 10 años en Wisconsin uniendo familias con México.
              </h2>
              <p className="text-base sm:text-lg text-slate-700 leading-relaxed text-pretty font-normal">
                Somos una empresa familiar y trabajamos como una: un equipo pequeño que conoce a sus clientes, y muchos de ellos llevan años con nosotros. Por eso cada caja que recibimos la cuidamos como si fuera para nuestra propia familia.
              </p>
            </div>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed text-pretty">
              Dejas tu caja en la tienda hispana de tu barrio. Nosotros la recogemos y la llevamos a nuestra bodega. Cruza la frontera por Laredo con nuestra empresa hermana y llega hasta la puerta de tu familia con Estafeta, FedEx o Paquetexpress.
            </p>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed text-pretty">
              Crecimos gracias a la recomendación de boca en boca. No somos los más grandes, pero nuestros clientes saben una cosa: su caja llega segura.
            </p>

            {/* El bumerán del logo (lo explicó Toño el 30 de noviembre) */}
            <div className="p-5 rounded-2xl bg-white border border-[#E8E1D5] shadow-xs space-y-1.5">
              <p className="text-sm font-display font-bold text-[#0E283F]">¿Por qué un bumerán?</p>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed text-pretty">
                El símbolo de nuestro logo es un bumerán: lo que envías, regresa. Cada caja que sale de Wisconsin vuelve convertida en un abrazo para los tuyos.
              </p>
            </div>

            {/* CTA a Sucursales */}
            <div className="pt-2">
              <Link
                href="/agentes"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-[#0E283F] hover:bg-[#183D61] text-white font-bold rounded-xl transition shadow-md hover:shadow-lg text-xs sm:text-sm uppercase tracking-wider active:scale-95"
              >
                <span>Envía tu paquete</span>
                <ArrowRight size={14} className="text-slate-300" />
              </Link>
            </div>
          </div>

          {/* Columna Fotográfica Editorial */}
          <div className="lg:col-span-5 space-y-3">
            <div className="relative h-[280px] sm:h-[460px] w-full rounded-3xl overflow-hidden shadow-xl sm:shadow-2xl border border-[#E8E1D5] bg-[#0E283F]">
              <Image
                src="/images/tienda-envio.webp"
                alt="Una clienta entrega su caja de Ideal Express en el mostrador de una tienda del barrio y el agente la registra en su celular"
                fill
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover object-[60%_center]"
              />
              <div className="hidden sm:block absolute inset-0 bg-gradient-to-b from-[#0E283F]/70 via-transparent to-transparent"></div>

              {/* Insignia flotante en computadora: arriba, para no tapar la caja */}
              <div className="hidden sm:block absolute top-6 left-6 right-6 p-4 rounded-xl bg-white/95 backdrop-blur-md border border-white/40 shadow-lg text-[#0E283F]">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-mono uppercase text-slate-600 block">Trayectoria Oficial</span>
                    <strong className="text-lg font-display font-extrabold text-[#0E283F] block">10+ Años de Servicio</strong>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-mono uppercase text-slate-600 block">Red de Tiendas</span>
                    <strong className="text-lg font-mono font-extrabold text-[#3E5C10] block">{totalTiendas} Sucursales</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Insignia en Móvil debajo de la foto */}
            <div className="sm:hidden p-4 rounded-2xl bg-white border border-[#E8E1D5] shadow-xs text-[#0E283F]">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-mono uppercase text-slate-600 block">Trayectoria Oficial</span>
                  <strong className="text-base font-display font-extrabold text-[#0E283F] block">10+ Años de Servicio</strong>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-mono uppercase text-slate-600 block">Red de Tiendas</span>
                  <strong className="text-base font-mono font-extrabold text-[#3E5C10] block">{totalTiendas} Sucursales</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
