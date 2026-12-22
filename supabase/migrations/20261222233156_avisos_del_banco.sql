-- Lo que se leyó de cada aviso del banco (worker/mails/): la app los lista al conectar y en el panel del banco, también los
-- que no sumaron nada (ya estaban cargados, no eran un pago). Lo escribe el Worker; al desconectar se van con la dirección.
create table public.avisos_del_banco (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.buzones (owner_id) on delete cascade,
  llego_at timestamptz not null default now(),
  -- Lo reenvió la persona, no el filtro.
  a_mano boolean not null default false,
  resultado text not null
    check (resultado in ('a_confirmar', 'fijo', 'repetido', 'ignorado', 'otro', 'sin_leer')),
  -- El pago, si se leyó.
  nombre text,
  fecha date,
  monto numeric,
  moneda text,
  check ((fecha is null) = (monto is null) and (monto is null) = (moneda is null))
);
create index avisos_del_banco_ultimos on public.avisos_del_banco (owner_id, llego_at desc);

alter table public.avisos_del_banco enable row level security;
create policy "avisos_del_banco: solo el dueño" on public.avisos_del_banco for select to authenticated
  using (owner_id = (select auth.uid()));
grant select on public.avisos_del_banco to authenticated;
grant select, insert, delete on public.avisos_del_banco to service_role;
