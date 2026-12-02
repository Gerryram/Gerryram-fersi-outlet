import { requireAdmin } from "@/lib/admin";
import type { Producto } from "@/lib/datos";
import { pesos } from "@/lib/calculos";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";
import { guardarProducto } from "../acciones";

function Formulario({ p }: { p?: Producto }) {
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
      <div>
        <label className="etiqueta">URL de imagen</label>
        <input name="imagen_url" type="url" defaultValue={p?.imagen_url ?? ""} className="campo" />
      </div>
      <label className="col-span-2 flex items-center gap-2 text-sm">
        <input type="checkbox" name="activo" defaultChecked={p ? p.activo : true} /> Visible en el catálogo
      </label>
      <div className="col-span-2 flex justify-end">
        <Boton>{p ? "Guardar cambios" : "Agregar producto"}</Boton>
      </div>
    </form>
  );
}

export default async function Productos({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { ok, error } = await searchParams;
  const sb = await requireAdmin();
  const { data } = await sb.from("fersi_productos").select("*").order("categoria").order("nombre");
  const productos = (data ?? []) as Producto[];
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

      <section className="tarjeta p-4">
        <h2 className="mb-3 font-semibold">Nuevo producto</h2>
        <Formulario />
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
              </summary>
              <div className="border-t border-gray-100 p-4">
                <Formulario p={p} />
              </div>
            </details>
          );
        })}
      </section>
    </>
  );
}
