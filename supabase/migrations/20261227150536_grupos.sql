-- Grupos: gastos entre personas que tienen cada una su cuenta (docs/plan-multiusuario.md, etapa 5).
--
-- El gasto se guarda una sola vez, sin punto de vista (`gastos_de_grupo` y `partes`), y cada miembro tiene su propia fila en
-- `movimientos`, ligada por `gasto_id`. Los permisos de `movimientos` no se abren: cada uno sigue leyendo solo lo suyo.
--
-- Todo se escribe por funciones, que controlan que seas miembro y dejan el gasto, las partes, la fila de cada uno y la
-- actividad todo junto o nada. A la cuenta de otra persona le tocan solo filas con ese `gasto_id` y solo si es miembro.
-- Sus errores llevan un código corto en el mensaje («version», «repetido»…) y el dato en `details`: están en el plan.
--
-- Solo agrega: no cambia ninguna fila.

set local lock_timeout = '10s';

-- 1. Tablas -------------------------------------------------------------------------------------------------------------

create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(btrim(nombre)) between 1 and 60),
  -- Null: esa cuenta ya no existe.
  creado_por uuid references auth.users (id) on delete set null,
  -- El mes en que arranca: lo anterior no suma al saldo.
  desde public.mes not null,
  created_at timestamptz not null default now()
);

create table public.miembros (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  -- Null: borró su cuenta. Queda el nombre, y el historial de los demás no se rompe.
  usuario_id uuid references auth.users (id) on delete set null,
  nombre text not null check (length(btrim(nombre)) > 0),
  created_at timestamptz not null default now(),
  unique (grupo_id, usuario_id),
  unique (grupo_id, id)
);
create index miembros_usuario_idx on public.miembros (usuario_id);

-- Quién es cada miembro entre las personas de cada uno: Agos es la ficha «Agos» de Facu, y Facu una ficha de Agos.
create table public.fichas_de_miembros (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  miembro_id uuid not null references public.miembros (id) on delete cascade,
  persona_id uuid not null,
  primary key (owner_id, miembro_id),
  foreign key (owner_id, persona_id) references public.personas (owner_id, id) on delete cascade
);
create index fichas_de_miembros_persona_idx on public.fichas_de_miembros (owner_id, persona_id);
create index fichas_de_miembros_miembro_idx on public.fichas_de_miembros (miembro_id);

create table public.gastos_de_grupo (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  descripcion text not null check (length(btrim(descripcion)) > 0),
  fecha date not null,
  hora time,
  total public.importe not null check (total > 0),
  moneda text not null references public.monedas (codigo),
  pagado_por uuid not null,
  -- 1: una vez. Más: cuotas, que entran de a una por mes desde `mes` (etapa 7; hoy las funciones solo escriben 1).
  cantidad smallint not null default 1 check (cantidad in (1, 2, 3, 6, 9, 12, 18, 24)),
  -- El mes en que suma, para todos.
  mes public.mes not null,
  -- Va al Daily de cada uno.
  es_daily boolean not null,
  -- Sube con cada cambio de lo compartido: quien guarda dice cuál tenía abierta.
  version integer not null default 1,
  -- Borrado o sacado del grupo. A los 7 días ya no vuelve.
  borrado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (grupo_id, id),
  foreign key (grupo_id, pagado_por) references public.miembros (grupo_id, id),
  constraint gastos_de_grupo_daily_de_una_vez check (not es_daily or cantidad = 1)
);
create index gastos_de_grupo_mes_idx on public.gastos_de_grupo (grupo_id, mes);

-- Cuánto le toca a cada uno, del total. Se guarda (a diferencia del resto de la app): así todos ven los mismos centavos.
create table public.partes (
  gasto_id uuid not null,
  miembro_id uuid not null,
  grupo_id uuid not null,
  monto public.importe not null check (monto > 0),
  -- «Solo mío»: de esa parte, lo que se apartó antes de dividir. Null: se dividió todo.
  solo public.importe check (solo > 0 and solo <= monto),
  primary key (gasto_id, miembro_id),
  foreign key (grupo_id, gasto_id) references public.gastos_de_grupo (grupo_id, id) on delete cascade,
  foreign key (grupo_id, miembro_id) references public.miembros (grupo_id, id)
);
create index partes_grupo_idx on public.partes (grupo_id);

-- Cuando uno le pasa plata a otro. Mueve el saldo, no es gasto.
create table public.pagos_de_grupo (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  de uuid not null,
  a uuid not null,
  monto public.importe not null check (monto > 0),
  moneda text not null references public.monedas (codigo),
  fecha date not null,
  nota text,
  version integer not null default 1,
  borrado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (grupo_id, id),
  foreign key (grupo_id, de) references public.miembros (grupo_id, id),
  foreign key (grupo_id, a) references public.miembros (grupo_id, id),
  constraint pagos_de_grupo_entre_dos check (de <> a)
);
create index pagos_de_grupo_fecha_idx on public.pagos_de_grupo (grupo_id, fecha desc);

