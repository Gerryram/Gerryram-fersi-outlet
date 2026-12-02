import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TIENDA } from "@/lib/config";

import { SITE_URL } from "@/lib/config";

const descripcion = "Cosméticos, perfumes, hogar y electrónica. Compra hoy y paga en quincenas.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${TIENDA} · Compra a quincenas`,
  description: descripcion,
  applicationName: TIENDA,
  appleWebApp: { capable: true, title: TIENDA, statusBarStyle: "default" },
  openGraph: { title: TIENDA, description: descripcion, siteName: TIENDA, locale: "es_MX", type: "website" },
};
export const viewport: Viewport = { themeColor: "#099299", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="min-h-screen bg-marca-50/40 text-gray-900 antialiased">{children}</body>
    </html>
  );
}
