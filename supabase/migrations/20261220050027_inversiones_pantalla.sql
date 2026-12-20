-- Lo que pide la pantalla de Inversiones (Fase 5, paso 4):
--   * Comprar un ticker que todavía no está en el catálogo (el buscador de todo el mercado) lo suma a
--     `activos` desde la app. El catálogo es global y la app es de un solo usuario: alcanza con estar logueado.
--   * Un depósito o un retiro dice de qué cuenta sale o a cuál va (`operaciones.medio_id`); el retiro además
--     genera el ingreso del mes en esa cuenta.
--   * Una operación que es parte de otra (`parte_de`): el retiro de una venta que retirás, y en una plataforma
--     cripto el USDT que paga una compra o que llega con una venta. Se editan y se borran con la principal.
--   * `precios_mensuales`: el último cierre de cada mes por activo, para la evolución de un año o de todo
--     el historial sin bajar todos los cierres diarios.

create policy "activos: alta" on public.activos for insert to authenticated with check (true);
grant insert on public.activos to authenticated;

alter table public.operaciones
  add column medio_id uuid references public.medios_de_pago (id);

create index operaciones_medio_idx on public.operaciones (medio_id);

alter table public.operaciones add constraint operaciones_medio_solo_caja check (
  medio_id is null or tipo in ('deposito', 'retiro')
);

alter table public.operaciones
  add column parte_de uuid references public.operaciones (id) on delete cascade;

create index operaciones_parte_de_idx on public.operaciones (parte_de);

create view public.precios_mensuales with (security_invoker = true) as
select distinct on (activo_id, date_trunc('month', fecha))
  activo_id, fecha, precio, moneda, fuente, actualizada_at
from public.precios
order by activo_id, date_trunc('month', fecha), fecha desc;

grant select on public.precios_mensuales to authenticated;
grant select on public.precios_mensuales to service_role;
