"use client";

import React, { useState } from "react";
import { TARIFF_CONFIG, APP_CONFIG } from "@/constants/config";
import { WarehouseMap } from "@/components/maps/WarehouseMap";
import { FranjasLogo } from "@/components/common/FranjasLogo";
import { WhatsAppIcon } from "@/components/common/WhatsAppIcon";
import { ArrowRight, CheckCircle2, Clock, Mail, MapPin, Navigation, Phone } from "lucide-react";

/**
 * Llave pública de Web3Forms (https://web3forms.com): manda cada mensaje al correo con el que se pidió.
 * Va en NEXT_PUBLIC_WEB3FORMS_KEY; puede ir en la página sin riesgo. Sin llave el formulario no finge enviar:
 * avisa que se escriba por WhatsApp.
 */
const WEB3FORMS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_KEY ?? "";

const MOTIVOS = ["Duda sobre un envío", "Recolección a domicilio", "Quiero ser agente"];

type Estado = "editando" | "enviando" | "enviado" | "error";

export default function ContactoClient() {
  const [form, setForm] = useState({ nombre: "", telefono: "", motivo: MOTIVOS[0], mensaje: "" });
  const [estado, setEstado] = useState<Estado>("editando");
  const [errorTelefono, setErrorTelefono] = useState(false);

  const waUrl = (texto: string) => `https://wa.me/${TARIFF_CONFIG.whatsappNumber}?text=${encodeURIComponent(texto)}`;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(APP_CONFIG.warehouseAddress)}`;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const digitos = form.telefono.replace(/\D/g, "");
    if (digitos.length < 10 || digitos.length > 13) {
      setErrorTelefono(true);
      return;
    }
    setErrorTelefono(false);
    if (!WEB3FORMS_KEY) {
      setEstado("error");
      return;
    }
    const botcheck = (e.currentTarget.elements.namedItem("botcheck") as HTMLInputElement | null)?.checked ?? false;
    setEstado("enviando");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_KEY,
          subject: `Contacto del sitio: ${form.motivo}`,
          from_name: "Sitio de Ideal Express",
          Nombre: form.nombre.trim(),
          Teléfono: form.telefono.trim(),
          Motivo: form.motivo,
          Mensaje: form.mensaje.trim(),
          botcheck,
        }),
      });
      const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
      setEstado(res.ok && data?.success ? "enviado" : "error");
    } catch {
      setEstado("error");
    }
  };

  const campo =
    "w-full px-4 py-3 text-base bg-white border border-[#D9D0C1] rounded-xl text-[#0E283F] placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-[#0E283F]";
  const etiqueta = "block text-sm font-semibold text-[#0E283F] mb-1.5";
  const dato = "flex items-start gap-3";
  const enlace = "hover:text-[#3E5C10] underline decoration-[#8FB838] decoration-2 underline-offset-4";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-12 sm:py-16 space-y-12 sm:space-y-16">
      <div className="grid lg:grid-cols-12 gap-10 lg:gap-16 items-start">
        {/* Columna izquierda: título, WhatsApp y datos */}
        <div className="lg:col-span-5 space-y-8">
          <header className="space-y-4">
            <FranjasLogo />
            <h1 className="font-display italic text-4xl sm:text-5xl font-black text-[#0E283F] tracking-[-0.015em] leading-[1.08] text-balance">
              ¿Tienes una duda? Escríbenos
            </h1>
            <p className="text-base sm:text-lg text-slate-700 leading-relaxed text-pretty">
              ¿Dudas sobre tu envío, una recolección o quieres ser agente? Escríbenos por WhatsApp, llámanos o déjanos un mensaje.
            </p>
          </header>

          <a
            href={waUrl("Hola, tengo una duda sobre mi envío a México.")}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-3 px-6 py-4 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] text-base font-bold rounded-xl transition-colors duration-150 active:scale-95"
          >
            <WhatsAppIcon className="w-6 h-6" />
            <span>Escríbenos por WhatsApp</span>
            <ArrowRight size={18} className="stroke-[2.5] transition-transform duration-150 group-hover:translate-x-1" />
          </a>

          <ul className="space-y-4 text-base text-slate-700 border-t border-[#E8E1D5] pt-8">
            <li className={dato}>
              <Phone size={20} className="text-[#3E5C10] shrink-0 mt-0.5" />
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {APP_CONFIG.phones.map((tel) => (
                  <a key={tel} href={`tel:+1${tel.replace(/\D/g, "")}`} className={`tabular-nums font-semibold text-[#0E283F] ${enlace}`}>
                    {tel}
                  </a>
                ))}
              </span>
            </li>
            <li className={dato}>
              <Mail size={20} className="text-[#3E5C10] shrink-0 mt-0.5" />
              <a href={`mailto:${APP_CONFIG.email}`} className={`font-semibold text-[#0E283F] ${enlace}`}>
                {APP_CONFIG.email}
              </a>
            </li>
            <li className={dato}>
              <Clock size={20} className="text-[#3E5C10] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p>Bodega: lunes a viernes, 9{" "}a.{" "}m. a 5{" "}p.{" "}m.</p>
                <p>Atención: lunes a viernes, 10{" "}a.{" "}m. a 6{" "}p.{" "}m.</p>
              </div>
            </li>
          </ul>
        </div>

        {/* Columna derecha: formulario */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-[#E8E1D5] p-6 sm:p-10" aria-labelledby="titulo-mensaje">
          <h2 id="titulo-mensaje" className="font-display font-bold text-2xl text-[#0E283F] mb-6">
            Déjanos un mensaje
          </h2>

          {estado === "enviado" ? (
            <div role="status" className="py-10 text-center space-y-3">
              <CheckCircle2 size={44} className="text-[#3E5C10] mx-auto" />
              <p className="font-display font-bold text-xl text-[#0E283F]">Recibimos tu mensaje</p>
              <p className="text-base text-slate-700">Te llamamos o te escribimos al {form.telefono} en horario de atención.</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {/* Trampa para robots: invisible para las personas */}
              <input type="checkbox" name="botcheck" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />

              <div>
                <label htmlFor="c-nombre" className={etiqueta}>Nombre</label>
                <input
                  id="c-nombre"
                  type="text"
                  required
                  autoComplete="name"
                  value={form.nombre}
                  onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                  className={campo}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="c-tel" className={etiqueta}>Teléfono</label>
                  <input
                    id="c-tel"
                    type="tel"
                    required
                    autoComplete="tel"
                    inputMode="tel"
                    value={form.telefono}
                    onChange={(e) => setForm({ ...form, telefono: e.target.value })}
                    aria-invalid={errorTelefono}
                    aria-describedby={errorTelefono ? "c-tel-error" : undefined}
                    className={`${campo} ${errorTelefono ? "border-red-600 ring-1 ring-red-600" : ""}`}
                    placeholder="(414) 000-0000"
                  />
                  {errorTelefono && (
                    <p id="c-tel-error" className="mt-1.5 text-sm text-red-700">Revisa el número: debe tener 10 dígitos.</p>
                  )}
                </div>
                <div>
                  <label htmlFor="c-motivo" className={etiqueta}>Motivo</label>
                  <select
                    id="c-motivo"
                    value={form.motivo}
                    onChange={(e) => setForm({ ...form, motivo: e.target.value })}
                    className={campo}
                  >
                    {MOTIVOS.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="c-mensaje" className={etiqueta}>Mensaje</label>
                <textarea
                  id="c-mensaje"
                  rows={5}
                  required
                  value={form.mensaje}
                  onChange={(e) => setForm({ ...form, mensaje: e.target.value })}
                  className={campo}
                  placeholder={form.motivo === "Recolección a domicilio" ? "Tu dirección y cuántas cajas son" : "Cuéntanos en qué te ayudamos"}
                />
              </div>

              {estado === "error" && (
                <p role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-base text-red-900">
                  No pudimos enviar tu mensaje.{" "}
                  <a
                    href={waUrl(`Hola, soy ${form.nombre}. ${form.mensaje}`.trim())}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline underline-offset-4"
                  >
                    Mándalo por WhatsApp
                  </a>{" "}
                  o llámanos.
                </p>
              )}

              <button
                type="submit"
                disabled={estado === "enviando" || !form.nombre.trim() || !form.mensaje.trim()}
                className="w-full sm:w-auto px-8 py-3.5 bg-[#0E283F] hover:bg-[#183D61] disabled:opacity-60 disabled:cursor-not-allowed text-white text-base font-bold rounded-xl transition-colors duration-150"
              >
                {estado === "enviando" ? "Enviando…" : "Enviar mensaje"}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Bodega central */}
      <section className="grid lg:grid-cols-12 gap-8 lg:gap-16 items-center" aria-labelledby="titulo-bodega">
        <div className="lg:col-span-5 space-y-4">
          <h2 id="titulo-bodega" className="font-display italic text-3xl sm:text-4xl font-black text-[#0E283F] tracking-[-0.015em]">
            Bodega central
          </h2>
          <p className="flex items-start gap-3 text-base text-slate-700">
            <MapPin size={20} className="text-[#3E5C10] shrink-0 mt-0.5" />
            <span>{APP_CONFIG.warehouseAddress}</span>
          </p>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 bg-[#F4EFE6] hover:bg-[#ECE4D6] text-[#0E283F] text-base font-bold rounded-xl transition-colors duration-150"
          >
            <Navigation size={17} className="text-[#3E5C10]" />
            <span>Cómo llegar</span>
          </a>
        </div>
        <div className="lg:col-span-7">
          <WarehouseMap className="h-72 sm:h-96 w-full rounded-2xl border border-[#E8E1D5]" />
        </div>
      </section>

      {/* Recolección a domicilio (alcance por confirmar con Toño) */}
      <section className="bg-[#0E283F] text-white rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-8">
        <div className="space-y-4 max-w-xl">
          <FranjasLogo />
          <h2 className="font-display italic text-3xl sm:text-4xl font-black tracking-[-0.015em] leading-[1.1] text-balance">
            ¿No puedes llevar tu caja?
          </h2>
          <p className="text-base text-slate-300 leading-relaxed text-pretty">
            Si tu caja pesa más de 40 lbs o no tienes cómo llevarla, pasamos por ella a tu domicilio en el área metropolitana de Milwaukee. Pídela con 24 horas hábiles de anticipación.
          </p>
        </div>
        <a
          href={waUrl("Hola, quisiera solicitar recolección de caja a domicilio en Milwaukee.")}
          target="_blank"
          rel="noopener noreferrer"
          className="group shrink-0 inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-[#8FB838] hover:bg-[#7BA029] text-[#0E283F] font-bold rounded-xl text-base transition-colors duration-150 active:scale-95"
        >
          <span>Pedir recolección</span>
          <ArrowRight size={18} className="stroke-[2.5] transition-transform duration-150 group-hover:translate-x-1" />
        </a>
      </section>
    </div>
  );
}
