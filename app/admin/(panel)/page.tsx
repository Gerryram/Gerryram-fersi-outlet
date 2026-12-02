import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { cargarClientas } from "@/lib/datos";
import { pesos, fechaCorta, hoy, quincenaActual, quincenaSiguiente, porCobrarAl } from "@/lib/calculos";
import { linkWhatsApp } from "@/lib/config";
import { SemaforoBadge } from "@/components/Semaforo";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { activarApartado, cancelarVenta } from "./acciones";

export default async function Inicio({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const sb = await requireAdmin();
  const clientas = await cargarClientas(sb);
  const { count: pendientes } = await sb.from("fersi_abonos").select("id", { count: "exact", head: true }).eq("confirmado", false);

  const fecha = hoy();
  const corte = quincenaActual(fecha);
  const inicioMes = fecha.slice(0, 8) + "01";

  const activas = clientas.flatMap((c) => c.ventas.filter((v) => v.estado === "activa").map((v) => ({ c, v })));
  const cartera = activas.reduce((s, x) => s + x.v.calc.saldo, 0);
  const vencido = activas.reduce((s, x) => s + x.v.calc.montoVencido, 0);
  const cobrosPorClienta = clientas
    .map((c) => ({
      c,
      monto: c.ventas.filter((v) => v.estado === "activa").reduce((s, v) => s + porCobrarAl(v.calc, corte), 0),
    }))
    .filter((x) => x.monto > 0)
    .sort((a, b) => (a.c.semaforo === b.c.semaforo ? b.monto - a.monto : a.c.semaforo === "morosa" ? -1 : 1));
  const porCobrar = cobrosPorClienta.reduce((s, x) => s + x.monto, 0);
  const cobradoMes = clientas
    .flatMap((c) => c.ventas.flatMap((v) => v.abonos))
    .filter((a) => a.confirmado && a.fecha.slice(0, 10) >= inicioMes)
    .reduce((s, a) => s + Number(a.monto), 0);
  const conteo = { al_corriente: 0, atrasada: 0, morosa: 0 };
  clientas.filter((c) => c.saldo > 0).forEach((c) => conteo[c.semaforo]++);
  const apartados = clientas.flatMap((c) => c.ventas.filter((v) => v.estado === "apartado").map((v) => ({ c, v })));

  const kpis = [
    ["Cartera por cobrar", pesos(cartera), "saldo de ventas activas"],
    [`Quincena ${fechaCorta(corte)}`, pesos(porCobrar), "por cobrar (incluye atrasos)"],
    ["Vencido", pesos(vencido), `${conteo.atrasada} atrasadas · ${conteo.morosa} morosas`],
    ["Cobrado este mes", pesos(cobradoMes), "abonos confirmados"],
  ];

  return (
    <>
      <Aviso ok={ok} error={error} />
      <h1 className="mb-4 text-2xl font-bold">Resumen</h1>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(([t, v, s]) => (
          <div key={t} className="tarjeta p-4">
            <p className="text-xs text-gray-500">{t}</p>
            <p className="mt-1 text-2xl font-bold">{v}</p>
            <p className="text-xs text-gray-400">{s}</p>
          </div>
        ))}
      </section>

      {(pendientes ?? 0) > 0 && (
        <Link href="/admin/abonos" className="mt-4 block rounded-2xl bg-amber-50 p-4 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
          💵 Tienes {pendientes} cobro(s) de embajadoras por confirmar →
        </Link>
      )}

      {apartados.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">Apartados por aprobar ({apartados.length})</h2>
          <div className="tarjeta divide-y divide-gray-100">
            {apartados.map(({ c, v }) => (
              <div key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{v.descripcion}</p>
                  <p className="text-xs text-gray-500">
                    <Link href={`/admin/clientas/${c.id}`} className="underline">
                      {c.nombre}
                    </Link>{" "}
                    · {v.num_pagos} × {pesos(Number(v.precio_total) / v.num_pagos)} · crédito libre {pesos(c.disponible + Number(v.precio_total))}
                  </p>
                </div>
                <form action={activarApartado.bind(null, v.id, "/admin")} className="flex items-center gap-2">
                  <label className="text-xs text-gray-500">1er pago</label>
                  <input type="date" name="primer_pago" defaultValue={quincenaSiguiente(fecha)} className="campo w-40" />
                  <Boton>Aprobar</Boton>
                </form>
                <form action={cancelarVenta.bind(null, v.id, "/admin")}>
                  <Boton className="btn-secundario" confirmar="¿Rechazar este apartado?">
                    Rechazar
                  </Boton>
                </form>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Cobranza de la quincena del {fechaCorta(corte)}</h2>
        <div className="tarjeta overflow-x-auto">
          <table className="tabla w-full">
            <thead>
              <tr>
                <th>Clienta</th>
                <th>Área</th>
                <th>Estado</th>
                <th className="text-right">A cobrar</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cobrosPorClienta.map(({ c, monto }) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/admin/clientas/${c.id}`} className="font-medium hover:underline">
                      {c.nombre}
                    </Link>
                  </td>
                  <td className="text-gray-500">{c.area}</td>
                  <td>
                    <SemaforoBadge s={c.semaforo} />
                  </td>
                  <td className="text-right font-semibold">{pesos(monto)}</td>
                  <td className="text-right">
                    <a
                      className="text-xs font-medium text-emerald-700"
                      href={linkWhatsApp(c.telefono, `Hola ${c.nombre.split(" ")[0]} 💕 te recuerdo tu abono de ${pesos(monto)} de esta quincena.`)}
                    >
                      WhatsApp
                    </a>
                  </td>
                </tr>
              ))}
              {cobrosPorClienta.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center text-gray-500">
                    Nada pendiente para esta quincena 🎉
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
