import React from "react";
import type { Metadata } from "next";
import ContactoClient from "./ContactoClient";

export const metadata: Metadata = {
  title: "Contacto y bodega central en Milwaukee, WI | Ideal Express",
  description:
    "Escríbenos por WhatsApp, llámanos o déjanos un mensaje. Bodega central en 1565 W Greenfield Ave, Milwaukee, WI 53204, y recolección de cajas a domicilio.",
  keywords: [
    "teléfono ideal express milwaukee",
    "dirección bodega ideal express",
    "recolección de paquetes a domicilio milwaukee",
    "contacto paquetería a méxico wisconsin",
    "oficina paquetería greenfield ave milwaukee",
  ],
  alternates: {
    canonical: "https://www.idealexpresswi.com/contacto",
  },
  other: {
    "geo.region": "US-WI",
    "geo.placename": "Milwaukee, Wisconsin",
    "geo.position": "43.0163;-87.9333",
    "ICBM": "43.0163, -87.9333",
  },
};

export default function ContactoPage() {
  return <ContactoClient />;
}
