"use client";
import { useState } from "react";

export function CopiarClabe({ clabe }: { clabe: string }) {
  const [copiada, setCopiada] = useState(false);
  return (
    <button
      type="button"
      className="btn-secundario w-full font-mono tracking-wider"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(clabe);
          setCopiada(true);
          setTimeout(() => setCopiada(false), 2000);
        } catch {
          /* navegador sin portapapeles: la CLABE ya está visible */
        }
      }}
    >
      {clabe.replace(/(\d{3})(\d{3})(\d{11})(\d)/, "$1 $2 $3 $4")}
      <span className="font-sans text-xs font-medium text-marca-600">{copiada ? "¡Copiada!" : "Copiar"}</span>
    </button>
  );
}
