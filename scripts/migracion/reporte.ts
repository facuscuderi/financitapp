/**
 * El reporte de conciliación (`docs/migracion-finanzas.md`): mes por mes, el total de la hoja contra
 * el que calcula el motor sobre lo que quedó en Supabase, con las diferencias que ya se sabe de dónde
 * salen y los avisos de la lectura.
 */
import type { Mes } from "../../src/domain/fechas";
import { money } from "../../src/domain/money";
import type { Carga, TipoDeReparto } from "./armar";
import type { Conciliables, FilaDeConciliacion } from "./conciliar";
import type { Rest } from "./supabase";

/** "100.50000000" → "100.5": la base guarda 8 decimales y el motor no acepta más de los de la moneda. */
const limpiar = (s: string) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);

interface ConReparto {
  reparto: TipoDeReparto;
  reparto_con: string[];
  pagado_por: string | null;
}
const reparto = (x: ConReparto) => ({
  reparto: x.reparto,
  repartoCon: x.reparto_con,
  pagadoPor: x.pagado_por,
});

/** Lo migrado, leído de vuelta de Supabase en la forma que concilia. */
export async function leerConciliables(rest: Rest): Promise<Conciliables> {
  const [fijos, montos, planes, movimientos, facturas] = await Promise.all([
    rest.leer<
      ConReparto & {
        id: string;
        tipo: "gasto" | "ingreso";
        desde: Mes;
        hasta: Mes | null;
        meses: number[] | null;
      }
    >("fijos", "select=id,tipo,desde,hasta,meses,reparto,reparto_con,pagado_por&origen=eq.sheet"),
    rest.leer<{ fijo_id: string; mes: Mes; monto: string; solo_ese_mes: boolean }>(
      "fijo_montos",
      "select=fijo_id,mes,monto::text,solo_ese_mes,fijos!inner(origen)&fijos.origen=eq.sheet",
    ),
    rest.leer<ConReparto & { total: string; cantidad: number; primer_mes: Mes }>(
      "planes_de_cuotas",
      "select=total::text,cantidad,primer_mes,reparto,reparto_con,pagado_por&origen=eq.sheet",
    ),
    rest.leer<ConReparto & { tipo: "gasto" | "ingreso"; monto: string; mes_impacto: Mes }>(
      "movimientos",
      "select=tipo,monto::text,mes_impacto,reparto,reparto_con,pagado_por&origen=eq.sheet",
    ),
    rest.leer<{
      monto: string;
      impuestos: string;
      moneda: string;
      tipo_cambio: string | null;
      fecha_cobro: string | null;
    }>(
      "facturas",
      "select=monto::text,impuestos::text,moneda,tipo_cambio::text,fecha_cobro&origen=eq.sheet",
    ),
  ]);
  return {
    fijos: fijos.map((f) => ({
      ...reparto(f),
      tipo: f.tipo,
      desde: f.desde,
      hasta: f.hasta,
      meses: f.meses,
      montos: montos
        .filter((m) => m.fijo_id === f.id)
        .map((m) => ({ mes: m.mes, monto: limpiar(m.monto), soloEseMes: m.solo_ese_mes })),
    })),
    planes: planes.map((p) => ({
      ...reparto(p),
      total: limpiar(p.total),
      cantidad: p.cantidad,
      primerMes: p.primer_mes,
    })),
    movimientos: movimientos.map((m) => ({
      ...reparto(m),
      tipo: m.tipo,
      monto: limpiar(m.monto),
      mesImpacto: m.mes_impacto,
    })),
    facturas: facturas.map((f) => ({
      monto: limpiar(f.monto),
      impuestos: limpiar(f.impuestos),
      moneda: f.moneda,
      tipoCambio: f.tipo_cambio === null ? null : limpiar(f.tipo_cambio),
      fechaCobro: f.fecha_cobro,
    })),
  };
}

const c = (s: string | null): bigint => (s === null ? 0n : money(limpiar(s), "ARS").amount);

/** $ 1.234,56 (con − si es negativo); vacío si no hay dato. */
function pesos(x: bigint | string | null): string {
  if (x === null) return "";
  const v = typeof x === "bigint" ? x : c(x);
  const abs = v < 0n ? -v : v;
  const ent = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = (abs % 100n).toString().padStart(2, "0");
  return `${v < 0n ? "−" : ""}$ ${ent},${dec}`;
}

