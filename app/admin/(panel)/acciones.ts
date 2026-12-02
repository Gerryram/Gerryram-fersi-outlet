"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { registrarAbono, despuesDeAbono } from "@/lib/operaciones";
import { enviarUnaVez, plantillas } from "@/lib/whatsapp";
import { db } from "@/lib/supabase";
import { anunciarProductos, resumenAnuncio } from "@/lib/anuncios";

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(f.get(k));
const tel = (t: string) => {
  const d = t.replace(/\D/g, "");
  return d.length === 10 ? "521" + d : d; // 10 dígitos MX → 521XXXXXXXXXX
};

function ir(ruta: string, msg: { ok?: string; error?: string }): never {
  revalidatePath("/admin", "layout");
  const q = msg.error ? `error=${encodeURIComponent(msg.error)}` : `ok=${encodeURIComponent(msg.ok ?? "Listo")}`;
  redirect(`${ruta}${ruta.includes("?") ? "&" : "?"}${q}`);
}

async function intentar(ruta: string, ok: string, fn: () => Promise<unknown>): Promise<never> {
  let error: string | undefined;
  try {
    await fn();
  } catch (e) {
    error = e instanceof Error ? e.message : "Ocurrió un error";
  }
  ir(ruta, error ? { error } : { ok });
}

