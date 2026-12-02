import "server-only";
import { redirect } from "next/navigation";
import { dbSesion } from "./supabase";

/** Devuelve el cliente con sesión si es administradora; si no, manda al login. */
export async function requireAdmin() {
  const sb = await dbSesion();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/admin/login");
  const { data: esAdmin } = await sb.rpc("fersi_is_admin");
  if (!esAdmin) redirect("/admin/login?error=" + encodeURIComponent("Tu correo no está registrado como administradora."));
  return sb;
}
