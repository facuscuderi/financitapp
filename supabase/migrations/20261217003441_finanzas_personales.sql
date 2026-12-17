-- Finanzas personales: personas, medios de pago, cierres de tarjeta, movimientos (daily, únicos del
-- mes, ingresos y la bandeja "A confirmar"), fijos con su historial de montos, planes de cuotas y
-- pagos entre personas para saldar cuentas.
--
-- Reparto (igual al tipo `Reparto` del motor): `reparto` + `reparto_con` (ids de personas).
--   mio     → reparto_con vacío
--   mitad   → 0 o 1 persona (0 cuando la pagó la otra persona: la mitad es con quien pagó)
--   otro    → 1 persona: es entero de ella
--   varios  → 1 o más personas, además de vos (partes iguales)
-- El monto de cada parte no se guarda: lo calcula el motor (`repartir`), así nunca se desfasa.

-- Personas con las que compartís gastos.
create table public.personas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) > 0),
  -- En qué pestaña vive su cuenta: familia (Agustina, Yami) o propia (Agos). Null: sin cuenta.
  cuenta text check (cuenta in ('familia', 'propia')),
  -- Si su parte del daily suma a la cuenta. Agos: no (el daily lo manejan en otra app).
  daily_suma_a_cuenta boolean not null default true,
  -- La persona de los botones rápidos ("Mitad con Agos").
  boton_rapido boolean not null default false,
  orden integer not null default 0,
  borrada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index personas_owner_idx on public.personas (owner_id);
create unique index personas_un_boton_rapido on public.personas (owner_id)
  where boton_rapido and borrada_at is null;

-- Medios de pago y cuentas: Mercado Pago, MODO, Santander, Visa Galicia, efectivo…
create table public.medios_de_pago (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) > 0),
  tipo text not null check (
    tipo in ('debito', 'saldo', 'transferencia', 'efectivo', 'debito_automatico', 'credito')
  ),
  banco text,
  -- Solo crédito: día de cierre por defecto (Visa 24, Master 22) y de vencimiento.
  dia_cierre smallint check (dia_cierre between 1 and 31),
  dia_vencimiento smallint check (dia_vencimiento between 1 and 31),
  orden integer not null default 0,
  borrado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint medios_cierre_solo_credito check ((tipo = 'credito') = (dia_cierre is not null)),
  constraint medios_vencimiento_solo_credito check (tipo = 'credito' or dia_vencimiento is null)
);

create index medios_de_pago_owner_idx on public.medios_de_pago (owner_id);

-- Calendario del banco: el cierre real de un mes pisa el día por defecto de la tarjeta.
create table public.cierres_de_tarjeta (
  medio_id uuid not null references public.medios_de_pago (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mes public.mes not null,
  cierre date not null,
  vencimiento date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (medio_id, mes),
  constraint cierres_vence_despues check (vencimiento is null or vencimiento > cierre)
);

create index cierres_de_tarjeta_owner_idx on public.cierres_de_tarjeta (owner_id);

-- Movimientos de un solo pago: daily, únicos del mes, ingresos, y lo que llega a "A confirmar".
create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('gasto', 'ingreso')),
  descripcion text not null check (length(btrim(descripcion)) > 0),
  fecha date not null,
  hora time,
  monto public.importe not null check (monto > 0),
  moneda text not null default 'ARS' references public.monedas (codigo),
  -- Con qué pagaste (o dónde entró un ingreso). Null si pagó otra persona.
  medio_id uuid references public.medios_de_pago (id),
  -- Null: lo pagaste vos.
  pagado_por uuid references public.personas (id),
  reparto text not null default 'mio' check (reparto in ('mio', 'mitad', 'otro', 'varios')),
  reparto_con uuid[] not null default '{}',
  -- Va al Daily (se decide por movimiento: una transferencia no siempre es daily).
  es_daily boolean not null default false,
  -- Mes en que suma, calculado con el motor (`mesDeImpacto`) al cargar y guardado.
  mes_impacto public.mes not null,
  estado text not null default 'confirmado' check (estado in ('confirmado', 'a_confirmar')),
  -- De dónde vino: carga manual, mail de MP/MODO/Santander, atajo de Apple Pay, el sheet viejo, o
  -- un retiro de inversiones (ver `operacion_id`, que se suma con las operaciones).
  origen text not null default 'manual' check (
    origen in ('manual', 'mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'sheet', 'inversiones')
  ),
  -- Id externo para no duplicar al reimportar (id de mail, de transacción, fila del sheet).
  origen_ref text,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint movimientos_reparto_valido check (
    case reparto
      when 'mio' then cardinality(reparto_con) = 0
      when 'otro' then cardinality(reparto_con) = 1
      when 'mitad' then cardinality(reparto_con) <= 1
      else cardinality(reparto_con) >= 1
    end
  ),
  constraint movimientos_medio_o_otra_persona check (pagado_por is null or medio_id is null),
  constraint movimientos_daily_es_gasto check (not es_daily or tipo = 'gasto'),
  constraint movimientos_origen_unico unique (owner_id, origen, origen_ref)
);

create index movimientos_owner_mes_idx on public.movimientos (owner_id, mes_impacto);
create index movimientos_owner_fecha_idx on public.movimientos (owner_id, fecha desc);
create index movimientos_a_confirmar_idx on public.movimientos (owner_id)
  where estado = 'a_confirmar';
create index movimientos_medio_idx on public.movimientos (medio_id);
create index movimientos_pagado_por_idx on public.movimientos (pagado_por);
create index movimientos_reparto_con_idx on public.movimientos using gin (reparto_con);