const chk = (r: { error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
};

// ---------------- Clientas ----------------
export async function crearClienta(form: FormData) {
  const sb = await requireAdmin();
  const telefono = tel(txt(form, "telefono"));
  if (telefono.length < 12) ir("/admin/clientas", { error: "Teléfono inválido (usa 10 dígitos)" });
  const { data, error } = await sb
    .from("fersi_clientas")
    .insert({
      nombre: txt(form, "nombre"),
      telefono,
      area: txt(form, "area") || null,
      embajadora_id: txt(form, "embajadora_id") || null,
      limite_credito: num(form, "limite_credito") || 1000,
    })
    .select("id")
    .single();
  if (error) ir("/admin/clientas", { error: error.message });
  ir(`/admin/clientas/${data.id}`, { ok: "Clienta creada. Envíale su enlace por WhatsApp." });
}

export async function actualizarClienta(id: string, form: FormData) {
  const sb = await requireAdmin();
  await intentar(`/admin/clientas/${id}`, "Datos guardados", async () =>
    chk(
      await sb
        .from("fersi_clientas")
        .update({
          nombre: txt(form, "nombre"),
          telefono: tel(txt(form, "telefono")),
          area: txt(form, "area") || null,
          embajadora_id: txt(form, "embajadora_id") || null,
          limite_credito: num(form, "limite_credito"),
          notas: txt(form, "notas") || null,
          activo: form.get("activo") === "on",
        })
        .eq("id", id),
    ),
  );
}

export async function enviarEnlace(id: string) {
  const sb = await requireAdmin();
  const { data: c } = await sb.from("fersi_clientas").select("*").eq("id", id).single();
  if (!c) ir("/admin/clientas", { error: "Clienta no encontrada" });
  const r = await enviarUnaVez(sb, {
    clienta_id: c.id,
    telefono: c.telefono,
    tipo: "bienvenida",
    referencia: `${c.id}:${Date.now()}`,
    texto: plantillas.bienvenida(c.nombre, c.token),
  });
  ir(`/admin/clientas/${id}`, r === "enviado" ? { ok: "Enlace enviado por WhatsApp ✓" } : { error: "No se pudo enviar (revisa Wassenger)" });
}

// ---------------- Ventas ----------------
export async function nuevaVenta(clientaId: string, form: FormData) {
  const sb = await requireAdmin();
  const ruta = `/admin/clientas/${clientaId}`;
  await intentar(ruta, "Venta registrada y cuotas generadas", async () => {
    const productoId = txt(form, "producto_id");
    let descripcion = txt(form, "descripcion");
    let precio = num(form, "precio_total");
    let pagos = num(form, "num_pagos");
    if (productoId) {
      const { data: p } = await sb.from("fersi_productos").select("*").eq("id", productoId).single();
      if (!p) throw new Error("Producto no encontrado");
      if (p.stock !== null && p.stock <= 0) throw new Error("Sin existencias de ese producto");
      descripcion ||= p.nombre;
      precio ||= Number(p.precio_abonos);
      pagos ||= p.num_pagos;
    }
    if (!descripcion || !(precio > 0) || !(pagos >= 1)) throw new Error("Falta producto, precio o número de pagos");
    const { data: v, error } = await sb
      .from("fersi_ventas")
      .insert({ clienta_id: clientaId, producto_id: productoId || null, descripcion, precio_total: precio, num_pagos: pagos })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { error: e2 } = await sb.rpc("fersi_activar_venta", { p_venta: v.id, p_primer_pago: txt(form, "primer_pago") || null });
    if (e2) {
      await sb.from("fersi_ventas").delete().eq("id", v.id);
      throw new Error(e2.message);
    }
    if (form.get("entregado") === "on") await sb.from("fersi_ventas").update({ entregado: true }).eq("id", v.id);
  });
}

export async function activarApartado(ventaId: string, volver: string, form: FormData) {
  const sb = await requireAdmin();
  await intentar(volver, "Apartado aprobado: cuotas generadas", async () =>
    chk(await sb.rpc("fersi_activar_venta", { p_venta: ventaId, p_primer_pago: txt(form, "primer_pago") || null })),
  );
}

export async function cancelarVenta(ventaId: string, volver: string) {
  const sb = await requireAdmin();
  await intentar(volver, "Venta cancelada", async () => {
    const { data: v } = await sb.from("fersi_ventas").select("*, abonos:fersi_abonos(id, confirmado)").eq("id", ventaId).single();
    if (!v) throw new Error("Venta no encontrada");
    if (v.abonos.some((a: { confirmado: boolean }) => a.confirmado))
      throw new Error("Tiene abonos registrados; no se puede cancelar");
    chk(await sb.from("fersi_ventas").update({ estado: "cancelada" }).eq("id", ventaId));
    if (v.estado === "activa" && v.producto_id) {
      const { data: p } = await sb.from("fersi_productos").select("stock").eq("id", v.producto_id).single();
      if (p && p.stock !== null) await sb.from("fersi_productos").update({ stock: p.stock + 1 }).eq("id", v.producto_id);
    }
  });
}

export async function marcarEntregado(ventaId: string, volver: string) {
  const sb = await requireAdmin();
  await intentar(volver, "Marcado como entregado", async () =>
    chk(await sb.from("fersi_ventas").update({ entregado: true }).eq("id", ventaId)),
  );
}

// ---------------- Abonos ----------------
export async function abonar(ventaId: string, volver: string, form: FormData) {
  const sb = await requireAdmin();
  await intentar(volver, "Abono registrado ✓", () =>
    registrarAbono(sb, {
      venta_id: ventaId,
      monto: num(form, "monto"),
      metodo: txt(form, "metodo") || "efectivo",
      nota: txt(form, "nota"),
      confirmado: true,
    }),
  );
}

export async function confirmarAbono(abonoId: string) {
  const sb = await requireAdmin();
  await intentar("/admin/abonos", "Abono confirmado ✓", async () => {
    chk(await sb.from("fersi_abonos").update({ confirmado: true }).eq("id", abonoId).eq("confirmado", false));
    await despuesDeAbono(sb, abonoId);
  });
}

export async function rechazarAbono(abonoId: string) {
  const sb = await requireAdmin();
  await intentar("/admin/abonos", "Abono eliminado", async () =>
    chk(await sb.from("fersi_abonos").delete().eq("id", abonoId).eq("confirmado", false)),
  );
}

// ---------------- Productos ----------------
const BUCKET = "fersi-productos";

/** Sube la foto (JPEG en base64, ya reducida en el celular) a Supabase Storage y regresa su URL pública. */
async function subirFoto(dataUrl: string) {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(dataUrl);
  if (!m) throw new Error("Formato de foto no válido");
  const bytes = Buffer.from(m[1], "base64");
  if (bytes.length > 3_000_000) throw new Error("La foto es muy pesada");
  const ruta = `productos/${crypto.randomUUID()}.jpg`;
  const sb = db(); // ya se validó que es administradora
  const { error } = await sb.storage.from(BUCKET).upload(ruta, bytes, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (error) throw new Error("No se pudo subir la foto: " + error.message);
  return sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
}
export async function guardarProducto(form: FormData) {
  const sb = await requireAdmin();
  const id = txt(form, "id");
  const stock = txt(form, "stock");
  const datos = {
    nombre: txt(form, "nombre"),
    descripcion: txt(form, "descripcion") || null,
    categoria: txt(form, "categoria") || "General",
    precio_contado: num(form, "precio_contado"),
    precio_abonos: num(form, "precio_abonos"),
    num_pagos: num(form, "num_pagos") || 4,
    imagen_url: (txt(form, "imagen_actual") || null) as string | null,
    stock: stock === "" ? null : Number(stock),
    activo: form.get("activo") === "on",
  };
  const avisar = form.get("avisar") === "on" && datos.activo;
  let mensaje = id ? "Producto actualizado" : "Producto agregado";
  let error: string | undefined;
  try {
    if (!datos.nombre || !(datos.precio_abonos > 0) || !(datos.precio_contado > 0)) throw new Error("Nombre y precios son obligatorios");
    if (form.get("imagen_quitar") === "1") datos.imagen_url = null;
    const foto = txt(form, "imagen_data");
    if (foto) datos.imagen_url = await subirFoto(foto);
    let productoId = id;
    if (id) chk(await sb.from("fersi_productos").update(datos).eq("id", id));
    else {
      const { data, error: e } = await sb.from("fersi_productos").insert(datos).select("id").single();
      if (e) throw new Error(e.message);
      productoId = data.id;
    }
    if (avisar) {
      try {
        mensaje += ". " + resumenAnuncio(await anunciarProductos(sb, [productoId]));
      } catch (e) {
        mensaje += ", pero no se enviaron avisos: " + (e instanceof Error ? e.message : "error");
      }
    }
  } catch (e) {
    error = e instanceof Error ? e.message : "Ocurrió un error";
  }
  ir("/admin/productos", error ? { error } : { ok: mensaje });
}

/** Manda un solo aviso con todos los productos activos que aún no se anuncian. */
export async function anunciarPendientes() {
  const sb = await requireAdmin();
  let msg: { ok?: string; error?: string } = {};
  try {
    const { data } = await sb.from("fersi_productos").select("id").eq("activo", true).is("anunciado_at", null);
    const ids = (data ?? []).map((p) => p.id as string);
    msg = ids.length ? { ok: resumenAnuncio(await anunciarProductos(sb, ids)) } : { ok: "No hay productos pendientes de anunciar." };
  } catch (e) {
    msg = { error: e instanceof Error ? e.message : "No se pudieron enviar los avisos" };
  }
  ir("/admin/productos", msg);
}

// ---------------- Embajadoras ----------------
export async function crearEmbajadora(form: FormData) {
  const sb = await requireAdmin();
  await intentar("/admin/embajadoras", "Embajadora agregada", async () =>
    chk(
      await sb.from("fersi_embajadoras").insert({
        nombre: txt(form, "nombre"),
        telefono: tel(txt(form, "telefono")) || null,
        comision_pct: num(form, "comision_pct") || 10,
      }),
    ),
  );
}

export async function cambiarEmbajadora(id: string, form: FormData) {
  const sb = await requireAdmin();
  await intentar("/admin/embajadoras", "Guardado", async () =>
    chk(
      await sb
        .from("fersi_embajadoras")
        .update({ comision_pct: num(form, "comision_pct"), activo: form.get("activo") === "on" })
        .eq("id", id),
    ),
  );
}
