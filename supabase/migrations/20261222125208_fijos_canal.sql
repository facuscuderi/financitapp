-- MODO en los fijos: el canal por el que se paga todos los meses, igual que en movimientos y planes de cuotas.
-- El medio sigue siendo la fuente real de la plata (una tarjeta o el saldo del banco).

alter table public.fijos
  add column canal text check (canal in ('modo'));
