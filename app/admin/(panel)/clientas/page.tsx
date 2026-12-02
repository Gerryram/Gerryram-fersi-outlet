import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { cargarClientas, type Embajadora } from "@/lib/datos";
import { pesos } from "@/lib/calculos";
import { SemaforoBadge } from "@/components/Semaforo";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { crearClienta } from "../acciones";

export default async function Clientas({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; q?: string; s?: string }>;
}) {
  const { ok, error, q = "", s = "" } = await searchParams;
  const sb = await requireAdmin();
  const [todas, { data: embs }] = await Promise.all([
    cargarClientas(sb),
    sb.from("fersi_embajadoras").select("*").eq("activo", true).order("nombre"),
  ]);
  const embajadoras = (embs ?? []) as Embajadora[];
  const nombreEmb = Object.fromEntries(embajadoras.map((e) => [e.id, e.nombre]));
  const busca = q.toLowerCase();
  const clientas = todas.filter(
    (c) =>
      (!busca || c.nombre.toLowerCase().includes(busca) || (c.area ?? "").toLowerCase().includes(busca)) &&
      (!s || c.semaforo === s),
  );

  return (
    <>
      <Aviso ok={ok} error={error} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-bold">Clientas ({todas.length})</h1>
        <form className="flex gap-2">
          <input name="q" defaultValue={q} placeholder="Buscar nombre o área" className="campo w-52" />
          <select name="s" defaultValue={s} className="campo w-36">
            <option value="">Todas</option>
            <option value="al_corriente">Al corriente</option>
            <option value="atrasada">Atrasadas</option>
            <option value="morosa">Morosas</option>
          </select>
          <button className="btn-secundario">Filtrar</button>
        </form>
      </div>

      <div className="tarjeta overflow-x-auto">
        <table className="tabla w-full">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Área</th>
              <th>Embajadora</th>
              <th>Estado</th>
              <th className="text-right">Debe</th>
              <th className="text-right">Límite</th>
              <th className="text-right">Disponible</th>
              <th title="Aceptó avisos de productos nuevos">🔔</th>
            </tr>
          </thead>
          <tbody>
            {clientas.map((c) => (
              <tr key={c.id} className="hover:bg-gray-50">
                <td>
                  <Link href={`/admin/clientas/${c.id}`} className="font-medium hover:underline">
                    {c.nombre}
                  </Link>
                </td>
                <td className="text-gray-500">{c.area}</td>
                <td className="text-gray-500">{c.embajadora_id ? nombreEmb[c.embajadora_id] : "—"}</td>
                <td>
                  <SemaforoBadge s={c.semaforo} />
                </td>
                <td className="text-right font-semibold">{pesos(c.saldo)}</td>
                <td className="text-right text-gray-500">{pesos(c.limite_credito)}</td>
                <td className="text-right">{pesos(c.disponible)}</td>
                <td>{c.avisos_whatsapp ? "✓" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="mt-8 max-w-2xl">
        <h2 className="mb-3 text-lg font-semibold">Nueva clienta</h2>
        <form action={crearClienta} className="tarjeta grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          <div>
            <label className="etiqueta">Nombre completo</label>
            <input name="nombre" required className="campo" />
          </div>
          <div>
            <label className="etiqueta">WhatsApp (10 dígitos)</label>
            <input name="telefono" required inputMode="tel" placeholder="6641234567" className="campo" />
          </div>
          <div>
            <label className="etiqueta">Área / departamento</label>
            <input name="area" className="campo" />
          </div>
          <div>
            <label className="etiqueta">Embajadora</label>
            <select name="embajadora_id" className="campo">
              <option value="">Sin embajadora</option>
              {embajadoras.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="etiqueta">Límite de crédito inicial</label>
            <input name="limite_credito" type="number" step="50" defaultValue={1000} className="campo" />
          </div>
          <div className="flex items-end">
            <Boton className="btn-primario w-full">Agregar clienta</Boton>
          </div>
        </form>
      </section>
    </>
  );
}
