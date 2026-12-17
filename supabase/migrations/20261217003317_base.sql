-- Base: tipos compartidos, monedas, perfil del usuario y helpers.
-- Convenciones (las mismas del motor en src/domain):
--   * Plata en `importe` (numeric) con su moneda al lado. Nunca float. El front lee con `::text`
--     (PostgREST: select=monto::text) y lo pasa a `money(valor, moneda)`.
--   * Meses de impacto como texto 'AAAA-MM' (tipo `Mes` del motor). Fechas como `date`.
--   * Cada tabla del usuario tiene `owner_id` (default auth.uid()) y RLS por dueño: la app es de un
--     solo usuario hoy, pero queda lista para que Agos tenga su cuenta.
--   * "Vos" no es una fila de `personas`: `pagado_por` null = lo pagaste vos.

create domain public.mes as text
  check (value ~ '^\d{4}-(0[1-9]|1[0-2])$');

create domain public.importe as numeric(24, 8);

create domain public.cantidad as numeric(38, 12);

-- Catálogo de monedas (global, solo lectura para el usuario).
create table public.monedas (
  codigo text primary key check (codigo ~ '^[A-Z0-9]{2,10}$'),
  nombre text not null,
  decimales smallint not null check (decimales between 0 and 12),
  es_cripto boolean not null default false
);

insert into public.monedas (codigo, nombre, decimales, es_cripto) values
  ('ARS', 'Peso argentino', 2, false),
  ('USD', 'Dólar', 2, false),
  ('USDT', 'Tether', 6, true),
  ('BTC', 'Bitcoin', 8, true),
  ('NEXO', 'Nexo', 8, true);

alter table public.monedas enable row level security;

create policy "monedas: lectura" on public.monedas
  for select to authenticated using (true);

-- updated_at automático.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Perfil: uno por usuario de Auth, se crea solo al registrarse.
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text,
  -- Moneda en la que se ven los totales por defecto.
  moneda_vista text not null default 'ARS' references public.monedas (codigo),
  -- Categoría del monotributo, para el tope en Freelance.
  monotributo_categoria text check (monotributo_categoria ~ '^[A-K]$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.perfiles enable row level security;

create policy "perfiles: el propio" on public.perfiles
  for select to authenticated using (id = (select auth.uid()));

create policy "perfiles: editar el propio" on public.perfiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create trigger perfiles_updated_at before update on public.perfiles
  for each row execute function public.set_updated_at();

create function public.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.crear_perfil() from public, anon, authenticated;

create trigger auth_users_crear_perfil after insert on auth.users
  for each row execute function public.crear_perfil();
