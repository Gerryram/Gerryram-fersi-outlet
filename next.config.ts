import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las fotos llegan ya reducidas (~200 KB); el margen cubre fotos grandes de algunos teléfonos.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
