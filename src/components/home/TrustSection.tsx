import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Accordion } from "@/components/common/Accordion";
import { ShieldCheck, Award, ArrowRight, CheckCircle2 } from "lucide-react";

export const TrustAndFaqRow: React.FC = () => {
  const faqItems = [
    {
      id: "faq-1",
      title: "¿Cuánto tarda mi envío en llegar a México?",
      content:
        "El tiempo estimado es de 2 a 3 semanas. Contamos con transporte consolidado desde Wisconsin a Laredo y entrega directa a domicilio con Estafeta, FedEx y Paquetexpress en México.",
    },
    {
      id: "faq-2",
      title: "¿Qué artículos puedo empacar en mi caja?",
      content:
        "Ropa, calzado, cobijas, juguetes, despensa seca y artículos de uso personal o del hogar. No se permiten armas, medicamentos controlados ni dinero en efectivo.",
    },
    {
      id: "faq-3",
      title: "¿Cómo cotizo el envío de mi caja?",
      content:
        "Visita cualquiera de nuestras sucursales autorizadas en Wisconsin para medir y pesar tu paquete, o contáctanos a través de nuestro botón de WhatsApp oficial para recibir orientación inmediata.",
    },
  ];

  return (
    <section className="py-14 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-10 items-stretch">
          {/* Columna 1: Confianza */}
          <div className="bg-[#FAF8F5] rounded-3xl p-5 sm:p-8 border border-[#E8E1D5] shadow-xs space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-bold text-[#0E283F]">
                  Trato de Familia a Familia
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 text-pretty">
                  Más de 10 años en Wisconsin · Empresa 100% familiar · Bodega matriz propia.
                </p>
              </div>

              <div className="relative h-48 sm:h-52 w-full rounded-2xl overflow-hidden bg-slate-900">
                <Image
                  src="/images/tienda-envio.webp"
                  alt="Una clienta entrega su caja de Ideal Express en el mostrador de una tienda del barrio y el agente la registra en su celular"
                  fill
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E283F]/85 via-transparent to-transparent"></div>
                <div className="absolute bottom-3 left-3 right-3 text-xs text-white font-medium">
                  «Sabemos el esfuerzo que hay detrás de cada paquete».
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-2 text-xs text-slate-700 border-t border-[#E8E1D5]">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className="text-[#3E5C10] shrink-0" />
                <span>Cruce legal y seguro en frontera</span>
              </div>
              <div className="flex items-center gap-2">
                <Award size={16} className="text-[#183D61] shrink-0" />
                <span>Garantía de entrega puerta a puerta</span>
              </div>
            </div>
          </div>

          {/* Columna 2: Ficha de Garantía y Cobertura */}
          <div className="bg-[#0E283F] text-white rounded-3xl p-5 sm:p-8 shadow-md flex flex-col justify-between space-y-6 border border-[#183D61]">
            <div className="space-y-3 border-b border-white/10 pb-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                <span className="uppercase tracking-wider font-bold text-[#8FB838]">
                  Cobertura Total
                </span>
                <span>Wisconsin ➔ Todo México</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                Entrega Puerta a Puerta
              </h3>
              <p className="text-xs text-slate-300 text-pretty leading-relaxed">
                Tu caja viaja segura desde la tienda de tu barrio hasta las manos de tu familia.
              </p>
            </div>

            {/* Puntos de Garantía */}
            <div className="space-y-4 py-2 text-xs text-slate-200">
              <div className="flex items-start gap-3">
                <ShieldCheck size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-semibold">Cruce Fronterizo Seguro</strong>
                  <span className="text-slate-300">Ruta directa coordinada vía Laredo con estricto apego legal.</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Award size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-semibold">Sin Cobros Ocultos</strong>
                  <span className="text-slate-300">Tu familiar no paga trámites ni aduanas al recibir en su casa.</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 size={18} className="text-[#8FB838] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-white block font-semibold">Última Milla Certificada</strong>
                  <span className="text-slate-300">Alianzas de entrega con Estafeta, FedEx y Paquetexpress.</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-white/10">
              <Link
                href="/agentes"
                className="inline-flex items-center justify-center gap-2 w-full py-3.5 text-center bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold rounded-xl text-xs uppercase tracking-wider transition active:scale-95"
              >
                <span>Ver sucursales autorizadas</span>
                <ArrowRight size={14} className="stroke-[2.5]" />
              </Link>
            </div>
          </div>

          {/* Columna 3: Preguntas Frecuentes Despejadas */}
          <div className="bg-[#FAF8F5] rounded-3xl p-5 sm:p-8 border border-[#E8E1D5] shadow-xs space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-2xl font-bold text-[#0E283F]">
                  Preguntas Frecuentes
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 text-pretty">
                  Lo que más nos consultan nuestros clientes antes de enviar:
                </p>
              </div>

              <Accordion items={faqItems} defaultOpenId="faq-1" />
            </div>

            <div className="pt-4 border-t border-[#E8E1D5]">
              <Link
                href="/contacto"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E283F] hover:text-[#3E5C10] transition"
              >
                <span>¿Tienes más preguntas? Contáctanos directamente</span>
                <ArrowRight size={14} className="text-[#3E5C10]" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
