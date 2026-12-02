import { redirect } from "next/navigation";
import { dbSesion } from "@/lib/supabase";
import { TIENDA } from "@/lib/config";
import { Aviso } from "@/components/Aviso";
import { Boton } from "@/components/Boton";

async function entrar(form: FormData) {
  "use server";
  const sb = await dbSesion();
  const { error } = await sb.auth.signInWithPassword({
    email: String(form.get("email")),
    password: String(form.get("password")),
  });
  if (error) redirect("/admin/login?error=" + encodeURIComponent("Correo o contraseña incorrectos."));
  redirect("/admin");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-teal.png" alt={TIENDA} className="mx-auto h-32 w-auto" />
      <h1 className="sr-only">{TIENDA}</h1>
      <p className="mb-6 text-center text-sm text-gray-500">Panel de administración</p>
      <Aviso error={error} />
      <form action={entrar} className="tarjeta space-y-3 p-5">
        <div>
          <label className="etiqueta">Correo</label>
          <input name="email" type="email" required className="campo" autoComplete="email" />
        </div>
        <div>
          <label className="etiqueta">Contraseña</label>
          <input name="password" type="password" required className="campo" autoComplete="current-password" />
        </div>
        <Boton className="btn-primario w-full">Entrar</Boton>
      </form>
    </main>
  );
}
