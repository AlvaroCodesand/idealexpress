import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, HeartHandshake } from "lucide-react";
import { getAllAgentsFromDb } from "@/lib/db";
import { CountUp } from "@/components/common/CountUp";

export const AboutSection: React.FC = () => {
  // Las mismas tiendas que muestra el mapa de /agentes (activas y visibles en el directorio).
  // Igual que el directorio, se lee al compilar: un cambio en las tiendas se ve en el siguiente despliegue.
  const totalTiendas = getAllAgentsFromDb().length;

  return (
    <section className="relative border-b border-[#E8E1D5] bg-[#FAF8F5]">
      {/* Foto protagonista: en celular arriba de borde a borde; desde lg, media sección pegada al borde izquierdo */}
      <div className="relative aspect-[4/5] sm:aspect-[4/3] lg:absolute lg:inset-y-0 lg:left-0 lg:w-1/2 lg:aspect-auto">
        <Image
          src="/images/tienda-mama.webp"
          alt="La mamá que preparó la caja la entrega en el mostrador de la tienda del barrio y el agente la registra en su celular"
          fill
          sizes="(max-width: 1023px) 100vw, 50vw"
          className="object-cover object-[center_40%]"
        />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="lg:ml-[50%] lg:pl-14 py-12 sm:py-16 lg:py-14 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8FB838]/15 border border-[#8FB838]/30 text-[#0E283F] font-mono text-xs font-semibold">
            <HeartHandshake size={14} className="text-[#3E5C10]" />
            <span>Sobre nosotros · De familia a familia</span>
          </div>

          {/* TEXTO PROPUESTO por Codesand con lo que contó Toño en las reuniones; Toño lo valida antes de publicar. */}
          <div className="space-y-3">
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.5rem] font-bold text-[#0E283F] tracking-tight leading-[1.15] text-balance">
              Más de 10 años en Wisconsin uniendo familias con México.
            </h2>
            <p className="text-base lg:text-[1.0625rem] text-slate-700 leading-relaxed text-pretty font-normal">
              Somos una empresa familiar y trabajamos como una: un equipo pequeño que conoce a sus clientes, y muchos de ellos llevan años con nosotros. Por eso cada caja que recibimos la cuidamos como si fuera para nuestra propia familia.
            </p>
          </div>

          <p className="text-sm sm:text-base text-slate-600 leading-relaxed text-pretty">
            Dejas tu caja en la tienda hispana de tu barrio. Nosotros la recogemos y la llevamos a nuestra bodega. Cruza la frontera por Laredo con nuestra empresa hermana y llega hasta la puerta de tu familia con Estafeta, FedEx o Paquetexpress.
          </p>

          {/* Cifras: fuera de la foto, grandes y en verde */}
          <div className="grid grid-cols-2 gap-6 py-1 border-y border-[#E8E1D5]">
            <div className="py-3">
              <strong className="block font-display text-4xl lg:text-[2.75rem] font-extrabold text-[#3E5C10] tracking-tight tabular-nums"><CountUp value={10} suffix="+" /></strong>
              <span className="block text-xs sm:text-sm text-slate-600 mt-1">años en Wisconsin</span>
            </div>
            <div className="py-3">
              <strong className="block font-display text-4xl lg:text-[2.75rem] font-extrabold text-[#3E5C10] tracking-tight tabular-nums"><CountUp value={totalTiendas} /></strong>
              <span className="block text-xs sm:text-sm text-slate-600 mt-1">tiendas en Wisconsin</span>
            </div>
          </div>

          {/* El bumerán del logo (lo explicó Toño el 30 de noviembre) */}
          <div className="border-l-2 border-[#7BA029] pl-4 space-y-1">
            <p className="text-sm font-display font-bold text-[#0E283F]">¿Por qué un bumerán?</p>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed text-pretty">
              El símbolo de nuestro logo es un bumerán: lo que envías, regresa. Cada caja que sale de Wisconsin vuelve convertida en un abrazo para los tuyos.
            </p>
          </div>

          <div className="pt-2">
            <Link
              href="/agentes"
              className="group inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#0E283F] hover:bg-[#183D61] text-white font-bold rounded-xl transition active:scale-95 text-sm sm:text-base"
            >
              <span>Envía tu paquete</span>
              <ArrowRight size={18} className="stroke-[2.5] text-[#8FB838] transition-transform duration-150 group-hover:translate-x-1 group-focus-visible:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
