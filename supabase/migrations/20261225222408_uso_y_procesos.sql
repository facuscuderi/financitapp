-- Lo que mira el panel de administración (docs/plan-admin.md): qué pantallas usa cada persona y cómo viene cada tarea
-- automática. Ninguna de las dos se lee desde la app: no tienen permisos para `authenticated` ni política.

-- Cuántas veces abrió cada pantalla, por día y dispositivo. Una fila por combinación, sin montos ni nombres: `pantalla`
-- es el id del menú («inversiones»), nunca la dirección (que lleva tickers y nombres de personas).
create table public.uso (
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- El día en Argentina.
  dia date not null,
  pantalla text not null check (pantalla ~ '^[a-z][a-z-]{1,29}$'),
  dispositivo text not null check (dispositivo in ('telefono', 'compu')),
  veces integer not null default 1 check (veces > 0),
  ultima_at timestamptz not null default now(),
  primary key (owner_id, dia, pantalla, dispositivo)
);
create index uso_dia_idx on public.uso (dia);

alter table public.uso enable row level security;
revoke all on public.uso from anon, authenticated;
grant select, insert, update, delete on public.uso to service_role;

-- Suma una vez a lo de hoy de quien llama. Es la única forma de escribir `uso` desde la app.
create function public.registrar_uso(p_pantalla text, p_dispositivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
begin
  if yo is null then
    return;
  end if;
  insert into public.uso (owner_id, dia, pantalla, dispositivo)
  values (yo, (now() at time zone 'America/Argentina/Buenos_Aires')::date, p_pantalla, p_dispositivo)
  on conflict (owner_id, dia, pantalla, dispositivo)
  do update set veces = public.uso.veces + 1, ultima_at = now();
end;
$$;
revoke execute on function public.registrar_uso(text, text) from public, anon;
grant execute on function public.registrar_uso(text, text) to authenticated;

-- La última pasada de cada tarea del Worker (worker/procesos.ts). Binance no está: ya deja la suya en `sincronizaciones`.
create table public.procesos (
  nombre text primary key check (nombre in ('precios', 'cierre', 'nexo', 'mercado_pago')),
  ultima_at timestamptz not null,
  -- La última que salió sin fallas. Null: todavía ninguna.
  ultima_ok_at timestamptz,
  -- Qué falló en la última; vacío si salió bien.
  fallas text[] not null default '{}'
);

alter table public.procesos enable row level security;
revoke all on public.procesos from anon, authenticated;
grant select, insert, update on public.procesos to service_role;
