-- Invitaciones para crear una cuenta (docs/plan-multiusuario.md, etapa 4). El registro está cerrado: se entra con una de estas.
-- La persona que invita las ve, pero no las escribe: las crea, las gasta y las cancela el Worker (worker/invitaciones/), que
-- controla que quien invita administre.
create table public.invitaciones (
  id uuid primary key default gen_random_uuid(),
  -- Quien invita.
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- La ficha de esa persona en Configuración. La cuenta que se crea queda ligada a ella.
  persona_id uuid not null,
  -- El mail con que se crea la cuenta: no se puede cambiar al usarla.
  mail text not null check (mail = lower(btrim(mail)) and mail ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' and length(mail) <= 254),
  -- Lo que va en el link. Se borra al usarlo: sirve una sola vez.
  token text unique check (token ~ '^[0-9a-f]{48}$'),
  vence_at timestamptz not null,
  -- Cuándo salió el mail. Null: no salió, queda el link para copiar.
  enviada_at timestamptz,
  usada_at timestamptz,
  -- La cuenta creada. Si esa cuenta se borra, la ficha vuelve a quedar sin cuenta.
  usuario_id uuid unique references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Una por persona: mandarla de nuevo cambia el link, y el anterior deja de servir.
  unique (owner_id, persona_id),
  foreign key (owner_id, persona_id) references public.personas (owner_id, id) on delete cascade
);

alter table public.invitaciones enable row level security;
revoke all on public.invitaciones from anon, authenticated;
grant select on public.invitaciones to authenticated;
grant select, insert, update, delete on public.invitaciones to service_role;

create policy "invitaciones: las propias" on public.invitaciones
  for select to authenticated using (owner_id = (select auth.uid()));
