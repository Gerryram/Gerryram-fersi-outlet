import { pesos } from "@/lib/calculos";
import type { Producto } from "@/lib/datos";

const iconos: Record<string, string> = {
  Cosméticos: "💄", Perfumes: "🌸", Accesorios: "👜", Hogar: "🏠", Electrónica: "🎧", Ropa: "👗", Calzado: "👠",
};

export function ProductoCard({ p, children }: { p: Producto; children?: React.ReactNode }) {
  const pago = Number(p.precio_abonos) / p.num_pagos;
  return (
    <div className="tarjeta flex flex-col overflow-hidden">
      <div className="relative aspect-square bg-gradient-to-br from-marca-100 to-marca-50">
        {p.imagen_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.imagen_url} alt={p.nombre} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center text-6xl">{iconos[p.categoria] ?? "🛍️"}</div>
        )}
        {p.stock !== null && p.stock <= 3 && (
          <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-marca-700">
            ¡Quedan {p.stock}!
          </span>
        )}
        {p.stock === null && (
          <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-medium text-gray-600">
            Sobre pedido
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-marca-600">{p.categoria}</p>
        <h3 className="mt-0.5 text-sm font-semibold leading-snug">{p.nombre}</h3>
        {p.descripcion && <p className="mt-1 line-clamp-2 text-xs text-gray-500">{p.descripcion}</p>}
        <div className="mt-auto pt-3">
          <p className="text-lg font-bold text-gray-900">
            {p.num_pagos} × {pesos(Math.round(pago * 100) / 100)}
          </p>
          <p className="text-xs text-gray-500">
            quincenales · o {pesos(Number(p.precio_contado))} de contado
          </p>
          {children && <div className="mt-3">{children}</div>}
        </div>
      </div>
    </div>
  );
}
