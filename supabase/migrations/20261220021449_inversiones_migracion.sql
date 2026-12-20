-- Lo que pidió la migración de inversiones (Fase T2):
--   * Cambio de ratio de un CEDEAR (Balanz lo informa como "Dividendo en acciones"): `cantidad` son las
--     unidades que llegan sin costo y el motor reparte la suba entre los lotes que tenías.
--   * Caución: una colocación en pesos de unos días. Se guarda como compra y venta de un activo de
--     clase `caucion`; lo que vuelve de más es el interés.
--   * Origen `sheet`: lo que solo está en el Google Sheet (la compra de BTC del 03/11/2026 en Binance).
--   * Pase entre plataformas con comisión de red en especie: `cantidad_destino` es lo que llegó.

alter table public.operaciones drop constraint operaciones_tipo_check;
alter table public.operaciones add constraint operaciones_tipo_check check (
  tipo in (
    'compra', 'venta', 'dividendo', 'interes', 'cupon', 'comision',
    'deposito', 'retiro', 'transferencia', 'cambio_ratio'
  )
);

alter table public.operaciones add constraint operaciones_cambio_ratio check (
  tipo <> 'cambio_ratio' or (activo_id is not null and cantidad is not null)
);

alter table public.operaciones drop constraint operaciones_origen_check;
alter table public.operaciones add constraint operaciones_origen_check check (
  origen in ('manual', 'balanz', 'nexo', 'binance', 'sheet')
);

alter table public.operaciones
  add column cantidad_destino public.cantidad check (cantidad_destino > 0);

alter table public.operaciones add constraint operaciones_cantidad_destino check (
  cantidad_destino is null or (tipo = 'transferencia' and cantidad is not null and cantidad_destino <= cantidad)
);

alter table public.activos drop constraint activos_clase_check;
alter table public.activos add constraint activos_clase_check check (
  clase in ('cedear', 'accion', 'fci', 'bono', 'on', 'cripto', 'stable', 'caucion')
);
