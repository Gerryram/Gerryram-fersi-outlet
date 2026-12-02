import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { pesos, fechaCorta } from "@/lib/calculos";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { confirmarAbono, rechazarAbono } from "../acciones";

type Fila = {
  id: string;
  monto: number;
  metodo: string;
  fecha: string;
  confirmado: boolean;
  nota: string | null;
  clientas: { id: string; nombre: string } | null;
  ventas: { descripcion: string } | null;
  embajadoras: { nombre: string } | null;
};

export default async function Abonos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const sb = await requireAdmin();
  const sel = "*, clientas:fersi_clientas(id, nombre), ventas:fersi_ventas(descripcion), embajadoras:fersi_embajadoras(nombre)";
  const [{ data: pend }, { data: rec }] = await Promise.all([
    sb.from("fersi_abonos").select(sel).eq("confirmado", false).order("fecha"),
    sb.from("fersi_abonos").select(sel).eq("confirmado", true).order("fecha", { ascending: false }).limit(50),
  ]);
  const pendientes = (pend ?? []) as Fila[];
  const recientes = (rec ?? []) as Fila[];

  const porEmbajadora = new Map<string, number>();
  pendientes.forEach((a) => {
    const k = a.embajadoras?.nombre ?? "—";
    porEmbajadora.set(k, (porEmbajadora.get(k) ?? 0) + Number(a.monto));
  });

  return (
    <>
      <Aviso ok={ok} error={error} />
      <h1 className="mb-1 text-2xl font-bold">Abonos</h1>
      <p className="mb-4 text-sm text-gray-500">
        Confirma los cobros de las embajadoras cuando recibas el efectivo. Al confirmar, la clienta recibe su comprobante por WhatsApp.
      </p>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Por confirmar ({pendientes.length})</h2>
        {porEmbajadora.size > 0 && (
          <p className="mb-3 text-sm text-gray-600">
            {[...porEmbajadora].map(([n, m]) => `${n} te debe entregar ${pesos(m)}`).join(" · ")}
          </p>
        )}
        <div className="tarjeta divide-y divide-gray-100">
          {pendientes.length === 0 && <p className="p-4 text-sm text-gray-500">Nada pendiente.</p>}
          {pendientes.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {pesos(Number(a.monto))} ·{" "}
                  <Link className="hover:underline" href={`/admin/clientas/${a.clientas?.id}`}>
                    {a.clientas?.nombre}
                  </Link>
                </p>
                <p className="text-xs text-gray-500">
                  {a.ventas?.descripcion} · cobró {a.embajadoras?.nombre ?? a.metodo} el {fechaCorta(a.fecha.slice(0, 10))}
                  {a.nota && ` · “${a.nota}”`}
                </p>
              </div>
              <form action={confirmarAbono.bind(null, a.id)}>
                <Boton>Confirmar</Boton>
              </form>
              <form action={rechazarAbono.bind(null, a.id)}>
                <Boton className="btn-secundario" confirmar="¿Eliminar este cobro? No se recibió el dinero.">
                  Eliminar
                </Boton>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Últimos abonos confirmados</h2>
        <div className="tarjeta overflow-x-auto">
          <table className="tabla w-full">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Clienta</th>
                <th>Producto</th>
                <th>Método</th>
                <th className="text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {recientes.map((a) => (
                <tr key={a.id}>
                  <td>{fechaCorta(a.fecha.slice(0, 10))}</td>
                  <td>{a.clientas?.nombre}</td>
                  <td className="text-gray-500">{a.ventas?.descripcion}</td>
                  <td className="text-gray-500">{a.embajadoras?.nombre ?? a.metodo}</td>
                  <td className="text-right font-semibold">{pesos(Number(a.monto))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
