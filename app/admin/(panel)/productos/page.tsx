import { requireAdmin } from "@/lib/admin";
import type { Producto } from "@/lib/datos";
import { pesos } from "@/lib/calculos";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { FotoProducto } from "@/components/FotoProducto";
import { guardarProducto, anunciarPendientes } from "../acciones";

export const maxDuration = 60; // los avisos masivos pueden tardar unos segundos

function Formulario({ p, suscritas }: { p?: Producto; suscritas: number }) {
  return (
    <form action={guardarProducto} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="col-span-2">
        <label className="etiqueta">Nombre</label>
        <input name="nombre" defaultValue={p?.nombre} required className="campo" />
      </div>
      <div>
        <label className="etiqueta">Categoría</label>
        <input name="categoria" defaultValue={p?.categoria ?? ""} list="categorias" className="campo" />
      </div>
      <div>
        <label className="etiqueta">Existencias (vacío = sobre pedido)</label>
        <input name="stock" type="number" min="0" defaultValue={p?.stock ?? ""} className="campo" />
      </div>
      <div className="col-span-2 sm:col-span-4">
        <label className="etiqueta">Descripción</label>
        <input name="descripcion" defaultValue={p?.descripcion ?? ""} className="campo" />
      </div>
      <div>
        <label className="etiqueta">Precio de contado</label>
        <input name="precio_contado" type="number" step="0.01" defaultValue={p?.precio_contado} required className="campo" />
      </div>
      <div>
        <label className="etiqueta">Precio a abonos</label>
        <input name="precio_abonos" type="number" step="0.01" defaultValue={p?.precio_abonos} required className="campo" />
      </div>
      <div>
        <label className="etiqueta">Número de quincenas</label>
        <input name="num_pagos" type="number" min="1" max="12" defaultValue={p?.num_pagos ?? 4} className="campo" />
      </div>
      <div className="col-span-2">
        <FotoProducto actual={p?.imagen_url} />
      </div>
      <label className="col-span-2 flex items-center gap-2 text-sm">
        <input type="checkbox" name="activo" defaultChecked={p ? p.activo : true} /> Visible en el catálogo
      </label>
      {(!p || !p.anunciado_at) && (
        <label className="col-span-2 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900 sm:col-span-4">
          <input type="checkbox" name="avisar" defaultChecked={!p} />
          Avisar por WhatsApp a las {suscritas} clientas suscritas
        </label>
      )}
      <div className="col-span-2 flex justify-end">
        <Boton>{p ? "Guardar cambios" : "Agregar producto"}</Boton>
      </div>
    </form>
  );
}

export default async function Productos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const sb = await requireAdmin();
  const [{ data }, { count }] = await Promise.all([
    sb.from("fersi_productos").select("*").order("categoria").order("nombre"),
    sb.from("fersi_clientas").select("id", { count: "exact", head: true }).eq("activo", true).eq("avisos_whatsapp", true),
  ]);
  const productos = (data ?? []) as Producto[];
  const suscritas = count ?? 0;
  const sinAnunciar = productos.filter((p) => p.activo && !p.anunciado_at);
  const categorias = [...new Set(productos.map((p) => p.categoria))];

  return (
    <>
      <Aviso ok={ok} error={error} />
      <h1 className="mb-4 text-2xl font-bold">Productos</h1>
      <datalist id="categorias">
        {categorias.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <p className="mb-4 text-sm text-gray-600">
        🔔 <b>{suscritas}</b> clientas aceptaron recibir avisos de productos nuevos por WhatsApp.
      </p>

      {sinAnunciar.length > 0 && (
        <section className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <p className="flex-1 text-sm text-amber-900">
            {sinAnunciar.length} producto(s) sin anunciar: {sinAnunciar.map((p) => p.nombre).join(", ")}
          </p>
          <form action={anunciarPendientes}>
            <Boton className="btn-whats" confirmar={`¿Avisar a ${suscritas} clientas en un solo mensaje?`}>
              Avisar novedades
            </Boton>
          </form>
        </section>
      )}

      <section className="tarjeta p-4">
        <h2 className="mb-3 font-semibold">Nuevo producto</h2>
        <Formulario suscritas={suscritas} />
      </section>

      <section className="mt-6 space-y-2">
        {productos.map((p) => {
          const margen = Number(p.precio_abonos) - Number(p.precio_contado);
          return (
            <details key={p.id} className="tarjeta group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3">
                <span className={`h-2 w-2 rounded-full ${p.activo ? "bg-emerald-500" : "bg-gray-300"}`} />
                <span className="flex-1 font-medium">{p.nombre}</span>
                <span className="text-xs text-gray-500">{p.categoria}</span>
                <span className="text-sm">
                  {p.num_pagos} × {pesos(Number(p.precio_abonos) / p.num_pagos)}
                </span>
                <span className="text-xs text-emerald-700">+{pesos(margen)} vs contado</span>
                <span className="text-xs text-gray-500">{p.stock === null ? "sobre pedido" : `${p.stock} en existencia`}</span>
                <span className={`text-xs ${p.anunciado_at ? "text-gray-400" : "text-amber-700"}`}>
                  {p.anunciado_at ? "🔔 anunciado" : "sin anunciar"}
                </span>
              </summary>
              <div className="border-t border-gray-100 p-4">
                <Formulario p={p} suscritas={suscritas} />
              </div>
            </details>
          );
        })}
      </section>
    </>
  );
}
