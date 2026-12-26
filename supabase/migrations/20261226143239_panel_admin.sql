-- Base del panel de administración (docs/plan-admin.md, etapa 3). No toca la RLS de ninguna tabla: las listas de la app
-- confían en ella para traer solo lo propio, y si el admin pudiera leer todo, su Dashboard sumaría lo de todos. El panel
-- lee por funciones que controlan quién llama y, para la plata, que la persona lo haya aceptado.
-- No cambia ninguna fila.

set local lock_timeout = '10s';

-- 1. Quién administra. Va por id y no por mail, y no se lee ni se escribe desde la API: sumar a alguien es una migración.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated, service_role;
insert into public.admins (user_id)
  select id from auth.users where id = '3520fc22-63a2-4fdf-9904-2d5d783479fa';

-- 2. Qué contestó cada persona a «Acepto que Financitapp vea mis datos». Cada respuesta es una fila nueva y vale la última:
--    así queda qué texto aceptó y cuándo, y también si se arrepintió. Aceptar es optativo.

-- La versión vigente del texto. Si cambia quién ve los datos o para qué, sube en una migración: lo aceptado antes deja de
-- valer y la app vuelve a preguntar.
create function public.version_de_aceptacion()
returns integer
language sql
immutable
set search_path = ''
as $$ select 1 $$;
revoke execute on function public.version_de_aceptacion() from public, anon;
grant execute on function public.version_de_aceptacion() to authenticated;

create table public.aceptaciones (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  respondida_at timestamptz not null default now(),
  version integer not null check (version > 0),
  acepta boolean not null,
  primary key (owner_id, respondida_at)
);
alter table public.aceptaciones enable row level security;
create policy "aceptaciones: leer las propias" on public.aceptaciones for select to authenticated
  using (owner_id = (select auth.uid()));
-- La app manda la versión que mostró: si no es la vigente, la persona leyó otro texto y no vale.
create policy "aceptaciones: contestar" on public.aceptaciones for insert to authenticated
  with check (owner_id = (select auth.uid()) and version = (select public.version_de_aceptacion()));
revoke all on public.aceptaciones from anon, authenticated, service_role;
-- Ni el dueño ni la hora se eligen, y una respuesta no se cambia ni se borra.
grant select, insert (version, acepta) on public.aceptaciones to authenticated;

-- 3. Cada vez que un admin abre la plata de alguien.
create table public.admin_accesos (
  id uuid primary key default gen_random_uuid(),
  -- De quién son los datos que se abrieron.
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- Quién los abrió. Null: esa cuenta ya no existe.
  admin_id uuid references auth.users (id) on delete set null,
  abierto_at timestamptz not null default now()
);
create index admin_accesos_ultimos on public.admin_accesos (owner_id, abierto_at desc);
alter table public.admin_accesos enable row level security;
revoke all on public.admin_accesos from anon, authenticated, service_role;

-- 4. Los controles. Son internos: la app no los puede llamar.

-- A quien no es admin, todo el panel le responde 404 (PostgREST toma el código de «PT404»).
create function public.exigir_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.admins a where a.user_id = (select auth.uid())) then
    raise exception 'No encontrado' using errcode = 'PT404';
  end if;
end;
$$;

