-- Bancos y billeteras: cada cuenta con su moneda y el saldo que tenía cada día que lo cargaste.
-- No es un libro de movimientos: el saldo se anota a mano («Al día»), y el de una fecha es el último
-- cargado hasta ese día. Con el historial sale la evolución del patrimonio.
-- No son las plataformas de inversión (su efectivo sale de las operaciones) ni la cuenta con una
-- persona (`personas.cuenta`). El monto de un saldo va en la moneda de su cuenta, como `fijo_montos`.

create table public.cuentas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) > 0),
  tipo text not null check (tipo in ('banco', 'billetera')),
  moneda text not null default 'ARS' references public.monedas (codigo),
  orden integer not null default 0,
  -- Borrar la saca de hoy en adelante; sus saldos viejos quedan para la evolución.
  borrada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cuentas_owner_idx on public.cuentas (owner_id);

create table public.saldos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cuenta_id uuid not null references public.cuentas (id) on delete cascade,
  fecha date not null,
  -- Puede ser negativo: un descubierto.
  monto public.importe not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Uno por día: cargar otro el mismo día lo corrige.
  constraint saldos_unico unique (cuenta_id, fecha)
);

create index saldos_owner_idx on public.saldos (owner_id);

alter table public.cuentas enable row level security;
create policy "cuentas: solo el dueño" on public.cuentas for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger cuentas_updated_at before update on public.cuentas
  for each row execute function public.set_updated_at();

alter table public.saldos enable row level security;
create policy "saldos: solo el dueño" on public.saldos for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger saldos_updated_at before update on public.saldos
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.cuentas to authenticated;
grant select, insert, update, delete on public.cuentas to service_role;
grant select, insert, update, delete on public.saldos to authenticated;
grant select, insert, update, delete on public.saldos to service_role;
