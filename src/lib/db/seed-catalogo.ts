import { SEED_AGENTS } from "@/constants/seedData";

export interface SucursalSeed {
  id: string;
  nombre: string;
  prefijo: string;
  tipo: "interno" | "externo";
  contacto: string | null;
  direccion: string | null;
  ciudad: string | null;
  estado: string | null;
  cp: string | null;
  telefono: string | null;
  horario: string | null;
  lat: number | null;
  lng: number | null;
  visibleDirectorio: boolean;
}

/**
 * Prefijos propuestos para las 20 sucursales (15 oficiales sembradas + 5 que
 * aparecen en el Excel de 2026). El tipo interno/externo es una inferencia a
 * confirmar con Ideal Express: corregirlo es cambiar una columna.
 */
const PREFIJOS: Record<string, { prefijo: string; tipo: "interno" | "externo" }> = {
  "AG-01": { prefijo: "CM", tipo: "interno" }, // El Correcaminos Multiservicios
  "AG-02": { prefijo: "R", tipo: "interno" }, // Rivera's Western Wear
  "AG-03": { prefijo: "AC", tipo: "externo" }, // Angie's Candy Store
  "AG-04": { prefijo: "MM", tipo: "externo" }, // Money Mart
  "AG-05": { prefijo: "CC", tipo: "interno" }, // El Correcaminos Communication
  "AG-06": { prefijo: "BC", tipo: "interno" }, // BrewCity Airbrush & Prints
  "AG-07": { prefijo: "MR", tipo: "externo" }, // M&R Locksmith
  "AG-08": { prefijo: "MF", tipo: "externo" }, // 7 Mile Fair
  "AG-09": { prefijo: "SJ", tipo: "externo" }, // Super Mercado Jimenez
  "AG-10": { prefijo: "TL", tipo: "externo" }, // Taquería Luisito
  "AG-11": { prefijo: "LU", tipo: "externo" }, // Lupita's Mexican Store
  "AG-12": { prefijo: "LM", tipo: "externo" }, // Carnicería y Taquería La Mexicana
  "AG-13": { prefijo: "SL", tipo: "externo" }, // San Luis Grocery
  "AG-14": { prefijo: "IL", tipo: "interno" }, // Intercambios Lucy
  "AG-15": { prefijo: "ST", tipo: "externo" }, // Saúl Tax Services
};

/** Sucursales que solo aparecen en el Excel: sin domicilio, no salen en el directorio público. */
const EXTRAS: Array<{ id: string; nombre: string; prefijo: string; tipo: "interno" | "externo" }> = [
  { id: "AG-16", nombre: "La Tiendita", prefijo: "LT", tipo: "interno" },
  { id: "AG-17", nombre: "Club Herbalife", prefijo: "CH", tipo: "externo" },
  { id: "AG-18", nombre: "Jimmys Creations", prefijo: "JC", tipo: "externo" },
  { id: "AG-19", nombre: "Decoraciones Betty", prefijo: "DB", tipo: "externo" },
  { id: "AG-20", nombre: "Baj Bodega", prefijo: "BB", tipo: "externo" },
];

export function buildSucursalesSeed(): SucursalSeed[] {
  const fromAgents = SEED_AGENTS.map((a): SucursalSeed => {
    const meta = PREFIJOS[a.id];
    if (!meta) throw new Error(`Falta el prefijo de la sucursal ${a.id} (${a.storeName})`);
    return {
      id: a.id,
      nombre: a.storeName,
      prefijo: meta.prefijo,
      tipo: meta.tipo,
      contacto: a.contactName || null,
      direccion: a.address,
      ciudad: a.city,
      estado: a.state,
      cp: a.zip,
      telefono: a.phone,
      horario: a.hours || null,
      lat: a.lat,
      lng: a.lng,
      visibleDirectorio: true,
    };
  });

  const extras = EXTRAS.map(
    (e): SucursalSeed => ({
      ...e,
      contacto: null,
      direccion: null,
      ciudad: null,
      estado: null,
      cp: null,
      telefono: null,
      horario: null,
      lat: null,
      lng: null,
      visibleDirectorio: false,
    })
  );

  return [...fromAgents, ...extras];
}

/**
 * Precio de envío por tamaño de caja (pulgadas), tomado del Excel de 2026:
 * el precio más común de cada tamaño, sin las variantes de +$5.
 * Ideal Express lo revisa; quitar o corregir una fila es editar este catálogo.
 */
export const TARIFAS_CAJA_SEED: Array<{ medidas: string; precioCents: number }> = [
  { medidas: "10x10x10", precioCents: 6900 },
  { medidas: "12x12x12", precioCents: 7900 },
  { medidas: "14x14x14", precioCents: 8900 },
  { medidas: "16x16x16", precioCents: 11900 },
  { medidas: "18x18x18", precioCents: 14900 },
  { medidas: "20x20x20", precioCents: 18900 },
  { medidas: "22x22x22", precioCents: 21900 },
  { medidas: "24x24x24", precioCents: 25900 },
];

export const AGENTE_PRUEBA = {
  id: "LG-PRUEBA-AG-01",
  sucursalId: "AG-01",
  nombre: "Agente de prueba",
  /** PIN de prueba. Se reemplaza al salir a producción (ver scripts/pins-produccion.md). */
  pin: process.env.TEST_AGENT_PIN || "ideal2026",
};
