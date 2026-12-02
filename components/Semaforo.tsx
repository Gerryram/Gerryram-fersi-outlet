import { ETIQUETA_SEMAFORO, type Semaforo } from "@/lib/calculos";

const estilos: Record<Semaforo, string> = {
  al_corriente: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  atrasada: "bg-amber-50 text-amber-700 ring-amber-200",
  morosa: "bg-red-50 text-red-700 ring-red-200",
};
const puntos: Record<Semaforo, string> = { al_corriente: "bg-emerald-500", atrasada: "bg-amber-500", morosa: "bg-red-500" };

export function SemaforoBadge({ s }: { s: Semaforo }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${estilos[s]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${puntos[s]}`} />
      {ETIQUETA_SEMAFORO[s]}
    </span>
  );
}
