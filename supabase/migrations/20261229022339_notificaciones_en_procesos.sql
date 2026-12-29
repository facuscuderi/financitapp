-- Las notificaciones del grupo dejan su última pasada en `procesos`, para el panel de administración (docs/plan-avisos.md, etapa 4).
alter table public.procesos drop constraint procesos_nombre_check;
alter table public.procesos add constraint procesos_nombre_check
  check (nombre in ('precios', 'cierre', 'nexo', 'mercado_pago', 'notificaciones'));

-- Cómo salió una: sin nada, bien; si no, qué falló, sin decir de quién ni qué llevaba. Las tareas de siempre corren solas y una pasada
-- buena borra la falla; acá sale un mensaje por dispositivo, y el que anda taparía en el mismo segundo al que no. Por eso una falla queda
-- un día: mientras tanto `ultima_at` es la hora de la falla y solo avanza `ultima_ok_at`.
create function public.anotar_notificacion(p_falla text default null)
returns boolean
language sql
set search_path = ''
as $$
  insert into public.procesos as p (nombre, ultima_at, ultima_ok_at, fallas)
  values (
    'notificaciones', now(), case when p_falla is null then now() end,
    case when p_falla is null then '{}'::text[] else array[p_falla] end
  )
  on conflict (nombre) do update set
    ultima_ok_at = coalesce(excluded.ultima_ok_at, p.ultima_ok_at),
    ultima_at = case when p_falla is null and p.fallas <> '{}' and p.ultima_at > now() - interval '1 day'
      then p.ultima_at else excluded.ultima_at end,
    fallas = case when p_falla is null and p.fallas <> '{}' and p.ultima_at > now() - interval '1 day'
      then p.fallas else excluded.fallas end
  returning true;
$$;
revoke execute on function public.anotar_notificacion(text) from public, anon, authenticated;
grant execute on function public.anotar_notificacion(text) to service_role;
