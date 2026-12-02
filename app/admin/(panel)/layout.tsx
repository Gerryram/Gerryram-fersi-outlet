import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { dbSesion } from "@/lib/supabase";
import { TIENDA } from "@/lib/config";

export const dynamic = "force-dynamic";

async function salir() {
  "use server";
  const sb = await dbSesion();
  await sb.auth.signOut();
  redirect("/admin/login");
}

const links = [
  ["/admin", "Inicio"],
  ["/admin/clientas", "Clientas"],
  ["/admin/abonos", "Abonos"],
  ["/admin/productos", "Productos"],
  ["/admin/embajadoras", "Embajadoras"],
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="min-h-screen">
      <nav className="sticky top-0 z-10 border-b border-gray-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 py-2">
          <Link href="/admin" className="mr-3 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-teal.png" alt={TIENDA} className="h-10 w-auto" />
          </Link>
          {links.map(([href, t]) => (
            <Link key={href} href={href} className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-gray-700 hover:bg-marca-50">
              {t}
            </Link>
          ))}
          <form action={salir} className="ml-auto">
            <button className="text-xs text-gray-400 hover:text-gray-700">Salir</button>
          </form>
        </div>
      </nav>
      <div className="mx-auto max-w-6xl px-4 py-6">{children}</div>
    </div>
  );
}