export interface DatosDelReporte {
  readonly fecha: string;
  readonly hasta: Mes;
  readonly filas: readonly FilaDeConciliacion[];
  readonly carga: Carga;
  readonly conteos: Readonly<Record<string, number>>;
}

export interface Cierre {
  readonly mes: Mes;
  readonly sinExplicarGasto: bigint;
  readonly sinExplicarIngreso: bigint;
}

/** Lo que queda de cada diferencia después de restarle las conocidas: tiene que dar 0. */
export function cierres(filas: readonly FilaDeConciliacion[], carga: Carga): Cierre[] {
  return filas.map((f) => {
    const conocida = (tipo: "gasto" | "ingreso") =>
      carga.diferencias
        .filter((d) => d.mes === f.mes && d.tipo === tipo)
        .reduce((s, d) => s + c(d.monto), 0n);
    return {
      mes: f.mes,
      sinExplicarGasto: f.difGasto === null ? 0n : c(f.difGasto) - conocida("gasto"),
      sinExplicarIngreso: f.difIngreso === null ? 0n : c(f.difIngreso) - conocida("ingreso"),
    };
  });
}

const NOMBRES: Readonly<Record<string, string>> = {
  personas: "Personas",
  clientes: "Clientes",
  fijos: "Fijos (gastos y sueldos)",
  fijo_montos: "Montos de fijos",
  planes_de_cuotas: "Planes de cuotas",
  movimientos: "Movimientos (únicos, Daily e ingresos sueltos)",
  facturas: "Facturas (C y E, de ARCA)",
  pagos_entre_personas: "Pagos entre personas (saldos al migrar)",
};

