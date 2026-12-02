import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Accordion } from "@/components/common/Accordion";
import { ArrowRight } from "lucide-react";
import { PREGUNTAS } from "@/components/home/preguntas";
import { FranjasLogo } from "@/components/common/FranjasLogo";

/**
 * Final de la historia: la caja llega a la casa en México.
 * Espejo de "Sobre nosotros": allá la foto va a la izquierda sobre crema; aquí a la derecha sobre azul.
 */
export const DeliverySection: React.FC = () => {
  const paqueterias = ["Estafeta", "FedEx", "Paquetexpress"];

  return (
    <section className="relative bg-[#0E283F] text-white">
      {/* Foto: en celular arriba de borde a borde; desde lg, media sección pegada al borde derecho */}
      <div className="relative aspect-[4/5] sm:aspect-[4/3] lg:absolute lg:inset-y-0 lg:right-0 lg:w-1/2 lg:aspect-auto">
        <Image
          src="/images/familia-caja.webp"
          alt="Una abuela abre en su cocina una caja de Ideal Express junto a su hija y sus nietos, que saludan por videollamada a quien la envió"
          fill
          sizes="(max-width: 1023px) 100vw, 50vw"
          className="object-cover object-[center_60%]"
        />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="lg:mr-[50%] lg:pr-14 py-12 sm:py-16 lg:py-24 space-y-6">
          <FranjasLogo />

          <div className="space-y-4">
            <h2 className="font-display italic text-3xl sm:text-4xl lg:text-[2.5rem] font-black tracking-[-0.015em] leading-[1.12] text-balance">
              Tu familia solo tiene que abrir la puerta.
            </h2>
          </div>

          {/* Las paqueterías en texto, no con sus logos: usar logos de otras empresas requiere su permiso */}
          <p className="py-5 border-y border-white/10 text-sm text-slate-300">
            <span className="block mb-2">Entregan en México:</span>
            <span className="font-display italic font-black text-lg sm:text-2xl text-white tracking-[-0.01em]">
              {paqueterias.map((nombre, i) => (
                <React.Fragment key={nombre}>
                  {i > 0 && <span aria-hidden="true" className="mx-2 sm:mx-2.5 text-[#8FB838]">·</span>}
                  {nombre}
                </React.Fragment>
              ))}
            </span>
          </p>

          <div className="pt-1">
            <Link
              href="/agentes"
              className="group inline-flex items-center gap-2.5 px-7 py-3.5 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold rounded-xl transition-colors duration-150 active:scale-95 text-sm sm:text-base"
            >
              <span>Ve tu tienda más cercana</span>
              <ArrowRight size={18} className="stroke-[2.5] transition-transform duration-150 group-hover:translate-x-1 group-focus-visible:translate-x-1" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export const FaqSection: React.FC = () => {
  return (
    <section className="py-14 sm:py-20 lg:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-8 lg:gap-16">
        <div className="space-y-5 lg:pt-4">
          <FranjasLogo />
          <h2 className="font-display italic text-3xl sm:text-4xl lg:text-[2.5rem] font-black text-[#0E283F] tracking-[-0.015em] leading-[1.12] text-balance">
            Lo que más nos preguntan antes de enviar
          </h2>
        </div>

        <Accordion items={PREGUNTAS} defaultOpenId={PREGUNTAS[0].id} />
      </div>
    </section>
  );
};
