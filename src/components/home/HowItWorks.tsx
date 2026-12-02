import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { FranjasLogo } from "@/components/common/FranjasLogo";
import { ProcessRoute } from "./ProcessRoute";

export const HowItWorks: React.FC = () => {
  return (
    <section className="py-16 sm:py-24 bg-white border-b border-[#E8E1D5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16 space-y-3">
          <FranjasLogo className="justify-center mb-5" />
          <h2 className="font-display italic text-3xl sm:text-5xl font-black text-[#0E283F] tracking-[-0.015em] text-balance">
            De tu tienda en Wisconsin a la puerta de tu gente
          </h2>
          <p className="text-base sm:text-lg text-slate-700 leading-relaxed text-pretty">
            Así viaja tu caja, en cuatro pasos.
          </p>
        </div>

        <ProcessRoute />

        <div className="mt-12 sm:mt-14 text-center">
          <Link
            href="/agentes"
            className="group inline-flex items-center gap-2 border-b-2 border-[#8FB838] pb-0.5 text-base font-bold text-[#0E283F] transition-colors duration-150 hover:text-[#3E5C10]"
          >
            <span>Encuentra la tienda más cercana</span>
            <ArrowRight size={16} className="stroke-[2.5] text-[#3E5C10] transition-transform duration-150 group-hover:translate-x-1 group-focus-visible:translate-x-1" />
          </Link>
        </div>
      </div>
    </section>
  );
};