-- Quién hizo qué. Solo lleva lo compartido: nunca el medio de pago ni la nota de nadie. La plata va como texto.
create table public.actividad_de_grupo (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  miembro_id uuid not null,
  que text not null check (que in ('creo', 'cargo', 'cambio', 'borro', 'restauro', 'saco')),
  -- De qué: un gasto, un pago o ninguno (creó el grupo).
  gasto_id uuid,
  pago_id uuid,
  antes jsonb,
  despues jsonb,
  created_at timestamptz not null default now(),
  foreign key (grupo_id, miembro_id) references public.miembros (grupo_id, id),
  foreign key (grupo_id, gasto_id) references public.gastos_de_grupo (grupo_id, id) on delete cascade,
  foreign key (grupo_id, pago_id) references public.pagos_de_grupo (grupo_id, id) on delete cascade,
  constraint actividad_de_una_cosa check (gasto_id is null or pago_id is null)
);
create index actividad_de_grupo_ultima_idx on public.actividad_de_grupo (grupo_id, created_at desc);

create trigger gastos_de_grupo_updated_at before update on public.gastos_de_grupo
  for each row execute function public.set_updated_at();
create trigger pagos_de_grupo_updated_at before update on public.pagos_de_grupo
  for each row execute function public.set_updated_at();

-- 2. La fila de cada uno --------------------------------------------------------------------------------------------------

-- Está en el grupo si tiene las dos cosas. Con `gasto_id` y sin `mi_parte`, el gasto se borró o se sacó del grupo y la fila
-- quedó suelta (por confirmar o como tuya): recuerda de dónde salió por si el gasto vuelve.
alter table public.movimientos
  add column gasto_id uuid references public.gastos_de_grupo (id) on delete set null,
  -- Lo que suma a tu gasto, en la moneda del movimiento. Null: lo calcula el reparto.
  add column mi_parte public.importe,
  add constraint movimientos_mi_parte_valida check (
    mi_parte is null or (mi_parte >= 0 and mi_parte <= monto and tipo = 'gasto')
  );
create unique index movimientos_gasto_idx on public.movimientos (gasto_id, owner_id) where gasto_id is not null;

-- 3. Quién ve qué: los miembros, lo de su grupo. Escribir, nadie: solo las funciones ------------------------------------------

create function public.mis_grupos()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$ select m.grupo_id from public.miembros m where m.usuario_id = (select auth.uid()) $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'grupos', 'miembros', 'gastos_de_grupo', 'partes', 'pagos_de_grupo', 'actividad_de_grupo', 'fichas_de_miembros'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, service_role', t);
    execute format('grant select on public.%I to authenticated, service_role', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (%s)',
      t || ': las propias', t,
      case t
        when 'grupos' then 'id in (select public.mis_grupos())'
        when 'fichas_de_miembros' then 'owner_id = (select auth.uid())'
        else 'grupo_id in (select public.mis_grupos())'
      end
    );
  end loop;
end;
$$;

-- 4. Nadie separa su fila del gasto ----------------------------------------------------------------------------------------

-- Desde la app (o el Worker) de una fila del grupo se cambia solo lo privado: medio, MODO y nota. Lo compartido va por las
-- funciones, que corren como dueñas de la base. Una que quedó suelta es tuya: cambiarla la desliga del todo.
create function public.cuidar_lo_del_grupo()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  privado constant text[] := array['medio_id', 'canal', 'nota', 'updated_at'];
begin
  if current_user not in ('anon', 'authenticated', 'service_role') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op <> 'INSERT' and old.gasto_id is not null then
    if exists (select 1 from public.gastos_de_grupo g where g.id = old.gasto_id and g.borrado_at is null) then
      if tg_op = 'DELETE' or (to_jsonb(new) - privado) is distinct from (to_jsonb(old) - privado) then
        raise exception 'del_grupo' using errcode = 'PT409', detail = old.gasto_id::text;
      end if;
      return new;
    end if;
    if tg_op = 'UPDATE' and (to_jsonb(new) - privado) = (to_jsonb(old) - privado) then
      return new;
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;

  if new.gasto_id is not null then
    if exists (select 1 from public.gastos_de_grupo g where g.id = new.gasto_id and g.borrado_at is null) then
      raise exception 'del_grupo' using errcode = 'PT409', detail = new.gasto_id::text;
    end if;
    new.gasto_id := null;
    new.mi_parte := null;
  elsif tg_op = 'UPDATE' and new.mi_parte is not distinct from old.mi_parte and (
    (new.monto, new.moneda, new.pagado_por, new.reparto, new.reparto_con, new.solo_mio)
    is distinct from (old.monto, old.moneda, old.pagado_por, old.reparto, old.reparto_con, old.solo_mio)
  ) then
    -- quedó de un grupo que ya no está: con otro monto u otro reparto, tu parte se vuelve a calcular
    new.mi_parte := null;
  end if;
  return new;
end;
$$;

create trigger movimientos_del_grupo before insert or update or delete on public.movimientos
  for each row execute function public.cuidar_lo_del_grupo();

-- 5. Piezas internas: la app no las puede llamar ------------------------------------------------------------------------------

