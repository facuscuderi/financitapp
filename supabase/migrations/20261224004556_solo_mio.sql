-- De un gasto que se divide, lo que es solo tuyo: 62.000 en la fábrica de pastas con 2.000 tuyos, se dividen 60.000.
-- Va en la moneda del movimiento. Null: se divide todo.
alter table public.movimientos
  add column solo_mio public.importe,
  add constraint movimientos_solo_mio_valido check (
    solo_mio is null
    or (solo_mio > 0 and solo_mio < monto and tipo = 'gasto' and reparto in ('mitad', 'varios'))
  );
