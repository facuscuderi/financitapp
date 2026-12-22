-- Mercado Pago (worker/mercadopago/): los pagos de la cuenta llegan solos por su API.
--
-- `pagos_mp` es la memoria de lo que ya se leyó: cada pago se procesa una sola vez, así uno que descartaste no
-- vuelve y un fijo que corregiste a mano no se pisa. `mp_reglas` dice qué destinatario es qué fijo.

alter table public.movimientos drop constraint movimientos_origen_check;
alter table public.movimientos add constraint movimientos_origen_check check (
  origen in (
    'manual', 'mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'mercado_pago', 'sheet', 'inversiones'
  )
);

alter table public.planes_de_cuotas drop constraint planes_de_cuotas_origen_check;
alter table public.planes_de_cuotas add constraint planes_de_cuotas_origen_check check (
  origen in (
    'manual', 'mail_mp', 'mail_modo', 'mail_santander', 'apple_pay', 'mercado_pago', 'sheet'
  )
);

create table public.mp_reglas (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- A quién se le paga: 'nombre:edenor', 'usuario:123' (cuenta de MP) o 'cuenta:000…' (CBU o CVU).
  clave text not null check (clave ~ '^(nombre|usuario|cuenta):.+'),
  -- Cómo se llama en Financitapp, si no es un fijo.
  nombre text check (length(btrim(nombre)) > 0),
  fijo_id uuid references public.fijos (id) on delete cascade,
  -- Si el pago pone el importe del mes en el fijo. No en Terapia: el fijo es el neto del reintegro.
  actualiza_monto boolean not null default true,
  -- No es un gasto (plata que pasás a otra cuenta tuya).
  ignorar boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Una cuenta puede cobrar más de un fijo (dos seguros): gana el del importe más parecido.
  constraint mp_reglas_unica unique nulls not distinct (owner_id, clave, fijo_id),
  constraint mp_reglas_dice_algo check (nombre is not null or fijo_id is not null or ignorar)
);

create index mp_reglas_fijo_idx on public.mp_reglas (fijo_id);

create table public.pagos_mp (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 'pago:<id>' (payments/search) o 'salida:<id>' (transferencia a otro banco, del reporte).
  id text not null,
  fecha date not null,
  monto public.importe not null check (monto > 0),
  moneda text not null default 'ARS' references public.monedas (codigo),
  clave text not null,
  resultado text not null check (resultado in ('a_confirmar', 'fijo', 'repetido', 'ignorado')),
  fijo_id uuid references public.fijos (id) on delete set null,
  mes public.mes,
  -- El movimiento o plan que ya estaba cargado a mano o por Apple Pay, si es repetido.
  repetido_de uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id)
);

create index pagos_mp_clave_idx on public.pagos_mp (owner_id, clave);
create index pagos_mp_fijo_idx on public.pagos_mp (fijo_id, mes);

alter table public.mp_reglas enable row level security;
create policy "mp_reglas: solo el dueño" on public.mp_reglas for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger mp_reglas_updated_at before update on public.mp_reglas
  for each row execute function public.set_updated_at();

alter table public.pagos_mp enable row level security;
create policy "pagos_mp: solo el dueño" on public.pagos_mp for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger pagos_mp_updated_at before update on public.pagos_mp
  for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.mp_reglas to authenticated, service_role;
grant select, insert, update, delete on public.pagos_mp to authenticated, service_role;
