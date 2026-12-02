"use client";
import { useFormStatus } from "react-dom";

export function Boton({
  children,
  className = "btn-primario",
  confirmar,
}: {
  children: React.ReactNode;
  className?: string;
  confirmar?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {pending ? "Guardando…" : children}
    </button>
  );
}
