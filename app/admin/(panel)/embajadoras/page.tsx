import { requireAdmin } from "@/lib/admin";
import type { Embajadora } from "@/lib/datos";
import { pesos, hoy } from "@/lib/calculos";
import { SITE_URL, linkWhatsApp } from "@/lib/config";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { crearEmbajadora, cambiarEmbajadora } from "../acciones";

export default async function Embajadoras({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const sb = await requireAdmin();
  const inicioMes = hoy().slice(0, 8) + "01";
  const [{ data: embs }, { data: abonos }, { data: clientas }] = await Promise.all([
    sb.from("fersi_embajadoras").select("*").order("nombre"),
    sb.from("fersi_abonos").select("embajadora_id, monto, confirmado, fecha").not("embajadora_id", "is", null).gte("fecha", inicioMes),
    sb.from("fersi_clientas").select("embajadora_id").eq("activo", true),
  ]);

  return (
    <>
      <Aviso ok={ok} error={error} />
      <h1 className="mb-1 text-2xl font-bold">Embajadoras</h1>
      <p className="mb-4 text-sm text-gray-500">
        Entregan y cobran en la oficina. Cada una tiene un enlace privado para registrar sus cobros; tú los confirmas al recibir el
        efectivo.
      </p>

      <div className="space-y-3">
        {((embs ?? []) as Embajadora[]).map((e) => {
          const suyos = (abonos ?? []).filter((a) => a.embajadora_id === e.id);
          const cobrado = suyos.filter((a) => a.confirmado).reduce((s, a) => s + Number(a.monto), 0);
          const porEntregar = suyos.filter((a) => !a.confirmado).reduce((s, a) => s + Number(a.monto), 0);
          const nClientas = (clientas ?? []).filter((c) => c.embajadora_id === e.id).length;
          const enlace = `${SITE_URL}/e/${e.token}`;
          return (
            <div key={e.id} className="tarjeta p-4">
              <div className="flex flex-wrap items-center gap-3">
                <p className="flex-1 font-semibold">
                  {e.nombre} {!e.activo && <span className="text-xs text-gray-400">(inactiva)</span>}
                </p>
                <span className="text-sm text-gray-500">{nClientas} clientas</span>
                <span className="text-sm">Cobrado este mes: <b>{pesos(cobrado)}</b></span>
                <span className="text-sm text-emerald-700">
                  Comisión: <b>{pesos(Math.round((cobrado * Number(e.comision_pct)) / 100))}</b>
                </span>
                {porEntregar > 0 && <span className="text-sm text-amber-700">Por entregar: {pesos(porEntregar)}</span>}
              </div>
              <p className="mt-2 truncate text-xs text-gray-500">
                Enlace: <span className="select-all font-mono text-gray-800">{enlace}</span>
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {e.telefono && (
                  <a className="btn-whats" href={linkWhatsApp(e.telefono, `Hola ${e.nombre.split(" ")[0]}, este es tu panel de cobros: ${enlace}`)}>
                    Mandarle su enlace
                  </a>
                )}
                <form action={cambiarEmbajadora.bind(null, e.id)} className="ml-auto flex items-center gap-2">
                  <label className="text-xs text-gray-500">Comisión %</label>
                  <input name="comision_pct" type="number" step="0.5" defaultValue={e.comision_pct} className="campo w-20" />
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" name="activo" defaultChecked={e.activo} /> Activa
                  </label>
                  <Boton className="btn-secundario">Guardar</Boton>
                </form>
              </div>
            </div>
          );
        })}
      </div>

      <section className="mt-8 max-w-xl">
        <h2 className="mb-3 text-lg font-semibold">Nueva embajadora</h2>
        <form action={crearEmbajadora} className="tarjeta grid grid-cols-3 gap-3 p-4">
          <div className="col-span-3 sm:col-span-1">
            <label className="etiqueta">Nombre</label>
            <input name="nombre" required className="campo" />
          </div>
          <div>
            <label className="etiqueta">WhatsApp</label>
            <input name="telefono" className="campo" placeholder="6641234567" />
          </div>
          <div>
            <label className="etiqueta">Comisión %</label>
            <input name="comision_pct" type="number" step="0.5" defaultValue={10} className="campo" />
          </div>
          <div className="col-span-3 flex justify-end">
            <Boton>Agregar</Boton>
          </div>
        </form>
      </section>
    </>
  );
}
