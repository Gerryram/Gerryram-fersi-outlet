"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { embajadoraPorToken } from "@/lib/datos";
import { registrarAbono } from "@/lib/operaciones";

async function validar(token: string, ventaId: string) {
  const sb = db();
  const emb = await embajadoraPorToken(sb, token);
  if (!emb) redirect("/");
  const { data: v } = await sb.from("fersi_ventas").select("id, clientas:fersi_clientas!inner(embajadora_id)").eq("id", ventaId).single();
  const dueña = (v?.clientas as unknown as { embajadora_id: string } | null)?.embajadora_id;
  if (!v || dueña !== emb.id) redirect(`/e/${token}?error=` + encodeURIComponent("Esa clienta no está asignada a ti."));
  return { sb, emb };
}

export async function cobrar(token: string, ventaId: string, form: FormData) {
  const { sb, emb } = await validar(token, ventaId);
  const monto = Number(form.get("monto"));
  let msg = "";
  try {
    await registrarAbono(sb, {
      venta_id: ventaId,
      monto,
      metodo: "embajadora",
      embajadora_id: emb.id,
      confirmado: false,
      nota: String(form.get("nota") || ""),
    });
    msg = "ok=" + encodeURIComponent("Cobro registrado. Fernanda lo confirma al recibir el efectivo.");
  } catch (e) {
    msg = "error=" + encodeURIComponent(e instanceof Error ? e.message : "No se pudo registrar");
  }
  redirect(`/e/${token}?${msg}`);
}

export async function entregar(token: string, ventaId: string) {
  const { sb } = await validar(token, ventaId);
  await sb.from("fersi_ventas").update({ entregado: true }).eq("id", ventaId);
  redirect(`/e/${token}?ok=` + encodeURIComponent("Marcado como entregado ✓"));
}