-- Tu lugar en el grupo, o «no_encontrado» (lo mismo si no existe que si no es tuyo). Desde acá, los cambios de ese grupo van de
-- a uno: dos personas guardando a la vez no se pisan.
create function public.entrar_al_grupo(p_grupo uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  mi uuid;
begin
  select m.id into mi from public.miembros m where m.grupo_id = p_grupo and m.usuario_id = (select auth.uid());
  if mi is null then
    raise exception 'no_encontrado' using errcode = 'PT404';
  end if;
  perform 1 from public.grupos g where g.id = p_grupo for update;
  return mi;
end;
$$;

-- La ficha de un miembro entre las personas de `p_de`. Si no la tiene, toma la que se llama igual o la crea.
create function public.ficha_de(p_de uuid, p_miembro uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  ficha uuid;
  su_nombre text;
begin
  select f.persona_id into ficha from public.fichas_de_miembros f where f.owner_id = p_de and f.miembro_id = p_miembro;
  if ficha is not null then
    return ficha;
  end if;
  select m.nombre into strict su_nombre from public.miembros m where m.id = p_miembro;
  select p.id into ficha from public.personas p
  where p.owner_id = p_de and p.borrada_at is null and lower(btrim(p.nombre)) = lower(btrim(su_nombre))
    and not exists (select 1 from public.fichas_de_miembros f where f.owner_id = p_de and f.persona_id = p.id)
  order by p.created_at limit 1;
  if ficha is null then
    insert into public.personas (owner_id, nombre, cuenta, orden)
    values (p_de, su_nombre, 'propia',
      (select coalesce(max(p.orden) + 1, 0) from public.personas p where p.owner_id = p_de))
    returning id into ficha;
  end if;
  insert into public.fichas_de_miembros (owner_id, miembro_id, persona_id) values (p_de, p_miembro, ficha);
  return ficha;
end;
$$;

-- Lo compartido de un gasto o de un pago, para la actividad y para saber si cambió algo. La plata, como texto.
create function public.lo_compartido(p_gasto uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'descripcion', g.descripcion, 'fecha', g.fecha, 'hora', g.hora, 'total', trim_scale(g.total)::text,
    'moneda', g.moneda, 'pagado_por', g.pagado_por, 'cantidad', g.cantidad, 'mes', g.mes, 'es_daily', g.es_daily,
    'partes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'miembro', p.miembro_id, 'monto', trim_scale(p.monto)::text, 'solo', trim_scale(p.solo)::text
      ) order by p.miembro_id), '[]')
      from public.partes p where p.gasto_id = g.id
    )
  )
  from public.gastos_de_grupo g where g.id = p_gasto
$$;

create function public.lo_del_pago(p_pago uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'de', p.de, 'a', p.a, 'monto', trim_scale(p.monto)::text, 'moneda', p.moneda, 'fecha', p.fecha, 'nota', p.nota
  )
  from public.pagos_de_grupo p where p.id = p_pago
$$;

