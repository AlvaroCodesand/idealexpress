import React from "react";
import type { Metadata } from "next";
import { HeroSection } from "@/components/home/HeroSection";
import { HowItWorks } from "@/components/home/HowItWorks";
import { AboutSection } from "@/components/home/AboutSection";
import { DeliverySection, FaqSection } from "@/components/home/TrustSection";
import { FaqJsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Ideal Express | Envíos y Paquetería a todo México desde Wisconsin",
  description:
    "Más de 10 años conectando familias en Wisconsin con todo México. Envíos seguros y con trato de familia a familia.",
  keywords: [
    "envíos a México desde Wisconsin",
    "paquetería a México en Wisconsin",
    "enviar paquete a México",
    "encomiendas a México",
    "cajas a México desde Wisconsin",
    "paquetería mexicana Wisconsin",
    "Ideal Express",
  ],
  alternates: {
    canonical: "https://www.idealexpresswi.com",
  },
};

export default function HomePage() {
  return (
    <div>
      {/* 1. Hero Amplio y Despejado con CTA Directo */}
      <HeroSection />

      {/* 2. Trayecto en 4 Pasos Visuales */}
      <HowItWorks />

      {/* 3. Sobre nosotros: la caja se entrega en la tienda del barrio */}
      <AboutSection />

      {/* 4. Entrega en México: la caja llega a la casa */}
      <DeliverySection />

      {/* 5. Preguntas frecuentes */}
      <FaqSection />
      <FaqJsonLd />
    </div>
  );
}
