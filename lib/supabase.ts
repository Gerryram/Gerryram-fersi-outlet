import "server-only";
import { createClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

type Cookies = { name: string; value: string; options: CookieOptions }[];
import { cookies } from "next/headers";

const URL = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;

/** Cliente con service key: SOLO en servidor y siempre filtrando por token. */
export function db() {
  return createClient(URL(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Cliente con la sesión de Fernanda (respeta RLS). */
export async function dbSesion() {
  const store = await cookies();
  return createServerClient(URL(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (lista: Cookies) => {
        try {
          lista.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* llamado desde un Server Component: el middleware refresca la sesión */
        }
      },
    },
  });
}

/** Cliente público (anon): solo puede leer lo que RLS permite, p. ej. productos activos. */
export function dbPublico() {
  return createClient(URL(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
