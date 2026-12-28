// Secretos del Worker: no están en wrangler.jsonc, así que `wrangler types` no los ve.
// Se cargan con `npx wrangler secret put NOMBRE` (o en el panel de Cloudflare).
interface Env {
  /** Clave secreta de Supabase (sb_secret_… o service_role). Sin ella, los crons no escriben la base. */
  SUPABASE_SECRET_KEY?: string;
  /** Token personal del atajo de iOS (`POST /api/atajo`, header `Authorization: Bearer …`). Sin él, el atajo da 503. */
  ATAJO_TOKEN?: string;
  /** Access Token de producción de Mercado Pago (`worker/mercadopago/`). Sin él, no se leen los pagos. */
  MP_ACCESS_TOKEN?: string;
  /** Con qué firma Supabase el pedido de mandar el link para entrar (`worker/entrada.ts`). Lo pone `scripts/mail-de-entrada.mjs`. */
  MAIL_HOOK_SECRET?: string;
  /** Con qué se firman los avisos push: la clave VAPID privada, como JWK (`worker/avisos/`). Sin ella, no hay avisos. La crea `scripts/clave-de-avisos.mjs`. */
  VAPID_CLAVE?: string;
  /** Con qué firma la base los avisos del grupo (`worker/avisos/cola.ts`): el mismo que `avisos_firma` en Vault. Lo pone `scripts/firma-de-avisos.mjs`. */
  AVISOS_SECRET?: string;
}
