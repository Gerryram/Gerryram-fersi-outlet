"use client";
import { useRef, useState } from "react";

const MAX = 1200; // px del lado más largo
const CALIDAD = 0.82;

/** Reduce la foto en el teléfono (una foto de 4 MB queda en ~200 KB) y la regresa como JPEG en base64. */
async function reducir(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error("No se pudo leer la imagen"));
      i.src = url;
    });
    const escala = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", CALIDAD);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function FotoProducto({ actual }: { actual?: string | null }) {
  const [foto, setFoto] = useState<string | null>(null); // nueva, en base64
  const [quitar, setQuitar] = useState(false);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  const elegir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError("");
    setCargando(true);
    try {
      setFoto(await reducir(f));
      setQuitar(false);
    } catch {
      setError("No se pudo usar esa foto. Prueba con otra.");
    } finally {
      setCargando(false);
    }
  };

  const vista = foto ?? (quitar ? null : actual);

  return (
    <div>
      <label className="etiqueta">Foto</label>
      <div className="flex items-center gap-3">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-100 ring-1 ring-gray-200">
          {cargando ? (
            <span className="text-[11px] text-gray-500">Procesando…</span>
          ) : vista ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vista} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-2xl">🛍️</span>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2">
          <button type="button" className="btn-secundario w-full" onClick={() => camara.current?.click()}>
            📷 Tomar foto
          </button>
          <button type="button" className="btn-secundario w-full" onClick={() => galeria.current?.click()}>
            🖼️ Galería
          </button>
          {vista && (
            <button
              type="button"
              className="text-left text-xs text-gray-500 underline"
              onClick={() => {
                setFoto(null);
                setQuitar(true);
              }}
            >
              Quitar foto
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}

      {/* capture abre la cámara directo; sin capture el celular ofrece galería/archivos */}
      <input ref={camara} type="file" accept="image/*" capture="environment" className="hidden" onChange={elegir} />
      <input ref={galeria} type="file" accept="image/*" className="hidden" onChange={elegir} />
      <input type="hidden" name="imagen_data" value={foto ?? ""} />
      <input type="hidden" name="imagen_quitar" value={quitar ? "1" : ""} />
      <input type="hidden" name="imagen_actual" value={actual ?? ""} />
    </div>
  );
}
