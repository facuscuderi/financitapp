-- Permisos de tabla. En este proyecto las tablas nuevas de `public` no traen permisos para los
-- roles de la API, así que se dan acá, explícitos y justos. RLS sigue decidiendo qué filas.
--   authenticated: lee y escribe sus tablas (RLS por dueño); solo lee monedas y datos de mercado.
--   service_role: todo (workers de precios, importadores, Email Worker).
--   anon: nada. Sin sesión no se ve ningún dato.

revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

grant select, insert, update, delete on
  public.personas,
  public.medios_de_pago,
  public.cierres_de_tarjeta,
  public.movimientos,
  public.fijos,
  public.fijo_montos,
  public.planes_de_cuotas,
  public.pagos_entre_personas,
  public.clientes,
  public.facturas,
  public.plataformas,
  public.operaciones
to authenticated;

grant select, update on public.perfiles to authenticated;

grant select on public.monedas, public.activos, public.cotizaciones, public.precios to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
