-- Lo tuyo de un pago entre dos del grupo: en qué cuenta entró o de cuál salió, y tu nota. La otra persona no lo ve, igual que con
-- el medio y la nota de un gasto. Hasta acá la nota iba en el pago y la leían los dos: se saca de ahí antes de que haya alguna.

set local lock_timeout = '10s';

do $$
begin
  if exists (select 1 from public.pagos_de_grupo where nota is not null) then
    raise exception 'Ya hay notas en los pagos: hay que decidir de quién es cada una';
  end if;
end;
$$;

create table public.mis_pagos_de_grupo (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pago_id uuid not null references public.pagos_de_grupo (id) on delete cascade,
  medio_id uuid,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, pago_id),
  foreign key (owner_id, medio_id) references public.medios_de_pago (owner_id, id) on delete set null (medio_id)
);
create index mis_pagos_de_grupo_pago_idx on public.mis_pagos_de_grupo (pago_id);
create index mis_pagos_de_grupo_medio_idx on public.mis_pagos_de_grupo (owner_id, medio_id);
create trigger mis_pagos_de_grupo_updated_at before update on public.mis_pagos_de_grupo
  for each row execute function public.set_updated_at();

-- Cada uno lee lo suyo. Lo escribe solo `guardar_pago`, que controla que el pago sea de tu grupo.
alter table public.mis_pagos_de_grupo enable row level security;
revoke all on public.mis_pagos_de_grupo from anon, authenticated, service_role;
grant select on public.mis_pagos_de_grupo to authenticated, service_role;
create policy "mis_pagos_de_grupo: las propias" on public.mis_pagos_de_grupo
  for select to authenticated using (owner_id = (select auth.uid()));

-- La actividad la leen los dos: sin la nota.
create or replace function public.lo_del_pago(p_pago uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'de', p.de, 'a', p.a, 'monto', trim_scale(p.monto)::text, 'moneda', p.moneda, 'fecha', p.fecha
  )
  from public.pagos_de_grupo p where p.id = p_pago
$$;

-- La misma de antes, con `p_medio` y la nota guardada en lo tuyo. Lleva un parámetro más: se borra y se crea.
drop function public.guardar_pago(uuid, uuid, integer, uuid, uuid, numeric, text, date, text);
create function public.guardar_pago(
  p_id uuid,
  p_grupo uuid,
  p_version integer,
  p_de uuid,
  p_a uuid,
  p_monto numeric,
  p_moneda text,
  p_fecha date,
  p_nota text default null,
  p_medio uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  mi uuid := public.entrar_al_grupo(p_grupo);
  su_nota text := nullif(btrim(p_nota), '');
  -- si la plata no pasó por vos, no hay cuenta que decir
  su_medio uuid := case when mi in (p_de, p_a) then p_medio end;
  g public.pagos_de_grupo;
  nuevo boolean;
  antes jsonb;
  despues jsonb;
begin
  select * into g from public.pagos_de_grupo x where x.id = p_id;
  nuevo := not found;
  if nuevo then
    if p_id is null or p_version is not null then
      raise exception 'no_encontrado' using errcode = 'PT404';
    end if;
  elsif g.grupo_id <> p_grupo then
    raise exception 'no_encontrado' using errcode = 'PT404';
  elsif g.borrado_at is not null then
    raise exception 'borrado' using errcode = 'PT409';
  elsif p_version is distinct from g.version then
    raise exception 'version' using errcode = 'PT409', detail = g.version::text;
  end if;
  if not coalesce(public.importe_valido(p_monto, p_moneda), false) then
    raise exception 'importe' using errcode = 'PT422';
  end if;
  if p_de is not distinct from p_a
    or 2 <> (select count(*) from public.miembros m where m.grupo_id = p_grupo and m.id in (p_de, p_a)) then
    raise exception 'partes' using errcode = 'PT422';
  end if;
  if p_fecha is null or to_char(p_fecha, 'YYYY-MM') < (select r.desde from public.grupos r where r.id = p_grupo) then
    raise exception 'antes_del_arranque' using errcode = 'PT422';
  end if;

  if nuevo then
    insert into public.pagos_de_grupo (id, grupo_id, de, a, monto, moneda, fecha)
    values (p_id, p_grupo, p_de, p_a, p_monto, p_moneda, p_fecha);
  else
    antes := public.lo_del_pago(p_id);
    update public.pagos_de_grupo x set
      de = p_de, a = p_a, monto = p_monto, moneda = p_moneda, fecha = p_fecha
    where x.id = p_id;
  end if;
  -- lo tuyo va entero cada vez y no le cambia nada al otro: ni la versión ni la actividad
  if su_nota is null and su_medio is null then
    delete from public.mis_pagos_de_grupo x where x.owner_id = yo and x.pago_id = p_id;
  else
    insert into public.mis_pagos_de_grupo (owner_id, pago_id, medio_id, nota) values (yo, p_id, su_medio, su_nota)
    on conflict (owner_id, pago_id) do update set medio_id = excluded.medio_id, nota = excluded.nota;
  end if;
  despues := public.lo_del_pago(p_id);
  if antes is distinct from despues then
    if not nuevo then
      update public.pagos_de_grupo x set version = x.version + 1 where x.id = p_id;
    end if;
    insert into public.actividad_de_grupo (grupo_id, miembro_id, que, pago_id, antes, despues)
    values (p_grupo, mi, case when nuevo then 'cargo' else 'cambio' end, p_id, antes, despues);
  end if;
  return (select x.version from public.pagos_de_grupo x where x.id = p_id);
end;
$$;
revoke execute on function public.guardar_pago(uuid, uuid, integer, uuid, uuid, numeric, text, date, text, uuid) from public, anon;
grant execute on function public.guardar_pago(uuid, uuid, integer, uuid, uuid, numeric, text, date, text, uuid) to authenticated;

alter table public.pagos_de_grupo drop column nota;
