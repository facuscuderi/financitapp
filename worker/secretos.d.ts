// Secretos del Worker: no están en wrangler.jsonc, así que `wrangler types` no los ve.
// Se cargan con `npx wrangler secret put NOMBRE` (o en el panel de Cloudflare).
interface Env {
  /** Clave secreta de Supabase (sb_secret_… o service_role). Sin ella, los crons no escriben la base. */
  SUPABASE_SECRET_KEY?: string;
}
