import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TIENDA, SITE_URL } from "./config";
import { pesos, fechaCorta } from "./calculos";

/** Envía un WhatsApp con Wassenger. Devuelve null si salió bien o el texto del error. */
export type OpcionesEnvio = {
  /** URL pública de una imagen para mandarla con el texto como pie de foto */
  media?: string | null;
  /** Segundos de espera antes de que Wassenger lo entregue (para escalonar envíos masivos) */
  retrasoSeg?: number;
};

export async function enviarWhatsApp(telefono: string, mensaje: string, op: OpcionesEnvio = {}): Promise<string | null> {
  const token = process.env.WASSENGER_API_TOKEN;
  if (!token) return "WASSENGER_API_TOKEN no configurado";
  const body: Record<string, unknown> = { phone: "+" + telefono.replace(/\D/g, ""), message: mensaje };
  if (process.env.WASSENGER_DEVICE_ID) body.device = process.env.WASSENGER_DEVICE_ID;
  if (op.media) body.media = { url: op.media };
  if (op.retrasoSeg && op.retrasoSeg > 0) body.schedule = { delay: Math.round(op.retrasoSeg) };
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
  op: OpcionesEnvio = {},
): Promise<"enviado" | "duplicado" | "error"> {
  const { error: dup } = await sb
    .from("fersi_mensajes")
    .insert({ ...m, estado: "pendiente" });
  if (dup) return dup.code === "23505" ? "duplicado" : "error";
  const err = await enviarWhatsApp(m.telefono, m.texto, op);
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
    `Hola ${primerNombre(nombre)} 💕 Este es tu enlace personal de ${TIENDA}. Ahí ves el catálogo, apartas lo que te guste y consultas tus abonos:\n${link(token)}\n\nGuárdalo, es solo tuyo. Si quieres enterarte primero de lo nuevo, ahí mismo puedes activar los avisos por WhatsApp ✨`,
  nuevoProducto: (nombre: string, producto: string, pagos: number, monto: number, token: string) =>
    `Hola ${primerNombre(nombre)} ✨ Llegó algo nuevo a ${TIENDA}:\n\n*${producto}*\n${pagos} pagos de *${pesos(monto)}* quincenales\n\nApártalo aquí 👉 ${link(token)}#catalogo\n\n_¿Ya no quieres estos avisos? Desactívalos en ${link(token)}#avisos_`,
  novedades: (nombre: string, lista: string, token: string) =>
    `Hola ${primerNombre(nombre)} ✨ Llegaron novedades a ${TIENDA}:\n\n${lista}\n\nVelas y apártalas aquí 👉 ${link(token)}#catalogo\n\n_¿Ya no quieres estos avisos? Desactívalos en ${link(token)}#avisos_`,
};
