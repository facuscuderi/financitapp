/**
 * Conciliación de la migración de inversiones: lee de Supabase lo cargado y lo compara con los
 * saldos reales. Imprime markdown (para `docs/migracion-inversiones.md`).
 *
 *   npx tsx scripts/migracion/inversiones/conciliar.ts
 *
 *   - Balanz: tenencia y efectivo al 11/12/2026 contra el resumen de cuenta (PDF), y el P&L de cada
 *     activo con el motor, en pesos (lo de dólares al MEP de cada fecha, de `cotizaciones`).
 *   - Nexo: tenencia al 13/12/2026 (fecha del CSV) contra el saldo que pasó Facu el 19/12, con el
 *     interés diario de esos días; y el fixed: devengado estimado con el motor contra lo que
 *     muestra Nexo, y lo que rindió cada plazo cerrado.
 *   - Binance: tenencia contra el saldo que pasó Facu.
 */
import { join } from "node:path";
import {
  type Cantidad,
  type Cotizacion,
  type Currency,
  cantidad,
  diasEntre,
  estadoDelPlazo,
  formatCantidad,
  libroDeInversiones,
  type Money,
  money,
  type PlazoFijo,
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
  /** Lo que Facu vio en las apps el 19/12/2026 a la noche. */
  saldosFecha: "2026-12-19",
  nexo: { USDT: "11790.11", NEXO: "2867.99" } as Record<string, string>,
  binance: { BTC: "0.09549006" } as Record<string, string>,
  /** "Accrued interest" del fixed vigente que muestra Nexo, en USD. */
  fixedDevengadoUsd: "59.92",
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

const salida: string[] = [];
const p = (s = "") => salida.push(s);
const dia = (f: string) => f.split("-").reverse().join("/");
/** Una cantidad a 8 decimales (lo que muestran las apps de cripto). */
const q8 = (c: Cantidad) => {
  const paso = 10_000n;
  const r = c < 0n ? -((-c + paso / 2n) / paso) : (c + paso / 2n) / paso;
  return q(r * paso);
};

const sumarDiasIso = (f: string, n: number) => {
  const d = new Date(`${f}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Cierre diario en USD de CoinGecko desde `desde` (hasta 365 días para atrás). */
async function serieCoinGecko(activo: Currency, desde: string): Promise<Cotizacion[]> {
  const hoy = new Date().toISOString().slice(0, 10);
  const dias = Math.min(365, diasEntre(desde, hoy) + 2);
  const url = `https://api.coingecko.com/api/v3/coins/${CG[activo]}/market_chart?vs_currency=usd&days=${dias}&interval=daily`;
  for (let intento = 0; ; intento++) {
    const r = await fetch(url);
    if (r.status === 429 && intento < 3) {
      await new Promise((ok) => setTimeout(ok, 20_000));
      continue;
    }
    if (!r.ok) throw new Error(`CoinGecko ${activo}: ${r.status}`);
    const { prices } = (await r.json()) as { prices: [number, number][] };
    return prices.map(([t, precio]) => ({
      fecha: new Date(t).toISOString().slice(0, 10),
      de: activo,
      a: "USD" as const,
      tasa: precio.toFixed(8),
    }));
  }
}

interface FilaPlazo {
  desde: string;
  hasta: string;
  cantidad: string;
  tasa: string | null;
  nota: string | null;
  activo: { ticker: Currency };
  paga_en: { ticker: Currency } | null;
}

/** El fixed de Nexo: el vigente contra lo que muestra Nexo, y lo que rindió cada uno cerrado. */
async function fixed(ops: readonly OperacionNueva[]) {
  const plazos = await seleccionar<FilaPlazo>(
    "plazos_fijos?select=desde,hasta,cantidad::text,tasa::text,nota," +
      "activo:activos!plazos_fijos_activo_id_fkey(ticker)," +
      `paga_en:activos!plazos_fijos_paga_en_id_fkey(ticker)&owner_id=eq.${OWNER_ID}&order=desde`,
  );
  const desde = plazos[0]?.desde ?? REALES.saldosFecha;
  const tabla = tablaDeCambio([
    { fecha: "2020-01-01", de: "USDT", a: "USD", tasa: "1" },
    ...(await serieCoinGecko("NEXO", desde)),
  ]);
  const enUsd = (m: Money, fecha: string) => usd(toDecimalString(tabla.convertir(m, "USD", fecha)));
  const plazo = (f: FilaPlazo, tasa: string, pagaEn: Currency): PlazoFijo => ({
    desde: f.desde,
    hasta: f.hasta,
    activo: f.activo.ticker,
    cantidad: f.cantidad,
    tasa,
    pagaEn,
  });

  const hoy = REALES.saldosFecha;
  for (const f of plazos.filter((x) => x.hasta > hoy)) {
    if (!f.tasa || !f.paga_en) continue;
    const e = estadoDelPlazo(plazo(f, f.tasa, f.paga_en.ticker), hoy, tabla);
    const liso = estadoDelPlazo(plazo(f, f.tasa, f.activo.ticker), hoy);
    p(`### Fixed vigente de Nexo al ${hoy.split("-").reverse().join("/")}`);
    p();
    p(
      `${ar(formatCantidad(cantidad(f.cantidad)))} ${f.activo.ticker} del ${dia(f.desde)} al ${dia(f.hasta)}, al ${ar(String(Number(f.tasa) * 100))} % anual, paga en ${f.paga_en.ticker}. Van ${e.corridos} de ${e.dias} días; faltan ${e.restantes}.`,
    );
    p();
    p("| | NEXO | En USD a precio de hoy | Liso (sin pasar a NEXO) |");
    p("| --- | ---: | ---: | ---: |");
    p(
      `| Devengado | ${ar(toDecimalString(e.devengado), 4)} | ${enUsd(e.devengado, hoy)} | ${usd(toDecimalString(liso.devengado))} |`,
    );
    p(
      `| Al vencimiento (estimado) | ${ar(toDecimalString(e.alVencimiento), 4)} | ${enUsd(e.alVencimiento, hoy)} | ${usd(toDecimalString(liso.alVencimiento))} |`,
    );
    p();
    p(`Nexo muestra ${usd(REALES.fixedDevengadoUsd)} de devengado.`);
    p();
  }

  p("Plazos cerrados: lo que pagó cada uno y la tasa anual que da (NEXO al precio de cada día):");
  p();
  p("| Desde | Hasta | Bloqueado | Pagó | Tasa |");
  p("| --- | --- | ---: | --- | ---: |");
  for (const f of plazos.filter((x) => x.hasta <= hoy)) {
    const pagos = ops.filter(
      (o) =>
        o.plataforma === "Nexo" &&
        o.tipo === "interes" &&
        o.fecha === f.hasta &&
        (o.nota ?? "").includes("Term Deposit"),
    );
    let tasa = 0;
    let sinPrecio = false;
    const pago: string[] = [];
    for (const o of pagos) {
      const moneda = o.activo as Currency;
      pago.push(`${ar(o.cantidad ?? "0", 2)} ${moneda}`);
      if (moneda !== f.activo.ticker && tabla.buscar(moneda, "USD", f.desde) === null) {
        sinPrecio = true;
        continue;
      }
      // Lo que habría pagado al 100 % anual en esa moneda: la tasa es lo cobrado sobre eso.
      const base = estadoDelPlazo(plazo(f, "1", moneda), f.hasta, tabla).devengado;
      tasa += Number(o.cantidad) / Number(toDecimalString(base));
    }
    const fila = [
      dia(f.desde),
      dia(f.hasta),
      `${ar(formatCantidad(cantidad(f.cantidad)))} ${f.activo.ticker}`,
      pago.join(" y ") || "sin pago en el CSV",
      sinPrecio ? "sin precios de NEXO" : `${(tasa * 100).toFixed(2).replace(".", ",")} %`,
    ];
    p(`| ${fila.join(" | ")} |`);
  }
  p();
}

async function main() {
  const ops = await cargadas();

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
  const nexo = tenencias(ops, { hasta: REALES.nexoFecha, conEfectivo: new Set() }).get("Nexo");
  const diasDesdeCsv = diasEntre(REALES.nexoFecha, REALES.saldosFecha);
  p(`### Nexo: el CSV al ${dia(REALES.nexoFecha)} contra tu saldo del ${dia(REALES.saldosFecha)}`);
  p();
  p(
    `| Activo | CSV | Interés de ${diasDesdeCsv} días (al ritmo de la última semana) | Estimado | Tu saldo | Diferencia |`,
  );
  p("| --- | ---: | ---: | ---: | ---: | ---: |");
  const semana = ops.filter(
    (o) =>
      o.plataforma === "Nexo" &&
      o.tipo === "interes" &&
      o.fecha > sumarDiasIso(REALES.nexoFecha, -7) &&
      o.fecha <= REALES.nexoFecha &&
      !(o.nota ?? "").includes("Term Deposit"),
  );
  for (const [activo, c] of nexo?.activos ?? []) {
    const real = REALES.nexo[activo];
    if (c === 0n || real === undefined) continue;
    const porDia =
      semana
        .filter((o) => o.activo === activo)
        .reduce((t, o) => t + cantidad(o.cantidad ?? "0"), 0n) / 7n;
    const estimado = c + porDia * BigInt(diasDesdeCsv);
    const r = cantidad(real);
    p(
      `| ${activo} | ${q8(c)} | ${q8(porDia * BigInt(diasDesdeCsv))} | ${q8(estimado)} | ${q(r)} | ${q8(r - estimado)} |`,
    );
  }
  p();

  await fixed(ops);

  const ahora = tenencias(ops, { conEfectivo: new Set() }).get("Binance");
  p(`### Binance al ${dia(REALES.saldosFecha)}`);
  p();
  p("| Activo | Calculado (neto de la comisión) | Tu saldo | Diferencia |");
  p("| --- | ---: | ---: | ---: |");
  for (const [activo, c] of ahora?.activos ?? []) {
    const real = REALES.binance[activo];
    if (c === 0n) continue;
    p(
      `| ${activo} | ${q(c)} | ${real ? q(cantidad(real)) : "no lo pasaste"} | ${real ? q(cantidad(real) - c) : ""} |`,
    );
  }
  p();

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
