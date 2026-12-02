import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { calcularClienta, SELECT_CLIENTA, type ClientaRow, type Embajadora, type Producto } from "@/lib/datos";
import { pesos, fechaCorta, hoy, quincenaSiguiente } from "@/lib/calculos";
import { SITE_URL, linkWhatsApp } from "@/lib/config";
import { plantillas } from "@/lib/whatsapp";
import { SemaforoBadge } from "@/components/Semaforo";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import {
  abonar,
  activarApartado,
  actualizarClienta,
  cancelarVenta,
  enviarEnlace,
  marcarEntregado,
  nuevaVenta,
} from "../../acciones";

const COLOR_CUOTA: Record<string, string> = {
  pagada: "text-emerald-700",
  parcial: "text-amber-700",
  vencida: "text-red-700 font-semibold",
  pendiente: "text-gray-500",
};
const ESTADO_VENTA: Record<string, string> = {
  apartado: "bg-marca-100 text-marca-700",
  activa: "bg-blue-50 text-blue-700",
  liquidada: "bg-emerald-50 text-emerald-700",
};

export default async function DetalleClienta({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { id } = await params;
  const { ok, error } = await searchParams;
  const sb = await requireAdmin();
  const [{ data }, { data: prods }, { data: embs }] = await Promise.all([
    sb.from("fersi_clientas").select(SELECT_CLIENTA).eq("id", id).maybeSingle(),
    sb.from("fersi_productos").select("*").eq("activo", true).order("nombre"),
    sb.from("fersi_embajadoras").select("*").order("nombre"),
  ]);
  if (!data) notFound();
  const c = calcularClienta(data as ClientaRow);
  const productos = (prods ?? []) as Producto[];
  const embajadoras = (embs ?? []) as Embajadora[];
  const ruta = `/admin/clientas/${id}`;
  const enlace = `${SITE_URL}/c/${c.token}`;
  const fecha = hoy();

  return (
    <>
      <Aviso ok={ok} error={error} />
      <Link href="/admin/clientas" className="text-sm text-gray-500 hover:underline">
        ← Clientas
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{c.nombre}</h1>
        <SemaforoBadge s={c.semaforo} />
        {!c.activo && <span className="text-xs text-gray-400">(inactiva)</span>}
      </div>
      <p className="text-sm text-gray-500">
        {c.area} · +{c.telefono}
      </p>

      <section className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Debe", pesos(c.saldo)],
          ["Vencido", pesos(c.vencido)],
          ["Límite de crédito", pesos(c.limite_credito)],
          ["Disponible", pesos(c.disponible)],
        ].map(([t, v]) => (
          <div key={t} className="tarjeta p-4">
            <p className="text-xs text-gray-500">{t}</p>
            <p className="mt-1 text-xl font-bold">{v}</p>
          </div>
        ))}
      </section>

      <section className="mt-4 tarjeta flex flex-wrap items-center gap-2 p-4">
        <p className="mr-auto min-w-0 truncate text-xs text-gray-500">
          Enlace personal: <span className="select-all font-mono text-gray-800">{enlace}</span>
        </p>
        <form action={enviarEnlace.bind(null, c.id)}>
          <Boton className="btn-whats">Enviar enlace (Wassenger)</Boton>
        </form>
        <a className="btn-secundario" href={linkWhatsApp(c.telefono, plantillas.bienvenida(c.nombre, c.token))}>
          Abrir en mi WhatsApp
        </a>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <section className="space-y-4 lg:col-span-2">
          <h2 className="text-lg font-semibold">Compras</h2>
          {c.ventas.length === 0 && <p className="tarjeta p-4 text-sm text-gray-500">Sin compras todavía.</p>}
          {c.ventas.map((v) => (
            <div key={v.id} className="tarjeta p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{v.descripcion}</p>
                  <p className="text-xs text-gray-500">
                    {pesos(Number(v.precio_total))} en {v.num_pagos} pagos · {fechaCorta(v.created_at.slice(0, 10))}
                    {v.estado !== "apartado" && (v.entregado ? " · entregado ✓" : " · sin entregar")}
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTADO_VENTA[v.estado]}`}>{v.estado}</span>
              </div>

              {v.estado === "apartado" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={activarApartado.bind(null, v.id, ruta)} className="flex items-center gap-2">
                    <input type="date" name="primer_pago" defaultValue={quincenaSiguiente(fecha)} className="campo w-40" />
                    <Boton>Aprobar</Boton>
                  </form>
                  <form action={cancelarVenta.bind(null, v.id, ruta)}>
                    <Boton className="btn-secundario" confirmar="¿Rechazar este apartado?">
                      Rechazar
                    </Boton>
                  </form>
                </div>
              )}

              {v.estado !== "apartado" && (
                <>
                  <table className="tabla mt-3 w-full">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Quincena</th>
                        <th className="text-right">Monto</th>
                        <th className="text-right">Falta</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {v.calc.cuotas.map((q) => (
                        <tr key={q.numero}>
                          <td>{q.numero}</td>
                          <td>{fechaCorta(q.fecha_vence)}</td>
                          <td className="text-right">{pesos(q.monto)}</td>
                          <td className="text-right">{q.faltante > 0 ? pesos(q.faltante) : "—"}</td>
                          <td className={COLOR_CUOTA[q.estado]}>{q.estado}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {v.abonos.length > 0 && (
                    <div className="mt-3 text-xs text-gray-500">
                      Abonos:{" "}
                      {v.abonos
                        .slice()
                        .sort((a, b) => a.fecha.localeCompare(b.fecha))
                        .map((a) => `${pesos(Number(a.monto))} (${fechaCorta(a.fecha.slice(0, 10))}, ${a.metodo}${a.confirmado ? "" : ", por confirmar"})`)
                        .join(" · ")}
                    </div>
                  )}

                  {v.estado === "activa" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                      <form action={abonar.bind(null, v.id, ruta)} className="flex flex-wrap items-center gap-2">
                        <input
                          name="monto"
                          type="number"
                          step="0.01"
                          min="1"
                          required
                          defaultValue={v.calc.proxima?.faltante ?? v.calc.saldo}
                          className="campo w-28"
                        />
                        <select name="metodo" className="campo w-36">
                          <option value="efectivo">Efectivo</option>
                          <option value="transferencia">Transferencia</option>
                          <option value="embajadora">Embajadora</option>
                        </select>
                        <input name="nota" placeholder="Nota" className="campo w-32" />
                        <Boton>Registrar abono</Boton>
                      </form>
                      {!v.entregado && (
                        <form action={marcarEntregado.bind(null, v.id, ruta)}>
                          <Boton className="btn-secundario">Entregado</Boton>
                        </form>
                      )}
                      {v.abonos.length === 0 && (
                        <form action={cancelarVenta.bind(null, v.id, ruta)}>
                          <Boton className="btn-secundario" confirmar="¿Cancelar esta venta? Se regresa la existencia.">
                            Cancelar
                          </Boton>
                        </form>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </section>

        <aside className="space-y-6">
          <section>
            <h2 className="mb-3 text-lg font-semibold">Nueva venta</h2>
            <form action={nuevaVenta.bind(null, c.id)} className="tarjeta space-y-3 p-4">
              <div>
                <label className="etiqueta">Producto del catálogo</label>
                <select name="producto_id" className="campo">
                  <option value="">— Otro (escribir abajo) —</option>
                  {productos.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} · {p.num_pagos}×{pesos(Number(p.precio_abonos) / p.num_pagos)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="etiqueta">Descripción (si es otro)</label>
                <input name="descripcion" className="campo" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="etiqueta">Precio total</label>
                  <input name="precio_total" type="number" step="0.01" placeholder="del catálogo" className="campo" />
                </div>
                <div>
                  <label className="etiqueta">Pagos</label>
                  <input name="num_pagos" type="number" min="1" max="12" placeholder="del catálogo" className="campo" />
                </div>
              </div>
              <div>
                <label className="etiqueta">Primer pago (quincena)</label>
                <input name="primer_pago" type="date" defaultValue={quincenaSiguiente(fecha)} className="campo" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="entregado" /> Ya se entregó
              </label>
              {c.disponible <= 0 && (
                <p className="text-xs text-amber-700">Ojo: no tiene crédito disponible ({pesos(c.disponible)}).</p>
              )}
              <Boton className="btn-primario w-full">Registrar venta</Boton>
            </form>
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">Datos</h2>
            <form action={actualizarClienta.bind(null, c.id)} className="tarjeta space-y-3 p-4">
              <div>
                <label className="etiqueta">Nombre</label>
                <input name="nombre" defaultValue={c.nombre} required className="campo" />
              </div>
              <div>
                <label className="etiqueta">WhatsApp</label>
                <input name="telefono" defaultValue={c.telefono} required className="campo" />
              </div>
              <div>
                <label className="etiqueta">Área</label>
                <input name="area" defaultValue={c.area ?? ""} className="campo" />
              </div>
              <div>
                <label className="etiqueta">Embajadora</label>
                <select name="embajadora_id" defaultValue={c.embajadora_id ?? ""} className="campo">
                  <option value="">Sin embajadora</option>
                  {embajadoras.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="etiqueta">Límite de crédito</label>
                <input name="limite_credito" type="number" step="50" defaultValue={c.limite_credito} className="campo" />
                <p className="mt-1 text-[11px] text-gray-400">Sube +$500 solo al liquidar puntual (máx. $5,000).</p>
              </div>
              <div>
                <label className="etiqueta">Notas</label>
                <textarea name="notas" defaultValue={c.notas ?? ""} rows={2} className="campo" />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="activo" defaultChecked={c.activo} /> Activa
              </label>
              <Boton className="btn-secundario w-full">Guardar</Boton>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
