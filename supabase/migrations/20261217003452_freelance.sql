-- Freelance: clientes y facturas. El ingreso del mes sale de las facturas cobradas (por fecha de
-- cobro); no se duplica como movimiento. El monotributo es un fijo (grupo impuestos), no se
-- descuenta acá.

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) > 0),
  pais text,
  borrado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index clientes_owner_idx on public.clientes (owner_id);

create table public.facturas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cliente_id uuid not null references public.clientes (id),
  -- C: en pesos. E: al exterior, en dólares.
  tipo text not null check (tipo in ('C', 'E')),
  numero integer not null check (numero > 0),
  descripcion text,
  fecha date not null,
  -- Null: todavía no la cobraste.
  fecha_cobro date,
  monto public.importe not null check (monto > 0),
  moneda text not null references public.monedas (codigo),
  -- Factura E: el dólar al que la cobraste.
  tipo_cambio numeric(20, 6) check (tipo_cambio > 0),
  -- Dónde entró la plata.
  medio_id uuid references public.medios_de_pago (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint facturas_moneda_segun_tipo check (
    (tipo = 'C' and moneda = 'ARS') or (tipo = 'E' and moneda = 'USD')
  ),
  constraint facturas_cambio_solo_e check (tipo = 'E' or tipo_cambio is null),
  constraint facturas_cobro_despues check (fecha_cobro is null or fecha_cobro >= fecha),
  constraint facturas_numero_unico unique (owner_id, tipo, numero)
);

create index facturas_owner_cobro_idx on public.facturas (owner_id, fecha_cobro);
create index facturas_cliente_idx on public.facturas (cliente_id);
create index facturas_medio_idx on public.facturas (medio_id);

do $$
declare
  t text;
begin
  foreach t in array array['clientes', 'facturas'] loop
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
