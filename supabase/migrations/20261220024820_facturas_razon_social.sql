-- Facturas reales de ARCA (Fase T2): a quién se le facturó, como dato secundario. El cliente es el proyecto o la
-- marca (Fantasy AR, Tiendamia); la razón social y el CUIT son los de la factura, que pueden variar dentro de un
-- mismo cliente (Fantasy AR se le facturó a varias personas). Null: consumidor final o sin el dato.

alter table public.facturas
  add column razon_social text check (razon_social is null or length(btrim(razon_social)) > 0),
  add column cuit text check (cuit is null or cuit ~ '^\d{11}$');
