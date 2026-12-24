/**
 * Precios de cripto en vivo, directo de Binance al navegador: canal público, gratis y sin clave, que no pasa por el
 * Worker ni gasta de su plan. Es un agregado: si se corta, la pantalla sigue con los precios al minuto (`src/data/mercado.ts`).
 */
import { divRound, formatScaled, parseRatio } from "../domain";
import { CRIPTO_DEL_MERCADO } from "./cripto";
import type { ActivoF, PrecioVivo } from "./inversiones";

const DIRECCION = "wss://data-stream.binance.vision/stream?streams=";
/** El último precio de cada par: por el canal, una con poco movimiento (NEXO) recién llega cuando alguien opera. */
const FOTO = "https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI&symbols=";
/** Cada cuánto se avisa a la pantalla: Binance manda cada segundo, pero recalcular la cartera cuesta en un teléfono. */
const CADA_MS = 3_000;
/** BTC llega cada segundo: sin nada en este rato, la conexión está muerta aunque nadie la haya cerrado. */
const MUDA_MS = 20_000;
/** Un corte más corto que esto no se nota: queda el último precio. */
const AGUANTE_MS = 30_000;
const ESPERA_MAXIMA_MS = 60_000;

/** Lo que manda Binance de cada par (`miniTicker`): el último precio y el de hace 24 horas. */
export interface Ticker {
  /** El par, «BTCUSDT». */
  readonly s: string;
  readonly c: string;
  readonly o: string;
}

/**
 * El par de Binance de cada activo. Solo las cripto conocidas: con otra, el mismo ticker podría ser otra moneda. Las
 * estables no van: Binance cotiza en USDT, y lo que vale el USDT viene de otro lado.
 */
export function paresDe(activos: readonly ActivoF[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of activos) {
    const id = ((a.ids_proveedor ?? {}) as Record<string, string>).coingecko;
    if (
      a.clase === "cripto" &&
      CRIPTO_DEL_MERCADO.some((c) => c.ticker === a.ticker && c.coingecko === id)
    )
      out.set(`${a.ticker}USDT`, a.id);
  }
  return out;
}

/** El precio en dólares: el de Binance, en USDT, por lo que vale un USDT. */
export function vivoDe(t: Ticker, usdt: string): PrecioVivo {
  const c = parseRatio(t.c);
  const o = parseRatio(t.o);
  const u = parseRatio(usdt);
  const variacion =
    o.n > 0n ? Number(divRound((c.n * o.d - o.n * c.d) * 1_000_000n, o.n * c.d)) / 10_000 : null;
  return {
    precio: formatScaled(divRound(c.n * u.n * 10n ** 10n, c.d * u.d), 10),
    moneda: "USD",
    variacion,
  };
}

/**
 * Se conecta mientras la pestaña está a la vista y avisa los últimos precios por par; null = sin conexión. Devuelve
 * cómo cortar.
 */
export function escucharBinance(
  pares: readonly string[],
  avisar: (precios: ReadonlyMap<string, Ticker> | null) => void,
): () => void {
  // BTC va siempre: es el pulso de la conexión
  const canales = [...new Set(["BTCUSDT", ...pares])].map((p) => `${p.toLowerCase()}@miniTicker`);
  const precios = new Map<string, Ticker>();
  /** Los que ya mandaron algo por esta conexión. */
  const llegados = new Set<string>();
  let ws: WebSocket | null = null;
  let ultimo = 0;
  let avisado = 0;
  let hayNuevo = false;
  let intentos = 0;
  let proximo = 0;

  const cortar = () => {
    const viejo = ws;
    ws = null;
    viejo?.close();
  };
  const emitir = () => {
    hayNuevo = false;
    avisado = Date.now();
    avisar(new Map(precios));
  };
  const pedirFoto = async (este: WebSocket) => {
    try {
      const res = await fetch(FOTO + encodeURIComponent(JSON.stringify(pares)));
      if (!res.ok) return;
      const lista = (await res.json()) as {
        symbol: string;
        lastPrice: string;
        openPrice: string;
      }[];
      if (ws !== este) return;
      for (const t of lista) {
        // lo que ya llegó por el canal es más nuevo
        if (llegados.has(t.symbol)) continue;
        precios.set(t.symbol, { s: t.symbol, c: t.lastPrice, o: t.openPrice });
        hayNuevo = true;
      }
    } catch {
      // sin la foto, cada una entra con su primera operación
    }
  };
  const conectar = () => {
    const este = new WebSocket(DIRECCION + canales.join("/"));
    ws = este;
    ultimo = Date.now();
    llegados.clear();
    void pedirFoto(este);
    este.onmessage = (e) => {
      if (ws !== este) return;
      const t = (JSON.parse(String(e.data)) as { data?: Ticker }).data;
      if (!t?.s || !t.c || !t.o) return;
      ultimo = Date.now();
      intentos = 0;
      if (precios.get(t.s)?.c !== t.c && (t.s !== "BTCUSDT" || pares.includes(t.s)))
        hayNuevo = true;
      precios.set(t.s, t);
      llegados.add(t.s);
    };
    este.onclose = () => {
      if (ws !== este) return;
      ws = null;
      intentos += 1;
      proximo = Date.now() + Math.min(ESPERA_MAXIMA_MS, 1_000 * 2 ** intentos);
    };
  };
  const latido = () => {
    const ahora = Date.now();
    if (document.hidden) {
      if (ws) cortar();
      return;
    }
    if (ws && ahora - ultimo > MUDA_MS) {
      cortar();
      intentos += 1;
      proximo = ahora + Math.min(ESPERA_MAXIMA_MS, 1_000 * 2 ** intentos);
    }
    if (!ws && ahora >= proximo) conectar();
    if (precios.size && ahora - ultimo > AGUANTE_MS && avisado) {
      precios.clear();
      avisado = 0;
      avisar(null);
    }
    if (hayNuevo && ahora - avisado >= CADA_MS) emitir();
  };

  const reloj = setInterval(latido, 500);
  document.addEventListener("visibilitychange", latido);
  latido();
  return () => {
    clearInterval(reloj);
    document.removeEventListener("visibilitychange", latido);
    cortar();
  };
}
