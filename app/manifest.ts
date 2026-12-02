import type { MetadataRoute } from "next";
import { TIENDA } from "@/lib/config";

// Permite "Agregar a pantalla de inicio" con el logo como ícono
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: TIENDA,
    short_name: TIENDA,
    description: "Compra hoy, paga en quincenas",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#099299",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
