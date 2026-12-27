-- Cuotas en el grupo (docs/plan-grupo-del-mes.md). El gasto sigue guardado una sola vez, con su `cantidad`: con una, la fila
-- de cada uno está en `movimientos`; con más, es un plan en `planes_de_cuotas`. Si cambia, la fila se muda con su id, su medio,
-- su nota y su origen. Lo que se paga con crédito de una vez no necesita nada: es un gasto que no va al Daily, con su mes.
--
-- Las funciones son las de `grupos`, con lo que hace falta para mirar las dos tablas. Solo agrega: no cambia ninguna fila.

set local lock_timeout = '10s';

-- 1. El plan de cada uno ------------------------------------------------------------------------------------------------------

alter table public.planes_de_cuotas
  add column gasto_id uuid references public.gastos_de_grupo (id) on delete set null,
  -- Tu parte de la compra entera. Null: la calcula el reparto.
  add column mi_parte public.importe,
  -- Una compra que ya se dividía cuando arrancó el grupo: hasta qué mes cuenta en la cuenta de antes. Null: nació en el grupo.
  add column antes_hasta public.mes,
  add constraint planes_mi_parte_valida check (mi_parte is null or (mi_parte >= 0 and mi_parte <= total));
create unique index planes_de_cuotas_gasto_idx on public.planes_de_cuotas (gasto_id, owner_id) where gasto_id is not null;

-- Igual que antes, sin nombrar columnas que tiene una sola de las dos tablas.
create or replace function public.cuidar_lo_del_grupo()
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
  elsif tg_op = 'UPDATE' and new.mi_parte is not distinct from old.mi_parte and exists (
    select 1 from unnest(array['monto', 'total', 'moneda', 'pagado_por', 'reparto', 'reparto_con', 'solo_mio']) k
    where to_jsonb(new) -> k is distinct from to_jsonb(old) -> k
  ) then
    -- quedó de un grupo que ya no está: con otro monto u otro reparto, tu parte se vuelve a calcular
    new.mi_parte := null;
  end if;
  return new;
end;
$$;

create trigger planes_del_grupo before insert or update or delete on public.planes_de_cuotas
  for each row execute function public.cuidar_lo_del_grupo();

-- 2. Piezas internas ------------------------------------------------------------------------------------------------------------

