import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TIENDA } from "@/lib/config";

export const metadata: Metadata = {
  title: `${TIENDA} · Compra a quincenas`,
  description: "Catálogo con pagos quincenales sin complicaciones.",
};
export const viewport: Viewport = { themeColor: "#be185d", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX">
      <body className="min-h-screen bg-marca-50/40 text-gray-900 antialiased">{children}</body>
    </html>
  );
}
