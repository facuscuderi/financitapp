-- Inversiones: plataformas, catálogo de activos, operaciones. Mercado: cotizaciones del dólar y
-- precios de cierre por día (los escriben los workers con la service role; el usuario solo lee).
--
-- El efectivo dentro de cada plataforma no es una tabla: sale de las operaciones (depósitos,
-- ventas, cobros, menos compras, retiros y comisiones). Vender para rotar no es ingreso; solo un
-- retiro explícito sale de inversiones (venta "la retirás" → movimiento de ingreso ligado).

-- Catálogo global de activos (CEDEARs, acciones, FCI, bonos, cripto).
create table public.activos (
  id uuid primary key default gen_random_uuid(),
  ticker text not null check (length(btrim(ticker)) > 0),
  nombre text not null,
  clase text not null check (clase in ('cedear', 'accion', 'fci', 'bono', 'on', 'cripto', 'stable')),
  -- Moneda en la que cotiza el precio que guardamos.
  moneda text not null references public.monedas (codigo),
  logo_url text,
  -- Ids en cada proveedor: {"data912": "META", "coingecko": "bitcoin", "argentinadatos": "…"}.
  ids_proveedor jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint activos_ticker_unico unique (ticker, clase)
);

create table public.plataformas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) > 0),
  tipo text not null check (tipo in ('tradicional', 'cripto')),
  orden integer not null default 0,
  borrada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index plataformas_owner_idx on public.plataformas (owner_id);

create table public.operaciones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plataforma_id uuid not null references public.plataformas (id),
  tipo text not null check (
    tipo in (
      'compra', 'venta', 'dividendo', 'interes', 'cupon', 'comision',
      'deposito', 'retiro', 'transferencia'
    )
  ),
  fecha date not null,
  -- Null en depósitos, retiros y pases de efectivo.
  activo_id uuid references public.activos (id),
  -- Compra/venta; interés en especie (Nexo); pase de un activo entre plataformas.
  cantidad public.cantidad check (cantidad > 0),
  -- Compra/venta: bruto (precio × cantidad), sin la comisión. Resto: lo cobrado, pagado o movido.
  monto public.importe not null check (monto >= 0),
  moneda text not null references public.monedas (codigo),
  comision public.importe check (comision >= 0),
  -- Pase a otra plataforma.
  plataforma_destino_id uuid references public.plataformas (id),
  -- MEP/CCL de la operación cuando el export lo trae (Balanz).
  tipo_cambio numeric(20, 6) check (tipo_cambio > 0),
  origen text not null default 'manual' check (origen in ('manual', 'balanz', 'nexo', 'binance')),
  -- Id externo para no duplicar (nro de orden de Balanz, Transaction ID de Nexo).
  origen_ref text,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint operaciones_compra_venta check (
    tipo not in ('compra', 'venta') or (activo_id is not null and cantidad is not null)
  ),
  constraint operaciones_cobro_con_activo check (
    tipo not in ('dividendo', 'interes', 'cupon') or activo_id is not null
  ),
  constraint operaciones_transferencia check (
    (tipo = 'transferencia') = (plataforma_destino_id is not null)
  ),
  constraint operaciones_destino_distinto check (plataforma_destino_id <> plataforma_id),
  constraint operaciones_origen_unico unique (owner_id, origen, origen_ref)
);

create index operaciones_owner_fecha_idx on public.operaciones (owner_id, fecha);
create index operaciones_plataforma_idx on public.operaciones (plataforma_id);
create index operaciones_destino_idx on public.operaciones (plataforma_destino_id);
create index operaciones_activo_idx on public.operaciones (activo_id);

-- Una venta que retirás (o un retiro) genera el ingreso del mes en finanzas personales.
alter table public.movimientos
  add column operacion_id uuid references public.operaciones (id) on delete cascade;

alter table public.movimientos add constraint movimientos_operacion_es_ingreso check (
  operacion_id is null or (tipo = 'ingreso' and origen = 'inversiones')
);

create unique index movimientos_operacion_idx on public.movimientos (operacion_id);

-- Cotizaciones por día (histórico desde 2018 y la del día). `tasa`: cuántos `a` vale 1 `de`.
create table public.cotizaciones (
  tipo text not null check (tipo in ('mep', 'ccl', 'oficial', 'blue', 'tarjeta', 'cripto')),
  de text not null references public.monedas (codigo),
  a text not null references public.monedas (codigo),
  fecha date not null,
  tasa numeric(30, 12) not null check (tasa > 0),
  fuente text not null,
  actualizada_at timestamptz not null default now(),
  primary key (tipo, de, a, fecha),
  constraint cotizaciones_distintas check (de <> a)
);

-- Precio de cierre de cada activo por día. El precio en vivo vive en el cache del Worker.
create table public.precios (
  activo_id uuid not null references public.activos (id) on delete cascade,
  fecha date not null,
  precio numeric(30, 12) not null check (precio > 0),
  moneda text not null references public.monedas (codigo),
  fuente text not null,
  actualizada_at timestamptz not null default now(),
  primary key (activo_id, fecha)
);

-- Tablas del usuario: solo el dueño.
do $$
declare
  t text;
begin
  foreach t in array array['plataformas', 'operaciones'] loop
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

-- Datos de mercado: lectura para cualquier usuario logueado; escriben los workers (service role).
alter table public.activos enable row level security;
alter table public.cotizaciones enable row level security;
alter table public.precios enable row level security;

create policy "activos: lectura" on public.activos for select to authenticated using (true);
create policy "cotizaciones: lectura" on public.cotizaciones for select to authenticated using (true);
create policy "precios: lectura" on public.precios for select to authenticated using (true);

create trigger activos_updated_at before update on public.activos
  for each row execute function public.set_updated_at();
