-- Freelance: nota opcional de una factura (el panel de cargar factura la pide).
alter table public.facturas
  add column nota text check (nota is null or length(btrim(nota)) > 0);
