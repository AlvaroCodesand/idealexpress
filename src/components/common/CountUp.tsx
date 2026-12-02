"use client";

import React, { useEffect, useRef } from "react";

/**
 * Cifra que cuenta rápido desde cero la primera vez que se ve. El HTML trae el número final
 * (sin JavaScript, para buscadores y con "reducir movimiento" se queda así).
 */
export const CountUp: React.FC<{ value: number; suffix?: string; className?: string }> = ({ value, suffix = "", className }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const inicio = performance.now();
        const DURACION = 700;
        const paso = (ahora: number) => {
          const t = Math.min(1, (ahora - inicio) / DURACION);
          const frenado = 1 - Math.pow(1 - t, 4);
          el.textContent = `${Math.round(value * frenado)}${suffix}`;
          if (t < 1) frame = requestAnimationFrame(paso);
        };
        frame = requestAnimationFrame(paso);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, suffix]);

  return (
    <span ref={ref} className={className}>
      {value}
      {suffix}
    </span>
  );
};
