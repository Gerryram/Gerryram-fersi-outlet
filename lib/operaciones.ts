import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estadoVenta, pagoPuntual, nuevoLimite, hoy } from "./calculos";
import { enviarUnaVez, plantillas } from "./whatsapp";

type Sb = SupabaseClient;

/** Después de confirmar dinero: liquida la venta si ya no debe, sube el límite si fue puntual y avisa por WhatsApp. */
export async function despuesDeAbono(sb: Sb, abonoId: string) {
  const { data: abono } = await sb.from("fersi_abonos").select("*").eq("id", abonoId).single();
  if (!abono || !abono.confirmado) return;

  const { data: venta } = await sb
    .from("fersi_ventas")
    .select("*, cuotas:fersi_cuotas(*), abonos:fersi_abonos(*), clientas:fersi_clientas(*)")
    .eq("id", abono.venta_id)
    .single();
  if (!venta) return;

  const abonos = venta.abonos.map((a: { monto: number; fecha: string; confirmado: boolean }) => ({
    ...a,
    monto: Number(a.monto),
  }));
  const calc = estadoVenta(Number(venta.precio_total), venta.cuotas, abonos, hoy());
  const clienta = venta.clientas;

  if (calc.saldo <= 0 && venta.estado === "activa") {
    await sb.from("fersi_ventas").update({ estado: "liquidada", liquidada_at: new Date().toISOString() }).eq("id", venta.id);
    const limite = nuevoLimite(Number(clienta.limite_credito), pagoPuntual(venta.cuotas, abonos));
    if (limite !== Number(clienta.limite_credito)) {
      await sb.from("fersi_clientas").update({ limite_credito: limite }).eq("id", clienta.id);
    }
  }

  await enviarUnaVez(sb, {
    clienta_id: clienta.id,
    telefono: clienta.telefono,
    tipo: "confirmacion",
    referencia: abono.id,
    texto: plantillas.confirmacion(clienta.nombre, Number(abono.monto), calc.saldo, clienta.token),
  });
}

export async function registrarAbono(
  sb: Sb,
  datos: { venta_id: string; monto: number; metodo: string; nota?: string; embajadora_id?: string | null; confirmado: boolean },
) {
  if (!(datos.monto > 0)) throw new Error("El monto debe ser mayor a 0");
  const { data: venta, error: e1 } = await sb
    .from("fersi_ventas")
    .select("id, clienta_id, estado")
    .eq("id", datos.venta_id)
    .single();
  if (e1 || !venta) throw new Error("Venta no encontrada");
  if (venta.estado !== "activa") throw new Error("Solo se pueden abonar ventas activas");

  const { data, error } = await sb
    .from("fersi_abonos")
    .insert({ ...datos, clienta_id: venta.clienta_id, nota: datos.nota || null })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (datos.confirmado) await despuesDeAbono(sb, data.id);
  return data.id as string;
}