-- Si detrás de una fila hay plata que salió de verdad: llegó sola, o lo que llegó se reconoció como esa. Va en lugar de
-- `vino_del_banco`, que miraba solo movimientos.
create function public.llego_solo(p_de uuid, p_fila uuid, p_origen text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_origen in ('mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'mercado_pago')
    or exists (select 1 from public.pagos_mp p where p.owner_id = p_de and p.repetido_de = p_fila)
$$;

-- Pasa la fila de `p_de` de un gasto a la tabla que le toca, si está en la otra, con lo que es solo suyo. Lo compartido lo
-- completa después `sincronizar_gasto`. No va a la papelera: no se borró nada.
create function public.mudar_fila(p_gasto uuid, p_de uuid, p_a_cuotas boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  g public.gastos_de_grupo;
  m public.movimientos;
  p public.planes_de_cuotas;
  de_plan boolean;
begin
  select * into strict g from public.gastos_de_grupo x where x.id = p_gasto;
  if p_a_cuotas then
    delete from public.movimientos v where v.owner_id = p_de and v.gasto_id = p_gasto returning * into m;
    if m.id is null then
      return;
    end if;
    de_plan := m.origen in ('manual', 'mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'mercado_pago', 'sheet');
    insert into public.planes_de_cuotas (
      id, owner_id, gasto_id, descripcion, fecha_compra, total, moneda, cantidad, primer_mes, medio_id, pagado_por, canal,
      origen, origen_ref, nota, created_at
    ) values (
      m.id, m.owner_id, p_gasto, g.descripcion, g.fecha, g.total, g.moneda, g.cantidad, g.mes, m.medio_id, m.pagado_por,
      m.canal, case when de_plan then m.origen else 'manual' end, case when de_plan then m.origen_ref end, m.nota,
      m.created_at
    );
    delete from public.papelera x where x.owner_id = p_de and x.tabla = 'movimientos' and x.fila_id = m.id;
  else
    delete from public.planes_de_cuotas v where v.owner_id = p_de and v.gasto_id = p_gasto returning * into p;
    if p.id is null then
      return;
    end if;
    insert into public.movimientos (
      id, owner_id, gasto_id, tipo, descripcion, fecha, hora, monto, moneda, es_daily, mes_impacto, medio_id, pagado_por,
      canal, origen, origen_ref, nota, created_at
    ) values (
      p.id, p.owner_id, p_gasto, 'gasto', g.descripcion, g.fecha, g.hora, g.total, g.moneda, g.es_daily, g.mes, p.medio_id,
      p.pagado_por, p.canal, p.origen, p.origen_ref, p.nota, p.created_at
    );
    delete from public.papelera x where x.owner_id = p_de and x.tabla = 'planes_de_cuotas' and x.fila_id = p.id;
  end if;
end;
$$;

create or replace function public.sincronizar_gasto(p_gasto uuid, p_mio uuid default null)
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
      ), planes as (
        delete from public.planes_de_cuotas v where v.owner_id = m.usuario_id and v.gasto_id = g.id returning v.id
      )
      select array_agg(f.id) into con from (select id from fuera union all select id from planes) f;
      delete from public.papelera x
      where x.owner_id = m.usuario_id and x.tabla in ('movimientos', 'planes_de_cuotas') and x.fila_id = any (con);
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

    perform public.mudar_fila(g.id, m.usuario_id, g.cantidad > 1);
    if g.cantidad > 1 then
      update public.planes_de_cuotas v set
        descripcion = g.descripcion, fecha_compra = g.fecha, total = g.total, moneda = g.moneda, cantidad = g.cantidad,
        primer_mes = g.mes, pagado_por = paga, reparto = como, reparto_con = con, mi_parte = coalesce(m.monto, 0),
        medio_id = case when paga is null then v.medio_id end, canal = case when paga is null then v.canal end
      where v.owner_id = m.usuario_id and v.gasto_id = g.id;
      if not found then
        insert into public.planes_de_cuotas (
          id, owner_id, gasto_id, descripcion, fecha_compra, total, moneda, cantidad, primer_mes, pagado_por, reparto,
          reparto_con, mi_parte
        ) values (
          coalesce(case when m.usuario_id = yo then p_mio end, gen_random_uuid()), m.usuario_id, g.id,
          g.descripcion, g.fecha, g.total, g.moneda, g.cantidad, g.mes, paga, como, con, coalesce(m.monto, 0)
        );
      end if;
      continue;
    end if;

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

create or replace function public.soltar_filas(p_gasto uuid, p_sacar boolean)
returns void
language plpgsql
set search_path = ''
as $$
declare
  f public.movimientos;
  p public.planes_de_cuotas;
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
    if pago and (p_sacar or public.llego_solo(f.owner_id, f.id, f.origen)) then
      update public.movimientos v set
        reparto = 'mio', reparto_con = '{}', solo_mio = null, mi_parte = null,
        es_daily = v.es_daily and p_sacar, estado = case when p_sacar then v.estado else 'a_confirmar' end
      where v.id = f.id and v.owner_id = f.owner_id and v.gasto_id = p_gasto;
    else
      delete from public.movimientos v where v.id = f.id and v.owner_id = f.owner_id and v.gasto_id = p_gasto;
    end if;
  end loop;

  for p in
    select v.* from public.planes_de_cuotas v
    join public.gastos_de_grupo g on g.id = v.gasto_id
    join public.miembros m on m.grupo_id = g.grupo_id and m.usuario_id = v.owner_id
    where g.id = p_gasto
    for update of v
  loop
    if p.pagado_por is null and p_sacar then
      update public.planes_de_cuotas v set reparto = 'mio', reparto_con = '{}', mi_parte = null
      where v.id = p.id and v.owner_id = p.owner_id and v.gasto_id = p_gasto;
      continue;
    end if;
    if p.pagado_por is null and public.llego_solo(p.owner_id, p.id, p.origen) then
      -- a Confirmaciones vuelve como llegó: el pago entero, con las cuotas en el nombre
      perform public.mudar_fila(p_gasto, p.owner_id, false);
      update public.movimientos v set
        descripcion = format('%s (%s cuotas)', p.descripcion, p.cantidad), reparto = 'mio', reparto_con = '{}',
        solo_mio = null, mi_parte = null, es_daily = false, estado = 'a_confirmar'
      where v.id = p.id and v.owner_id = p.owner_id and v.gasto_id = p_gasto;
    else
      delete from public.planes_de_cuotas v where v.id = p.id and v.owner_id = p.owner_id and v.gasto_id = p_gasto;
    end if;
    insert into public.papelera (tabla, fila_id, owner_id, fila)
    values ('planes_de_cuotas', p.id, p.owner_id, to_jsonb(p))
    on conflict (owner_id, tabla, fila_id) do update set fila = excluded.fila, borrada_at = excluded.borrada_at;
  end loop;
end;
$$;

-- 3. Lo que llama la app ----------------------------------------------------------------------------------------------------------

-- Suma `p_cantidad`: 1, una vez; más, cuotas, que entran de a una por mes desde `p_mes`. En cuotas no va al Daily ni lleva «Solo
-- mío». `p_movimiento` puede ser también una compra en cuotas tuya, y ahí `p_mes` puede ser de antes del arranque.
drop function public.guardar_gasto(uuid, uuid, integer, text, date, time, numeric, text, uuid, text, boolean, jsonb, uuid, uuid, text, text, boolean);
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
  p_repetido boolean default false,
  p_cantidad integer default 1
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
  mi_plan public.planes_de_cuotas;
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
  if p_cantidad is null or p_cantidad not in (1, 2, 3, 6, 9, 12, 18, 24) or (p_cantidad > 1 and p_es_daily) then
    raise exception 'cuotas' using errcode = 'PT422';
  end if;
  -- de una compra que ya estaba en curso cuentan las cuotas desde el arranque: alcanza con que quede alguna
  if to_char(to_date(p_mes, 'YYYY-MM') + make_interval(months => p_cantidad - 1), 'YYYY-MM')
    < (select r.desde from public.grupos r where r.id = p_grupo) then
    raise exception 'antes_del_arranque' using errcode = 'PT422';
  end if;
  if jsonb_typeof(p_partes) is distinct from 'array'
    or (
      select count(*) <> count(distinct x.miembro)
        or sum(x.monto) is distinct from p_total
        or bool_or(
          m.id is null
          or not coalesce(public.importe_valido(x.monto, p_moneda), false)
          or (x.solo is not null and p_cantidad > 1)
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
        if p_pagado_por <> mi and public.llego_solo(yo, mio.id, mio.origen) then
          raise exception 'vino_del_banco' using errcode = 'PT409';
        end if;
      else
        -- o una compra en cuotas tuya
        select * into mi_plan from public.planes_de_cuotas v where v.id = p_movimiento and v.owner_id = yo for update;
        if found then
          if exists (select 1 from public.gastos_de_grupo x where x.id = mi_plan.gasto_id and x.borrado_at is null) then
            raise exception 'ya_en_el_grupo' using errcode = 'PT409', detail = mi_plan.gasto_id::text;
          end if;
          if p_pagado_por <> mi and public.llego_solo(yo, mi_plan.id, mi_plan.origen) then
            raise exception 'vino_del_banco' using errcode = 'PT409';
          end if;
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
      id, grupo_id, descripcion, fecha, hora, total, moneda, pagado_por, mes, es_daily, cantidad
    ) values (
      p_id, p_grupo, btrim(p_descripcion), p_fecha, p_hora, p_total, p_moneda, p_pagado_por, p_mes, p_es_daily, p_cantidad
    );
  else
    if p_pagado_por <> g.pagado_por then
      -- la plata salió de la cuenta de quien pagó: no puede pasar a haberlo pagado otro
      if exists (
        select 1 from (
          select v.owner_id, v.id, v.origen from public.movimientos v where v.gasto_id = p_id
          union all
          select v.owner_id, v.id, v.origen from public.planes_de_cuotas v where v.gasto_id = p_id
        ) v
        join public.miembros m on m.id = g.pagado_por and m.usuario_id = v.owner_id
        where public.llego_solo(v.owner_id, v.id, v.origen)
      ) then
        raise exception 'vino_del_banco' using errcode = 'PT409';
      end if;
    end if;
    antes := public.lo_compartido(p_id);
    update public.gastos_de_grupo x set
      descripcion = btrim(p_descripcion), fecha = p_fecha, hora = p_hora, total = p_total, moneda = p_moneda,
      pagado_por = p_pagado_por, mes = p_mes, es_daily = p_es_daily, cantidad = p_cantidad
    where x.id = p_id;
    delete from public.partes p where p.gasto_id = p_id;
  end if;
  insert into public.partes (gasto_id, miembro_id, grupo_id, monto, solo)
  select p_id, x.miembro, p_grupo, x.monto, x.solo
  from jsonb_to_recordset(p_partes) x (miembro uuid, monto numeric, solo numeric);

  if mio.id is not null then
    update public.movimientos v set gasto_id = p_id where v.id = mio.id and v.owner_id = yo;
  elsif mi_plan.id is not null then
    update public.planes_de_cuotas v set
      gasto_id = p_id,
      -- lo que ya se había dividido antes del grupo sigue en la cuenta de antes
      antes_hasta = case when v.pagado_por is not null or v.reparto <> 'mio' then (
        select case when v.primer_mes < r.desde
          then to_char(to_date(r.desde, 'YYYY-MM') - interval '1 month', 'YYYY-MM') end
        from public.grupos r where r.id = p_grupo
      ) end
    where v.id = mi_plan.id and v.owner_id = yo;
  end if;
  perform public.sincronizar_gasto(p_id, case when mio.id is null and mi_plan.id is null then p_movimiento end);
  update public.movimientos v set
    nota = p_nota,
    medio_id = case when v.pagado_por is null then p_medio end,
    canal = case when v.pagado_por is null then p_canal end
  where v.owner_id = yo and v.gasto_id = p_id;
  update public.planes_de_cuotas v set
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

create or replace function public.restaurar_gasto(p_id uuid)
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
    if exists (select 1 from public.movimientos v where v.owner_id = m.usuario_id and v.gasto_id = p_id)
      or exists (select 1 from public.planes_de_cuotas v where v.owner_id = m.usuario_id and v.gasto_id = p_id) then
      -- quedó suelta y nadie la tocó: vuelve a ser la del grupo
      delete from public.papelera y
      where y.owner_id = m.usuario_id and y.tabla in ('movimientos', 'planes_de_cuotas')
        and y.fila ->> 'gasto_id' = p_id::text;
      continue;
    end if;
    select * into x from public.papelera y
    where y.owner_id = m.usuario_id and y.tabla in ('movimientos', 'planes_de_cuotas')
      and y.fila ->> 'gasto_id' = p_id::text
    order by y.borrada_at desc limit 1;
    if found and not exists (select 1 from public.movimientos v where v.id = x.fila_id)
      and not exists (select 1 from public.planes_de_cuotas v where v.id = x.fila_id) then
      x.fila := x.fila || jsonb_build_object(
        'gasto_id', p_id, 'pagado_por', null, 'reparto', 'mio', 'reparto_con', '[]'::jsonb, 'solo_mio', null);
      if x.tabla = 'planes_de_cuotas' then
        insert into public.planes_de_cuotas
        select (jsonb_populate_record(null::public.planes_de_cuotas, x.fila)).*;
      else
        insert into public.movimientos select (jsonb_populate_record(null::public.movimientos, x.fila)).*;
      end if;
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

create or replace function public.ligar_pago(p_gasto uuid, p_movimiento uuid)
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
  era_plan public.planes_de_cuotas;
begin
  mi := public.entrar_al_grupo((select x.grupo_id from public.gastos_de_grupo x where x.id = p_gasto));
  select * into strict g from public.gastos_de_grupo x where x.id = p_gasto;
  if g.borrado_at is not null then
    raise exception 'borrado' using errcode = 'PT409';
  end if;
  select * into era from public.movimientos v where v.gasto_id = p_gasto and v.owner_id = yo for update;
  select * into era_plan from public.planes_de_cuotas v where v.gasto_id = p_gasto and v.owner_id = yo for update;
  if g.pagado_por <> mi or (era.id is null and era_plan.id is null) then
    raise exception 'no_pagaste' using errcode = 'PT409';
  end if;
  select * into llego from public.movimientos v where v.id = p_movimiento and v.owner_id = yo for update;
  if llego.id is null or llego.tipo <> 'gasto' or llego.operacion_id is not null or llego.pagado_por is not null then
    raise exception 'no_encontrado' using errcode = 'PT404';
  end if;
  if llego.id = era.id or public.llego_solo(yo, coalesce(era.id, era_plan.id), coalesce(era.origen, era_plan.origen))
    or exists (select 1 from public.gastos_de_grupo x where x.id = llego.gasto_id and x.borrado_at is null) then
    raise exception 'ya_en_el_grupo' using errcode = 'PT409', detail = p_gasto::text;
  end if;
  if llego.monto <> g.total or llego.moneda <> g.moneda then
    raise exception 'importe' using errcode = 'PT422';
  end if;
  delete from public.movimientos v where v.id = era.id and v.owner_id = yo and v.gasto_id = p_gasto;
  delete from public.planes_de_cuotas v where v.id = era_plan.id and v.owner_id = yo and v.gasto_id = p_gasto;
  delete from public.papelera x
  where x.owner_id = yo and x.tabla in ('movimientos', 'planes_de_cuotas') and x.fila_id in (era.id, era_plan.id);
  update public.movimientos v set
    gasto_id = p_gasto, nota = coalesce(era.nota, era_plan.nota, llego.nota),
    medio_id = coalesce(llego.medio_id, era.medio_id, era_plan.medio_id),
    canal = coalesce(llego.canal, era.canal, era_plan.canal)
  where v.id = llego.id and v.owner_id = yo;
  perform public.sincronizar_gasto(p_gasto);
  update public.planes_de_cuotas v set antes_hasta = era_plan.antes_hasta
  where v.id = llego.id and v.owner_id = yo and era_plan.antes_hasta is not null;
end;
$$;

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
  if raiz.tabla in ('movimientos', 'planes_de_cuotas') and raiz.fila ->> 'mi_parte' is not null and exists (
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
    using case when x.tabla in ('movimientos', 'planes_de_cuotas') then x.fila || '{"gasto_id": null}' else x.fila end;
  end loop;
end;
$$;

drop function public.vino_del_banco(public.movimientos);

-- 4. Quién puede llamar qué ----------------------------------------------------------------------------------------------------------

revoke execute on function public.llego_solo(uuid, uuid, text), public.mudar_fila(uuid, uuid, boolean)
from public, anon, authenticated;
revoke execute on function public.guardar_gasto(uuid, uuid, integer, text, date, time, numeric, text, uuid, text, boolean, jsonb, uuid, uuid, text, text, boolean, integer) from public, anon;
grant execute on function public.guardar_gasto(uuid, uuid, integer, text, date, time, numeric, text, uuid, text, boolean, jsonb, uuid, uuid, text, text, boolean, integer) to authenticated;
