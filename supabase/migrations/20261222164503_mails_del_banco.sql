-- Mails del banco (worker/mails/): cada persona reenvía los avisos de Santander a una dirección propia de la app.

-- La dirección de cada persona: `clave`@dominio. De quién es un mail sale de la dirección a la que llegó, así que
-- la clave no se adivina ni se elige: 48 bits al azar. Para cambiarla, se borra y se crea otra.
create table public.buzones (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  clave text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
    check (clave ~ '^[0-9a-f]{12}$'),
  -- El pedido de Gmail para reenviar a esta dirección: lo confirma la persona desde la app.
  verificacion_link text check (verificacion_link ~ '^https://mail(-settings)?\.google\.com/mail/vf-'),
  verificacion_codigo text check (verificacion_codigo ~ '^\d+$'),
  verificacion_de text,
  verificacion_at timestamptz,
  -- El último pago que se leyó, y el último aviso que parecía un pago y no se entendió.
  ultimo_at timestamptz,
  sin_leer_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.buzones enable row level security;
create policy "buzones: solo el dueño" on public.buzones for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger buzones_updated_at before update on public.buzones
  for each row execute function public.set_updated_at();

-- Lo demás lo escribe el Worker con la clave secreta.
grant select, delete, insert (owner_id) on public.buzones to authenticated;
grant select, insert, update, delete on public.buzones to service_role;

-- `pagos_mp` pasa a ser la memoria de las dos fuentes: los ids del mail empiezan con 'mail:'. Un mismo pago puede
-- llegar por las dos (Mercado Pago con la Visa de Santander): el segundo apunta al primero.
alter table public.pagos_mp add column repetido_del_pago text;
