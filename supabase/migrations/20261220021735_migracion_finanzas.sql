-- Lo que pidió la migración de finanzas desde el Google Sheet (Fase T2):
--   * Origen `sheet` también en personas, fijos, clientes, facturas y pagos entre personas (movimientos y
--     planes de cuotas ya lo tenían). Con `origen_ref` determinístico la carga se puede re-correr sin
--     duplicar y borrar entera (`npm run migracion -- borrar`) sin tocar lo cargado a mano.
--   * `facturas.impuestos`: lo que se le descuenta a una factura antes de cobrarla (Ingresos Brutos). El
--     ingreso del mes es monto − impuestos, como lo contaba la hoja.

alter table public.personas
  add column origen text not null default 'manual' check (origen in ('manual', 'sheet')),
  add column origen_ref text,
  add constraint personas_origen_unico unique (owner_id, origen, origen_ref);

alter table public.fijos
  add column origen text not null default 'manual' check (origen in ('manual', 'sheet')),
  add column origen_ref text,
  add constraint fijos_origen_unico unique (owner_id, origen, origen_ref);

alter table public.clientes
  add column origen text not null default 'manual' check (origen in ('manual', 'sheet')),
  add column origen_ref text,
  add constraint clientes_origen_unico unique (owner_id, origen, origen_ref);

alter table public.facturas
  add column origen text not null default 'manual' check (origen in ('manual', 'sheet')),
  add column origen_ref text,
  add constraint facturas_origen_unico unique (owner_id, origen, origen_ref),
  add column impuestos public.importe not null default 0,
  add constraint facturas_impuestos_validos check (impuestos >= 0 and impuestos <= monto);

alter table public.pagos_entre_personas
  add column origen text not null default 'manual' check (origen in ('manual', 'sheet')),
  add column origen_ref text,
  add constraint pagos_entre_personas_origen_unico unique (owner_id, origen, origen_ref);
