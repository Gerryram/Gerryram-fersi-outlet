-- =====================================================================
-- Abonos Quincenales — esquema Supabase
-- Pegar completo en Supabase > SQL Editor > Run
-- =====================================================================
-- (no requiere extensiones: usa gen_random_uuid(), nativo de Postgres 13+)

-- ---------- Administradoras (correo con el que inicia sesión Fernanda) ----------
create table if not exists fersi_admins (
  email text primary key
);

create or replace function fersi_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from fersi_admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- ---------- Embajadoras (entregan y cobran dentro de la dependencia) ----------
create table if not exists fersi_embajadoras (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono text,
  comision_pct numeric(5,2) not null default 10,
  token text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 24),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Clientas ----------
create table if not exists fersi_clientas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono text not null,            -- formato internacional: 5216641234567
  area text,                          -- departamento / oficina
  embajadora_id uuid references fersi_embajadoras(id) on delete set null,
  limite_credito numeric(10,2) not null default 1000,
  token text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 24),
  notas text,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Productos ----------
create table if not exists fersi_productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  categoria text not null default 'General',
  precio_contado numeric(10,2) not null,
  precio_abonos numeric(10,2) not null,
  num_pagos int not null default 4 check (num_pagos between 1 and 12),
  imagen_url text,
  stock int,                          -- null = bajo pedido
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Ventas ----------
create table if not exists fersi_ventas (
  id uuid primary key default gen_random_uuid(),
  clienta_id uuid not null references fersi_clientas(id) on delete restrict,
  producto_id uuid references fersi_productos(id) on delete set null,
  descripcion text not null,          -- copia del nombre del producto al vender
  precio_total numeric(10,2) not null check (precio_total > 0),
  num_pagos int not null check (num_pagos between 1 and 12),
  fecha_primer_pago date,
  estado text not null default 'apartado'
    check (estado in ('apartado','activa','liquidada','cancelada')),
  entregado boolean not null default false,
  created_at timestamptz not null default now(),
  liquidada_at timestamptz
);
create index if not exists fersi_ventas_clienta_idx on fersi_ventas(clienta_id);

-- ---------- Cuotas (pagos programados por quincena) ----------
create table if not exists fersi_cuotas (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references fersi_ventas(id) on delete cascade,
  numero int not null,
  fecha_vence date not null,
  monto numeric(10,2) not null,
  unique (venta_id, numero)
);
create index if not exists fersi_cuotas_fecha_idx on fersi_cuotas(fecha_vence);

-- ---------- Abonos (dinero recibido) ----------
create table if not exists fersi_abonos (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references fersi_ventas(id) on delete cascade,
  clienta_id uuid not null references fersi_clientas(id) on delete cascade,
  monto numeric(10,2) not null check (monto > 0),
  metodo text not null check (metodo in ('efectivo','transferencia','embajadora')),
  embajadora_id uuid references fersi_embajadoras(id) on delete set null,
  confirmado boolean not null default true,   -- los de embajadora entran sin confirmar
  fecha timestamptz not null default now(),
  nota text
);
create index if not exists fersi_abonos_venta_idx on fersi_abonos(venta_id);

-- ---------- Bitácora de mensajes de WhatsApp ----------
create table if not exists fersi_mensajes (
  id uuid primary key default gen_random_uuid(),
  clienta_id uuid references fersi_clientas(id) on delete cascade,
  tipo text not null,                 -- recordatorio | atraso | confirmacion | bienvenida
  referencia text not null,           -- evita duplicados (p.ej. cuota_id)
  telefono text not null,
  texto text not null,
  estado text not null default 'enviado',
  error text,
  created_at timestamptz not null default now(),
  unique (tipo, referencia)
);

-- =====================================================================
-- Quincenas: días 15 y último de cada mes
-- =====================================================================
create or replace function fersi_quincena_siguiente(d date) returns date
language sql immutable as $$
  select case
    when extract(day from d) < 15 then date_trunc('month', d)::date + 14
    when d < (date_trunc('month', d) + interval '1 month - 1 day')::date
      then (date_trunc('month', d) + interval '1 month - 1 day')::date
    else (date_trunc('month', d) + interval '1 month')::date + 14
  end;
$$;

