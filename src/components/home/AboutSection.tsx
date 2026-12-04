import React from "react";
import Image from "next/image";
import { getAllAgentsFromDb } from "@/lib/db";
import { CountUp } from "@/components/common/CountUp";
import { FranjasLogo } from "@/components/common/FranjasLogo";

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
          <FranjasLogo />

          {/* TEXTO PROPUESTO por Codesand con lo que contó Toño en las reuniones; Toño lo valida antes de publicar. */}
          <div className="space-y-3">
            <h2 className="font-display italic text-3xl sm:text-4xl lg:text-[2.5rem] font-black text-[#0E283F] tracking-[-0.015em] leading-[1.12] text-balance">
              Uniendo familias de Wisconsin con México.
            </h2>
            <p className="text-base lg:text-[1.0625rem] text-slate-700 leading-relaxed text-pretty font-normal">
              Llevamos lo que más quieres a México. Recibimos tu caja cerca de casa y la cuidamos en cada paso del camino, como si fuera para nuestra propia familia.
            </p>
          </div>

          {/* Cifras: las protagonistas, grandes y en itálica */}
          <dl className="grid grid-cols-3 gap-4 sm:gap-6 py-2 border-y border-[#E8E1D5]">
            {[
              { valor: <CountUp value={10} suffix="+" />, texto: "años en Wisconsin" },
              { valor: <CountUp value={totalTiendas} />, texto: "tiendas esperando tu envío" },
              { valor: <CountUp value={32} />, texto: "estados de México" },
            ].map(({ valor, texto }) => (
              <div key={texto} className="py-3 flex flex-col">
                <dd className="order-first font-display italic text-4xl sm:text-5xl font-black text-[#3E5C10] tracking-[-0.02em] tabular-nums">{valor}</dd>
                <dt className="text-sm text-slate-600 mt-1 leading-snug text-balance">{texto}</dt>
              </div>
            ))}
          </dl>

          {/* El bumerán del logo (lo explicó Toño el 30 de noviembre) */}
          <div className="flex items-center gap-4">
            <Image src="/images/brand/bumeran.png" alt="" width={64} height={83} className="h-12 w-auto shrink-0" />
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed text-pretty">
              <strong className="font-semibold text-[#0E283F]">Nuestro símbolo es un bumerán: lo que envías, regresa.</strong>{" "}
              Cada caja que sale de Wisconsin vuelve convertida en un abrazo para los tuyos.
            </p>
          </div>

        </div>
      </div>
    </section>
  );
};
