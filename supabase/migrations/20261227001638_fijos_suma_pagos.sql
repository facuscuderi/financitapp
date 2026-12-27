-- Fijos que se pagan en varias veces: Peaje, con un cobro por autopista en la tarjeta. Con `suma_pagos`, cada pago que llega
-- se suma al monto del mes en lugar de reemplazarlo. Va en el fijo y no en la regla: varias reglas llenan el mismo fijo.
-- Solo lo que pagás vos: los pagos de otra persona no llegan.

alter table public.fijos
  add column suma_pagos boolean not null default false,
  add constraint fijos_suma_lo_que_pagas check (not suma_pagos or (tipo = 'gasto' and pagado_por is null));

-- Lo que ya está en la papelera se guardó sin la columna, y `restaurar` lo devolvería con null.
update public.papelera
set fila = fila || '{"suma_pagos": false}'::jsonb
where tabla = 'fijos' and not fila ? 'suma_pagos';
