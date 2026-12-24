-- Cómo viene cada plataforma que se sincroniza sola (hoy, Binance: worker/binance/): cuándo estuvo al día por última vez y
-- qué hay para revisar (el saldo no cierra, un retiro sin destino). Lo escribe el Worker; la app lo muestra en Integraciones.
create table public.sincronizaciones (
  owner_id uuid not null references auth.users (id) on delete cascade,
  origen text not null check (origen in ('binance')),
  -- La última pasada que leyó todo. Null: todavía ninguna.
  al_dia_at timestamptz,
  avisos text[] not null default '{}',
  primary key (owner_id, origen)
);

alter table public.sincronizaciones enable row level security;
create policy "sincronizaciones: solo el dueño" on public.sincronizaciones for select to authenticated
  using (owner_id = (select auth.uid()));
grant select on public.sincronizaciones to authenticated;
grant select, insert, update on public.sincronizaciones to service_role;