-- Recurrentes y fijos (Vivir solo, clubes, impuestos, suscripciones) y también ingresos fijos
-- como el sueldo.
create table public.fijos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null default 'gasto' check (tipo in ('gasto', 'ingreso')),
  descripcion text not null check (length(btrim(descripcion)) > 0),
  -- Los de la casa (alquiler y expensas, servicios de la casa) son Vivir solo.
  grupo text check (
    grupo in ('alquiler_expensas', 'servicios_casa', 'clubes_servicios', 'impuestos', 'suscripciones')
  ),
  moneda text not null default 'ARS' references public.monedas (codigo),
  dia_pago smallint check (dia_pago between 1 and 31),
  medio_id uuid references public.medios_de_pago (id),
  pagado_por uuid references public.personas (id),
  reparto text not null default 'mio' check (reparto in ('mio', 'mitad', 'otro', 'varios')),
  reparto_con uuid[] not null default '{}',
  -- Primer mes que suma y último (null: sigue). Borrar un fijo le pone `hasta`.
  desde public.mes not null,
  hasta public.mes,
  orden integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fijos_grupo_si_es_gasto check ((tipo = 'gasto') = (grupo is not null)),
  constraint fijos_rango check (hasta is null or hasta >= desde),
  constraint fijos_reparto_valido check (
    case reparto
      when 'mio' then cardinality(reparto_con) = 0
      when 'otro' then cardinality(reparto_con) = 1
      when 'mitad' then cardinality(reparto_con) <= 1
      else cardinality(reparto_con) >= 1
    end
  ),
  constraint fijos_medio_o_otra_persona check (pagado_por is null or medio_id is null)
);

create index fijos_owner_idx on public.fijos (owner_id);
create index fijos_medio_idx on public.fijos (medio_id);
create index fijos_pagado_por_idx on public.fijos (pagado_por);

-- Historial de montos de un fijo. Un aumento ("de diciembre en adelante") rige desde su mes hasta
-- el próximo aumento; una factura distinta ("solo diciembre") pisa solo ese mes. Netflix, que
-- cambia todos los meses, carga uno por mes.
create table public.fijo_montos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fijo_id uuid not null references public.fijos (id) on delete cascade,
  mes public.mes not null,
  monto public.importe not null check (monto >= 0),
  solo_ese_mes boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fijo_montos_unico unique (fijo_id, mes, solo_ese_mes)
);

create index fijo_montos_owner_idx on public.fijo_montos (owner_id);

-- Compras en cuotas. Las cuotas no se guardan: salen del motor (`planDeCuotas`) con el total, la
-- cantidad y el primer mes.
create table public.planes_de_cuotas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  descripcion text not null check (length(btrim(descripcion)) > 0),
  fecha_compra date not null,
  total public.importe not null check (total > 0),
  moneda text not null default 'ARS' references public.monedas (codigo),
  cantidad smallint not null check (cantidad in (2, 3, 6, 9, 12, 18, 24)),
  -- Mes de la cuota 1/N (`mesDeImpacto` al cargar). Guardado para que un cambio de cierre después
  -- no corra un plan viejo.
  primer_mes public.mes not null,
  medio_id uuid references public.medios_de_pago (id),
  pagado_por uuid references public.personas (id),
  reparto text not null default 'mio' check (reparto in ('mio', 'mitad', 'otro', 'varios')),
  reparto_con uuid[] not null default '{}',
  origen text not null default 'manual' check (
    origen in ('manual', 'mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'sheet')
  ),
  origen_ref text,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planes_reparto_valido check (
    case reparto
      when 'mio' then cardinality(reparto_con) = 0
      when 'otro' then cardinality(reparto_con) = 1
      when 'mitad' then cardinality(reparto_con) <= 1
      else cardinality(reparto_con) >= 1
    end
  ),
  constraint planes_medio_o_otra_persona check (pagado_por is null or medio_id is null),
  constraint planes_origen_unico unique (owner_id, origen, origen_ref)
);

create index planes_de_cuotas_owner_mes_idx on public.planes_de_cuotas (owner_id, primer_mes);
create index planes_de_cuotas_medio_idx on public.planes_de_cuotas (medio_id);
create index planes_de_cuotas_pagado_por_idx on public.planes_de_cuotas (pagado_por);
create index planes_de_cuotas_reparto_con_idx on public.planes_de_cuotas using gin (reparto_con);

-- Pagos para saldar una cuenta compartida: no son gasto, solo mueven el saldo.
create table public.pagos_entre_personas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  persona_id uuid not null references public.personas (id),
  -- me_paso: la persona te pasó plata; le_pase: vos le pasaste.
  sentido text not null check (sentido in ('me_paso', 'le_pase')),
  monto public.importe not null check (monto > 0),
  moneda text not null default 'ARS' references public.monedas (codigo),
  fecha date not null,
  medio_id uuid references public.medios_de_pago (id),
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index pagos_entre_personas_owner_idx on public.pagos_entre_personas (owner_id, fecha desc);
create index pagos_entre_personas_persona_idx on public.pagos_entre_personas (persona_id);
create index pagos_entre_personas_medio_idx on public.pagos_entre_personas (medio_id);

-- RLS y updated_at: cada tabla, solo su dueño.
do $$
declare
  t text;
begin
  foreach t in array array[
    'personas', 'medios_de_pago', 'cierres_de_tarjeta', 'movimientos', 'fijos', 'fijo_montos',
    'planes_de_cuotas', 'pagos_entre_personas'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))',
      t || ': solo el dueño', t
    );
    execute format(
      'create trigger %I before update on public.%I '
      'for each row execute function public.set_updated_at()',
      t || '_updated_at', t
    );
  end loop;
end;
$$;
