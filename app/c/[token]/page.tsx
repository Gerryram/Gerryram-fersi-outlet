import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { clientaPorToken, productosActivos } from "@/lib/datos";
import { pesos, fechaCorta } from "@/lib/calculos";
import { TIENDA, WHATSAPP_TIENDA, linkWhatsApp } from "@/lib/config";
import { ProductoCard } from "@/components/ProductoCard";
import { SemaforoBadge } from "@/components/Semaforo";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { CopiarClabe } from "@/components/CopiarClabe";
import { WhatsFlotante } from "@/components/WhatsFlotante";
import { PieContacto } from "@/components/PieContacto";
import { apartar, cambiarAvisos } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

const ESTADO_CUOTA: Record<string, string> = {
  pagada: "bg-emerald-100 text-emerald-700",
  parcial: "bg-amber-100 text-amber-700",
  vencida: "bg-red-100 text-red-700",
  pendiente: "bg-gray-100 text-gray-600",
};

export default async function MiCuenta({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { token } = await params;
  const { ok, error } = await searchParams;
  const sb = db();
  const c = await clientaPorToken(sb, token);
  if (!c) notFound();
  const productos = await productosActivos(sb);

  const activas = c.ventas.filter((v) => v.estado === "activa");
  const apartados = c.ventas.filter((v) => v.estado === "apartado");
  const liquidadas = c.ventas.filter((v) => v.estado === "liquidada");
  // Siguiente quincena por venir (lo atrasado se muestra aparte en el aviso)
  const proximas = activas
    .flatMap((v) => v.calc.cuotas.filter((q) => q.faltante > 0 && q.estado !== "vencida"))
    .sort((a, b) => a.fecha_vence.localeCompare(b.fecha_vence));
  const proximaFecha = proximas[0]?.fecha_vence;
  const proximoMonto = proximas.filter((p) => p.fecha_vence === proximaFecha).reduce((s, p) => s + p.faltante, 0);
  const abonos = c.ventas
    .flatMap((v) => v.abonos.map((a) => ({ ...a, producto: v.descripcion })))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const nombre = c.nombre.split(" ")[0];

  return (
    <main className="mx-auto max-w-3xl px-4 pb-28">
      <header className="flex items-center justify-between py-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-teal.png" alt={TIENDA} className="h-14 w-auto" />
        <SemaforoBadge s={c.semaforo} />
      </header>

      <Aviso ok={ok} error={error} />

      <h1 className="text-2xl font-bold">Hola, {nombre} 💕</h1>

      <section className="mt-4 grid grid-cols-3 gap-2">
        <div className="tarjeta p-3">
          <p className="text-[11px] text-gray-500">Debes en total</p>
          <p className="text-lg font-bold">{pesos(c.saldo)}</p>
        </div>
        <div className="tarjeta p-3">
          <p className="text-[11px] text-gray-500">Próximo abono</p>
          <p className="text-lg font-bold">{proximaFecha ? pesos(proximoMonto) : "—"}</p>
          {proximaFecha && <p className="text-[11px] text-gray-500">{fechaCorta(proximaFecha)}</p>}
        </div>
        <div className="tarjeta p-3">
          <p className="text-[11px] text-gray-500">Puedes apartar</p>
          <p className="text-lg font-bold text-marca-700">{pesos(c.disponible)}</p>
        </div>
      </section>

      {c.vencido > 0 && (
        <div className="mt-4 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <p className="text-sm font-semibold text-amber-900">Tienes {pesos(c.vencido)} pendientes de quincenas pasadas</p>
          <p className="mt-1 text-xs text-amber-800">Si ya pagaste, mándanos tu comprobante y lo registramos.</p>
          {WHATSAPP_TIENDA && (
            <a className="btn-whats mt-3" href={linkWhatsApp(WHATSAPP_TIENDA, `Hola, soy ${c.nombre}. Te envío mi comprobante de abono.`)}>
              Enviar comprobante
            </a>
          )}
        </div>
      )}

      {(activas.length > 0 || apartados.length > 0) && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">Mis compras</h2>
          <div className="space-y-3">
            {apartados.map((v) => (
              <div key={v.id} className="tarjeta p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{v.descripcion}</p>
                  <span className="rounded-full bg-marca-100 px-2 py-0.5 text-[11px] font-medium text-marca-700">Apartado</span>
                </div>
                <p className="mt-1 text-sm text-gray-600">
                  {v.num_pagos} pagos de {pesos(Number(v.precio_total) / v.num_pagos)} · Te confirmamos fecha de entrega y primer abono.
                </p>
              </div>
            ))}
            {activas.map((v) => {
              const pct = Math.min(100, Math.round((v.calc.pagado / v.calc.total) * 100));
              return (
                <div key={v.id} className="tarjeta p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold">{v.descripcion}</p>
                    <p className="text-sm font-semibold">{pesos(v.calc.saldo)}</p>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-marca-500" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    Llevas {pesos(v.calc.pagado)} de {pesos(v.calc.total)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {v.calc.cuotas.map((q) => (
                      <span key={q.numero} className={`rounded-lg px-2 py-1 text-[11px] font-medium ${ESTADO_CUOTA[q.estado]}`}>
                        {fechaCorta(q.fecha_vence)} · {pesos(q.estado === "pagada" ? q.monto : q.faltante)}
                        {q.estado === "pagada" ? " ✓" : ""}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(process.env.PAGO_CLABE || process.env.DATOS_PAGO) && (
        <section className="mt-8 tarjeta p-4">
          <h2 className="font-semibold">¿Cómo pago?</h2>
          <p className="mt-1 text-sm text-gray-600">💵 En efectivo con tu embajadora en la oficina, o por transferencia:</p>
          {process.env.PAGO_CLABE && (
            <div className="mt-3 space-y-2">
              <p className="text-xs text-gray-500">
                {process.env.PAGO_BANCO && <>Banco: <b className="text-gray-800">{process.env.PAGO_BANCO}</b> · </>}
                {process.env.PAGO_TITULAR && <>A nombre de: <b className="text-gray-800">{process.env.PAGO_TITULAR}</b></>}
              </p>
              <CopiarClabe clabe={process.env.PAGO_CLABE} />
              <p className="text-[11px] text-gray-400">Pon tu nombre en el concepto de la transferencia.</p>
            </div>
          )}
          {process.env.DATOS_PAGO && <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{process.env.DATOS_PAGO}</p>}
        </section>
      )}

      <section id="avisos" className="mt-8 scroll-mt-4">
        {c.avisos_whatsapp ? (
          <div className="tarjeta flex items-center gap-3 p-4">
            <span className="text-2xl">🔔</span>
            <div className="flex-1">
              <p className="text-sm font-semibold">Recibes avisos de productos nuevos</p>
              <p className="text-xs text-gray-500">Te escribimos por WhatsApp cuando llega algo nuevo.</p>
            </div>
            <form action={cambiarAvisos.bind(null, token, false)}>
              <Boton className="text-xs font-medium text-gray-500 underline">Desactivar</Boton>
            </form>
          </div>
        ) : (
          <div className="rounded-2xl bg-gradient-to-br from-marca-600 to-marca-500 p-4 text-white shadow-sm">
            <p className="font-semibold">✨ ¿Quieres enterarte primero de lo nuevo?</p>
            <p className="mt-1 text-sm text-white/90">
              Te mandamos un WhatsApp con foto y precio cada vez que llegue un producto. Lo puedes desactivar cuando quieras.
            </p>
            <form action={cambiarAvisos.bind(null, token, true)} className="mt-3">
              <Boton className="btn w-full bg-white text-marca-700 hover:bg-marca-50">Sí, avísame por WhatsApp</Boton>
            </form>
          </div>
        )}
      </section>

      <section id="catalogo" className="mt-10">
        <h2 className="text-lg font-semibold">Catálogo</h2>
        <p className="mb-3 text-sm text-gray-500">Aparta con un clic. Te lo llevamos a tu oficina.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {productos.map((p) => {
            const alcanza = Number(p.precio_abonos) <= c.disponible && c.semaforo !== "morosa";
            return (
              <ProductoCard key={p.id} p={p}>
                {alcanza ? (
                  <form action={apartar.bind(null, token, p.id)}>
                    <Boton className="btn-primario w-full" confirmar={`¿Apartar ${p.nombre}?`}>
                      Apartar
                    </Boton>
                  </form>
                ) : (
                  <p className="rounded-xl bg-gray-50 px-2 py-2 text-center text-[11px] text-gray-500">
                    {c.semaforo === "morosa" ? "Disponible al ponerte al corriente" : "Disponible al liberar crédito"}
                  </p>
                )}
              </ProductoCard>
            );
          })}
        </div>
      </section>

      {abonos.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-semibold">Mis abonos</h2>
          <div className="tarjeta divide-y divide-gray-100">
            {abonos.slice(0, 20).map((a) => (
              <div key={a.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{pesos(Number(a.monto))}</p>
                  <p className="text-xs text-gray-500">{a.producto}</p>
                </div>
                <p className="text-xs text-gray-500">
                  {fechaCorta(a.fecha.slice(0, 10))}
                  {!a.confirmado && " · por confirmar"}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {liquidadas.length > 0 && (
        <p className="mt-6 text-center text-xs text-gray-400">
          Has liquidado {liquidadas.length} {liquidadas.length === 1 ? "compra" : "compras"}. ¡Gracias por tu puntualidad! ✨
        </p>
      )}
      <PieContacto />
      <WhatsFlotante mensaje={`Hola Fer, soy ${c.nombre}. Tengo una duda 😊`} />
    </main>
  );
}
