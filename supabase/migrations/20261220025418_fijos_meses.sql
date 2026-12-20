-- Fijos que no caen todos los meses: el SAC (aguinaldo) suma solo en julio y diciembre. `meses` son los meses del
-- año (1 a 12) en que el fijo suma; null = todos. El monto sigue saliendo de `fijo_montos` (el último aumento).

alter table public.fijos
  add column meses smallint[] check (
    meses is null or (cardinality(meses) between 1 and 12 and meses <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[])
  );
