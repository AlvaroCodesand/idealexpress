"use client";

import React, { useId, useState } from "react";
import { Plus } from "lucide-react";

export interface AccordionItem {
  id: string;
  title: string;
  content: string;
}

interface AccordionProps {
  items: AccordionItem[];
  defaultOpenId?: string;
  className?: string;
}

/**
 * Una respuesta abierta a la vez. Cada pregunta es un botón ligado a su respuesta (aria-controls);
 * la respuesta cerrada sigue en el HTML (la lee Google) pero queda fuera del foco con `inert`.
 * Abre con una transición corta de altura (grid-rows 0fr → 1fr); sin movimiento si el sistema lo pide.
 */
export const Accordion: React.FC<AccordionProps> = ({
  items,
  defaultOpenId,
  className = "divide-y divide-[#E8E1D5] border-y border-[#E8E1D5]",
}) => {
  const [openId, setOpenId] = useState<string | null>(defaultOpenId || null);
  const base = useId();

  return (
    <div className={className}>
      {items.map((item) => {
        const isOpen = openId === item.id;
        const botonId = `${base}-${item.id}-q`;
        const panelId = `${base}-${item.id}-a`;
        return (
          <div key={item.id}>
            <h3>
              <button
                type="button"
                id={botonId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId((prev) => (prev === item.id ? null : item.id))}
                className="group w-full text-left flex items-center justify-between gap-4 py-5 font-display font-bold text-[1.0625rem] sm:text-lg leading-snug text-[#0E283F] hover:text-[#3E5C10] transition-colors duration-150"
              >
                <span>{item.title}</span>
                <span
                  aria-hidden="true"
                  className={`grid place-items-center size-8 shrink-0 rounded-full border transition duration-200 motion-reduce:transition-none ${
                    isOpen ? "rotate-45 bg-[#0E283F] border-[#0E283F] text-white" : "border-[#D9D0C1] text-[#0E283F] group-hover:border-[#3E5C10]"
                  }`}
                >
                  <Plus size={16} strokeWidth={2.5} />
                </span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={botonId}
              inert={!isOpen}
              className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${
                isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
              }`}
            >
              <div className="overflow-hidden">
                <p className="pb-5 pr-12 text-base text-slate-700 leading-relaxed text-pretty">{item.content}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
