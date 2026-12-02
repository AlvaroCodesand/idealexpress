import React from "react";

/** Las cuatro franjas inclinadas del bumerán del logo (amarillo, verde, azul, azul gris). Acento sobre los títulos. */
export const FranjasLogo: React.FC<{ className?: string }> = ({ className = "" }) => (
  <div aria-hidden className={`flex gap-[5px] ${className}`}>
    {["#E3DC4E", "#A9C64C", "#5E9CC0", "#487888"].map((color) => (
      <span key={color} className="block h-[7px] w-[34px] -skew-x-[35deg] rounded-[1px]" style={{ background: color }} />
    ))}
  </div>
);