-- Activa un apartado: fija la primera quincena y genera las cuotas
create or replace function fersi_activar_venta(p_venta uuid, p_primer_pago date default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v fersi_ventas%rowtype;
  f date;
  base numeric(10,2);
  i int;
begin
  if not fersi_is_admin() and auth.role() <> 'service_role' then
    raise exception 'no autorizado';
  end if;
  select * into v from fersi_ventas where id = p_venta for update;
  if not found then raise exception 'venta no existe'; end if;
  if v.estado <> 'apartado' then raise exception 'la venta ya está %', v.estado; end if;

  f := coalesce(p_primer_pago, fersi_quincena_siguiente(current_date));
  base := round(v.precio_total / v.num_pagos, 2);

  delete from fersi_cuotas where venta_id = v.id;
  for i in 1..v.num_pagos loop
    insert into fersi_cuotas (venta_id, numero, fecha_vence, monto)
    values (v.id, i, f,
      case when i = v.num_pagos then v.precio_total - base * (v.num_pagos - 1) else base end);
    f := fersi_quincena_siguiente(f);
  end loop;

  update fersi_ventas set estado = 'activa', fecha_primer_pago = coalesce(p_primer_pago, fersi_quincena_siguiente(current_date))
  where id = v.id;

  update fersi_productos set stock = stock - 1 where id = v.producto_id and stock is not null and stock > 0;
end;
$$;

-- =====================================================================
-- Seguridad (RLS)
--   • Fernanda (admin) puede todo desde el panel.
--   • El público solo ve productos activos.
--   • Los portales de clienta/embajadora usan la service key en el servidor
--     y siempre filtran por token.
-- =====================================================================
alter table fersi_admins       enable row level security;
alter table fersi_embajadoras  enable row level security;
alter table fersi_clientas     enable row level security;
alter table fersi_productos    enable row level security;
alter table fersi_ventas       enable row level security;
alter table fersi_cuotas       enable row level security;
alter table fersi_abonos       enable row level security;
alter table fersi_mensajes     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['fersi_embajadoras','fersi_clientas','fersi_productos','fersi_ventas','fersi_cuotas','fersi_abonos','fersi_mensajes'] loop
    execute format('drop policy if exists admin_all on %I', t);
    execute format('create policy admin_all on %I for all to authenticated using (fersi_is_admin()) with check (fersi_is_admin())', t);
  end loop;
end $$;

drop policy if exists admin_self on fersi_admins;
create policy admin_self on fersi_admins for select to authenticated using (fersi_is_admin());

drop policy if exists catalogo_publico on fersi_productos;
create policy catalogo_publico on fersi_productos for select to anon using (activo);

-- =====================================================================
-- IMPORTANTE: registra el correo de Fernanda como administradora (tabla fersi_admins)
-- =====================================================================
-- insert into fersi_admins (email) values ('fernanda@correo.com') on conflict do nothing;

-- =====================================================================
-- Permisos de la API (algunos proyectos no los otorgan automáticamente)
-- =====================================================================
grant select on fersi_productos to anon;
grant select, insert, update, delete on fersi_admins, fersi_embajadoras, fersi_clientas, fersi_productos, fersi_ventas, fersi_cuotas, fersi_abonos, fersi_mensajes to authenticated, service_role;
grant execute on function fersi_is_admin() to anon, authenticated, service_role;
grant execute on function fersi_activar_venta(uuid, date) to authenticated, service_role;
revoke execute on function fersi_activar_venta(uuid, date) from anon, public;
grant execute on function fersi_quincena_siguiente(date) to authenticated, service_role;

-- =====================================================================
-- Fotos de productos (Storage). Público para lectura; sube el servidor.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fersi-productos', 'fersi-productos', true, 3000000, array['image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = 3000000, allowed_mime_types = array['image/jpeg'];

-- =====================================================================
-- Avisos de productos nuevos por WhatsApp (solo con permiso de la clienta)
-- =====================================================================
alter table fersi_clientas
  add column if not exists avisos_whatsapp boolean not null default false,
  add column if not exists avisos_aceptado_at timestamptz,
  add column if not exists avisos_baja_at timestamptz;
alter table fersi_productos
  add column if not exists anunciado_at timestamptz;
