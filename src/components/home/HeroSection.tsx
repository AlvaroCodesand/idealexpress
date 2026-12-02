import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FranjasLogo } from "@/components/common/FranjasLogo";

/**
 * Velocidad sin animación: título en itálica (como el "IDEAL EXPRESS" del logo), las franjas del bumerán,
 * y un corte diagonal entre el texto y la foto con dos franjas del logo.
 */
export const HeroSection: React.FC = () => {
  return (
    <section className="relative overflow-hidden bg-[#0E283F]">
      {/* 1. Foto: en celular y tableta, franja arriba; desde lg, a la derecha del texto con el borde en diagonal.
          Empieza donde acaba el texto (contenedor de 80rem + 3rem de margen + 30rem de texto + 1.5rem de aire). */}
      <div className="relative aspect-[16/10] lg:absolute lg:inset-y-0 lg:right-0 lg:left-[calc(max(0px,(100%-80rem)/2)+34.5rem)] lg:aspect-auto">
        <Image
          src="/images/hero-familia-caja.webp"
          alt="Una familia en su casa de Wisconsin prepara una caja de Ideal Express con regalos y una carta para México"
          fill
          priority
          fetchPriority="high"
          sizes="(max-width: 1023px) 100vw, 60vw"
          className="object-cover object-[75%_center] lg:object-[62%_center] xl:object-right lg:[clip-path:polygon(160px_0,100%_0,100%_100%,0_100%)]"
        />
        {/* Fundido hacia el azul solo abajo, en celular y tableta */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E283F] via-transparent via-25% to-transparent lg:hidden" />
        {/* Desde lg: dos franjas del logo sobre el corte diagonal */}
        <div aria-hidden className="absolute inset-0 hidden bg-[#A9C64C] lg:block [clip-path:polygon(160px_0,172px_0,12px_100%,0_100%)]" />
        <div aria-hidden className="absolute inset-0 hidden bg-[#5E9CC0] lg:block [clip-path:polygon(181px_0,188px_0,28px_100%,21px_100%)]" />
      </div>

      {/* 2. Texto a la izquierda, sobre azul sólido */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 pt-6 pb-12 lg:py-20 text-left space-y-7">
        <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-white/20 text-white text-xs sm:text-sm font-medium">
          <span className="w-2 h-2 rounded-full bg-[#8FB838]"></span>
          <span>Wisconsin → Todo México</span>
        </div>

        <div className="lg:max-w-[30rem] space-y-5">
          <FranjasLogo />
          <h1 className="font-display italic text-4xl sm:text-5xl lg:text-[3.25rem] font-black text-white leading-[1.1] tracking-[-0.015em] text-balance">
            Tus envíos a México, seguros y de familia a familia.
          </h1>
          <p className="text-base sm:text-lg text-slate-200 leading-relaxed text-pretty font-normal">
            Más de 10 años conectando hogares. Entrega tu caja en la tienda hispana de tu barrio en Wisconsin; nosotros la llevamos con total cuidado hasta el domicilio de tu familia en México.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/agentes"
            className="group inline-flex items-center justify-center gap-2.5 px-8 py-4 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold rounded-xl transition-colors duration-150 shadow-xl active:scale-95 text-base tracking-wide"
          >
            <span>Envía tu paquete</span>
            <ArrowRight size={18} className="stroke-[2.5] transition-transform duration-150 group-hover:translate-x-1 group-focus-visible:translate-x-1" />
          </Link>
        </div>
      </div>

    </section>
  );
};
