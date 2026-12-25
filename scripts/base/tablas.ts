/** Consultas que dan lo mismo en producción y en la base local: qué hay adentro y cómo está armada. */

export interface Volcado {
  tabla: string;
  n: number;
  /** Las filas como un arreglo JSON, en texto: así la plata no pasa nunca por un `number`. */
  filas: string;
}

export const TABLAS = `
  select c.relname as tabla from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`;

/** Todas las tablas en una sola consulta: una sola foto, aunque alguien esté cargando algo mientras tanto. */
export const volcar = (tablas: readonly string[]) =>
  [
    ...tablas.map((t) => ({ nombre: t, de: `public.${t}` })),
    { nombre: "auth.users", de: "(select id, email, created_at from auth.users)" },
  ]
    .map(
      ({ nombre, de }) => `
  select '${nombre}' as tabla, count(*)::int as n,
    coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text collate "C"), '[]')::text as filas
  from ${de} x`,
    )
    .join("\n  union all");

/**
 * Una línea por columna, regla, índice, política, permiso, función y trigger. Sin los event triggers: `rls_auto_enable`
 * (prende RLS en toda tabla nueva) lo pone Supabase al crear el proyecto, no una migración.
 */
export const ESTRUCTURA = `
  with t as (
    select c.oid, c.relname, c.relrowsecurity from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
  )
  select linea from (
    select format('tabla %s rls=%s', relname, relrowsecurity) as linea from t
    union all
    select format('columna %s.%s %s nulo=%s default=%s', t.relname, a.attname, format_type(a.atttypid, a.atttypmod),
      not a.attnotnull, pg_get_expr(d.adbin, d.adrelid))
    from t join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = t.oid and d.adnum = a.attnum
    union all
    select format('regla %s %s %s', t.relname, k.conname, pg_get_constraintdef(k.oid))
    from t join pg_constraint k on k.conrelid = t.oid
    union all
    select format('índice %s', indexdef) from pg_indexes where schemaname = 'public'
    union all
    select format('política %s %s %s %s using=%s check=%s', tablename, policyname, cmd, roles, qual, with_check)
    from pg_policies where schemaname = 'public'
    union all
    select format('permiso %s %s %s', t.relname, r, p)
    from t, unnest(array['anon', 'authenticated', 'service_role']) r,
      unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger', 'maintain']) p
    where has_table_privilege(r, t.oid, p)
    union all
    select format('permiso %s.%s %s %s', t.relname, a.attname, r, p)
    from t join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped,
      unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update']) p
    where has_column_privilege(r, t.oid, a.attnum, p) and not has_table_privilege(r, t.oid, p)
    union all
    select format('función %s definer=%s %s', f.oid::regprocedure, f.prosecdef, md5(f.prosrc))
    from pg_proc f where f.pronamespace = 'public'::regnamespace and f.prorettype <> 'event_trigger'::regtype
    union all
    select format('permiso %s %s', f.oid::regprocedure, r)
    from pg_proc f, unnest(array['anon', 'authenticated', 'service_role']) r
    where f.pronamespace = 'public'::regnamespace and f.prorettype <> 'event_trigger'::regtype
      and has_function_privilege(r, f.oid, 'execute')
    union all
    select format('trigger %s', pg_get_triggerdef(g.oid))
    from pg_trigger g join t on t.oid = g.tgrelid where not g.tgisinternal
  ) x order by linea collate "C"`;

/** De qué tablas depende cada una, para cargarlas en orden. */
export const REFERENCIAS = `
  select k.conrelid::regclass::text as de, k.confrelid::regclass::text as a from pg_constraint k
  where k.contype = 'f' and k.connamespace = 'public'::regnamespace and k.conrelid <> k.confrelid`;
