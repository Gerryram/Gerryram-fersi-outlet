import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cargarClientas, type Producto } from "./datos";
import { enviarUnaVez, plantillas } from "./whatsapp";
import { pesos } from "./calculos";

/** Segundos entre un mensaje y el siguiente. Escalonar evita que WhatsApp marque el número como spam. */
export const SEPARACION_SEG = 20;

export type ResultadoAnuncio = { programados: number; repetidos: number; errores: number; minutos: number };

/**
 * Avisa por WhatsApp a las clientas que DIERON PERMISO (avisos_whatsapp = true) sobre uno o varios productos nuevos.
 * • Un producto → mensaje con foto. Varios → un solo mensaje con la lista (no se les llena el chat).
 * • No se avisa a morosas (no pueden apartar).
 * • Cada clienta recibe cada anuncio una sola vez (bitácora fersi_mensajes).
 */
export async function anunciarProductos(sb: SupabaseClient, ids: string[]): Promise<ResultadoAnuncio> {
  if (!process.env.WASSENGER_API_TOKEN) throw new Error("Falta configurar WASSENGER_API_TOKEN en Vercel para enviar avisos.");
  const { data } = await sb.from("fersi_productos").select("*").in("id", ids).eq("activo", true);
  const productos = (data ?? []) as Producto[];
  if (!productos.length) return { programados: 0, repetidos: 0, errores: 0, minutos: 0 };

  const clientas = (await cargarClientas(sb)).filter((c) => c.avisos_whatsapp && c.semaforo !== "morosa");
  const r: ResultadoAnuncio = { programados: 0, repetidos: 0, errores: 0, minutos: 0 };
  const ref = productos.map((p) => p.id).sort().join(",");
  const conFoto = productos.find((p) => p.imagen_url)?.imagen_url ?? null;

  // Lotes de 5 peticiones en paralelo; Wassenger se encarga de entregarlos escalonados
  let turno = 0;
  for (let i = 0; i < clientas.length; i += 5) {
    await Promise.all(
      clientas.slice(i, i + 5).map(async (c) => {
        const texto =
          productos.length === 1
            ? plantillas.nuevoProducto(
                c.nombre,
                productos[0].nombre,
                productos[0].num_pagos,
                Number(productos[0].precio_abonos) / productos[0].num_pagos,
                c.token,
              )
            : plantillas.novedades(
                c.nombre,
                productos.map((p) => `• ${p.nombre} — ${p.num_pagos} × ${pesos(Number(p.precio_abonos) / p.num_pagos)}`).join("\n"),
                c.token,
              );
        const retrasoSeg = turno++ * SEPARACION_SEG;
        const res = await enviarUnaVez(
          sb,
          { clienta_id: c.id, telefono: c.telefono, tipo: "nuevo_producto", referencia: `${ref}:${c.id}`, texto },
          { media: conFoto, retrasoSeg },
        );
        if (res === "enviado") r.programados++;
        else if (res === "duplicado") r.repetidos++;
        else r.errores++;
      }),
    );
  }
  r.minutos = Math.ceil((turno * SEPARACION_SEG) / 60);
  await sb.from("fersi_productos").update({ anunciado_at: new Date().toISOString() }).in("id", ids);
  return r;
}

export const resumenAnuncio = (r: ResultadoAnuncio) =>
  r.programados === 0 && r.errores === 0
    ? "No hay clientas suscritas a los avisos todavía."
    : `Aviso programado para ${r.programados} clienta(s)` +
      (r.minutos > 1 ? `; se entregan escalonados en ~${r.minutos} min` : "") +
      (r.errores ? `. ${r.errores} no se pudieron enviar (revisa Wassenger)` : "") +
      ".";
