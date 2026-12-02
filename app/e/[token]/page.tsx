import { notFound } from "next/navigation";
import { db } from "@/lib/supabase";
import { cargarClientas, embajadoraPorToken } from "@/lib/datos";
import { pesos, fechaCorta, hoy, quincenaActual, porCobrarAl } from "@/lib/calculos";
import { TIENDA, linkWhatsApp } from "@/lib/config";
import { SemaforoBadge } from "@/components/Semaforo";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { WhatsFlotante } from "@/components/WhatsFlotante";
import { PieContacto } from "@/components/PieContacto";
import { cobrar, entregar } from "./acciones";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

export default async function PanelEmbajadora({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { token } = await params;
  const { ok, error } = await searchParams;
  const sb = db();
  const emb = await embajadoraPorToken(sb, token);
  if (!emb) notFound();

  const clientas = await cargarClientas(sb, { embajadora_id: emb.id });
  const fecha = hoy();
  const corte = quincenaActual(fecha);
  const inicioMes = fecha.slice(0, 8) + "01";

  const cobros = clientas
    .flatMap((c) =>
      c.ventas
        .filter((v) => v.estado === "activa")
        .map((v) => ({ c, v, monto: porCobrarAl(v.calc, corte) })),
    )
    .filter((x) => x.monto > 0)
    .sort((a, b) => b.v.calc.diasAtraso - a.v.calc.diasAtraso);

  const entregas = clientas.flatMap((c) =>
    c.ventas.filter((v) => v.estado === "activa" && !v.entregado).map((v) => ({ c, v })),
  );

  const misAbonos = clientas.flatMap((c) => c.ventas.flatMap((v) => v.abonos)).filter((a) => a.embajadora_id === emb.id);
  const confirmadoMes = misAbonos
    .filter((a) => a.confirmado && a.fecha.slice(0, 10) >= inicioMes)
    .reduce((s, a) => s + Number(a.monto), 0);
  const porConfirmar = misAbonos.filter((a) => !a.confirmado).reduce((s, a) => s + Number(a.monto), 0);
  const comision = (confirmadoMes * Number(emb.comision_pct)) / 100;

  return (
    <main className="mx-auto max-w-3xl px-4 pb-28">
      <header className="py-5">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-teal.png" alt={TIENDA} className="h-14 w-auto" />
          <span className="rounded-full bg-marca-50 px-2.5 py-1 text-xs font-semibold text-marca-700">Embajadora</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold">Hola, {emb.nombre.split(" ")[0]} 👋</h1>
        <p className="text-sm text-gray-500">Quincena del {fechaCorta(corte)}</p>
      </header>

      <Aviso ok={ok} error={error} />

      <section className="grid grid-cols-3 gap-2">
        <div className="tarjeta p-3">
          <p className="text-[11px] text-gray-500">Por cobrar</p>
          <p className="text-lg font-bold">{pesos(cobros.reduce((s, x) => s + x.monto, 0))}</p>
        </div>
        <div className="tarjeta p-3">
          <p className="text-[11px] text-gray-500">Entregado a Fer (por confirmar)</p>
          <p className="text-lg font-bold">{pesos(porConfirmar)}</p>
        </div>
        <div className="tarjeta p-3">
          <p className="text-[11px] text-gray-500">Tu comisión del mes</p>
          <p className="text-lg font-bold text-emerald-700">{pesos(Math.round(comision))}</p>
          <p className="text-[11px] text-gray-400">{Number(emb.comision_pct)}% de lo cobrado</p>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Cobros de esta quincena</h2>
        {cobros.length === 0 && <p className="tarjeta p-4 text-sm text-gray-500">Todo al corriente 🎉</p>}
        <div className="space-y-3">
          {cobros.map(({ c, v, monto }) => (
            <div key={v.id} className="tarjeta p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.nombre}</p>
                  <p className="text-xs text-gray-500">
                    {c.area} · {v.descripcion}
                  </p>
                </div>
                <SemaforoBadge s={v.calc.semaforo} />
              </div>
              <p className="mt-2 text-sm">
                Cobrar <b>{pesos(monto)}</b>
                {v.calc.montoVencido > 0 && <span className="text-red-600"> (incluye {pesos(v.calc.montoVencido)} atrasado)</span>}
              </p>
              <form action={cobrar.bind(null, token, v.id)} className="mt-3 flex gap-2">
                <input name="monto" type="number" step="0.01" min="1" defaultValue={monto} className="campo w-32" required />
                <input name="nota" placeholder="Nota (opcional)" className="campo flex-1" />
                <Boton>Cobré</Boton>
              </form>
              <a
                className="mt-2 inline-block text-xs font-medium text-emerald-700"
                href={linkWhatsApp(c.telefono, `Hola ${c.nombre.split(" ")[0]}, paso por tu abono de ${pesos(monto)} 😊`)}
              >
                Escribirle por WhatsApp →
              </a>
            </div>
          ))}
        </div>
      </section>

      {entregas.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold">Entregas pendientes</h2>
          <div className="tarjeta divide-y divide-gray-100">
            {entregas.map(({ c, v }) => (
              <form key={v.id} action={entregar.bind(null, token, v.id)} className="flex items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{v.descripcion}</p>
                  <p className="text-xs text-gray-500">
                    {c.nombre} · {c.area}
                  </p>
                </div>
                <Boton className="btn-secundario">Entregado</Boton>
              </form>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Mis clientas ({clientas.length})</h2>
        <div className="tarjeta divide-y divide-gray-100">
          {clientas.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-4 py-2.5">
              <div>
                <p className="text-sm font-medium">{c.nombre}</p>
                <p className="text-xs text-gray-500">Debe {pesos(c.saldo)}</p>
              </div>
              <SemaforoBadge s={c.semaforo} />
            </div>
          ))}
        </div>
      </section>
      <PieContacto />
      <WhatsFlotante mensaje={`Hola Fer, soy ${emb.nombre} (embajadora).`} />
    </main>
  );
}
