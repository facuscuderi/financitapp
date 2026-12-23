-- Papelera: lo que la persona borra desde la app queda 7 días por si se arrepiente, y después se va solo.
-- La llena un trigger en cada tabla, así vale para cualquier pantalla. Lo que borran los importadores y el Worker (sin
-- sesión) no se guarda. No hay cron: cada borrado limpia de paso lo vencido de todos, y lo vencido no se ve aunque siga.
create table public.papelera (
  tabla text not null,
  fila_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- La fila entera, como estaba.
  fila jsonb not null,
  borrada_at timestamptz not null default now(),
  primary key (tabla, fila_id)
);
create index papelera_ultimas on public.papelera (owner_id, borrada_at desc);
create index papelera_vencidas on public.papelera (borrada_at);

alter table public.papelera enable row level security;
create policy "papelera: solo el dueño" on public.papelera for select to authenticated
  using (owner_id = (select auth.uid()) and borrada_at > now() - interval '7 days');
grant select on public.papelera to authenticated;
grant select, delete on public.papelera to service_role;

create function public.a_la_papelera()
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
  on conflict (tabla, fila_id) do update set fila = excluded.fila, borrada_at = excluded.borrada_at;
  return old;
end;
$$;

-- Si la fila vuelve (con «Deshacer» o desde la papelera), deja de estar borrada.
create function public.fuera_de_la_papelera()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.papelera
  where tabla = tg_table_name and fila_id = new.id and owner_id = new.owner_id;
  return new;
end;
$$;

revoke execute on function public.a_la_papelera(), public.fuera_de_la_papelera() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'movimientos', 'planes_de_cuotas', 'fijos', 'fijo_montos', 'contratos', 'mp_reglas',
    'pagos_entre_personas', 'facturas', 'operaciones', 'plazos_fijos'
  ] loop
    execute format(
      'create trigger %1$s_a_la_papelera after delete on public.%1$I for each row execute function public.a_la_papelera()', t);
    execute format(
      'create trigger %1$s_fuera_de_la_papelera after insert on public.%1$I for each row execute function public.fuera_de_la_papelera()', t);
  end loop;
end;
$$;

-- Devuelve una fila a su tabla con lo que se borró junto con ella (hasta un minuto de diferencia: la app borra una por
-- una): los montos, el contrato y las reglas de un fijo; las partes y el ingreso de una operación.
create function public.restaurar(p_tabla text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  raiz public.papelera;
  x public.papelera;
begin
  select * into raiz from public.papelera p
  where p.tabla = p_tabla and p.fila_id = p_id and p.owner_id = yo
    and p.borrada_at > now() - interval '7 days';
  if not found then
    raise exception 'Ya no está en la papelera';
  end if;

  for x in
    with partes as (
      select p.fila_id from public.papelera p
      where raiz.tabla = 'operaciones' and p.tabla = 'operaciones' and p.owner_id = yo
        and p.fila ->> 'parte_de' = p_id::text
    )
    select p.* from public.papelera p
    where p.owner_id = yo
      and p.borrada_at between raiz.borrada_at - interval '1 minute' and raiz.borrada_at + interval '1 minute'
      and (
        (p.tabla = raiz.tabla and p.fila_id = raiz.fila_id)
        or (raiz.tabla = 'fijos' and p.tabla in ('fijo_montos', 'contratos', 'mp_reglas')
            and p.fila ->> 'fijo_id' = p_id::text)
        or (raiz.tabla = 'operaciones' and p.tabla = 'operaciones' and p.fila ->> 'parte_de' = p_id::text)
        or (raiz.tabla = 'operaciones' and p.tabla = 'movimientos'
            and (p.fila ->> 'operacion_id' = p_id::text
                 or p.fila ->> 'operacion_id' in (select fila_id::text from partes)))
      )
    -- primero la principal, después sus partes y al final el ingreso
    order by (p.tabla = raiz.tabla and p.fila_id = raiz.fila_id) desc, (p.tabla = raiz.tabla) desc
  loop
    -- el nombre de la tabla lo escribió el trigger
    execute format(
      'insert into public.%1$I select (jsonb_populate_record(null::public.%1$I, $1)).*', x.tabla)
    using x.fila;
  end loop;
end;
$$;

revoke execute on function public.restaurar(text, uuid) from public, anon;
grant execute on function public.restaurar(text, uuid) to authenticated;
