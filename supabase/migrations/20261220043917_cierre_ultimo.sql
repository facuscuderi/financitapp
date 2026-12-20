-- Tarjetas que cierran el último <día de la semana> del mes (Santander: el último jueves). `cierre_ultimo` es el día
-- de la semana (0 = domingo … 6 = sábado) y, si está, manda sobre `dia_cierre`, que queda como día aproximado.
-- Un mes con otra fecha se corrige en `cierres_de_tarjeta`, como siempre.

alter table public.medios_de_pago
  add column cierre_ultimo smallint check (cierre_ultimo between 0 and 6),
  add constraint medios_de_pago_cierre_ultimo_credito check (tipo = 'credito' or cierre_ultimo is null);
