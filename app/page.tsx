import { dbPublico } from "@/lib/supabase";
import { productosActivos } from "@/lib/datos";
import { ProductoCard } from "@/components/ProductoCard";
import { TIENDA, WHATSAPP_TIENDA, linkWhatsApp } from "@/lib/config";
import { pesos } from "@/lib/calculos";
import { WhatsFlotante } from "@/components/WhatsFlotante";
import { PieContacto } from "@/components/PieContacto";

export const dynamic = "force-dynamic";

export default async function Catalogo() {
  const productos = await productosActivos(dbPublico());
  const categorias = [...new Set(productos.map((p) => p.categoria))];

  return (
    <>
    <header className="bg-marca-600 px-4 pb-8 pt-6 text-center text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-blanco.png" alt={TIENDA} className="mx-auto h-36 w-auto sm:h-44" />
      <h1 className="sr-only">{TIENDA}</h1>
      <p className="mt-4 text-sm font-semibold uppercase tracking-widest text-marca-100">Compra hoy, paga en quincenas</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-white/90">
        Cosméticos, perfumes, hogar y electrónica. Te lo entregamos en tu oficina y lo pagas en 2, 4 o más quincenas.
      </p>
    </header>
    <main className="mx-auto max-w-5xl px-4 pb-28 pt-8">

      {categorias.map((cat) => (
        <section key={cat} className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{cat}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {productos
              .filter((p) => p.categoria === cat)
              .map((p) => (
                <ProductoCard key={p.id} p={p}>
                  {WHATSAPP_TIENDA && (
                    <a
                      className="btn-whats w-full"
                      href={linkWhatsApp(
                        WHATSAPP_TIENDA,
                        `Hola, me interesa: ${p.nombre} (${p.num_pagos} pagos de ${pesos(Number(p.precio_abonos) / p.num_pagos)})`,
                      )}
                    >
                      Lo quiero
                    </a>
                  )}
                </ProductoCard>
              ))}
          </div>
        </section>
      ))}

      {productos.length === 0 && <p className="text-center text-gray-500">Pronto tendremos productos nuevos ✨</p>}

      <p className="mt-10 text-center text-xs text-gray-400">
        ¿Ya eres clienta? Usa el enlace personal que te enviamos por WhatsApp para ver tu cuenta.
      </p>
      <PieContacto />
      <WhatsFlotante mensaje={`Hola, tengo una duda sobre el catálogo de ${TIENDA} 😊`} />
    </main>
    </>
  );
}
