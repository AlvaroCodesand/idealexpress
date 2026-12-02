import React from "react";
import { ProcessRoute } from "./ProcessRoute";

export const HowItWorks: React.FC = () => {
  return (
    <section className="py-16 sm:py-24 bg-white border-b border-[#E8E1D5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16 space-y-3">
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-[#0E283F] tracking-tight text-balance">
            De tu tienda en Wisconsin a la puerta de tu gente
          </h2>
          <p className="text-base sm:text-lg text-slate-700 leading-relaxed text-pretty">
            Así viaja tu caja, en cuatro pasos.
          </p>
        </div>

        <ProcessRoute />
      </div>
    </section>
  );
};
