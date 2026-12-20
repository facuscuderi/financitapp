-- Contratos de alquiler: cuánto dura cada contrato, desde qué mes y cada cuántos meses ajusta (y por qué índice).
-- Van colgados del fijo que pagan (el alquiler); un fijo puede tener varios contratos uno detrás del otro.
-- Los montos siguen en `fijo_montos`: el contrato solo dice cuándo toca ajustar y cuándo vence.

create table public.contratos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fijo_id uuid not null references public.fijos (id) on delete cascade,
  desde public.mes not null,
  meses integer not null check (meses between 1 and 120),
  ajuste_cada integer check (ajuste_cada between 1 and 24),
  indice text not null default 'IPC' check (length(btrim(indice)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contratos_unico unique (fijo_id, desde)
);

create index contratos_owner_idx on public.contratos (owner_id);

alter table public.contratos enable row level security;
create policy "contratos: solo el dueño" on public.contratos for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger contratos_updated_at before update on public.contratos
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.contratos to authenticated;
grant select, insert, update, delete on public.contratos to service_role;
