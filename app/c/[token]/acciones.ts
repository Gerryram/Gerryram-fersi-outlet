"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { clientaPorToken } from "@/lib/datos";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { pesos } from "@/lib/calculos";

export async function apartar(token: string, productoId: string) {
  const sb = db();
  const clienta = await clientaPorToken(sb, token);
  if (!clienta) redirect("/");

  const { data: p } = await sb.from("fersi_productos").select("*").eq("id", productoId).eq("activo", true).single();
  const volver: (q: string) => never = (q) => redirect(`/c/${token}?${q}#catalogo`);

  if (!p || (p.stock !== null && p.stock <= 0)) volver("error=" + encodeURIComponent("Ese producto ya no está disponible."));
  if (clienta.semaforo === "morosa")
    volver("error=" + encodeURIComponent("Ponte al corriente con tus abonos para poder apartar algo nuevo 🙏"));
  if (Number(p.precio_abonos) > clienta.disponible)
    volver("error=" + encodeURIComponent(`Tu crédito disponible es ${pesos(clienta.disponible)}. Elige algo dentro de tu límite.`));

  const { error } = await sb.from("fersi_ventas").insert({
    clienta_id: clienta.id,
    producto_id: p.id,
    descripcion: p.nombre,
    precio_total: p.precio_abonos,
    num_pagos: p.num_pagos,
    estado: "apartado",
  });
  if (error) volver("error=" + encodeURIComponent("No se pudo apartar, intenta de nuevo."));

  const tienda = process.env.NEXT_PUBLIC_WHATSAPP_TIENDA;
  if (tienda) {
    await enviarWhatsApp(tienda, `🛍️ Nuevo apartado: ${clienta.nombre} (${clienta.area ?? "sin área"}) quiere ${p.nombre} — ${p.num_pagos} pagos de ${pesos(Number(p.precio_abonos) / p.num_pagos)}. Apruébalo en el panel.`);
  }
  volver("ok=" + encodeURIComponent(`¡Listo! Apartaste ${p.nombre}. Te avisamos cuando esté confirmado 💕`));
}

/** La clienta da (o retira) su permiso para recibir avisos de productos nuevos por WhatsApp. */
export async function cambiarAvisos(token: string, activar: boolean) {
  const sb = db();
  const clienta = await clientaPorToken(sb, token);
  if (!clienta) redirect("/");
  await sb
    .from("fersi_clientas")
    .update(
      activar
        ? { avisos_whatsapp: true, avisos_aceptado_at: new Date().toISOString(), avisos_baja_at: null }
        : { avisos_whatsapp: false, avisos_baja_at: new Date().toISOString() },
    )
    .eq("id", clienta.id);
  redirect(
    `/c/${token}?ok=` +
      encodeURIComponent(activar ? "¡Listo! Te avisaremos por WhatsApp cuando lleguen productos nuevos ✨" : "Ya no recibirás avisos de productos nuevos.") +
      "#avisos",
  );
}