-- Si detrás de un movimiento hay plata que salió de verdad: llegó solo, o lo que llegó se reconoció como ese.
create function public.vino_del_banco(m public.movimientos)
returns boolean
language sql
stable
set search_path = ''
as $$
  select m.origen in ('mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'mercado_pago')
    or exists (select 1 from public.pagos_mp p where p.owner_id = m.owner_id and p.repetido_de = m.id)
$$;

-- Deja la fila de cada miembro igual al gasto. `p_mio`: con qué id nace la de quien llama. Lo privado no se toca, salvo que ya
-- no hayas pagado vos: ahí no hay medio.
create function public.sincronizar_gasto(p_gasto uuid, p_mio uuid default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  g public.gastos_de_grupo;
  m record;
  participan uuid[];
  otros uuid[];
  paga uuid;
  como text;
  con uuid[];
begin
  select * into strict g from public.gastos_de_grupo x where x.id = p_gasto;
  participan := array(select p.miembro_id from public.partes p where p.gasto_id = g.id order by p.miembro_id);

  for m in
    select i.id, i.usuario_id, p.monto, p.solo
    from public.miembros i
    left join public.partes p on p.gasto_id = g.id and p.miembro_id = i.id
    where i.grupo_id = g.grupo_id and i.usuario_id is not null
    order by i.id
  loop
    if m.monto is null and m.id <> g.pagado_por then
      -- ya no participa. No va a su papelera: el gasto sigue en el grupo
      with fuera as (
        delete from public.movimientos v where v.owner_id = m.usuario_id and v.gasto_id = g.id returning v.id
      )
      select array_agg(f.id) into con from fuera f;
      delete from public.papelera x
      where x.owner_id = m.usuario_id and x.tabla = 'movimientos' and x.fila_id = any (con);
      continue;
    end if;

    -- el mismo reparto que habría armado cada uno en su cuenta (ver `movimientos.reparto`)
    otros := array_remove(participan, m.id);
    if m.id = g.pagado_por then
      paga := null;
      como := case when cardinality(otros) > 1 then 'varios' when m.monto is null then 'otro' else 'mitad' end;
    else
      paga := public.ficha_de(m.usuario_id, g.pagado_por);
      como := case when cardinality(otros) = 0 then 'mio' when otros = array[g.pagado_por] then 'mitad' else 'varios' end;
      otros := array_remove(otros, g.pagado_por);
    end if;
    con := array(select public.ficha_de(m.usuario_id, o) from unnest(otros) o);

    update public.movimientos v set
      descripcion = g.descripcion, fecha = g.fecha, hora = g.hora, monto = g.total, moneda = g.moneda,
      pagado_por = paga, reparto = como, reparto_con = con,
      solo_mio = case when como in ('mitad', 'varios') then m.solo end, mi_parte = coalesce(m.monto, 0),
      es_daily = g.es_daily, mes_impacto = g.mes, estado = 'confirmado',
      medio_id = case when paga is null then v.medio_id end, canal = case when paga is null then v.canal end
    where v.owner_id = m.usuario_id and v.gasto_id = g.id;
    if not found then
      insert into public.movimientos (
        id, owner_id, gasto_id, tipo, descripcion, fecha, hora, monto, moneda, pagado_por, reparto, reparto_con,
        solo_mio, mi_parte, es_daily, mes_impacto
      ) values (
        coalesce(case when m.usuario_id = yo then p_mio end, gen_random_uuid()), m.usuario_id, g.id, 'gasto',
        g.descripcion, g.fecha, g.hora, g.total, g.moneda, paga, como, con,
        case when como in ('mitad', 'varios') then m.solo end, coalesce(m.monto, 0), g.es_daily, g.mes
      );
    end if;
  end loop;
end;
$$;

-- Saca las filas de un gasto que se va. Las de todos quedan 7 días en la papelera de cada uno. La de quien pagó, si la plata
-- salió de verdad, vuelve además a sus Confirmaciones; y si el gasto se saca del grupo, queda como toda suya.
create function public.soltar_filas(p_gasto uuid, p_sacar boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  f public.movimientos;
  pago boolean;
begin
  for f in
    select v.* from public.movimientos v
    join public.gastos_de_grupo g on g.id = v.gasto_id
    join public.miembros m on m.grupo_id = g.grupo_id and m.usuario_id = v.owner_id
    where g.id = p_gasto
    for update of v
  loop
    pago := f.pagado_por is null;
    if not (p_sacar and pago) then
      insert into public.papelera (tabla, fila_id, owner_id, fila)
      values ('movimientos', f.id, f.owner_id, to_jsonb(f))
      on conflict (owner_id, tabla, fila_id) do update set fila = excluded.fila, borrada_at = excluded.borrada_at;
    end if;
    if pago and (p_sacar or public.vino_del_banco(f)) then
      update public.movimientos v set
        reparto = 'mio', reparto_con = '{}', solo_mio = null, mi_parte = null,
        es_daily = v.es_daily and p_sacar, estado = case when p_sacar then v.estado else 'a_confirmar' end
      where v.id = f.id and v.owner_id = f.owner_id and v.gasto_id = p_gasto;
    else
      delete from public.movimientos v where v.id = f.id and v.owner_id = f.owner_id and v.gasto_id = p_gasto;
    end if;
  end loop;
end;
$$;

-- Los decimales de la moneda, y un número de verdad (ni NaN ni infinito).
create function public.importe_valido(p_monto numeric, p_moneda text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p_monto > 0 and p_monto < 1e15 and p_monto = round(p_monto, m.decimales), false)
  from public.monedas m where m.codigo = p_moneda
$$;

-- 6. Lo que llama la app -----------------------------------------------------------------------------------------------------

-- Arma el grupo con alguien que creó su cuenta con tu invitación. `p_persona`: su ficha entre tus personas.
create function public.crear_grupo(p_nombre text, p_persona uuid, p_desde text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  otra uuid;
  grupo uuid;
  mi uuid;
  suyo uuid;
begin
  -- las invitaciones las escribe solo el Worker: por eso alcanzan para saber qué cuenta es la de esa ficha
  select i.usuario_id into otra
  from public.invitaciones i
  join public.personas p on p.owner_id = i.owner_id and p.id = i.persona_id and p.borrada_at is null
  where i.owner_id = yo and i.persona_id = p_persona and i.usuario_id is not null
  for update of i;
  if otra is null or otra = yo then
    raise exception 'sin_cuenta' using errcode = 'PT409';
  end if;
  select a.grupo_id into grupo from public.miembros a join public.miembros b on b.grupo_id = a.grupo_id
  where a.usuario_id = yo and b.usuario_id = otra limit 1;
  if grupo is not null then
    raise exception 'ya_hay_grupo' using errcode = 'PT409', detail = grupo::text;
  end if;

  insert into public.grupos (nombre, creado_por, desde) values (btrim(p_nombre), yo, p_desde) returning id into grupo;
  insert into public.miembros (grupo_id, usuario_id, nombre)
  values (grupo, yo, coalesce(
    (select nullif(btrim(f.nombre), '') from public.perfiles f where f.id = yo), 'Sin nombre'))
  returning id into mi;
  insert into public.miembros (grupo_id, usuario_id, nombre)
  values (grupo, otra, coalesce(
    (select nullif(btrim(f.nombre), '') from public.perfiles f where f.id = otra),
    (select p.nombre from public.personas p where p.owner_id = yo and p.id = p_persona)))
  returning id into suyo;
  insert into public.fichas_de_miembros (owner_id, miembro_id, persona_id) values (yo, suyo, p_persona);
  perform public.ficha_de(otra, mi);
  insert into public.actividad_de_grupo (grupo_id, miembro_id, que) values (grupo, mi, 'creo');
  return grupo;
end;
$$;

-- Carga un gasto o lo cambia, para todos. Devuelve la versión que queda.
--   p_version: null si es nuevo; si no, la que tenías abierta.
--   p_partes: [{ "miembro": id, "monto": "50000.00", "solo": null }], las que hizo el motor. Tienen que sumar el total.
--   p_movimiento: solo en uno nuevo. Tu movimiento, si ya existía (por confirmar o cargado); si no, el id con que nace tu fila.
--   p_medio, p_canal, p_nota: lo tuyo. Van siempre: los que faltan quedan vacíos.
--   p_repetido: true para guardarlo igual después del aviso «repetido».
create function public.guardar_gasto(
  p_id uuid,
  p_grupo uuid,
  p_version integer,
  p_descripcion text,
  p_fecha date,
  p_hora time,
  p_total numeric,
  p_moneda text,
  p_pagado_por uuid,
  p_mes text,
  p_es_daily boolean,
  p_partes jsonb,
  p_movimiento uuid default null,
  p_medio uuid default null,
  p_canal text default null,
  p_nota text default null,
  p_repetido boolean default false
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  mi uuid := public.entrar_al_grupo(p_grupo);
  g public.gastos_de_grupo;
  nuevo boolean;
  mio public.movimientos;
  de_quien_pago public.movimientos;
  parecido uuid;
  antes jsonb;
  despues jsonb;
begin
  select * into g from public.gastos_de_grupo x where x.id = p_id;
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

  -- lo que se guarda tiene que cerrar solo: la pantalla ya lo controla, acá no entra nada torcido
  if not coalesce(public.importe_valido(p_total, p_moneda), false) then
    raise exception 'importe' using errcode = 'PT422';
  end if;
  if p_fecha is null or p_es_daily is null or p_mes is null
    or p_mes < to_char(p_fecha, 'YYYY-MM') or (p_es_daily and p_mes <> to_char(p_fecha, 'YYYY-MM')) then
    raise exception 'mes' using errcode = 'PT422';
  end if;
  if p_mes < (select r.desde from public.grupos r where r.id = p_grupo) then
    raise exception 'antes_del_arranque' using errcode = 'PT422';
  end if;
  if jsonb_typeof(p_partes) is distinct from 'array'
    or (
      select count(*) <> count(distinct x.miembro)
        or sum(x.monto) is distinct from p_total
        or bool_or(
          m.id is null
          or not coalesce(public.importe_valido(x.monto, p_moneda), false)
          or (x.solo is not null and not coalesce(public.importe_valido(x.solo, p_moneda) and x.solo <= x.monto, false))
        )
      from jsonb_to_recordset(p_partes) x (miembro uuid, monto numeric, solo numeric)
      left join public.miembros m on m.id = x.miembro and m.grupo_id = p_grupo
    )
    or not exists (select 1 from public.miembros m where m.id = p_pagado_por and m.grupo_id = p_grupo)
  then
    raise exception 'partes' using errcode = 'PT422';
  end if;
  if not exists (
    select 1 from jsonb_to_recordset(p_partes) x (miembro uuid) where x.miembro <> p_pagado_por
  ) then
    raise exception 'sin_dividir' using errcode = 'PT422';
  end if;
  if p_movimiento is not null and p_pagado_por <> mi and not exists (
    select 1 from jsonb_to_recordset(p_partes) x (miembro uuid) where x.miembro = mi
  ) then
    -- un gasto entre otros dos no puede llevarse un movimiento tuyo
    raise exception 'partes' using errcode = 'PT422';
  end if;
  if nuevo and exists (
    select 1 from public.miembros m
    where m.usuario_id is null and m.grupo_id = p_grupo and (
      m.id = p_pagado_por or m.id in (select x.miembro from jsonb_to_recordset(p_partes) x (miembro uuid)))
  ) then
    raise exception 'sin_cuenta' using errcode = 'PT409';
  end if;

  if nuevo then
    if p_movimiento is not null then
      -- solo una fila tuya, un gasto suelto que no esté ya en el grupo
      select * into mio from public.movimientos v where v.id = p_movimiento and v.owner_id = yo for update;
      if found then
        if mio.tipo <> 'gasto' or mio.operacion_id is not null then
          raise exception 'no_encontrado' using errcode = 'PT404';
        end if;
        if exists (select 1 from public.gastos_de_grupo x where x.id = mio.gasto_id and x.borrado_at is null) then
          raise exception 'ya_en_el_grupo' using errcode = 'PT409', detail = mio.gasto_id::text;
        end if;
        if p_pagado_por <> mi and public.vino_del_banco(mio) then
          raise exception 'vino_del_banco' using errcode = 'PT409';
        end if;
      end if;
    end if;
    if not coalesce(p_repetido, false) then
      select x.id into parecido from public.gastos_de_grupo x
      where x.grupo_id = p_grupo and x.borrado_at is null and x.moneda = p_moneda and x.total = p_total
        and x.fecha between p_fecha - 1 and p_fecha + 1
      order by abs(x.fecha - p_fecha), x.created_at desc limit 1;
      if parecido is not null then
        raise exception 'repetido' using errcode = 'PT409', detail = parecido::text;
      end if;
    end if;
    insert into public.gastos_de_grupo (
      id, grupo_id, descripcion, fecha, hora, total, moneda, pagado_por, mes, es_daily
    ) values (
      p_id, p_grupo, btrim(p_descripcion), p_fecha, p_hora, p_total, p_moneda, p_pagado_por, p_mes, p_es_daily
    );
  else
    if p_pagado_por <> g.pagado_por then
      -- la plata salió de la cuenta de quien pagó: no puede pasar a haberlo pagado otro
      select v.* into de_quien_pago from public.movimientos v
      join public.miembros m on m.id = g.pagado_por and m.usuario_id = v.owner_id
      where v.gasto_id = p_id;
      if found and public.vino_del_banco(de_quien_pago) then
        raise exception 'vino_del_banco' using errcode = 'PT409';
      end if;
    end if;
    antes := public.lo_compartido(p_id);
    update public.gastos_de_grupo x set
      descripcion = btrim(p_descripcion), fecha = p_fecha, hora = p_hora, total = p_total, moneda = p_moneda,
      pagado_por = p_pagado_por, mes = p_mes, es_daily = p_es_daily
    where x.id = p_id;
    delete from public.partes p where p.gasto_id = p_id;
  end if;
  insert into public.partes (gasto_id, miembro_id, grupo_id, monto, solo)
  select p_id, x.miembro, p_grupo, x.monto, x.solo
  from jsonb_to_recordset(p_partes) x (miembro uuid, monto numeric, solo numeric);

  if mio.id is not null then
    update public.movimientos v set gasto_id = p_id where v.id = mio.id and v.owner_id = yo;
  end if;
  perform public.sincronizar_gasto(p_id, case when mio.id is null then p_movimiento end);
  update public.movimientos v set
    nota = p_nota,
    medio_id = case when v.pagado_por is null then p_medio end,
    canal = case when v.pagado_por is null then p_canal end
  where v.owner_id = yo and v.gasto_id = p_id;

  despues := public.lo_compartido(p_id);
  if antes is distinct from despues then
    if not nuevo then
      update public.gastos_de_grupo x set version = x.version + 1 where x.id = p_id;
    end if;
    insert into public.actividad_de_grupo (grupo_id, miembro_id, que, gasto_id, antes, despues)
    values (p_grupo, mi, case when nuevo then 'cargo' else 'cambio' end, p_id, antes, despues);
  end if;
  return (select x.version from public.gastos_de_grupo x where x.id = p_id);
end;
$$;

-- Lo que comparten borrar y sacar.
create function public.quitar_gasto(p_id uuid, p_version integer, p_sacar boolean)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  g public.gastos_de_grupo;
  mi uuid;
begin
  mi := public.entrar_al_grupo((select x.grupo_id from public.gastos_de_grupo x where x.id = p_id));
  select * into strict g from public.gastos_de_grupo x where x.id = p_id;
  if g.borrado_at is not null then
    raise exception 'borrado' using errcode = 'PT409';
  end if;
  if p_version is distinct from g.version then
    raise exception 'version' using errcode = 'PT409', detail = g.version::text;
  end if;
  if p_sacar and not exists (
    select 1 from public.miembros m where m.id = g.pagado_por and m.usuario_id is not null
  ) then
    raise exception 'sin_cuenta' using errcode = 'PT409';
  end if;
  perform public.soltar_filas(p_id, p_sacar);
  update public.gastos_de_grupo x set borrado_at = now(), version = x.version + 1 where x.id = p_id;
  insert into public.actividad_de_grupo (grupo_id, miembro_id, que, gasto_id, antes)
  values (g.grupo_id, mi, case when p_sacar then 'saco' else 'borro' end, p_id, public.lo_compartido(p_id));
  return g.version + 1;
end;
$$;

-- Lo borra para todos.
create function public.borrar_gasto(p_id uuid, p_version integer)
returns integer
language sql
security definer
set search_path = ''
as $$ select public.quitar_gasto(p_id, p_version, false) $$;

-- Deja de ser del grupo: queda como todo de quien lo pagó.
create function public.sacar_del_grupo(p_id uuid, p_version integer)
returns integer
language sql
security definer
set search_path = ''
as $$ select public.quitar_gasto(p_id, p_version, true) $$;

-- Devuelve al grupo un gasto borrado o sacado, hasta 7 días después. Si ya volvió, no hace nada.
create function public.restaurar_gasto(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.gastos_de_grupo;
  mi uuid;
  m record;
  x public.papelera;
begin
  mi := public.entrar_al_grupo((select y.grupo_id from public.gastos_de_grupo y where y.id = p_id));
  select * into strict g from public.gastos_de_grupo y where y.id = p_id;
  if g.borrado_at is null then
    return g.version;
  end if;
  if g.borrado_at <= now() - interval '7 days' then
    raise exception 'vencido' using errcode = 'PT409';
  end if;

  for m in
    select i.id, i.usuario_id from public.miembros i
    where i.grupo_id = g.grupo_id and i.usuario_id is not null
      and (i.id = g.pagado_por
        or exists (select 1 from public.partes p where p.gasto_id = p_id and p.miembro_id = i.id))
  loop
    if exists (select 1 from public.movimientos v where v.owner_id = m.usuario_id and v.gasto_id = p_id) then
      -- quedó suelta y nadie la tocó: vuelve a ser la del grupo
      delete from public.papelera y
      where y.owner_id = m.usuario_id and y.tabla = 'movimientos' and y.fila ->> 'gasto_id' = p_id::text;
      continue;
    end if;
    select * into x from public.papelera y
    where y.owner_id = m.usuario_id and y.tabla = 'movimientos' and y.fila ->> 'gasto_id' = p_id::text
    order by y.borrada_at desc limit 1;
    if found and not exists (select 1 from public.movimientos v where v.id = x.fila_id) then
      insert into public.movimientos
      select (jsonb_populate_record(null::public.movimientos, x.fila || jsonb_build_object(
        'gasto_id', p_id, 'pagado_por', null, 'reparto', 'mio', 'reparto_con', '[]'::jsonb, 'solo_mio', null
      ))).*;
    elsif found or m.id = g.pagado_por then
      -- quien pagó ya hizo otra cosa con ese pago: volver a cargarlo lo contaría dos veces
      raise exception 'pago_ya_usado' using errcode = 'PT409';
    end if;
  end loop;

  update public.gastos_de_grupo y set borrado_at = null, version = y.version + 1 where y.id = p_id;
  perform public.sincronizar_gasto(p_id);
  insert into public.actividad_de_grupo (grupo_id, miembro_id, que, gasto_id, despues)
  values (g.grupo_id, mi, 'restauro', p_id, public.lo_compartido(p_id));
  return g.version + 1;
end;
$$;

-- El otro ya había cargado un gasto que pagaste vos, y ahora te llegó ese pago: tu fila pasa a ser la que llegó, con su medio y
-- su origen, en lugar de la que te habían creado. Lo compartido no cambia.
create function public.ligar_pago(p_gasto uuid, p_movimiento uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  g public.gastos_de_grupo;
  mi uuid;
  era public.movimientos;
  llego public.movimientos;
begin
  mi := public.entrar_al_grupo((select x.grupo_id from public.gastos_de_grupo x where x.id = p_gasto));
  select * into strict g from public.gastos_de_grupo x where x.id = p_gasto;
  if g.borrado_at is not null then
    raise exception 'borrado' using errcode = 'PT409';
  end if;
  select * into era from public.movimientos v where v.gasto_id = p_gasto and v.owner_id = yo for update;
  if g.pagado_por <> mi or era.id is null then
    raise exception 'no_pagaste' using errcode = 'PT409';
  end if;
  select * into llego from public.movimientos v where v.id = p_movimiento and v.owner_id = yo for update;
  if llego.id is null or llego.tipo <> 'gasto' or llego.operacion_id is not null or llego.pagado_por is not null then
    raise exception 'no_encontrado' using errcode = 'PT404';
  end if;
  if llego.id = era.id or public.vino_del_banco(era)
    or exists (select 1 from public.gastos_de_grupo x where x.id = llego.gasto_id and x.borrado_at is null) then
    raise exception 'ya_en_el_grupo' using errcode = 'PT409', detail = p_gasto::text;
  end if;
  if llego.monto <> g.total or llego.moneda <> g.moneda then
    raise exception 'importe' using errcode = 'PT422';
  end if;
  delete from public.movimientos v where v.id = era.id and v.owner_id = yo and v.gasto_id = p_gasto;
  delete from public.papelera x where x.owner_id = yo and x.tabla = 'movimientos' and x.fila_id = era.id;
  update public.movimientos v set
    gasto_id = p_gasto, nota = coalesce(era.nota, llego.nota), medio_id = coalesce(llego.medio_id, era.medio_id),
    canal = coalesce(llego.canal, era.canal)
  where v.id = llego.id and v.owner_id = yo;
  perform public.sincronizar_gasto(p_gasto);
end;
$$;

-- Uno le pasó plata al otro. Lo carga o lo cambia cualquiera de los dos. Devuelve la versión que queda.
create function public.guardar_pago(
  p_id uuid,
  p_grupo uuid,
  p_version integer,
  p_de uuid,
  p_a uuid,
  p_monto numeric,
  p_moneda text,
  p_fecha date,
  p_nota text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  mi uuid := public.entrar_al_grupo(p_grupo);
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
    insert into public.pagos_de_grupo (id, grupo_id, de, a, monto, moneda, fecha, nota)
    values (p_id, p_grupo, p_de, p_a, p_monto, p_moneda, p_fecha, nullif(btrim(p_nota), ''));
  else
    antes := public.lo_del_pago(p_id);
    update public.pagos_de_grupo x set
      de = p_de, a = p_a, monto = p_monto, moneda = p_moneda, fecha = p_fecha, nota = nullif(btrim(p_nota), '')
    where x.id = p_id;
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

-- Lo borra para todos. En la papelera de cada uno queda contado desde su lado, como un pago entre personas.
create function public.borrar_pago(p_id uuid, p_version integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.pagos_de_grupo;
  mi uuid;
begin
  mi := public.entrar_al_grupo((select x.grupo_id from public.pagos_de_grupo x where x.id = p_id));
  select * into strict g from public.pagos_de_grupo x where x.id = p_id;
  if g.borrado_at is not null then
    raise exception 'borrado' using errcode = 'PT409';
  end if;
  if p_version is distinct from g.version then
    raise exception 'version' using errcode = 'PT409', detail = g.version::text;
  end if;
  insert into public.papelera (tabla, fila_id, owner_id, fila)
  select 'pagos_de_grupo', p_id, m.usuario_id, to_jsonb(g) || jsonb_build_object(
    'sentido', case when m.id = g.de then 'le_pase' else 'me_paso' end,
    'persona_id', public.ficha_de(m.usuario_id, case when m.id = g.de then g.a else g.de end))
  from public.miembros m where m.id in (g.de, g.a) and m.usuario_id is not null
  on conflict (owner_id, tabla, fila_id) do update set fila = excluded.fila, borrada_at = excluded.borrada_at;
  update public.pagos_de_grupo x set borrado_at = now(), version = x.version + 1 where x.id = p_id;
  insert into public.actividad_de_grupo (grupo_id, miembro_id, que, pago_id, antes)
  values (g.grupo_id, mi, 'borro', p_id, public.lo_del_pago(p_id));
  return g.version + 1;
end;
$$;

create function public.restaurar_pago(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.pagos_de_grupo;
  mi uuid;
begin
  mi := public.entrar_al_grupo((select x.grupo_id from public.pagos_de_grupo x where x.id = p_id));
  select * into strict g from public.pagos_de_grupo x where x.id = p_id;
  if g.borrado_at is null then
    return g.version;
  end if;
  if g.borrado_at <= now() - interval '7 days' then
    raise exception 'vencido' using errcode = 'PT409';
  end if;
  update public.pagos_de_grupo x set borrado_at = null, version = x.version + 1 where x.id = p_id;
  delete from public.papelera x
  where x.tabla = 'pagos_de_grupo' and x.fila_id = p_id
    and x.owner_id in (select m.usuario_id from public.miembros m where m.grupo_id = g.grupo_id);
  insert into public.actividad_de_grupo (grupo_id, miembro_id, que, pago_id, despues)
  values (g.grupo_id, mi, 'restauro', p_id, public.lo_del_pago(p_id));
  return g.version + 1;
end;
$$;

-- 7. La papelera de siempre, con lo del grupo -----------------------------------------------------------------------------------

-- Igual que antes, salvo el primer bloque y que una fila suelta vuelve sin su `gasto_id`: lo que se borró siendo del grupo
-- vuelve para todos.
create or replace function public.restaurar(p_tabla text, p_id uuid)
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

  if raiz.tabla = 'pagos_de_grupo' then
    perform public.restaurar_pago(p_id);
    return;
  end if;
  if raiz.tabla = 'movimientos' and raiz.fila ->> 'mi_parte' is not null and exists (
    select 1 from public.gastos_de_grupo g where g.id::text = raiz.fila ->> 'gasto_id'
  ) then
    perform public.restaurar_gasto((raiz.fila ->> 'gasto_id')::uuid);
    return;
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
    using case when x.tabla = 'movimientos' then x.fila || '{"gasto_id": null}' else x.fila end;
  end loop;
end;
$$;

-- 8. Quién puede llamar qué ------------------------------------------------------------------------------------------------------

revoke execute on function
  public.cuidar_lo_del_grupo(), public.entrar_al_grupo(uuid), public.ficha_de(uuid, uuid), public.lo_compartido(uuid),
  public.lo_del_pago(uuid), public.vino_del_banco(public.movimientos), public.sincronizar_gasto(uuid, uuid),
  public.soltar_filas(uuid, boolean), public.importe_valido(numeric, text), public.quitar_gasto(uuid, integer, boolean)
from public, anon, authenticated;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'mis_grupos', 'crear_grupo', 'guardar_gasto', 'borrar_gasto', 'sacar_del_grupo', 'restaurar_gasto', 'ligar_pago',
      'guardar_pago', 'borrar_pago', 'restaurar_pago')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
