import Link from "next/link";
import { CORREO_TIENDA } from "@/lib/config";

export default function NoEncontrado() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center px-4 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-teal.png" alt="Fersi Outlet" className="h-28 w-auto" />
      <h1 className="mt-3 text-xl font-bold">Enlace no válido</h1>
      <p className="mt-1 text-sm text-gray-500">Revisa que copiaste completo el enlace que te mandamos por WhatsApp.</p>
      <Link href="/" className="btn-primario mt-6">
        Ver catálogo
      </Link>
      <p className="mt-6 text-xs text-gray-500">
        ¿Necesitas ayuda? <a className="text-marca-700 underline" href={`mailto:${CORREO_TIENDA}`}>{CORREO_TIENDA}</a>
      </p>
    </main>
  );
}
