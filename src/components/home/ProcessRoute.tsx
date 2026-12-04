"use client";

import React, { useEffect, useRef, useState } from "react";
import { Heart, Home, Smartphone, Store, Truck } from "lucide-react";

/**
 * El viaje de la caja en 4 pasos. El camioncito espera estacionado en la tienda; cuando la ruta entra en pantalla,
 * arranca, recorre la línea con pausas en cada parada (cada una se enciende al llegar) y en la casa sube un
 * corazón. Pasa una sola vez. En computadora va en fila; en celular, hacia abajo.
 *
 * Tiempos: las animaciones `ruta-*` de globals.css duran 3.6 s y empiezan sin espera; el camión llega a las
 * paradas al 28, 56 y 84 %. Si se cambian ahí, cambiarlos también aquí.
 */
const pasos = [
  { icon: Store, title: "Lleva tu caja a la tienda", desc: "Entrégala en cualquiera de nuestras tiendas en Wisconsin." },
  { icon: Smartphone, title: "La registramos", desc: "El agente la registra y te da tu comprobante." },
  { icon: Truck, title: "Cruza a México", desc: "La recogemos en la tienda y nosotros nos encargamos del viaje." },
  { icon: Home, title: "Llega a su puerta", desc: "Tu familia la recibe en su casa, en cualquier estado de México." },
];
const INICIO = 0;
const DURACION = 3.6;
const LLEGADAS = [0, 0.28, 0.56, 0.84].map((f) => INICIO + f * DURACION); // segundos

type Riel = { x1: number; y1: number; x2: number; y2: number; horizontal: boolean };

export const ProcessRoute: React.FC = () => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [riel, setRiel] = useState<Riel | null>(null);
  const [run, setRun] = useState(false);

  // Mide el centro de la primera y la última parada para tender la línea entre ellas.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const medir = () => {
      const paradas = wrap.querySelectorAll<HTMLElement>("[data-parada]");
      if (paradas.length < 2) return;
      const base = wrap.getBoundingClientRect();
      const centro = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 };
      };
      const a = centro(paradas[0]);
      const b = centro(paradas[paradas.length - 1]);
      setRiel({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, horizontal: Math.abs(a.y - b.y) < 2 });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Arranca en cuanto la ruta entra en pantalla (20 % arriba del borde de abajo). Con "reducir movimiento" el CSS no mueve la caja:
  // solo enciende los pasos uno tras otro.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRun(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -20% 0px" },
    );
    io.observe(wrap);
    return () => io.disconnect();
  }, []);

  const eje = riel?.horizontal ? "x" : "y";
  const tramo: React.CSSProperties | undefined = riel
    ? riel.horizontal
      ? { left: riel.x1, top: riel.y1 - 1, width: riel.x2 - riel.x1, height: 2 }
      : { left: riel.x1 - 1, top: riel.y1, width: 2, height: riel.y2 - riel.y1 }
    : undefined;

  return (
    <div ref={wrapRef} className={`relative ${run ? "ruta-run" : ""}`}>
      {riel && (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {/* Lo que falta por recorrer, punteado; lo recorrido, verde sólido */}
          <div className={`absolute ruta-base-${eje}`} style={tramo} />
          <div className={`absolute bg-[#7BA029] ruta-fill-${eje}`} style={tramo} />
        </div>
      )}

      <ol className="relative grid gap-10 lg:grid-cols-4 lg:gap-8">
        {pasos.map(({ icon: Icon, title, desc }, i) => (
          <li
            key={title}
            className="grid content-start grid-cols-[2.5rem_1fr] gap-x-4 lg:grid-cols-1 lg:justify-items-center lg:text-center"
            style={{ "--d": `${LLEGADAS[i]}s` } as React.CSSProperties}
          >
            <div className="flex justify-center pt-[18px] lg:pt-0 lg:h-10 lg:items-center">
              <span data-parada aria-hidden className="ruta-stop relative block size-3 rounded-full bg-[#E8E1D5] ring-4 ring-white" />
            </div>
            <div className="space-y-3 lg:mt-5 lg:flex lg:flex-col lg:items-center">
              <span className="ruta-icon grid size-12 place-items-center rounded-2xl border border-[#E8E1D5] bg-[#FAF8F5] text-[#0E283F]">
                <Icon size={22} strokeWidth={2} aria-hidden />
              </span>
              <h3 className="font-display text-xl font-bold text-[#0E283F]">
                <span className="sr-only">Paso </span>
                <span className="mr-1.5 text-[#3E5C10] tabular-nums">{i + 1}.</span>
                {title}
              </h3>
              <p className="max-w-[32ch] text-base leading-relaxed text-slate-700 text-pretty">{desc}</p>
            </div>
          </li>
        ))}
      </ol>

      {riel && (
        <div aria-hidden className={`ruta-capa-caja pointer-events-none absolute inset-0 ${riel.horizontal ? "overflow-x-clip" : ""}`}>
          <div className={`absolute ruta-move-${eje}`} style={tramo}>
            <span className={`absolute -translate-x-1/2 ${riel.horizontal ? "left-0 top-1/2 -translate-y-full mt-px" : "left-1/2 top-0 -translate-y-1/2"}`}>
              <Camioncito chico={!riel.horizontal} />
            </span>
            <span className={`absolute -translate-x-1/2 ${riel.horizontal ? "left-0 top-1/2 -translate-y-[66px]" : "left-1/2 top-0 -translate-y-[42px]"}`}>
              <span className="ruta-heart block text-[#7BA029]">
                <Heart size={22} strokeWidth={2.25} fill="#8FB838" />
              </span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

/** Camioncito de reparto con la caja de cartón en la plataforma; las ruedas giran mientras avanza. */
const Camioncito: React.FC<{ chico?: boolean }> = ({ chico }) => (
  <svg className="ruta-truck block" width={chico ? 48 : 64} height={chico ? 30 : 40} viewBox="0 0 64 40" fill="none">
    {/* Caja de cartón con su cinta */}
    <rect x="4" y="5" width="30" height="22" rx="2" fill="#C9A273" stroke="#A9824F" />
    <rect x="17" y="5" width="4" height="22" fill="#B88F5E" />
    {/* Cabina */}
    <path d="M36 13h13l9 9v8H36z" fill="#0E283F" />
    <path d="M40 16h8l6 6H40z" fill="#DCE7F2" />
    <rect x="36" y="26" width="22" height="2" fill="#8FB838" />
    <rect x="56" y="23" width="2" height="3" rx="1" fill="#F5D76E" />
    {/* Chasis */}
    <rect x="2" y="27" width="58" height="4" rx="1.5" fill="#0E283F" />
    {/* Ruedas */}
    {[14, 48].map((cx) => (
      <g key={cx} className="ruta-wheel">
        <circle cx={cx} cy="33" r="5.5" fill="#0E283F" />
        <circle cx={cx} cy="33" r="2.25" fill="#E8E1D5" />
        <rect x={cx - 0.75} y="28.5" width="1.5" height="3" fill="#E8E1D5" />
      </g>
    ))}
  </svg>
);