-- Desde cuándo vale la aceptación de una persona. Null: no contestó, no aceptó o aceptó otra versión.
create function public.aceptada_at(p_de uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case when u.acepta and u.version = public.version_de_aceptacion() then u.respondida_at end
  from public.aceptaciones u where u.owner_id = p_de
  order by u.respondida_at desc limit 1
$$;

-- Para leer la plata de alguien: ser admin, que hoy lo acepte y haberla abierto en la última hora. Lo propio, siempre.
create function public.exigir_acceso(p_de uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
begin
  perform public.exigir_admin();
  if p_de = yo then
    return;
  end if;
  if public.aceptada_at(p_de) is null then
    raise exception 'No aceptó que Financitapp vea sus datos' using errcode = 'PT403';
  end if;
  if not exists (
    select 1 from public.admin_accesos x
    where x.owner_id = p_de and x.admin_id = yo and x.abierto_at > now() - interval '1 hour'
  ) then
    raise exception 'Primero hay que abrir sus datos' using errcode = 'PT403';
  end if;
end;
$$;

revoke execute on function
  public.exigir_admin(), public.aceptada_at(uuid), public.exigir_acceso(uuid)
from public, anon, authenticated;

-- 5. Lo general: conteos, nunca plata ni el contenido de un mail. «30 días» es hoy y los 29 anteriores, en Argentina.

-- Si se muestra «Administración» en el menú. Es la única que contesta a cualquiera.
create function public.soy_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from public.admins a where a.user_id = (select auth.uid())) $$;

create function public.admin_resumen()
returns table (
  usuarios integer,
  activos_mes integer,
  activos_mes_anterior integer,
  activos_7_dias integer,
  activos_hoy integer,
  movimientos_30_dias integer,
  -- El primer día con registro de uso: antes no hay datos, no es que nadie entrara.
  uso_desde date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  mes date := date_trunc('month', hoy)::date;
begin
  perform public.exigir_admin();
  return query
    select
      (select count(*)::int from auth.users),
      (count(distinct u.owner_id) filter (where u.dia >= mes))::int,
      (count(distinct u.owner_id) filter (where u.dia >= (mes - interval '1 month')::date and u.dia < mes))::int,
      (count(distinct u.owner_id) filter (where u.dia > hoy - 7))::int,
      (count(distinct u.owner_id) filter (where u.dia = hoy))::int,
      -- los que vinieron de la planilla no los cargó nadie
      (select count(*)::int from public.movimientos m
       where m.origen <> 'sheet' and (m.created_at at time zone 'America/Argentina/Buenos_Aires')::date > hoy - 30),
      min(u.dia)
    from public.uso u;
end;
$$;

-- Cuántas personas entraron cada día, también los días en que no entró nadie.
create function public.admin_activos()
returns table (dia date, activos integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  perform public.exigir_admin();
  return query
    select d::date, count(distinct u.owner_id)::int
    from generate_series(greatest(hoy - 29, (select min(x.dia) from public.uso x)), hoy, interval '1 day') d
    left join public.uso u on u.dia = d::date
    group by d order by d;
end;
$$;

create function public.admin_usuarios()
returns table (
  id uuid,
  nombre text,
  mail text,
  alta timestamptz,
  -- Desde cuándo Financitapp puede ver su plata. Null: solo su uso.
  aceptada_at timestamptz,
  ultima_at timestamptz,
  ultimo_dispositivo text,
  dias_activos integer,
  movimientos integer,
  conexiones text[],
  mail_ultimo_at timestamptz,
  mails_leidos integer,
  mails_sin_leer integer,
  mail_sin_leer_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  perform public.exigir_admin();
  return query
    select
      p.id, p.nombre, u.email::text, u.created_at, public.aceptada_at(p.id),
      ult.ultima_at, ult.dispositivo,
      (select count(distinct x.dia)::int from public.uso x where x.owner_id = p.id and x.dia > hoy - 30),
      (select count(*)::int from public.movimientos m
       where m.owner_id = p.id and m.origen <> 'sheet'
         and (m.created_at at time zone 'America/Argentina/Buenos_Aires')::date > hoy - 30),
      array_remove(array[
        case when exists (select 1 from public.pagos_mp g where g.owner_id = p.id and g.id not like 'mail:%')
          then 'mercado_pago' end,
        case when b.ultimo_at is not null then 'santander' end,
        case when exists (select 1 from public.sincronizaciones s where s.owner_id = p.id and s.origen = 'binance')
          then 'binance' end
      ], null),
      a.ultimo_at, coalesce(a.leidos, 0), coalesce(a.sin_leer, 0), a.sin_leer_at
    from public.perfiles p
    join auth.users u on u.id = p.id
    left join public.buzones b on b.owner_id = p.id
    left join lateral (
      select x.ultima_at, x.dispositivo from public.uso x
      where x.owner_id = p.id order by x.ultima_at desc limit 1
    ) ult on true
    left join lateral (
      select
        max(v.llego_at) as ultimo_at,
        (count(*) filter (where v.resultado <> 'sin_leer' and v.llego_at > now() - interval '30 days'))::int as leidos,
        (count(*) filter (where v.resultado = 'sin_leer' and v.llego_at > now() - interval '30 days'))::int as sin_leer,
        max(v.llego_at) filter (where v.resultado = 'sin_leer') as sin_leer_at
      from public.avisos_del_banco v where v.owner_id = p.id
    ) a on true
    order by u.created_at, p.id;
end;
$$;

-- Las pantallas más abiertas en 30 días: de todos o de una persona.
create function public.admin_pantallas(p_de uuid default null)
returns table (pantalla text, personas integer, veces integer, telefono integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  perform public.exigir_admin();
  return query
    select u.pantalla, count(distinct u.owner_id)::int, sum(u.veces)::int,
      coalesce(sum(u.veces) filter (where u.dispositivo = 'telefono'), 0)::int
    from public.uso u
    where u.dia > hoy - 30 and (p_de is null or u.owner_id = p_de)
    group by u.pantalla order by 3 desc, 1;
end;
$$;

-- Cómo entran los movimientos, por el mes en que se cargaron: los últimos cinco. Sin lo que vino de la planilla.
create function public.admin_cargas()
returns table (mes text, origen text, cargados integer, en_30_dias integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  perform public.exigir_admin();
  return query
    select to_char(m.dia, 'YYYY-MM'), m.origen, count(*)::int, (count(*) filter (where m.dia > hoy - 30))::int
    from (
      select x.origen, (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as dia
      from public.movimientos x where x.origen <> 'sheet'
    ) m
    where m.dia >= (date_trunc('month', hoy) - interval '4 months')::date
    group by 1, 2 order by 1, 2;
end;
$$;

-- Cómo viene cada tarea del Worker. De Binance, solo la hora: sus avisos dicen cuánta plata difiere.
create function public.admin_tareas()
returns table (nombre text, ultima_at timestamptz, ultima_ok_at timestamptz, fallas text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return query
    select p.nombre, p.ultima_at, p.ultima_ok_at, p.fallas from public.procesos p
    union all
    select s.origen, null::timestamptz, min(s.al_dia_at), '{}'::text[] from public.sincronizaciones s group by s.origen
    order by 1;
end;
$$;

-- Filas y tamaño de cada tabla, con sus índices. La fila sin tabla es la base entera, que es lo que cuenta para el plan.
create function public.admin_base()
returns table (tabla text, filas bigint, bytes bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  t record;
begin
  perform public.exigir_admin();
  bytes := pg_database_size(current_database());
  return next;
  for t in
    select c.oid, c.relname from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  loop
    tabla := t.relname;
    bytes := pg_total_relation_size(t.oid);
    execute format('select count(*) from public.%I', t.relname) into filas;
    return next;
  end loop;
end;
$$;

-- 6. La plata de una persona: se abre, y durante una hora se puede leer.
create function public.admin_abrir(p_de uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  if p_de = (select auth.uid()) then
    return;
  end if;
  if public.aceptada_at(p_de) is null then
    raise exception 'No aceptó que Financitapp vea sus datos' using errcode = 'PT403';
  end if;
  insert into public.admin_accesos (owner_id, admin_id) values (p_de, (select auth.uid()));
end;
$$;

-- Una por tabla, y solo las que hacen falta para calcular lo mismo que ve la persona: `admin_movimientos(p_de)`. Devuelven
-- las filas de la tabla, así la plata se pide igual que siempre (`monto::text`). Quedan afuera a propósito `mp_reglas` y
-- `pagos_mp` (tienen CBU), `buzones` y `avisos_del_banco`.
do $$
declare
  t text;
begin
  foreach t in array array[
    'personas', 'medios_de_pago', 'cierres_de_tarjeta', 'movimientos', 'fijos', 'fijo_montos', 'planes_de_cuotas',
    'facturas', 'cuentas', 'saldos', 'plataformas', 'operaciones'
  ] loop
    execute format(
      'create function public.admin_%1$s(p_de uuid) returns setof public.%1$I '
      'language plpgsql stable security definer set search_path = '''' as $f$'
      'begin perform public.exigir_acceso(p_de); '
      'return query select t.* from public.%1$I t where t.owner_id = p_de; end;$f$', t);
  end loop;
end;
$$;

-- 7. Las llama la app con sesión; adentro, cada una controla quién es.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.proname like 'admin\_%' or p.proname = 'soy_admin')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
