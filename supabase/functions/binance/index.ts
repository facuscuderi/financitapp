/**
 * Puente con Binance (Edge Function de Supabase). El Worker no puede llamar a Binance: su salida da 403, con y sin
 * ubicación elegida. Desde acá, en São Paulo (`x-region: sa-east-1`), responde.
 *
 * Solo firma y pasa lecturas: la key y el secreto viven en los secretos de Supabase (`BINANCE_API_KEY` y
 * `BINANCE_API_SECRET`), no salen de acá, y nada que no esté en `PERMITIDAS` se llama. Qué se carga lo decide el
 * Worker (`worker/binance/`). Se despliega aparte del Worker: ver `docs/data-providers.md`.
 *
 *   POST { consultas: [{ ruta: "/api/v3/account", params: { … } }] }   header `apikey`: la clave secreta de Supabase
 *   → { respuestas: [{ status, cuerpo }] }, en el mismo orden y con el cuerpo tal cual lo da Binance
 */

const API = "https://api.binance.com";
const MAX_CONSULTAS = 60;
/** De a cuántas: el límite de Binance es por IP. */
const A_LA_VEZ = 6;

/** Todas de lectura. La de la billetera de fondos es POST en Binance, pero también es solo una lectura. */
const PERMITIDAS: Readonly<Record<string, "GET" | "POST">> = {
  "/api/v3/account": "GET",
  "/api/v3/myTrades": "GET",
  "/api/v3/openOrders": "GET",
  "/sapi/v1/account/apiRestrictions": "GET",
  "/sapi/v1/asset/get-funding-asset": "POST",
  "/sapi/v1/capital/deposit/hisrec": "GET",
  "/sapi/v1/capital/withdraw/history": "GET",
  "/sapi/v1/convert/tradeFlow": "GET",
  "/sapi/v1/simple-earn/flexible/history/rewardsRecord": "GET",
  "/sapi/v1/simple-earn/flexible/position": "GET",
  "/sapi/v1/simple-earn/locked/history/rewardsRecord": "GET",
  "/sapi/v1/simple-earn/locked/position": "GET",
};

interface Consulta {
  ruta: string;
  params?: Record<string, string>;
}

const texto = new TextEncoder();

/** Las claves secretas del proyecto: las nuevas (`sb_secret_…`, por nombre) y la vieja. */
function clavesDelProyecto(): string[] {
  const nuevas = Object.values(
    JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>,
  );
  return [...nuevas, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""].filter((c) => c !== "");
}

async function firmar(consulta: string, secreto: string): Promise<string> {
  const clave = await crypto.subtle.importKey(
    "raw",
    texto.encode(secreto),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, texto.encode(consulta)));
  return [...firma].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function llamar(c: Consulta, key: string, secreto: string) {
  const params = new URLSearchParams({
    ...c.params,
    recvWindow: "10000",
    timestamp: String(Date.now()),
  }).toString();
  try {
    const res = await fetch(
      `${API}${c.ruta}?${params}&signature=${await firmar(params, secreto)}`,
      {
        method: PERMITIDAS[c.ruta],
        headers: { "X-MBX-APIKEY": key },
        signal: AbortSignal.timeout(15_000),
      },
    );
    return { status: res.status, cuerpo: await res.text() };
  } catch (e) {
    // sin el detalle: el mensaje de fetch puede traer la dirección firmada
    return { status: 0, cuerpo: e instanceof Error ? e.name : "error" };
  }
}

Deno.serve(async (req: Request) => {
  const apikey = req.headers.get("apikey") ?? "";
  if (!apikey || !clavesDelProyecto().includes(apikey))
    return Response.json({ error: "no_autorizado" }, { status: 401 });
  if (req.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405 });

  const key = Deno.env.get("BINANCE_API_KEY")?.trim();
  const secreto = Deno.env.get("BINANCE_API_SECRET")?.trim();
  if (!key || !secreto) return Response.json({ error: "sin_key" }, { status: 503 });

  const { consultas } = (await req.json().catch(() => ({}))) as { consultas?: Consulta[] };
  if (
    !Array.isArray(consultas) ||
    consultas.length > MAX_CONSULTAS ||
    consultas.some((c) => !Object.hasOwn(PERMITIDAS, c?.ruta))
  )
    return Response.json({ error: "consulta_no_permitida" }, { status: 400 });

  const respuestas = [];
  for (let i = 0; i < consultas.length; i += A_LA_VEZ)
    respuestas.push(
      ...(await Promise.all(consultas.slice(i, i + A_LA_VEZ).map((c) => llamar(c, key, secreto)))),
    );
  return Response.json({ respuestas });
});
