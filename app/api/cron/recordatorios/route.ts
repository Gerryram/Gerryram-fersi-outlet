import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";
import { cargarClientas } from "@/lib/datos";
import { hoy, sumarDias, diasEntre } from "@/lib/calculos";
import { enviarUnaVez, plantillas } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Corre una vez al día (vercel.json). Es seguro correrlo varias veces: cada mensaje
 * queda en la bitácora `mensajes` y no se repite.
 *  • Un día antes de la quincena: recordatorio del abono.
 *  • 3 a 6 días después de una quincena sin pagar: aviso amable de atraso (una vez por quincena).
 */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  const sb = db();
  const fecha = hoy();
  const manana = sumarDias(fecha, 1);
  const clientas = await cargarClientas(sb);
  const resultado = { recordatorios: 0, atrasos: 0, duplicados: 0, errores: 0 };
  const contar = (r: string, tipo: "recordatorios" | "atrasos") =>
    r === "enviado" ? resultado[tipo]++ : r === "duplicado" ? resultado.duplicados++ : resultado.errores++;

  for (const c of clientas) {
    const activas = c.ventas.filter((v) => v.estado === "activa");

    const deManana = activas.flatMap((v) =>
      v.calc.cuotas.filter((q) => q.fecha_vence === manana && q.faltante > 0).map((q) => ({ v, q })),
    );
    if (deManana.length) {
      const monto = deManana.reduce((s, x) => s + x.q.faltante, 0);
      const productos = [...new Set(deManana.map((x) => x.v.descripcion))].join(" y ");
      contar(
        await enviarUnaVez(sb, {
          clienta_id: c.id,
          telefono: c.telefono,
          tipo: "recordatorio",
          referencia: `${c.id}:${manana}`,
          texto: plantillas.recordatorio(c.nombre, monto, manana, productos, c.token),
        }),
        "recordatorios",
      );
    }

    const vencidas = activas
      .flatMap((v) => v.calc.cuotas.filter((q) => q.estado === "vencida"))
      .sort((a, b) => b.fecha_vence.localeCompare(a.fecha_vence));
    const reciente = vencidas[0];
    if (reciente) {
      const dias = diasEntre(reciente.fecha_vence, fecha);
      if (dias >= 3 && dias <= 6) {
        contar(
          await enviarUnaVez(sb, {
            clienta_id: c.id,
            telefono: c.telefono,
            tipo: "atraso",
            referencia: `${c.id}:${reciente.fecha_vence}`,
            texto: plantillas.atraso(c.nombre, c.vencido, c.token),
          }),
          "atrasos",
        );
      }
    }
  }

  return NextResponse.json({ fecha, ...resultado });
}
