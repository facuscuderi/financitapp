-- Seguridad entre cuentas (docs/plan-multiusuario.md, etapa 2). RLS ya impide leer y escribir filas ajenas, pero las
-- referencias se controlan sin RLS: se podía apuntar a la tarjeta o la persona de otra cuenta si se sabía su id.
-- No cambia ninguna fila.

set local lock_timeout = '10s';

-- 1. Toda referencia entre tablas con dueño es a una fila del mismo dueño. Conservan su nombre (PostgREST lo usa para
--    elegir por dónde unir) y lo que hacen al borrar.
do $$
declare
  t text;
  r record;
begin
  foreach t in array array[
    'personas', 'cuentas', 'medios_de_pago', 'fijos', 'clientes', 'plataformas', 'operaciones'
  ] loop
    execute format('alter table public.%1$I add constraint %1$s_del_dueno unique (owner_id, id)', t);
  end loop;

  for r in
    select * from (values
      ('medios_de_pago', 'cuenta_id', 'cuentas', 'on delete set null (cuenta_id)'),
      ('saldos', 'cuenta_id', 'cuentas', 'on delete cascade'),
      ('cierres_de_tarjeta', 'medio_id', 'medios_de_pago', 'on delete cascade'),
      ('fijos', 'medio_id', 'medios_de_pago', ''),
      ('fijos', 'pagado_por', 'personas', ''),
      ('fijo_montos', 'fijo_id', 'fijos', 'on delete cascade'),
      ('contratos', 'fijo_id', 'fijos', 'on delete cascade'),
      ('mp_reglas', 'fijo_id', 'fijos', 'on delete cascade'),
      ('pagos_mp', 'fijo_id', 'fijos', 'on delete set null (fijo_id)'),
      ('planes_de_cuotas', 'medio_id', 'medios_de_pago', ''),
      ('planes_de_cuotas', 'pagado_por', 'personas', ''),
      ('pagos_entre_personas', 'persona_id', 'personas', ''),
      ('pagos_entre_personas', 'medio_id', 'medios_de_pago', ''),
      ('facturas', 'cliente_id', 'clientes', ''),
      ('facturas', 'medio_id', 'medios_de_pago', ''),
      ('operaciones', 'plataforma_id', 'plataformas', ''),
      ('operaciones', 'plataforma_destino_id', 'plataformas', ''),
      ('operaciones', 'medio_id', 'medios_de_pago', ''),
      ('operaciones', 'parte_de', 'operaciones', 'on delete cascade'),
      ('plazos_fijos', 'plataforma_id', 'plataformas', ''),
      ('movimientos', 'medio_id', 'medios_de_pago', ''),
      ('movimientos', 'pagado_por', 'personas', ''),
      ('movimientos', 'operacion_id', 'operaciones', 'on delete cascade')
    ) v (tabla, columna, destino, al_borrar)
  loop
    execute format(
      'alter table public.%1$I drop constraint %1$s_%2$s_fkey, '
      'add constraint %1$s_%2$s_fkey foreign key (owner_id, %2$I) references public.%3$I (owner_id, id) %4$s',
      r.tabla, r.columna, r.destino, r.al_borrar);
  end loop;
end;
$$;

-- 2. Con quién se divide es una lista de personas y no puede tener una referencia: lo controla un trigger.
create function public.reparto_con_propias()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.reparto_con) as con (id)
    where not exists (
      select 1 from public.personas p where p.id = con.id and p.owner_id = new.owner_id
    )
  ) then
    raise exception 'El reparto tiene a alguien que no está en tus personas' using errcode = '23503';
  end if;
  return new;
end;
$$;
revoke execute on function public.reparto_con_propias() from public, anon, authenticated;

create trigger movimientos_reparto_con before insert or update of reparto_con, owner_id on public.movimientos
  for each row execute function public.reparto_con_propias();
create trigger fijos_reparto_con before insert or update of reparto_con, owner_id on public.fijos
  for each row execute function public.reparto_con_propias();
create trigger planes_de_cuotas_reparto_con before insert or update of reparto_con, owner_id on public.planes_de_cuotas
  for each row execute function public.reparto_con_propias();

-- 3. La papelera es de cada uno: con la clave sin dueño, borrar una fila con el id de otra ajena le pisaba la suya.
alter table public.papelera drop constraint papelera_pkey, add primary key (owner_id, tabla, fila_id);

create or replace function public.a_la_papelera()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- solo lo que borra su dueño con su sesión
  if old.owner_id is distinct from (select auth.uid()) then
    return old;
  end if;
  delete from public.papelera where borrada_at <= now() - interval '7 days';
  insert into public.papelera (tabla, fila_id, owner_id, fila)
  values (tg_table_name, old.id, old.owner_id, to_jsonb(old))
  on conflict (owner_id, tabla, fila_id) do update set fila = excluded.fila, borrada_at = excluded.borrada_at;
  return old;
end;
$$;

-- 4. Permisos que nadie usa y que Supabase da solo a cada tabla nueva: `truncate` saltea RLS. Se sacan de las que
--    están y de las que vengan.
revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;
alter default privileges in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated;

-- 5. El catálogo de activos es de todos: desde la app entra solo lo que arma la app (`activoNuevoDe`), sin nombre, logo ni
--    fuente de precio a elección. Una cripto nueva en `CRIPTO_DEL_MERCADO` se suma también acá.
drop policy "activos: alta" on public.activos;
create policy "activos: alta" on public.activos for insert to authenticated with check (
  logo_url is null
  and (
    (
      clase in ('cedear', 'accion') and moneda = 'ARS' and ticker ~ '^[A-Z0-9.]{1,12}$' and nombre = ticker
      and ids_proveedor = jsonb_build_object('data912', ticker, 'parqet', ticker)
    )
    or (
      moneda = 'USD'
      and (ticker, nombre, clase, ids_proveedor) in (
        ('BTC', 'Bitcoin', 'cripto', '{"coingecko": "bitcoin"}'::jsonb),
        ('ETH', 'Ethereum', 'cripto', '{"coingecko": "ethereum"}'),
        ('SOL', 'Solana', 'cripto', '{"coingecko": "solana"}'),
        ('BNB', 'BNB', 'cripto', '{"coingecko": "binancecoin"}'),
        ('XRP', 'XRP', 'cripto', '{"coingecko": "ripple"}'),
        ('ADA', 'Cardano', 'cripto', '{"coingecko": "cardano"}'),
        ('DOGE', 'Dogecoin', 'cripto', '{"coingecko": "dogecoin"}'),
        ('NEXO', 'Nexo', 'cripto', '{"coingecko": "nexo"}'),
        ('USDC', 'USD Coin', 'stable', '{"coingecko": "usd-coin"}')
      )
    )
  )
);
