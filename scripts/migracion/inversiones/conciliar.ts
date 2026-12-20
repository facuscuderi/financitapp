/**
 * Conciliación de la migración de inversiones: lee de Supabase lo cargado y lo compara con los
 * saldos reales. Imprime markdown (para `docs/migracion-inversiones.md`).
 *
 *   npx tsx scripts/migracion/inversiones/conciliar.ts
 *
 *   - Balanz: tenencia y efectivo al 11/12/2026 contra el resumen de cuenta (PDF), y el P&L de cada
 *     activo con el motor, en pesos (lo de dólares al MEP de cada fecha, de `cotizaciones`).
 *   - Nexo: tenencia al 13/12/2026 (fecha del CSV) valuada con CoinGecko, contra el saldo del sheet.
 *   - Binance: tenencia valuada al precio de ahora, contra el saldo que pasó Facu.
 */
import { join } from "node:path";
import {
  type Cantidad,
  formatCantidad,
  libroDeInversiones,
  type Money,
  money,
  resultadoDeActivo,
  tablaDeCambio,
  toDecimalString,
  valorar,
} from "../../../src/domain";
import { DATOS_POR_DEFECTO, textoDePdf } from "./entrada";
import { aMotor, ordenarDentroDelDia, tenencias } from "./libro";
import { OWNER_ID, seleccionar } from "./supabase";
import type { Moneda, OperacionNueva, Plataforma } from "./tipos";

/** Saldos reales que no salen de un export. */
const REALES = {
  balanzFecha: "2026-12-11",
  nexoFecha: "2026-12-13",
  /** Solapa "💰 Tenencias" del sheet, en USD. */
  sheet: { Balanz: "7184", Nexo: "13345", Binance: "5065" },
  /** Lo que Facu vio en Binance el 19/12/2026 a las 23:12. */
  binanceUsd: "4473.09",
};

interface FilaDb {
  tipo: OperacionNueva["tipo"];
  fecha: string;
  cantidad: string | null;
  monto: string;
  moneda: Moneda;
  comision: string | null;
  cantidad_destino: string | null;
  origen: OperacionNueva["origen"];
  origen_ref: string;
  nota: string | null;
  plataforma: { nombre: Plataforma };
  destino: { nombre: Plataforma } | null;
  activo: { ticker: string } | null;
}

async function cargadas(): Promise<OperacionNueva[]> {
  const filas = await seleccionar<FilaDb>(
    "operaciones?select=tipo,fecha,cantidad::text,monto::text,moneda,comision::text," +
      "cantidad_destino::text,origen,origen_ref,nota," +
      "plataforma:plataformas!operaciones_plataforma_id_fkey(nombre)," +
      "destino:plataformas!operaciones_plataforma_destino_id_fkey(nombre),activo:activos(ticker)" +
      `&owner_id=eq.${OWNER_ID}&origen=neq.manual&order=fecha,created_at,origen_ref`,
  );
  return ordenarDentroDelDia(
    filas.map((f) => ({
      plataforma: f.plataforma.nombre,
      tipo: f.tipo,
      fecha: f.fecha,
      activo: f.activo?.ticker ?? null,
      cantidad: f.cantidad,
      monto: f.monto,
      moneda: f.moneda,
      comision: f.comision,
      plataformaDestino: f.destino?.nombre ?? null,
      cantidadDestino: f.cantidad_destino,
      origen: f.origen,
      origenRef: f.origen_ref,
      nota: f.nota,
    })),
  );
}

