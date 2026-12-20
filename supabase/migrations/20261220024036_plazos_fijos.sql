-- Plazos fijos de una plataforma (el fixed term de Nexo). No es una operación: bloquear USDT no
-- cambia la tenencia, que sale de las operaciones como siempre. Es una marca sobre esa tenencia:
-- cuánto queda bloqueado, hasta cuándo y a qué tasa, para estimar lo devengado y el pago al
-- vencimiento. El pago real entra como operación `interes` cuando llega (CSV de Nexo).

create table public.plazos_fijos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plataforma_id uuid not null references public.plataformas (id),
  -- Lo bloqueado (USDT).
  activo_id uuid not null references public.activos (id),
  cantidad public.cantidad not null check (cantidad > 0),
  desde date not null,
  -- Vencimiento: el de Nexo o el día que se desbloqueó.
  hasta date not null,
  -- Tasa anual nominal (APR) como fracción: 0.115 = 11,5 %. Null si no se sabe (los cerrados
  -- que vienen del CSV no la traen; su rendimiento sale de lo que pagaron).
  tasa numeric(8, 6) check (tasa > 0 and tasa < 1),
  -- En qué activo paga el interés: el mismo (en especie) o NEXO. Null si pagó en los dos.
  paga_en_id uuid references public.activos (id),
  origen text not null default 'manual' check (origen in ('manual', 'nexo')),
  -- Transaction ID del Locking Term Deposit.
  origen_ref text,
  nota text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plazos_fijos_fechas check (hasta > desde),
  constraint plazos_fijos_origen_unico unique (owner_id, origen, origen_ref)
);

create index plazos_fijos_owner_idx on public.plazos_fijos (owner_id, hasta);
create index plazos_fijos_plataforma_idx on public.plazos_fijos (plataforma_id);

alter table public.plazos_fijos enable row level security;

create policy "plazos_fijos: solo el dueño" on public.plazos_fijos for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create trigger plazos_fijos_updated_at before update on public.plazos_fijos
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.plazos_fijos to authenticated;
grant select, insert, update, delete on public.plazos_fijos to service_role;
