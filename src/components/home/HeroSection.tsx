import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";

export const HeroSection: React.FC = () => {
  return (
    <section className="relative overflow-hidden bg-[#0E283F]">
      {/* 1. Foto: en celular y tableta, franja arriba y nítida; desde lg, a la derecha con velo solo en su borde izquierdo */}
      <div className="relative aspect-[16/10] lg:absolute lg:inset-y-0 lg:right-0 lg:w-[58%] lg:aspect-auto">
        <Image
          src="/images/hero-familia-caja.webp"
          alt="Una familia en su casa de Wisconsin prepara una caja de Ideal Express con regalos y una carta para México"
          fill
          priority
          fetchPriority="high"
          sizes="(max-width: 1023px) 100vw, 58vw"
          className="object-cover object-[75%_center] lg:object-right"
        />
        {/* Fundido hacia el azul: abajo en celular y tableta, a la izquierda desde lg */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E283F] via-transparent via-25% to-transparent lg:bg-gradient-to-r lg:from-[#0E283F] lg:via-[#0E283F]/0 lg:via-40%"></div>
      </div>

      {/* 2. Texto a la izquierda, sobre azul sólido */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 pt-6 pb-12 lg:py-20 text-left space-y-7">
        {/* Tag de Ruta */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white font-mono text-xs shadow-xs">
          <span className="w-2 h-2 rounded-full bg-[#8FB838]"></span>
          <span>Wisconsin ➔ Cruce Seguro Laredo ➔ Todo México</span>
        </div>

        {/* Titular Asimétrico con Aplomo */}
        <div className="lg:max-w-[46%] xl:max-w-xl space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.25rem] font-extrabold text-white leading-[1.14] tracking-tight text-balance">
            Tus envíos a México, seguros y de familia a familia.
          </h1>

          <p className="text-base sm:text-lg text-slate-200 leading-relaxed text-pretty font-normal max-w-2xl">
            Más de 10 años conectando hogares. Entrega tu caja en la tienda hispana de tu barrio en Wisconsin; nosotros la llevamos con total cuidado hasta el domicilio de tu familia en México.
          </p>
        </div>

        {/* 3. Llamada a la Acción Directa */}
        <div className="pt-2">
          <Link
            href="/agentes"
            className="inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold rounded-xl transition-all duration-200 shadow-xl hover:shadow-2xl hover:scale-[1.02] active:scale-95 text-base tracking-wide"
          >
            <span>Envía tu paquete</span>
            <ArrowRight size={18} className="stroke-[2.5]" />
          </Link>
        </div>

        {/* Garantías sutiles al pie */}
        <div className="flex flex-col gap-2.5 text-xs text-slate-300 font-medium pt-2">
          <span className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#8FB838] shrink-0" />
            <span>Cruce legal y seguro en frontera</span>
          </span>
          <span className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#8FB838] shrink-0" />
            <span>Sin trámites para tu familiar en México</span>
          </span>
          <span className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#8FB838] shrink-0" />
            <span>Última milla con Estafeta, FedEx & Paquetexpress</span>
          </span>
        </div>
      </div>
    </section>
  );
};