const ar = (valor: string, decimales = 2) => {
  const [e = "0", d = ""] = Number(valor).toFixed(decimales).split(".");
  const neg = e.startsWith("-");
  const miles = (neg ? e.slice(1) : e).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "−" : ""}${miles}${decimales ? `,${d}` : ""}`;
};
const pesos = (m: Money) => `$ ${ar(toDecimalString(m))}`;
const usd = (v: string) => `USD ${ar(v)}`;
const q = (c: Cantidad) => ar(formatCantidad(c), formatCantidad(c).split(".")[1]?.length ?? 0);
const num = (s: string) => s.replace(/\./g, "").replace(",", ".");

interface LineaResumen {
  ticker: string;
  cantidad: string;
  precio: string;
  valor: string;
}

async function resumenBalanz() {
  const texto = await textoDePdf(join(DATOS_POR_DEFECTO, "ResumenDeCuenta_20261213.pdf"));
  const lineas: LineaResumen[] = [];
  for (const l of texto.split(/\n/)) {
    const m = /^([A-Z0-9]+) .+? ([\d.]+,\d+) [\d.,]+ \$ ([\d.,]+) \$ ([\d.,]+)$/.exec(l.trim());
    if (m)
      lineas.push({
        ticker: m[1] ?? "",
        cantidad: num(m[2] ?? ""),
        precio: num(m[3] ?? ""),
        valor: num(m[4] ?? ""),
      });
  }
  const dato = (re: RegExp) => num(re.exec(texto)?.[1] ?? "0");
  return {
    lineas,
    total: dato(/Total \$ ([\d.,]+)/),
    pesos: dato(/Pesos \$ ([\d.,]+)/),
    mep: dato(/Dólares USD ([\d.,]+)/),
    cable: dato(/Cable\) USD ([\d.,]+)/),
    tcMep: dato(/MEP \$ ([\d.,]+)/),
    tcCable: dato(/US Dollar \$ ([\d.,]+)/),
  };
}

const memo = new Map<string, Promise<string>>();

/** Precio en dólares (de hoy, o del día `fecha`), con memo y reintento si CoinGecko da 429. */
function precioCoinGecko(id: string, fecha?: string): Promise<string> {
  const clave = `${id}|${fecha ?? ""}`;
  let p = memo.get(clave);
  if (!p) {
    p = (async () => {
      for (let intento = 0; ; intento++) {
        try {
          return await traerPrecio(id, fecha);
        } catch (e) {
          if (intento >= 3 || !String(e).includes("429")) throw e;
          await new Promise((r) => setTimeout(r, 20_000));
        }
      }
    })();
    memo.set(clave, p);
  }
  return p;
}

async function traerPrecio(id: string, fecha?: string): Promise<string> {
  const url = fecha
    ? `https://api.coingecko.com/api/v3/coins/${id}/history?date=${fecha.split("-").reverse().join("-")}&localization=false`
    : `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`CoinGecko ${id}: ${r.status}`);
  const d = (await r.json()) as Record<string, unknown>;
  const p = fecha
    ? (d as { market_data?: { current_price?: { usd?: number } } }).market_data?.current_price?.usd
    : (d[id] as { usd?: number } | undefined)?.usd;
  if (p === undefined) throw new Error(`CoinGecko ${id}: sin precio`);
  return String(p);
}

const CG: Record<string, string> = { BTC: "bitcoin", USDT: "tether", NEXO: "nexo" };

async function main() {
  const ops = await cargadas();
  const salida: string[] = [];
  const p = (s = "") => salida.push(s);

  // ---------- Balanz ----------
  const r = await resumenBalanz();
  const balanz = ops.filter((o) => o.plataforma === "Balanz");
  const t = tenencias(balanz, {
    hasta: REALES.balanzFecha,
    conEfectivo: new Set<Plataforma>(["Balanz"]),
  }).get("Balanz");
  if (!t) throw new Error("No hay nada de Balanz cargado");

  p(`### Balanz al ${REALES.balanzFecha.split("-").reverse().join("/")}`);
  p();
  p("| Activo | Calculado | Resumen | Precio | Valor | |");
  p("| --- | ---: | ---: | ---: | ---: | --- |");
  let total = 0n;
  const vistos = new Set<string>();
  for (const l of r.lineas) {
    vistos.add(l.ticker);
    const nuestra = t.activos.get(l.ticker) ?? 0n;
    const real = money(l.cantidad, "ARS").amount * 10n ** 10n; // a 12 decimales
    const difiere = nuestra - real;
    const cierra = difiere >= -(10n ** 10n) && difiere <= 10n ** 10n; // ±0,01 (el PDF redondea)
    const valor = money(l.valor, "ARS");
    total += cierra
      ? valor.amount
      : valorar(nuestra, { moneda: "ARS", porUnidad: l.precio }).amount;
    p(
      `| ${l.ticker} | ${q(nuestra)} | ${ar(l.cantidad)} | $ ${ar(l.precio)} | ${pesos(valor)} | ${cierra ? "✓" : "✗"} |`,
    );
  }
  for (const [ticker, c] of t.activos) {
    if (!vistos.has(ticker) && c !== 0n)
      p(`| ${ticker} | ${q(c)} | — | | | ✗ no está en el resumen |`);
  }
  const efectivoArs = t.efectivo.get("ARS") ?? 0n;
  const efectivoUsd = t.efectivo.get("USD") ?? 0n;
  // el cable son los dividendos (y lo que entre o salga marcado como cable)
  const cable = balanz
    .filter((o) => o.fecha <= REALES.balanzFecha && o.nota === "Dólar cable")
    .reduce((s, o) => s + (o.tipo === "retiro" ? -1n : 1n) * money(o.monto, "USD").amount, 0n);
  const mep = efectivoUsd - cable;
  const m = (a: bigint, c: "ARS" | "USD") => toDecimalString({ amount: a, currency: c });
  p(
    `| Pesos | ${ar(m(efectivoArs, "ARS"))} | ${ar(r.pesos)} | | | ${efectivoArs === money(r.pesos, "ARS").amount ? "✓" : "✗"} |`,
  );
  p(
    `| Dólares MEP | ${ar(m(mep, "USD"))} | ${ar(r.mep)} | $ ${ar(r.tcMep)} | | ${mep === money(r.mep, "USD").amount ? "✓" : "✗"} |`,
  );
  p(
    `| Dólares cable | ${ar(m(cable, "USD"))} | ${ar(r.cable)} | $ ${ar(r.tcCable)} | | ${cable === money(r.cable, "USD").amount ? "✓" : "✗"} |`,
  );
  const tc = (a: bigint, tasa: string) =>
    valorar(a * 10n ** 10n, { moneda: "ARS", porUnidad: tasa }).amount;
  total += efectivoArs + tc(mep, r.tcMep) + tc(cable, r.tcCable);
  const totalReal = money(r.total, "ARS").amount;
  p();
  p(
    `**Total calculado: ${pesos({ amount: total, currency: "ARS" })}** contra ${pesos(money(r.total, "ARS"))} del resumen` +
      ` (diferencia ${pesos({ amount: total - totalReal, currency: "ARS" })}: el resumen redondea cada valor al peso).`,
  );
  p();

  // P&L con el motor, en pesos
  const cotizaciones = await seleccionar<{ fecha: string; tasa: string }>(
    "cotizaciones?select=fecha,tasa::text&tipo=eq.mep&de=eq.USD&a=eq.ARS&fecha=gte.2025-01-01&order=fecha",
  );
  const cambio = tablaDeCambio(
    cotizaciones.map((c) => ({ fecha: c.fecha, de: "USD", a: "ARS", tasa: c.tasa })),
  );
  const libros = libroDeInversiones(aMotor(balanz.filter((o) => o.fecha <= REALES.balanzFecha)), {
    moneda: "ARS",
    cambio,
  });
  p("P&L con el motor, en pesos (lo de dólares al MEP de cada fecha; precios del resumen):");
  p();
  p("| Activo | Costo | Valor | No realizado | Realizado | Dividendos y gastos |");
  p("| --- | ---: | ---: | ---: | ---: | ---: |");
  const precioDe = new Map(r.lineas.map((l) => [l.ticker, l]));
  const filas: ReturnType<typeof resultadoDeActivo>[] = [];
  for (const [activo, libro] of [...libros].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const l = precioDe.get(activo);
    // el precio del FCI en el resumen viene redondeado: se usa valor / cantidad
    const precio = l
      ? {
          moneda: "ARS" as const,
          porUnidad:
            activo === "PER3A" ? (Number(l.valor) / Number(l.cantidad)).toFixed(9) : l.precio,
        }
      : null;
    const res = resultadoDeActivo(libro, libro.cantidad > 0n ? precio : null, {
      fecha: REALES.balanzFecha,
      cambio,
    });
    filas.push(res);
    const cobros = {
      amount: res.dividendos.amount + res.comisiones.amount,
      currency: "ARS" as const,
    };
    p(
      `| ${activo} | ${pesos(res.costo)} | ${pesos(res.valor)} | ${pesos(res.noRealizado)} | ${pesos(res.realizado)} | ${pesos(cobros)} |`,
    );
  }
  const suma = (
    k: "costo" | "valor" | "noRealizado" | "realizado" | "dividendos" | "comisiones",
  ) => ({ amount: filas.reduce((s, f) => s + f[k].amount, 0n), currency: "ARS" as const });
  p(
    `| **Total** | ${pesos(suma("costo"))} | ${pesos(suma("valor"))} | ${pesos(suma("noRealizado"))} | ${pesos(suma("realizado"))} | ${pesos({ amount: suma("dividendos").amount + suma("comisiones").amount, currency: "ARS" })} |`,
  );
  p();

  // ---------- Cripto ----------
  const cripto = tenencias(ops, { hasta: REALES.nexoFecha, conEfectivo: new Set() });
  const nexo = cripto.get("Nexo");
  p(`### Nexo al ${REALES.nexoFecha.split("-").reverse().join("/")}`);
  p();
  p("| Activo | Cantidad | Precio (CoinGecko) | Valor |");
  p("| --- | ---: | ---: | ---: |");
  let totalNexo = 0n;
  for (const [activo, c] of nexo?.activos ?? []) {
    if (c === 0n) continue;
    const precio = await precioCoinGecko(CG[activo] ?? activo, REALES.nexoFecha);
    const v = valorar(c, { moneda: "USD", porUnidad: Number(precio).toFixed(8) });
    totalNexo += v.amount;
    p(`| ${activo} | ${q(c)} | USD ${ar(precio, 4)} | ${usd(toDecimalString(v))} |`);
  }
  const vNexo = toDecimalString({ amount: totalNexo, currency: "USD" });
  p();
  p(
    `**Total: ${usd(vNexo)}** contra ${usd(REALES.sheet.Nexo)} de la solapa Tenencias del sheet (diferencia ${usd((Number(vNexo) - Number(REALES.sheet.Nexo)).toFixed(2))}).`,
  );
  p();

  const ahora = tenencias(ops, { conEfectivo: new Set() }).get("Binance");
  p("### Binance hoy");
  p();
  p("| Activo | Cantidad (bruta, del PDF y el sheet) | Precio ahora | Valor |");
  p("| --- | ---: | ---: | ---: |");
  let totalBinance = 0n;
  let btc = "0";
  for (const [activo, c] of ahora?.activos ?? []) {
    if (c === 0n) continue;
    const precio = await precioCoinGecko(CG[activo] ?? activo);
    if (activo === "BTC") btc = precio;
    const v = valorar(c, { moneda: "USD", porUnidad: Number(precio).toFixed(8) });
    totalBinance += v.amount;
    p(`| ${activo} | ${q(c)} | USD ${ar(precio, 4)} | ${usd(toDecimalString(v))} |`);
  }
  const vBinance = toDecimalString({ amount: totalBinance, currency: "USD" });
  const btcReal =
    (Number(REALES.binanceUsd) - Number(formatCantidad(ahora?.activos.get("USDT") ?? 0n))) /
    Number(btc);
  p();
  p(
    `**Total: ${usd(vBinance)}** contra ${usd(REALES.binanceUsd)} que viste en Binance el 19/12 a las 23:12. A este precio de BTC, tu saldo equivale a ${btcReal.toFixed(8)} BTC.`,
  );

  // P&L cripto con el motor, en dólares (USDT a la par: Binance opera en USDT)
  const precios = new Map<string, string>();
  for (const a of ["BTC", "USDT", "NEXO"]) precios.set(a, await precioCoinGecko(CG[a] ?? a));
  const librosCripto = libroDeInversiones(aMotor(ops.filter((o) => o.plataforma !== "Balanz")), {
    moneda: "USD",
    cambio: tablaDeCambio([{ fecha: "2020-01-01", de: "USDT", a: "USD", tasa: "1" }]),
  });
  p();
  p("P&L cripto con el motor, en dólares, a precio de hoy (Nexo con lo importado hasta el 13/12):");
  p();
  p("| Activo | Cantidad | Costo | Valor | No realizado | Realizado | Intereses |");
  p("| --- | ---: | ---: | ---: | ---: | ---: | ---: |");
  const hoy = new Date().toISOString().slice(0, 10);
  for (const [activo, libro] of librosCripto) {
    const precio = { moneda: "USD" as const, porUnidad: Number(precios.get(activo)).toFixed(8) };
    const res = resultadoDeActivo(libro, precio, { fecha: hoy });
    const d = (x: Money) => usd(toDecimalString(x));
    p(
      `| ${activo} | ${q(libro.cantidad)} | ${d(res.costo)} | ${d(res.valor)} | ${d(res.noRealizado)} | ${d(res.realizado)} | ${d(res.intereses)} |`,
    );
  }

  console.log(salida.join("\n"));
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
