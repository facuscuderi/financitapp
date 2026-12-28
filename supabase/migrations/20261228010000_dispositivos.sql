-- Avisos push, etapa 1 (docs/plan-avisos.md): en qué navegadores y teléfonos los activó cada persona.
create table public.dispositivos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  -- La dirección que da el navegador para mandarle avisos. Funciona como una llave: la app no la puede leer, solo el Worker, que
  -- le hace un pedido. Por eso vale solo si es de Apple, Google, Mozilla o Microsoft.
  endpoint text not null unique check (
    length(endpoint) <= 2000
    and endpoint ~ '^https://(([a-z0-9-]+\.)*push\.apple\.com|fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[!-~]+$'
  ),
  -- Las dos claves con que se cifra lo que se le manda, en base64url.
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  -- «iPhone», «Chrome en Mac».
  nombre text not null check (nombre = btrim(nombre) and length(nombre) between 1 and 60),
  -- Cuándo salió el último aviso a este dispositivo.
  ultimo_at timestamptz,
  created_at timestamptz not null default now()
);
create index dispositivos_owner_idx on public.dispositivos (owner_id);

alter table public.dispositivos enable row level security;
revoke all on public.dispositivos from anon, authenticated;
-- Ni el endpoint ni las claves: la app muestra el nombre y las fechas. Se da de alta solo con `guardar_dispositivo`.
grant select (id, nombre, ultimo_at, created_at), delete on public.dispositivos to authenticated;
grant select, insert, update, delete on public.dispositivos to service_role;

create policy "dispositivos: ver los propios" on public.dispositivos
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "dispositivos: sacar los propios" on public.dispositivos
  for delete to authenticated using (owner_id = (select auth.uid()));

-- Da de alta este navegador a nombre de quien llama y devuelve su id. Si esa dirección era de otra cuenta (la misma compu, otra
-- persona), pasa a ser de esta: nunca queda en las dos. `p_reemplaza`: el dispositivo que era antes, si el navegador cambió de dirección.
create function public.guardar_dispositivo(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_nombre text,
  p_reemplaza uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  yo uuid := (select auth.uid());
  nuevo uuid;
begin
  if yo is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  delete from public.dispositivos where id = p_reemplaza and owner_id = yo and endpoint <> p_endpoint;
  insert into public.dispositivos as d (owner_id, endpoint, p256dh, auth, nombre)
  values (yo, p_endpoint, p_p256dh, p_auth, p_nombre)
  on conflict (endpoint) do update set
    -- de otra cuenta: empieza de cero, con otro id
    id = case when d.owner_id = yo then d.id else gen_random_uuid() end,
    ultimo_at = case when d.owner_id = yo then d.ultimo_at end,
    created_at = case when d.owner_id = yo then d.created_at else now() end,
    owner_id = yo,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    nombre = excluded.nombre
  returning d.id into nuevo;
  return nuevo;
end;
$$;
revoke execute on function public.guardar_dispositivo(text, text, text, text, uuid) from public, anon;
grant execute on function public.guardar_dispositivo(text, text, text, text, uuid) to authenticated;
