-- Suma un pago que llegó solo al monto del mes de un fijo con `suma_pagos` (Peaje) y lo anota en `pagos_mp`, todo junto o nada:
-- sumar dos veces no da lo mismo que una. Devuelve false si ese pago ya estaba anotado (el mail y Mercado Pago pueden correr a la vez).
-- Si el mes todavía no tiene monto propio (lo hereda de uno anterior), arranca con este pago. Solo la llama el Worker.
create function public.sumar_pago(
  p_owner uuid, p_id text, p_fecha date, p_monto numeric, p_moneda text, p_clave text, p_fijo uuid, p_mes text
)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  insert into public.pagos_mp (owner_id, id, fecha, monto, moneda, clave, resultado, fijo_id, mes)
  values (p_owner, p_id, p_fecha, p_monto, p_moneda, p_clave, 'fijo', p_fijo, p_mes)
  on conflict (owner_id, id) do nothing;
  if not found then
    return false;
  end if;

  -- el «solo ese mes», si hay, es el que rige
  update public.fijo_montos set monto = monto + p_monto
  where owner_id = p_owner and fijo_id = p_fijo and mes = p_mes and solo_ese_mes;
  if not found then
    insert into public.fijo_montos (owner_id, fijo_id, mes, monto, solo_ese_mes)
    values (p_owner, p_fijo, p_mes, p_monto, false)
    on conflict (fijo_id, mes, solo_ese_mes) do update set monto = public.fijo_montos.monto + excluded.monto;
  end if;
  return true;
end;
$$;

revoke execute on function public.sumar_pago(uuid, text, date, numeric, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.sumar_pago(uuid, text, date, numeric, text, text, uuid, text) to service_role;
