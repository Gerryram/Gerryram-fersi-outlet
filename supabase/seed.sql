-- =====================================================================
-- Teléfonos ficticios (5210000000xxx) para que los recordatorios nunca le lleguen a nadie real.
-- Datos de demostración (opcional). Correr DESPUÉS de schema.sql.
-- Genera fersi_clientas al corriente, atrasadas y morosas para probar el panel.
-- =====================================================================
insert into fersi_embajadoras (nombre, telefono, comision_pct) values
  ('Lupita Hernández', '5210000000101', 12),
  ('Rosy Medina',      '5210000000102', 10);

insert into fersi_clientas (nombre, telefono, area, embajadora_id, limite_credito)
select c.nombre, c.tel, c.area, e.id, c.limite
from (values
  ('Claudia Ruiz',     '5210000000001', 'Recursos Humanos', 'Lupita Hernández', 1500),
  ('Marisol Ortega',   '5210000000002', 'Contabilidad',     'Lupita Hernández', 1000),
  ('Verónica Salas',   '5210000000003', 'Archivo',          'Lupita Hernández', 2000),
  ('Ana Karen López',  '5210000000004', 'Dirección',        'Rosy Medina',      1000),
  ('Patricia Gómez',   '5210000000005', 'Escolar',          'Rosy Medina',      1500),
  ('Daniela Fuentes',  '5210000000006', 'Jurídico',         'Rosy Medina',      1000)
) as c(nombre, tel, area, emb, limite)
join fersi_embajadoras e on e.nombre = c.emb;

insert into fersi_productos (nombre, descripcion, categoria, precio_contado, precio_abonos, num_pagos, stock) values
  ('Set de maquillaje profesional', 'Paleta de 35 sombras, brochas y estuche', 'Cosméticos', 850, 1000, 4, 5),
  ('Perfume Carolina 100 ml',       'Eau de parfum, original con caja',        'Perfumes',   1600, 1800, 6, 3),
  ('Crema facial antiedad',         'Ácido hialurónico + colágeno, 50 g',      'Cosméticos', 420,  500,  2, 10),
  ('Bolsa de mano piel sintética',  'Varios colores, con cartera a juego',     'Accesorios', 750,  880,  4, null),
  ('Juego de sartenes 5 piezas',    'Antiadherente, aptas para inducción',     'Hogar',      1300, 1500, 6, null),
  ('Juego de sábanas Queen',        '1800 hilos, 4 piezas',                    'Hogar',      560,  650,  2, 8),
  ('Audífonos inalámbricos',        'Bluetooth 5.3, estuche de carga',         'Electrónica',700,  800,  4, 4),
  ('Freidora de aire 5 L',          'Pantalla digital, 8 programas',           'Electrónica',1700, 2000, 8, 2);

-- Ventas con fechas pasadas para que el semáforo tenga variedad
do $$
declare
  v uuid;
  r record;
  base numeric;
  f date;
  i int;
begin
  for r in
    select c.id as clienta, p.id as producto, p.nombre, p.precio_abonos, p.num_pagos, x.inicio, x.pagados
    from (values
      ('Claudia Ruiz',    'Set de maquillaje profesional', current_date - 40, 3),  -- al corriente
      ('Marisol Ortega',  'Perfume Carolina 100 ml',       current_date - 50, 1),  -- atrasada/morosa
      ('Verónica Salas',  'Juego de sartenes 5 piezas',    current_date - 20, 1),  -- atrasada (según la fecha)
      ('Ana Karen López', 'Audífonos inalámbricos',        current_date - 70, 1),  -- morosa
      ('Patricia Gómez',  'Juego de sábanas Queen',        current_date - 35, 2)   -- liquidada
    ) as x(clienta, producto, inicio, pagados)
    join fersi_clientas c on c.nombre = x.clienta
    join fersi_productos p on p.nombre = x.producto
  loop
    insert into fersi_ventas (clienta_id, producto_id, descripcion, precio_total, num_pagos, estado, entregado, fecha_primer_pago, created_at)
    values (r.clienta, r.producto, r.nombre, r.precio_abonos, r.num_pagos, 'activa', true,
            fersi_quincena_siguiente(r.inicio), r.inicio)
    returning id into v;

    base := round(r.precio_abonos / r.num_pagos, 2);
    f := fersi_quincena_siguiente(r.inicio);
    for i in 1..r.num_pagos loop
      insert into fersi_cuotas (venta_id, numero, fecha_vence, monto)
      values (v, i, f, case when i = r.num_pagos then r.precio_abonos - base * (r.num_pagos - 1) else base end);
      if i <= r.pagados then
        insert into fersi_abonos (venta_id, clienta_id, monto, metodo, fecha)
        values (v, r.clienta,
          case when i = r.num_pagos then r.precio_abonos - base * (r.num_pagos - 1) else base end,
          'efectivo', f::timestamptz + interval '10 hours');
      end if;
      f := fersi_quincena_siguiente(f);
    end loop;

    if r.pagados >= r.num_pagos then
      update fersi_ventas set estado = 'liquidada', liquidada_at = now() where id = v;
    end if;
  end loop;

  -- Un apartado pendiente de aprobar
  insert into fersi_ventas (clienta_id, producto_id, descripcion, precio_total, num_pagos, estado)
  select c.id, p.id, p.nombre, p.precio_abonos, p.num_pagos, 'apartado'
  from fersi_clientas c, fersi_productos p
  where c.nombre = 'Daniela Fuentes' and p.nombre = 'Crema facial antiedad';
end $$;
