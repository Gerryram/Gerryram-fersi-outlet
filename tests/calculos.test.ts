import { test } from "node:test";
import assert from "node:assert/strict";
import {
  quincenaSiguiente,
  estadoVenta,
  pagoPuntual,
  nuevoLimite,
  creditoDisponible,
  semaforoClienta,
} from "../lib/calculos.ts";

const cuotas = [
  { numero: 1, fecha_vence: "2026-11-15", monto: 250 },
  { numero: 2, fecha_vence: "2026-11-30", monto: 250 },
  { numero: 3, fecha_vence: "2026-12-15", monto: 250 },
  { numero: 4, fecha_vence: "2026-12-31", monto: 250 },
];
const ab = (monto: number, fecha: string, confirmado = true) => ({ monto, fecha, confirmado });

test("quincenas: 15 y último de mes (igual que SQL)", () => {
  assert.equal(quincenaSiguiente("2026-12-01"), "2026-12-15");
  assert.equal(quincenaSiguiente("2026-12-15"), "2026-12-31");
  assert.equal(quincenaSiguiente("2026-12-31"), "2027-01-15");
  assert.equal(quincenaSiguiente("2027-02-15"), "2027-02-28");
  assert.equal(quincenaSiguiente("2028-02-15"), "2028-02-29");
  assert.equal(quincenaSiguiente("2027-02-28"), "2027-03-15");
});

test("al corriente cuando cubrió lo vencido", () => {
  const e = estadoVenta(1000, cuotas, [ab(250, "2026-11-15"), ab(250, "2026-11-30")], "2026-12-01");
  assert.equal(e.semaforo, "al_corriente");
  assert.equal(e.saldo, 500);
  assert.equal(e.proxima?.numero, 3);
});

test("gracia de 2 días antes de marcar atraso", () => {
  const e = estadoVenta(1000, cuotas, [ab(250, "2026-11-15")], "2026-12-02");
  assert.equal(e.semaforo, "al_corriente");
  const e2 = estadoVenta(1000, cuotas, [ab(250, "2026-11-15")], "2026-12-03");
  assert.equal(e2.semaforo, "atrasada");
  assert.equal(e2.cuotasVencidas, 1);
  assert.equal(e2.montoVencido, 250);
});

test("morosa después de más de una quincena de atraso", () => {
  const e = estadoVenta(1000, cuotas, [], "2026-12-10");
  assert.equal(e.semaforo, "morosa");
  assert.equal(e.cuotasVencidas, 2);
});

test("abono parcial se aplica a la cuota más antigua y no cuenta sin confirmar", () => {
  const e = estadoVenta(1000, cuotas, [ab(400, "2026-11-15"), ab(500, "2026-11-20", false)], "2026-11-20");
  assert.equal(e.pagado, 400);
  assert.equal(e.cuotas[0].estado, "pagada");
  assert.equal(e.cuotas[1].estado, "parcial");
  assert.equal(e.cuotas[1].faltante, 100);
});

test("límite sube solo si pagó puntual", () => {
  const todo = [ab(250, "2026-11-15"), ab(250, "2026-12-01"), ab(250, "2026-12-15"), ab(250, "2026-12-31")];
  assert.equal(pagoPuntual(cuotas, todo), true);
  const tarde = [ab(500, "2026-12-05"), ab(500, "2026-12-31")];
  assert.equal(pagoPuntual(cuotas, tarde), false);
  assert.equal(nuevoLimite(1000, true), 1500);
  assert.equal(nuevoLimite(4800, true), 5000);
  assert.equal(nuevoLimite(1000, false), 1000);
});

test("crédito disponible y semáforo de clienta", () => {
  assert.equal(creditoDisponible(1500, 750, 500), 250);
  assert.equal(creditoDisponible(1000, 1200, 0), 0);
  assert.equal(semaforoClienta([{ semaforo: "al_corriente" }, { semaforo: "atrasada" }]), "atrasada");
  assert.equal(semaforoClienta([]), "al_corriente");
});

test("cuotas con centavos suman exacto", () => {
  const c3 = [
    { numero: 1, fecha_vence: "2026-12-15", monto: 33.33 },
    { numero: 2, fecha_vence: "2026-12-31", monto: 33.33 },
    { numero: 3, fecha_vence: "2027-01-15", monto: 33.34 },
  ];
  const e = estadoVenta(100, c3, [ab(100, "2026-12-15")], "2027-02-01");
  assert.equal(e.saldo, 0);
  assert.equal(e.semaforo, "al_corriente");
});

import { quincenaActual, porCobrarAl } from "../lib/calculos.ts";
test("corte de quincena y monto por cobrar", () => {
  assert.equal(quincenaActual("2026-12-15"), "2026-12-15");
  assert.equal(quincenaActual("2026-12-16"), "2026-12-31");
  assert.equal(quincenaActual("2026-12-01"), "2026-12-15");
  const e = estadoVenta(1000, cuotas, [ab(250, "2026-11-15")], "2026-12-10");
  assert.equal(porCobrarAl(e, "2026-12-15"), 500);
});
