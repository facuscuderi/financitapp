/**
 * Lo que tiene que valer siempre en un grupo, mirado desde afuera de sus funciones. Da una línea por cada cosa que no cierra: vacío,
 * todo bien. La usan los tests después de cada paso y `npm run respaldo` con los datos reales.
 */
export const CONTROL_DE_GRUPOS = `
with vivos as (
  select * from public.gastos_de_grupo where borrado_at is null
), tocan as (
  select g.id as gasto_id, m.id as miembro_id, m.usuario_id, coalesce(p.monto, 0) as parte
  from vivos g
  join public.miembros m on m.grupo_id = g.grupo_id and m.usuario_id is not null
  left join public.partes p on p.gasto_id = g.id and p.miembro_id = m.id
  where p.monto is not null or m.id = g.pagado_por
)
select 'Las partes no suman el total: ' || g.id as problema
from vivos g
where g.total is distinct from (select sum(p.monto) from public.partes p where p.gasto_id = g.id)
union all
select 'Falta la fila de alguien o no es igual al gasto: ' || t.gasto_id
from tocan t
join vivos g on g.id = t.gasto_id
left join public.movimientos v on v.gasto_id = t.gasto_id and v.owner_id = t.usuario_id
left join public.fichas_de_miembros f on f.owner_id = t.usuario_id and f.miembro_id = g.pagado_por
where g.cantidad = 1 and (
  v.tipo, v.estado, v.descripcion, v.fecha, v.hora, v.monto, v.moneda, v.es_daily, v.mes_impacto, v.mi_parte, v.pagado_por
) is distinct from (
  'gasto', 'confirmado', g.descripcion, g.fecha, g.hora, g.total, g.moneda, g.es_daily, g.mes, t.parte,
  case when g.pagado_por <> t.miembro_id then f.persona_id end
)
union all
select 'Falta el plan de cuotas de alguien o no es igual al gasto: ' || t.gasto_id
from tocan t
join vivos g on g.id = t.gasto_id
left join public.planes_de_cuotas v on v.gasto_id = t.gasto_id and v.owner_id = t.usuario_id
left join public.fichas_de_miembros f on f.owner_id = t.usuario_id and f.miembro_id = g.pagado_por
where g.cantidad > 1 and (
  v.descripcion, v.fecha_compra, v.total, v.moneda, v.cantidad, v.primer_mes, v.mi_parte, v.pagado_por
) is distinct from (
  g.descripcion, g.fecha, g.total, g.moneda, g.cantidad, g.mes, t.parte,
  case when g.pagado_por <> t.miembro_id then f.persona_id end
)
union all
select 'Una fila del grupo sin su gasto, repetida o de alguien que no está: ' || v.id
from (
  select id, owner_id, gasto_id, mi_parte, false as en_cuotas from public.movimientos
  union all
  select id, owner_id, gasto_id, mi_parte, true from public.planes_de_cuotas
) v
where v.gasto_id is not null and v.mi_parte is not null and not exists (
  select 1 from tocan t join vivos g on g.id = t.gasto_id
  where t.gasto_id = v.gasto_id and t.usuario_id = v.owner_id and v.en_cuotas = (g.cantidad > 1)
)
union all
select 'El historial pisa un mes que ya es del grupo: ' || h.id
from public.historial_de_grupo h join public.grupos r on r.id = h.grupo_id
where to_char(h.fecha, 'YYYY-MM') >= r.desde
`;
