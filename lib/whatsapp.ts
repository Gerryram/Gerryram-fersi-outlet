import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TIENDA, SITE_URL } from "./config";
import { pesos, fechaCorta } from "./calculos";

/** Envía un WhatsApp con Wassenger. Devuelve null si salió bien o el texto del error. */
export async function enviarWhatsApp(telefono: string, mensaje: string): Promise<string | null> {
  const token = process.env.WASSENGER_API_TOKEN;
  if (!token) return "WASSENGER_API_TOKEN no configurado";
  const body: Record<string, string> = { phone: "+" + telefono.replace(/\D/g, ""), message: mensaje };
  if (process.env.WASSENGER_DEVICE_ID) body.device = process.env.WASSENGER_DEVICE_ID;
  try {
    const res = await fetch("https://api.wassenger.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", Token: token },
      body: JSON.stringify(body),
    });
    return res.ok ? null : `Wassenger ${res.status}: ${(await res.text()).slice(0, 300)}`;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/**
 * Envía una sola vez por (tipo, referencia). Si ya existe en la bitácora no se repite,
 * así el cron puede correr varias veces al día sin mandar duplicados.
 */
export async function enviarUnaVez(
  sb: SupabaseClient,
  m: { clienta_id: string; telefono: string; tipo: string; referencia: string; texto: string },
): Promise<"enviado" | "duplicado" | "error"> {
  const { error: dup } = await sb
    .from("fersi_mensajes")
    .insert({ ...m, estado: "pendiente" });
  if (dup) return dup.code === "23505" ? "duplicado" : "error";
  const err = await enviarWhatsApp(m.telefono, m.texto);
  await sb
    .from("fersi_mensajes")
    .update({ estado: err ? "error" : "enviado", error: err })
    .eq("tipo", m.tipo)
    .eq("referencia", m.referencia);
  return err ? "error" : "enviado";
}

const primerNombre = (n: string) => n.trim().split(/\s+/)[0];
const link = (token: string) => `${SITE_URL}/c/${token}`;

export const plantillas = {
  recordatorio: (nombre: string, monto: number, fecha: string, producto: string, token: string) =>
    `Hola ${primerNombre(nombre)} 💕 Te recuerdo que mañana ${fechaCorta(fecha)} toca tu abono de *${pesos(monto)}* de ${producto}.\n\nConsulta tu cuenta aquí: ${link(token)}\n\n— ${TIENDA}`,
  atraso: (nombre: string, monto: number, token: string) =>
    `Hola ${primerNombre(nombre)}, ¿cómo estás? Veo pendiente un abono de *${pesos(monto)}*. Si ya lo hiciste, avísame para registrarlo 🙏\n\nTu cuenta: ${link(token)}\n\n— ${TIENDA}`,
  confirmacion: (nombre: string, monto: number, saldo: number, token: string) =>
    saldo > 0
      ? `¡Gracias ${primerNombre(nombre)}! ✅ Recibí tu abono de *${pesos(monto)}*. Te quedan ${pesos(saldo)}.\n\nTu cuenta: ${link(token)}`
      : `¡Gracias ${primerNombre(nombre)}! ✅ Recibí tu abono de *${pesos(monto)}* y *quedaste liquidada* 🎉 Ya puedes apartar algo nuevo: ${link(token)}`,
  bienvenida: (nombre: string, token: string) =>
    `Hola ${primerNombre(nombre)} 💕 Este es tu enlace personal de ${TIENDA}. Ahí ves el catálogo, apartas lo que te guste y consultas tus abonos:\n${link(token)}\n\nGuárdalo, es solo tuyo.`,
};
