-- El historial de un grupo: lo que ya se habían dividido en otra app antes de arrancar. Se consulta y da el saldo con que empieza
-- el grupo, pero no es un gasto: no tiene fila en `movimientos` ni en cuotas, y no suma en el mes de nadie. No agrega ni cambia
-- ninguna fila que ya esté.

create table public.historial_de_grupo (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  -- De dónde vino y cuál era ahí: cargar otra vez el mismo archivo no repite nada.
  fuente text not null check (fuente in ('splitwise')),
  ref text not null,
  -- El lugar que tenía en su archivo: ordena lo de un mismo día.
  orden integer not null,
  es_pago boolean not null default false,
  fecha date not null,
  descripcion text not null check (length(btrim(descripcion)) > 0),
  categoria text,
  total public.importe not null check (total > 0),
  moneda text not null references public.monedas (codigo),
  -- Quién puso la plata y quién quedó debiéndole `deuda`: su parte de un gasto, o un pago entero.
  pagado_por uuid not null,
  debe uuid not null,
  deuda public.importe not null,
  created_at timestamptz not null default now(),
  unique (grupo_id, fuente, ref),
  foreign key (grupo_id, pagado_por) references public.miembros (grupo_id, id),
  foreign key (grupo_id, debe) references public.miembros (grupo_id, id),
  constraint historial_entre_dos check (pagado_por <> debe),
  constraint historial_deuda_valida check (deuda > 0 and deuda <= total and (not es_pago or deuda = total))
);
create index historial_de_grupo_fecha_idx on public.historial_de_grupo (grupo_id, fecha desc);

-- Lo ven los miembros. No lo escribe nadie, tampoco el Worker ni una función: entra solo por el script que arranca el grupo.
alter table public.historial_de_grupo enable row level security;
revoke all on public.historial_de_grupo from anon, authenticated, service_role;
grant select on public.historial_de_grupo to authenticated, service_role;
create policy "historial_de_grupo: las propias" on public.historial_de_grupo
  for select to authenticated using (grupo_id in (select public.mis_grupos()));

-- Una compra en cuotas que ya estaba en curso cuando arrancó el grupo: hasta qué mes sus cuotas ya estaban arregladas entre
-- ustedes. Se ven, con su número, pero no mueven el saldo. La pone el mismo script y editar el gasto no la cambia.
alter table public.gastos_de_grupo add column saldado_hasta public.mes;
