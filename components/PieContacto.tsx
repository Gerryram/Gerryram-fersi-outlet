import { TIENDA, CORREO_TIENDA, WHATSAPP_TIENDA, linkWhatsApp } from "@/lib/config";

const telefonoBonito = (t: string) => {
  const d = t.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : t;
};

/** Pie de página con los datos de contacto de la tienda. */
export function PieContacto() {
  return (
    <footer className="mt-12 border-t border-marca-100 pt-6 text-center text-sm text-gray-500">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-teal.png" alt={TIENDA} className="mx-auto h-12 w-auto opacity-80" />
      <p className="mt-3 font-medium text-gray-700">¿Tienes dudas? Escríbenos</p>
      <div className="mt-2 flex flex-col items-center gap-1.5 sm:flex-row sm:justify-center sm:gap-5">
        <a href={`mailto:${CORREO_TIENDA}`} className="inline-flex items-center gap-1.5 text-marca-700 hover:underline">
          ✉️ {CORREO_TIENDA}
        </a>
        {WHATSAPP_TIENDA && (
          <a
            href={linkWhatsApp(WHATSAPP_TIENDA, `Hola, tengo una duda sobre ${TIENDA}`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-marca-700 hover:underline"
          >
            💬 WhatsApp {telefonoBonito(WHATSAPP_TIENDA)}
          </a>
        )}
      </div>
      <p className="mt-4 text-xs text-gray-400">
        © {new Date().getFullYear()} {TIENDA} · Tijuana, B.C.
      </p>
    </footer>
  );
}
