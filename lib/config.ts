export const TIENDA = process.env.NEXT_PUBLIC_TIENDA_NOMBRE || "Fersi Outlet";
export const WHATSAPP_TIENDA = process.env.NEXT_PUBLIC_WHATSAPP_TIENDA || "";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export const linkWhatsApp = (telefono: string, texto: string) =>
  `https://wa.me/${telefono.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
export const CORREO_TIENDA = process.env.NEXT_PUBLIC_CORREO_TIENDA || "informacion@fersioutlet.shop";
