# Fersi Outlet — venta por catálogo con pagos quincenales

App para vender en abonos quincenales (días 15 y último de mes) a una red de clientas de oficina.
Stack: **Next.js 15 + Supabase + Vercel + Wassenger (WhatsApp)**.

## Qué incluye

| Quién | Ruta | Qué hace |
|---|---|---|
| Público | `/` | Catálogo con precio en quincenas ("4 × $250") y botón "Lo quiero" a WhatsApp |
| Clienta | `/c/<token>` | **Mi cuenta**: cuánto debe, próximo abono, crédito disponible, historial y **apartar** del catálogo |
| Embajadora | `/e/<token>` | Cobros de la quincena, registrar cobro en efectivo, entregas pendientes y su comisión |
| Fernanda | `/admin` | Resumen, apartados por aprobar, cobranza por quincena, clientas, abonos, productos y embajadoras |
| Cron | `/api/cron/recordatorios` | WhatsApp un día antes de cada quincena y aviso amable 3–6 días después de un atraso |

**Reglas de negocio** (en `lib/calculos.ts`, con pruebas):
- Las cuotas caen el **15 y el último día de cada mes**. El monto se reparte y la última cuota ajusta los centavos.
- Los abonos se aplican primero a la cuota más antigua.
- Semáforo: **al corriente**, **atrasada** (cuota vencida, con 2 días de gracia) y **morosa** (más de 15 días de atraso).
- **Límite de crédito progresivo**: arranca en $1,000. Sube +$500 cada vez que liquida todo a tiempo, hasta $5,000.
- Una morosa no puede apartar. Nadie puede apartar más que su crédito disponible.
- Los cobros de embajadora entran **por confirmar**. Al confirmarlos, la clienta recibe su comprobante por WhatsApp.
- No se cobran intereses: el precio a abonos se fija por producto, junto al precio de contado.

## Puesta en marcha (≈15 min)

1. **Supabase** → nuevo proyecto → SQL Editor:
   - Pega y corre `supabase/schema.sql`.
   - (Opcional) Corre `supabase/seed.sql` para tener datos de demo.
   - Corre `insert into admins (email) values ('correo-de-fernanda@...');`
   - En Authentication > Users > **Add user**, crea a Fernanda con ese correo y una contraseña.
2. **Variables**: copia `.env.example` a `.env.local` y llena las llaves (Supabase > Project Settings > API).
3. **Local**: `npm install && npm run dev` → http://localhost:3000/admin
4. **Vercel**: importa el repo, copia las mismas variables y despliega. El cron diario ya viene en `vercel.json` (16:00 UTC ≈ 8 am en Tijuana). Vercel manda `CRON_SECRET` solo.
5. **Datos de pago**: `PAGO_BANCO`, `PAGO_CLABE` y `PAGO_TITULAR` (ya vienen en `.env.example` con la cuenta Nu de Fer; completa el nombre del titular).
6. **Wassenger**: pon `WASSENGER_API_TOKEN` (y `WASSENGER_DEVICE_ID` si tienes varios números).

## Operación diaria

1. Da de alta a la clienta → **Enviar enlace**. Le llega su link personal por WhatsApp.
2. La clienta aparta desde su link, o Fernanda registra la venta en el panel. Al aprobarla se generan las cuotas.
3. La embajadora entrega, cobra y registra. Fernanda confirma cuando recibe el efectivo.
4. El cron manda los recordatorios solo. No se duplican, porque la tabla `mensajes` sirve de bitácora.

## Comandos

```bash
npm run dev     # desarrollo
npm test        # pruebas de quincenas, saldos, semáforo y límite
npm run build   # build de producción
```

## Estructura

```
app/
  page.tsx                    catálogo público
  c/[token]/                  portal de la clienta (+ acción apartar)
  e/[token]/                  portal de la embajadora (+ cobrar / entregar)
  admin/login                 inicio de sesión
  admin/(panel)/              panel: inicio, clientas, abonos, productos, embajadoras
  api/cron/recordatorios      recordatorios por WhatsApp
lib/
  calculos.ts                 lógica pura (quincenas, saldos, semáforo, límite)
  datos.ts                    consultas y cálculo por clienta
  operaciones.ts              registrar abono → liquidar → subir límite → avisar
  whatsapp.ts                 Wassenger + plantillas de mensajes
supabase/schema.sql           tablas, RLS, quincena_siguiente(), activar_venta()
supabase/seed.sql             datos de demo
```

## Seguridad
- El panel exige iniciar sesión **y** que el correo esté en la tabla `admins`. Las políticas RLS lo aplican también en la base.
- Los portales de clienta y embajadora usan un token aleatorio de 96 bits y solo se consultan en el servidor.
- La `SUPABASE_SERVICE_ROLE_KEY` nunca llega al navegador.

## Ideas para la v2
- Subir comprobante de transferencia desde "Mi cuenta"
- Envío masivo de catálogo nuevo cada quincena
- Reporte mensual de utilidad (precio a abonos − costo)
- Modo SaaS: varias vendedoras, cada una con su tienda
