// Lógica pura de quincenas, saldos y semáforo. Sin dependencias: se prueba con `npm test`.

export const GRACIA_DIAS = 2; // días después de la quincena antes de marcar atraso
export const DIAS_MOROSA = 15; // más de una quincena sin pagar = morosa
export const AUMENTO_LIMITE = 500;
export const LIMITE_MAXIMO = 5000;

export type Cuota = { id?: string; numero: number; fecha_vence: string; monto: number };
export type Abono = { monto: number; fecha: string; confirmado: boolean };
export type Semaforo = "al_corriente" | "atrasada" | "morosa";

export type DetalleCuota = Cuota & {
  cubierto: number;
  faltante: number;
  estado: "pagada" | "parcial" | "vencida" | "pendiente";
};

export type EstadoVenta = {
  total: number;
  pagado: number;
  saldo: number;
  cuotas: DetalleCuota[];
  cuotasVencidas: number;
  montoVencido: number;
  diasAtraso: number;
  proxima: DetalleCuota | null;
  semaforo: Semaforo;
};

// ---------- Fechas (siempre 'YYYY-MM-DD', sin zonas horarias) ----------
const toUTC = (d: string) => {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, day);
};
const fromUTC = (t: number) => new Date(t).toISOString().slice(0, 10);
export const sumarDias = (d: string, n: number) => fromUTC(toUTC(d) + n * 86_400_000);
export const diasEntre = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
const ultimoDiaMes = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Siguiente día de pago (15 o último del mes) estrictamente después de `d`. Igual que la función SQL. */
export function quincenaSiguiente(d: string): string {
  const [y, m, day] = d.split("-").map(Number);
  const mi = m - 1;
  const ultimo = ultimoDiaMes(y, mi);
  if (day < 15) return fromUTC(Date.UTC(y, mi, 15));
  if (day < ultimo) return fromUTC(Date.UTC(y, mi, ultimo));
  return fromUTC(Date.UTC(y, mi + 1, 15));
}

/** Fecha de hoy en la zona horaria de la tienda. */
export function hoy(zona = process.env.TZ_TIENDA || "America/Tijuana"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
}

const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------- Estado de una venta ----------
export function estadoVenta(total: number, cuotas: Cuota[], abonos: Abono[], fechaHoy: string): EstadoVenta {
  const ordenadas = [...cuotas].sort((a, b) => a.numero - b.numero);
  const pagado = r2(abonos.filter((a) => a.confirmado).reduce((s, a) => s + Number(a.monto), 0));
  let disponible = pagado;

  const detalle: DetalleCuota[] = ordenadas.map((c) => {
    const monto = Number(c.monto);
    const cubierto = r2(Math.min(monto, Math.max(0, disponible)));
    disponible = r2(disponible - cubierto);
    const faltante = r2(monto - cubierto);
    const vencida = diasEntre(c.fecha_vence, fechaHoy) > GRACIA_DIAS;
    const estado: DetalleCuota["estado"] =
      faltante <= 0 ? "pagada" : vencida ? "vencida" : cubierto > 0 ? "parcial" : "pendiente";
    return { ...c, monto, cubierto, faltante, estado };
  });

  const vencidas = detalle.filter((c) => c.estado === "vencida");
  const diasAtraso = vencidas.length ? diasEntre(vencidas[0].fecha_vence, fechaHoy) : 0;
  const proxima = detalle.find((c) => c.faltante > 0) ?? null;

  return {
    total: r2(total),
    pagado,
    saldo: r2(Math.max(0, total - pagado)),
    cuotas: detalle,
    cuotasVencidas: vencidas.length,
    montoVencido: r2(vencidas.reduce((s, c) => s + c.faltante, 0)),
    diasAtraso,
    proxima,
    semaforo: semaforoPorAtraso(vencidas.length, diasAtraso),
  };
}

export function semaforoPorAtraso(cuotasVencidas: number, diasAtraso: number): Semaforo {
  if (cuotasVencidas === 0) return "al_corriente";
  return diasAtraso > DIAS_MOROSA ? "morosa" : "atrasada";
}

/** El peor semáforo entre todas las ventas activas de una clienta. */
export function semaforoClienta(estados: Pick<EstadoVenta, "semaforo">[]): Semaforo {
  if (estados.some((e) => e.semaforo === "morosa")) return "morosa";
  if (estados.some((e) => e.semaforo === "atrasada")) return "atrasada";
  return "al_corriente";
}

/** ¿Cada cuota quedó cubierta a más tardar en su fecha + gracia? (para subir el límite de crédito) */
export function pagoPuntual(cuotas: Cuota[], abonos: Abono[]): boolean {
  const confirmados = abonos.filter((a) => a.confirmado).sort((a, b) => a.fecha.localeCompare(b.fecha));
  let acumuladoCuotas = 0;
  for (const c of [...cuotas].sort((a, b) => a.numero - b.numero)) {
    acumuladoCuotas = r2(acumuladoCuotas + Number(c.monto));
    let acumulado = 0;
    let fechaCubierta: string | null = null;
    for (const a of confirmados) {
      acumulado = r2(acumulado + Number(a.monto));
      if (acumulado >= acumuladoCuotas) {
        fechaCubierta = a.fecha.slice(0, 10);
        break;
      }
    }
    if (!fechaCubierta || diasEntre(c.fecha_vence, fechaCubierta) > GRACIA_DIAS) return false;
  }
  return true;
}

export function nuevoLimite(limiteActual: number, puntual: boolean): number {
  return puntual ? Math.min(LIMITE_MAXIMO, limiteActual + AUMENTO_LIMITE) : limiteActual;
}

/** Crédito disponible = límite − (saldos de ventas activas + apartados por aprobar). */
export function creditoDisponible(limite: number, saldosActivos: number, apartados: number): number {
  return r2(Math.max(0, limite - saldosActivos - apartados));
}

export const pesos = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);

export const fechaCorta = (d: string) =>
  new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(toUTC(d)));

export const ETIQUETA_SEMAFORO: Record<Semaforo, string> = {
  al_corriente: "Al corriente",
  atrasada: "Atrasada",
  morosa: "Morosa",
};

/** Día de pago de esta quincena: hoy si es 15 o fin de mes, si no el siguiente. */
export const quincenaActual = (fechaHoy: string) => quincenaSiguiente(sumarDias(fechaHoy, -1));

/** Lo que una venta debe cubrir a más tardar en la fecha de corte (vencido + cuotas hasta el corte). */
export const porCobrarAl = (e: EstadoVenta, corte: string) =>
  r2(e.cuotas.filter((c) => c.faltante > 0 && c.fecha_vence <= corte).reduce((s, c) => s + c.faltante, 0));