export function reporteMarkdown(d: DatosDelReporte): string {
  const { filas, carga } = d;
  const cs = cierres(filas, carga);
  const cierran = cs.filter((x) => x.sinExplicarGasto === 0n && x.sinExplicarIngreso === 0n);
  const primer = filas[0]?.mes ?? "";
  const ultimo = filas.at(-1)?.mes ?? "";
  const L: string[] = [];
  const p = (s = "") => L.push(s);

  p("# Migración de finanzas desde el Google Sheet");
  p();
  p(
    `Reporte generado por \`npm run migracion -- reporte\` el ${d.fecha}, leyendo de vuelta lo que quedó en ` +
      "Supabase y pasándolo por el motor (`src/domain`), igual que lo va a calcular la app. La hoja bajada está en " +
      "`datos/sheet/` (ignorada por git); el parser, en `scripts/migracion/`.",
  );
  p();
  p(
    `**Resultado: ${cierran.length} de ${filas.length} meses (${primer} a ${ultimo}) cierran** contra la hoja, ` +
      "contando las diferencias conocidas que se listan abajo.",
  );
  p();
  p("## Qué se migró");
  p();
  p("| Tabla | Filas |");
  p("| --- | ---: |");
  for (const [t, n] of Object.entries(d.conteos)) p(`| ${NOMBRES[t] ?? t} | ${n} |`);
  p();
  p(
    "Todo va con `origen = 'sheet'` y un `origen_ref` que sale del mes y del nombre, no de la fila:",
  );
  p();
  p("```bash");
  p(
    "npm run migracion -- armar     # lee datos/sheet y muestra lo que cargaría, sin tocar la base",
  );
  p("npm run migracion -- cargar    # upsert; borra lo migrado antes que ya no viene en la hoja");
  p("npm run migracion -- reporte   # vuelve a escribir este archivo");
  p("npm run migracion -- borrar    # saca todo lo migrado (no toca lo cargado a mano)");
  p("```");
  p();
  p("## Decisiones");
  p();
  const decisiones = [
    "Desde noviembre 2019: Osceara (nov 2019 a sep 2021), Brandformance (oct 2021 a jul 2023) y Gasto global " +
      "(ago 2023 en adelante; agosto 2023 está en las dos y gana Gasto global). Vivir solo, Daily track, " +
      "Freelance, la solapa oculta de facturas («📃 M») y Gastos familia completan cada mes.",
    "La hoja no tiene fechas: cada movimiento va al primer día de su mes. Los planes de cuotas toman como " +
      "fecha de compra el primer día del mes anterior a la cuota 1.",
    "Recurrentes: en Gasto global y Vivir solo, los conceptos en negrita + itálica; en Osceara y Brandformance, " +
      "por nombre (Spotify, OSDE, Edenor, nafta, patente…). Cada uno es un fijo con un monto cada vez que cambia; " +
      "un hueco de más de 3 meses lo corta en dos períodos.",
    `Los fijos llegan hasta ${d.hasta}: los meses posteriores de la hoja son proyecciones y no se migran (el ` +
      "fijo sigue con su último monto). Las cuotas sí van completas, porque el motor las proyecta solo.",
    "El sueldo es un fijo de ingreso por empresa (Osceara, Brandformance, Artear, MODO).",
    "Cuando la celda de «Sueldo MODO» es una suma escrita a mano (`=3027058+270000+1630552`), se separa: el " +
      "primer término es el sueldo; si la etiqueta dice «SAC», el último es el SAC (dos fijos «SAC MODO»: " +
      "el de julio, que se cobra el 1, y el de diciembre, el 18); si dice «Bono», es un ingreso suelto «Bono MODO» del mes; lo del medio es el fijo «Saldo " +
      "app MODO». Julio 2026 no tiene fórmula: se separa con datos de Facu que no están en la hoja (SAC " +
      "proporcional de $ 802.777,78 sobre $ 3.400.000; el resto, $ 2.652.444,22, es el sueldo). El bono de " +
      "agosto 2026 va con su fecha real, el 18. Ninguno cambia el total del mes.",
    "Daily: lo que termina en « A» era algo compartido con Agos donde la hoja tenía solo tu parte. Va a " +
      "medias con Agos y el total es el doble, así tu parte queda igual que en la hoja.",
    "Freelance: las facturas son las de ARCA (C en pesos y E de exportación en dólares, a Tiendamia), con su " +
      "número, fecha, descripción, razón social y CUIT reales. Cada una se cruza con la de la hoja (M antes de " +
      "junio 2025, Freelance después): de ahí salen el cliente como lo conocés (Fantasy AR, Tiendamia), el mes " +
      "de cobro y el IIBB (`impuestos`); el ingreso del mes es el neto. Las E van al dólar con que la hoja las " +
      "contó en pesos (no al oficial que informa ARCA), así el ingreso queda igual. Las que la hoja no tenía " +
      "como factura (LJYC y Pañalera en junio 2025) van cobradas el día de emisión, con la tasa de IIBB de la " +
      "hoja ese mes. Lo que la hoja contaba como freelance y no tiene factura (Tiendamia antes de agosto 2024, " +
      "entre otros) entra como un ingreso «Freelance sin factura».",
    "Alquiler de agosto 2026: la hoja tiene $ 1.145.000 («Alquiler (renovación)»), que es el alquiler nuevo de " +
      "$ 600.000 más $ 545.000 de la renovación. El fijo queda en $ 600.000 (así el gráfico de fijos y el " +
      "próximo ajuste no ven un salto) y los $ 545.000 van como un gasto único «Renovación del alquiler» del " +
      "mes. La renovación costó $ 1.320.000 (depósito $ 300.000, honorarios $ 900.000, gastos $ 120.000), pero " +
      "$ 775.000 de los honorarios se pagaron con dólares y no entran en el gasto en pesos. El total del mes " +
      "no cambia.",
    "Los muebles (junio y julio 2026) estaban en la hoja como «1/2» y «2/2» pero fueron dos pagos en efectivo " +
      "en el local: van como dos gastos del mes con su monto, no como un plan de cuotas.",
    "Gastos compartidos: lo de las solapas de gasto va como tuyo con el monto de la hoja, salvo lo que arma " +
      "Gastos familia, que va con quién pagó y su reparto (lo confirmó Facu): el Vuelo BRC a medias con Agos " +
      "(cuota de $ 235.836 que pagás vos), Regalo Enzo todo de Agos, el Cosito sillón a medias que pagó Agos, " +
      "Mi gusto, Coto y Cena Olivos a medias en enero 2027, Regalo mamá y Regalo Juan que pagó Agustina y " +
      "Netflix, que desde diciembre 2026 paga Agustina ($ 13.627; el fijo de la hoja termina en noviembre). Lo " +
      "de antes de enero ya estaba saldado: va un pago «ya saldado» por persona al migrar. Lo de enero da " +
      "exacto lo de la hoja y lo salda el pago del 1/1/2027 (Agos te pasa $ 261.910; vos le pasás $ 47.338 a " +
      "Agustina), así las dos cuentas quedan en cero y de febrero en adelante se proyectan las cuotas y Netflix. " +
      "Tu mitad del sillón (noviembre y diciembre) y los $ 277 de más de Netflix en diciembre no estaban en la " +
      "hoja: quedan como diferencia.",
    "Un monto en negativo (en la hoja solo hay tres, en el Daily track: «Compra a Agus» en abril 2026, " +
      "«Luisito» y «Almuerzo bento» en agosto 2026) eran ajustes de cuentas, no plata que entró: no se migran. " +
      "En la hoja restaban del daily; un movimiento no puede restar, así que el daily de esos meses queda más " +
      "alto que en la hoja en lo mismo (está anotado como diferencia).",
    "Las cuotas que la hoja no tenía parejas van en cuotas iguales por el total de la hoja; la diferencia de " +
      "cada mes está anotada (y en la nota del plan).",
    "No se migran «feb» ni «Europa» (presupuestos de viaje) ni «📊 Gráfico global» (es un resumen: se usa " +
      "para el total de los meses de Osceara que no lo tienen y para cruzar).",
  ];
  for (const x of decisiones) p(`- ${x}`);
  p();
  p("## Conciliación por mes");
  p();
  p(
    "Hoja: el total del mes en su solapa (si no lo tiene, el de «📊 Gráfico global»). App: lo que da el motor " +
      "con lo cargado. Diferencia: app − hoja. Sin explicar: la diferencia menos las diferencias conocidas " +
      "del mes; tiene que dar 0.",
  );
  p();
  p(
    "| Mes | Gasto hoja | Gasto app | Diferencia | Sin explicar | Ingreso hoja | Ingreso app | Diferencia | Sin explicar |",
  );
  p("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  filas.forEach((f, i) => {
    const x = cs[i];
    const se = (v: bigint | undefined) => (v === undefined || v === 0n ? "0" : `**${pesos(v)}**`);
    p(
      `| ${f.mes} | ${pesos(f.gastoHoja)} | ${pesos(f.gastoApp)} | ${pesos(f.difGasto)} | ` +
        `${se(x?.sinExplicarGasto)} | ${pesos(f.ingresoHoja)} | ${pesos(f.ingresoApp)} | ` +
        `${pesos(f.difIngreso)} | ${se(x?.sinExplicarIngreso)} |`,
    );
  });
  p();
  p("## Diferencias conocidas");
  p();
  const porMes = new Map<string, string[]>();
  for (const x of carga.diferencias) {
    const lista = porMes.get(x.mes) ?? [];
    lista.push(`${x.tipo} ${pesos(x.monto)}: ${x.motivo}`);
    porMes.set(x.mes, lista);
  }
  for (const [mes, lista] of [...porMes].sort(([a], [b]) => (a < b ? -1 : 1))) {
    p(`- **${mes}**: ${lista.join("; ")}.`);
  }
  p();
  const cruces = carga.totales.filter(
    (t) => t.gasto !== null && t.graficoGasto !== null && c(t.gasto) !== c(t.graficoGasto),
  );
  if (cruces.length > 0) {
    p("## Contra el «📊 Gráfico global»");
    p();
    p(
      "Meses donde el total de la solapa no coincide con el del gráfico (la conciliación usa el de la solapa):",
    );
    p();
    for (const t of cruces)
      p(`- ${t.mes}: solapa ${pesos(t.gasto)}, gráfico ${pesos(t.graficoGasto)}.`);
    p();
  }
  p("## Avisos de la lectura");
  p();
  p("Lo que no cerró a la primera, fue ambiguo o se interpretó; cada uno dice de qué celda sale.");
  p();
  for (const a of carga.avisos) p(`- ${a}`);
  p();
  return L.join("\n");
}
