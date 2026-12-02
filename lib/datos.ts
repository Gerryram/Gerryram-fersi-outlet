import type { SupabaseClient } from "@supabase/supabase-js";
import {
  estadoVenta,
  semaforoClienta,
  creditoDisponible,
  hoy,
  type EstadoVenta,
  type Semaforo,
} from "./calculos";

export type Producto = {
  id: string;
  nombre: string;
  descripcion: string | null;
  categoria: string;
  precio_contado: number;
  precio_abonos: number;
  num_pagos: number;
  imagen_url: string | null;
  stock: number | null;
  activo: boolean;
  anunciado_at: string | null;
};

export type Embajadora = {
  id: string;
  nombre: string;
  telefono: string | null;
  comision_pct: number;
  token: string;
  activo: boolean;
};

type CuotaRow = { id: string; numero: number; fecha_vence: string; monto: number };
type AbonoRow = {
  id: string;
  monto: number;
  fecha: string;
  confirmado: boolean;
  metodo: string;
  nota: string | null;
  embajadora_id: string | null;
};
export type VentaRow = {
  id: string;
  clienta_id: string;
  producto_id: string | null;
  descripcion: string;
  precio_total: number;
  num_pagos: number;
  estado: "apartado" | "activa" | "liquidada" | "cancelada";
  entregado: boolean;
  created_at: string;
  cuotas: CuotaRow[];
  abonos: AbonoRow[];
};
export type ClientaRow = {
  id: string;
  nombre: string;
  telefono: string;
  area: string | null;
  embajadora_id: string | null;
  limite_credito: number;
  token: string;
  notas: string | null;
  activo: boolean;
  avisos_whatsapp: boolean;
  avisos_aceptado_at: string | null;
  ventas: VentaRow[];
};

export type VentaCalculada = VentaRow & { calc: EstadoVenta };
export type ClientaCalculada = Omit<ClientaRow, "ventas"> & {
  ventas: VentaCalculada[];
  saldo: number;
  vencido: number;
  apartado: number;
  disponible: number;
  semaforo: Semaforo;
};

export const SELECT_CLIENTA = "*, ventas:fersi_ventas(*, cuotas:fersi_cuotas(*), abonos:fersi_abonos(*))";

export function calcularClienta(c: ClientaRow, fecha = hoy()): ClientaCalculada {
  const ventas = (c.ventas ?? [])
    .filter((v) => v.estado !== "cancelada")
    .map((v) => ({
      ...v,
      calc: estadoVenta(Number(v.precio_total), v.cuotas ?? [], (v.abonos ?? []).map(n), fecha),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const activas = ventas.filter((v) => v.estado === "activa");
  const saldo = activas.reduce((s, v) => s + v.calc.saldo, 0);
  const apartado = ventas.filter((v) => v.estado === "apartado").reduce((s, v) => s + Number(v.precio_total), 0);
  return {
    ...c,
    limite_credito: Number(c.limite_credito),
    ventas,
    saldo,
    vencido: activas.reduce((s, v) => s + v.calc.montoVencido, 0),
    apartado,
    disponible: creditoDisponible(Number(c.limite_credito), saldo, apartado),
    semaforo: semaforoClienta(activas.map((v) => v.calc)),
  };
}

const n = (a: AbonoRow) => ({ ...a, monto: Number(a.monto) });

export async function cargarClientas(sb: SupabaseClient, filtro?: { embajadora_id?: string }) {
  let q = sb.from("fersi_clientas").select(SELECT_CLIENTA).eq("activo", true).order("nombre");
  if (filtro?.embajadora_id) q = q.eq("embajadora_id", filtro.embajadora_id);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const fecha = hoy();
  return (data as ClientaRow[]).map((c) => calcularClienta(c, fecha));
}

export async function clientaPorToken(sb: SupabaseClient, token: string) {
  if (!/^[a-f0-9]{24}$/.test(token)) return null;
  const { data } = await sb.from("fersi_clientas").select(SELECT_CLIENTA).eq("token", token).eq("activo", true).maybeSingle();
  return data ? calcularClienta(data as ClientaRow) : null;
}

export async function embajadoraPorToken(sb: SupabaseClient, token: string) {
  if (!/^[a-f0-9]{24}$/.test(token)) return null;
  const { data } = await sb.from("fersi_embajadoras").select("*").eq("token", token).eq("activo", true).maybeSingle();
  return (data as Embajadora) ?? null;
}

export async function productosActivos(sb: SupabaseClient) {
  const { data } = await sb.from("fersi_productos").select("*").eq("activo", true).order("categoria").order("nombre");
  return ((data as Producto[]) ?? []).filter((p) => p.stock === null || p.stock > 0);
}
