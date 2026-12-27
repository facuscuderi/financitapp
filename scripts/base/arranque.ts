/**
 * Arranca el grupo con lo que ya se dividían (docs/plan-grupo-del-mes.md): lo de Splitwise hasta el arranque entra como
 * historial, solo para leer; desde el arranque, gastos de verdad: los que ya están en la app (la misma fila, con su medio, su nota
 * y su origen), los que estaban solo en Splitwise y lo que se pasaron. La cuenta de antes con esa persona queda en cero.
 *
 * Uso: npm run arrancar-grupo -- <pase.json>            lo ensaya en local sobre el último respaldo, también el deshacer
 *      npm run arrancar-grupo -- <pase.json> aplicar     además, si el ensayo cierra, lo hace en producción
 *      npm run arrancar-grupo -- <pase.json> deshacer    vuelve producción a como estaba, si nadie tocó nada del grupo
 *
 * El `pase.json` y el CSV viven en `datos/splitwise/` del checkout principal: son datos reales y nunca van al repo.
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { cuentaAl, type DatosCompartidos } from "../../src/data/compartido";
import { cuentaDelGrupo } from "../../src/data/grupoCuenta";
import {
  dinero,
  miParteDeCuota,
  miParteDeMovimiento,
  planDe,
  repartoDe,
} from "../../src/data/motor";
import { type Fila, selectDe, type Tabla } from "../../src/data/tablas";
import {
  add,
  dividirEnGrupo,
  type Money,
  mesDe,
  money,
  neg,
  sub,
  sum,
  sumarMeses,
  toDecimalString,
  zero,
} from "../../src/domain";
import { abrir, elUltimo } from "./archivos";
import { CONTROL_DE_GRUPOS } from "./grupo";
import { baseLocal, migraciones, migrar } from "./local";
import { restaurar } from "./restaurar";
import { type FilaDeSplitwise, leerSplitwise } from "./splitwise";

/** Lo que decide Facu. Una fila se nombra con su fecha y su concepto, tal como están escritos donde está. */
interface Pase {
  nombre: string;
  /** El mes con que arranca el grupo. */
  desde: string;
  /** El archivo de Splitwise, al lado de este, y el nombre de tu columna. */
  splitwise: string;
  yo: string;
  /** Lo de Splitwise desde el arranque que ya está en la app: no se crea de nuevo. */
  yaEstan: string[];
  /** Lo de Splitwise desde el arranque que tampoco se crea, aunque no esté. */
  noCrear: string[];
  /** Lo de la app que no va al grupo. */
  noPasan: string[];
  /** Desde qué mes cuentan las cuotas que ya estaban en curso. Las de antes quedan marcadas como saldadas. */
  cuotasDesde: string;
  /**
   * Si los pagos entre los dos cargados en la app desde el arranque fueron plata de verdad: van al grupo. Si no, eran la marca de
   * que las cuotas anteriores a `cuotasDesde` estaban saldadas, y se borran: ahora lo dice cada compra.
   */
  pagos: boolean;
  /** Cuánto te tienen que deber en pesos al terminar el mes de arranque: si no da, no se hace. */
  saldo: string;
}
const [ruta = "", modo = "ensayar"] = process.argv.slice(2);
if (!ruta || !["ensayar", "aplicar", "deshacer"].includes(modo))
  throw new Error("Uso: npm run arrancar-grupo -- <pase.json> [aplicar | deshacer]");
const pase = JSON.parse(readFileSync(ruta, "utf8")) as Pase;
const { desde, nombre } = pase;
if (!/^\d{4}-\d{2}$/.test(desde) || !nombre) throw new Error("Al pase le falta desde o nombre");
if (!/^\d{4}-\d{2}$/.test(pase.cuotasDesde) || pase.cuotasDesde < desde)
  throw new Error("cuotasDesde tiene que ser el mes de arranque o uno posterior");
const DESHACER = join(dirname(resolve(ruta)), "deshacer.sql");

async function enProduccion(query: string) {
  const env = readFileSync(join(import.meta.dirname, "../../.env.local"), "utf8");
  const token = /^SUPABASE_ACCESS_TOKEN="?([^"\r\n]+)/m.exec(env)?.[1];
  const res = await fetch(
    "https://api.supabase.com/v1/projects/omddarsajjgyhezclhvn/database/query",
    {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ query }),
    },
  );
  if (!res.ok) throw new Error(`No se hizo nada: ${res.status} ${await res.text()}`);
}
if (modo === "deshacer") {
  await enProduccion(readFileSync(DESHACER, "utf8"));
  console.log("Deshecho en producción. Corré npm run respaldo para controlar.");
  process.exit();
}

const YO = "3520fc22-63a2-4fdf-9904-2d5d783479fa";

const archivo = elUltimo();
const { creado, migraciones: aplicadas, volcado } = abrir(archivo);
const minutos = (Date.now() - Date.parse(creado)) / 60_000;
if (
  modo === "aplicar" &&
  (minutos > 15 || !aplicadas.some((m) => m.endsWith("_historial_de_grupo")))
)
  throw new Error("Hace falta un respaldo de hace menos de 15 minutos, con la migración aplicada");

const db = await baseLocal(aplicadas);
await restaurar(db, volcado);
await migrar(
  db,
  migraciones().filter((m) => !aplicadas.includes(m)),
);
const leer = async <T extends Tabla>(tabla: T, donde: string) => {
  const columnas = selectDe(tabla)
    .split(",")
    .map((c) => (c.includes("::") ? `${c} as ${c.split("::")[0]}` : c));
  const { rows } = await db.query<{ f: Fila<T> }>(
    `select to_jsonb(x) as f from (select ${columnas} from public.${tabla} where ${donde}) x`,
  );
  return rows.map((r) => r.f);
};
const mias = `owner_id = '${YO}'`;
const { rows: cuentas } = await db.query<{ persona: string; usuario: string }>(
  `select persona_id as persona, usuario_id as usuario from public.invitaciones
   where ${mias} and usuario_id is not null`,
);
const [otra] = cuentas;
if (!otra || cuentas.length > 1) throw new Error("Tiene que haber una sola persona con cuenta");
const [persona] = await leer("personas", `${mias} and id = '${otra.persona}'`);
if (!persona) throw new Error("Falta su ficha");

// Lo que pasa ------------------------------------------------------------------------------------------------------------

const con = `(pagado_por = '${otra.persona}' or '${otra.persona}' = any (reparto_con))`;
const todos = await leer(
  "movimientos",
  `${mias} and ${con} and gasto_id is null and tipo = 'gasto' and estado = 'confirmado' and mes_impacto >= '${desde}'`,
);
/** Las filas que nombra una lista del pase. Cada nombre tiene que encontrar la suya, y una sola. */
function nombradas<T extends { fecha: string; descripcion: string }>(
  lista: string[],
  filas: readonly T[],
) {
  const out = new Set<T>();
  for (const cual of lista) {
    const [f, otraIgual] = filas.filter((x) => `${x.fecha} ${x.descripcion}` === cual);
    if (!f || otraIgual) throw new Error(`«${cual}» tiene que ser una sola fila`);
    out.add(f);
  }
  return out;
}
const quedan = nombradas(pase.noPasan, todos);
const movs = todos.filter((m) => !quedan.has(m));
const planes = (await leer("planes_de_cuotas", `${mias} and ${con} and gasto_id is null`)).filter(
  (p) => sumarMeses(p.primer_mes, p.cantidad - 1) >= desde,
);

const suPersona = `${mias} and persona_id = '${otra.persona}'`;
const pagos = await leer("pagos_entre_personas", `${suPersona} and fecha >= '${desde}-01'`);
const alGrupo = pase.pagos ? pagos : [];

const { filas: deSplitwise, saldos } = leerSplitwise(
  readFileSync(resolve(dirname(ruta), pase.splitwise), "utf8"),
  pase.yo,
);
const viejas = deSplitwise.filter((f) => mesDe(f.fecha) < desde);
const recientes = deSplitwise.filter((f) => mesDe(f.fecha) >= desde);
const yaEstan = nombradas(pase.yaEstan, recientes);
const noCrear = nombradas(pase.noCrear, recientes);
const nuevas = recientes.filter((f) => !yaEstan.has(f) && !noCrear.has(f));
const plata = (centavos: number) => (centavos / 100).toFixed(2);
const monto = (f: FilaDeSplitwise) => money(plata(f.total), f.moneda);
const neto = (f: FilaDeSplitwise) => money(plata(f.neto), f.moneda);

const q = (v: string | null) => (v === null ? "null" : `'${v.replaceAll("'", "''")}'`);
/** La llamada que pasa una fila al grupo, tal como estaba repartida. `yo` y `ella` son los miembros. */
function pasar(
  f: Fila<"movimientos"> | Fila<"planes_de_cuotas">,
  total: Money,
  x: { fecha: string; hora: string | null; mes: string; daily: boolean; cuotas: number },
): string {
  const solo = "solo_mio" in f && f.solo_mio ? dinero(f.solo_mio, f.moneda) : null;
  const paga = f.pagado_por === null ? "yo" : "ella";
  const reparto = repartoDe(f);
  if (reparto.tipo === "varios") throw new Error(`${f.id}: se divide entre más personas`);
  const entre =
    reparto.tipo === "mitad" ? ["yo", "ella"] : reparto.tipo === "mio" ? ["yo"] : ["ella"];
  const partes = dividirEnGrupo(total, paga, entre, new Map(solo ? [["yo", solo]] : []));
  const json = partes.map(
    (p) =>
      `jsonb_build_object('miembro', ${p.miembro}, 'monto', '${toDecimalString(p.monto)}', 'solo', ${q(p.solo && toDecimalString(p.solo))})`,
  );
  return `  perform public.guardar_gasto(gen_random_uuid(), grupo, null, ${q(f.descripcion)}, ${q(x.fecha)}, ${q(x.hora)},
    ${toDecimalString(total)}, ${q(f.moneda)}, ${paga}, ${q(x.mes)}, ${x.daily}, jsonb_build_array(${json.join(", ")}),
    ${q(f.id)}, ${q(f.medio_id)}, ${q(f.canal)}, ${q(f.nota)}, true, ${x.cuotas});`;
}
/** Un gasto que estaba solo en Splitwise: del Daily, sin medio de pago, que el archivo no dice. */
function crear(f: FilaDeSplitwise): string {
  const [paga, noPaga] = f.neto > 0 ? ["yo", "ella"] : ["ella", "yo"];
  if (f.esPago)
    return `  perform public.guardar_pago(gen_random_uuid(), grupo, null, ${paga}, ${noPaga}, ${plata(f.total)}, ${q(f.moneda)}, ${q(f.fecha)});`;
  const entera = Math.abs(f.neto) === f.total;
  const partes = dividirEnGrupo(monto(f), paga, entera ? [noPaga] : [paga, noPaga]);
  const suya = partes.find((p) => p.miembro === noPaga)?.monto;
  if (!suya || Math.abs(Number(toDecimalString(suya)) * 100 - Math.abs(f.neto)) > 1)
    throw new Error(`${f.fecha} ${f.descripcion}: no es a medias ni entero de uno`);
  const json = partes.map(
    (p) =>
      `jsonb_build_object('miembro', ${p.miembro}, 'monto', '${toDecimalString(p.monto)}', 'solo', null)`,
  );
  return `  perform public.guardar_gasto(gen_random_uuid(), grupo, null, ${q(f.descripcion)}, ${q(f.fecha)}, null,
    ${plata(f.total)}, ${q(f.moneda)}, ${paga}, ${q(mesDe(f.fecha))}, true, jsonb_build_array(${json.join(", ")}),
    null, null, null, null, true, 1);`;
}
const llamadas = [
  ...movs.map((m) =>
    pasar(m, dinero(m.monto, m.moneda), {
      ...{ fecha: m.fecha, hora: m.hora, mes: m.mes_impacto, daily: m.es_daily, cuotas: 1 },
    }),
  ),
  ...planes.map((p) =>
    pasar(p, dinero(p.total, p.moneda), {
      ...{ fecha: p.fecha_compra, hora: null, mes: p.primer_mes, daily: false },
      cuotas: p.cantidad,
    }),
  ),
  ...nuevas.map(crear),
  ...alGrupo.map((p) => {
    const [de, a] = p.sentido === "me_paso" ? ["ella", "yo"] : ["yo", "ella"];
    return `  perform public.guardar_pago(gen_random_uuid(), grupo, null, ${de}, ${a}, ${p.monto}, ${q(p.moneda)}, ${q(p.fecha)}, ${q(p.nota)}, ${q(p.medio_id)});`;
  }),
];
const historial = viejas.map((f) => {
  const [paga, debe] = f.neto > 0 ? ["yo", "ella"] : ["ella", "yo"];
  return `(grupo, 'splitwise', ${q(f.ref)}, ${f.orden}, ${f.esPago}, ${q(f.fecha)}::date, ${q(f.descripcion)}, ${q(f.categoria || null)}, ${plata(f.total)}, ${q(f.moneda)}, ${paga}, ${debe}, ${plata(Math.abs(f.neto))})`;
});
const ids = (filas: readonly { id: string }[]) =>
  `array[${filas.map((f) => q(f.id)).join(", ")}]::uuid[]`;
// Todo o nada. Si alguna fila ya no es la del respaldo, no se pasa ninguna
const sql = `do $arranque$
declare
  grupo uuid;
  yo uuid;
  ella uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"${YO}"}', true);
  if ${movs.length} <> (select count(*) from public.movimientos m join (values ${
    movs.map((m) => `(${q(m.id)}::uuid, ${m.monto}, ${q(m.mes_impacto)})`).join(", ") ||
    "(null::uuid, 0, '')"
  }) v (id, monto, mes) on v.id = m.id and v.monto = m.monto and v.mes = m.mes_impacto and m.gasto_id is null)
    or ${planes.length} <> (select count(*) from public.planes_de_cuotas p join (values ${
      planes.map((p) => `(${q(p.id)}::uuid, ${p.total}, ${q(p.primer_mes)})`).join(", ") ||
      "(null::uuid, 0, '')"
    }) v (id, total, mes) on v.id = p.id and v.total = p.total and v.mes = p.primer_mes and p.gasto_id is null)
    or ${pagos.length} <> (select count(*) from public.pagos_entre_personas where id = any (${ids(pagos)})) then
    raise exception 'Algo cambió desde el respaldo';
  end if;
  grupo := public.crear_grupo(${q(nombre)}, ${q(otra.persona)}, ${q(desde)});
  select m.id into strict yo from public.miembros m where m.grupo_id = grupo and m.usuario_id = '${YO}';
  select m.id into strict ella from public.miembros m where m.grupo_id = grupo and m.usuario_id = '${otra.usuario}';
${llamadas.join("\n")}
  -- sin sesión: lo que sigue no pasa por la Papelera, de donde podría volver y contar dos veces
  perform set_config('request.jwt.claims', '', true);
  insert into public.historial_de_grupo
    (grupo_id, fuente, ref, orden, es_pago, fecha, descripcion, categoria, total, moneda, pagado_por, debe, deuda)
  values ${historial.join(",\n    ")};
  delete from public.pagos_entre_personas where id = any (${ids(pagos)});
  -- la cuenta de antes queda cerrada: las cuotas que ya vencieron y el Daily viejo están en el historial
  update public.planes_de_cuotas set antes_hasta = null where id = any (${ids(planes)});
  update public.gastos_de_grupo g set saldado_hasta = ${q(sumarMeses(pase.cuotasDesde, -1))}
  from public.planes_de_cuotas p where p.gasto_id = g.id and p.id = any (${ids(planes.filter((p) => pase.cuotasDesde > desde && p.primer_mes < pase.cuotasDesde))});
  update public.personas set daily_suma_a_cuenta = false where ${mias} and id = ${q(otra.persona)};
end;
$arranque$;`;

// El ensayo ----------------------------------------------------------------------------------------------------------------

const meses = Array.from({ length: 30 }, (_, i) => sumarMeses(desde, i - 6));
const datos = async (): Promise<DatosCompartidos> => ({
  movimientos: await leer("movimientos", `${mias} and estado = 'confirmado'`),
  fijos: await leer("fijos", mias),
  montos: await leer("fijo_montos", mias),
  planes: await leer("planes_de_cuotas", mias),
  pagos: await leer("pagos_entre_personas", mias),
});
/** Tu parte de lo suelto y de las cuotas de cada mes: lo que suma en Gasto del mes. */
const gastoDe = (x: DatosCompartidos, moneda: "ARS" | "USD") =>
  meses.map((mes) =>
    sum(
      [
        ...x.movimientos
          .filter((m) => m.tipo === "gasto" && m.mes_impacto === mes && m.moneda === moneda)
          .map(miParteDeMovimiento),
        ...x.planes
          .filter((p) => p.moneda === moneda)
          .flatMap((p) =>
            planDe(p)
              .cuotas.filter((c) => c.mes === mes)
              .map((c) => miParteDeCuota(p, c)),
          ),
      ],
      moneda,
    ),
  );
const problemas: string[] = [];
const avisos: string[] = [];
const v = toDecimalString;

/** Cada tabla entera, sin `updated_at`, para comparar. */
const foto = async (donde = "true") => {
  const { rows } = await db.query<{ t: string }>(
    "select relname::text as t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1",
  );
  const out: Record<string, string> = {};
  for (const { t } of rows) {
    const { rows: f } = await db.query<{ h: string }>(
      `select md5(coalesce(string_agg(x.f, '|' order by x.f), '')) as h
       from (select (j - 'updated_at')::text as f from (select to_jsonb(y) as j from public.${t} y) z where ${donde}) x`,
    );
    out[t] = f[0]?.h ?? "";
  }
  return out;
};
const crudas = async (tabla: string, filas: readonly { id: string }[]) =>
  (
    await db.query<{ f: string }>(
      `select to_jsonb(x)::text as f from public.${tabla} x where id = any (${ids(filas)})`,
    )
  ).rows.map((x) => x.f);
const columnas = async (tabla: string) =>
  (
    await db.query<{ c: string }>(
      `select column_name::text as c from information_schema.columns
       where table_schema = 'public' and table_name = $1 and column_name not in ('id', 'owner_id', 'updated_at')`,
      [tabla],
    )
  ).rows.map((x) => x.c);

// Deshacer: las filas de antes vuelven tal cual, y lo que creó el pase se borra. Si algo del grupo cambió después, no hace nada
const vuelve = async (tabla: string, filas: readonly { id: string }[]) => {
  const cols = await columnas(tabla);
  return (await crudas(tabla, filas)).map(
    (f) =>
      `  update public.${tabla} t set (${cols.join(", ")}) = (select ${cols.map((c) => `o.${c}`).join(", ")}
    from jsonb_populate_record(null::public.${tabla}, ${q(f)}) o) where t.id = ${q((JSON.parse(f) as { id: string }).id)};`,
  );
};
const { rows: suyasDeAntes } = await db.query<{ id: string }>(
  "select id from public.personas where owner_id = $1",
  [otra.usuario],
);
const deshacer = `do $deshacer$
declare
  grupo uuid;
  fichas uuid[];
begin
  select a.grupo_id into strict grupo from public.miembros a join public.miembros b on b.grupo_id = a.grupo_id
  where a.usuario_id = '${YO}' and b.usuario_id = '${otra.usuario}';
  if (select count(*) from public.gastos_de_grupo g where g.grupo_id = grupo) <> ${movs.length + planes.length + nuevas.filter((f) => !f.esPago).length}
    or (select count(*) from public.pagos_de_grupo p where p.grupo_id = grupo) <> ${alGrupo.length + nuevas.filter((f) => f.esPago).length}
    or exists (select 1 from public.gastos_de_grupo g where g.grupo_id = grupo and (g.version <> 1 or g.borrado_at is not null))
    or exists (select 1 from public.pagos_de_grupo p where p.grupo_id = grupo and (p.version <> 1 or p.borrado_at is not null)) then
    raise exception 'Alguien ya cambió algo del grupo: no se deshizo nada';
  end if;
  select array_agg(f.persona_id) into fichas from public.fichas_de_miembros f
  join public.miembros m on m.id = f.miembro_id where m.grupo_id = grupo and f.owner_id = '${otra.usuario}';
  delete from public.movimientos where id <> all (${ids(movs)})
    and gasto_id in (select g.id from public.gastos_de_grupo g where g.grupo_id = grupo);
  delete from public.planes_de_cuotas where id <> all (${ids(planes)})
    and gasto_id in (select g.id from public.gastos_de_grupo g where g.grupo_id = grupo);
  delete from public.actividad_de_grupo where grupo_id = grupo;
  delete from public.historial_de_grupo where grupo_id = grupo;
  delete from public.pagos_de_grupo where grupo_id = grupo;
  delete from public.partes where grupo_id = grupo;
  delete from public.gastos_de_grupo where grupo_id = grupo;
  delete from public.fichas_de_miembros f using public.miembros m where m.id = f.miembro_id and m.grupo_id = grupo;
  delete from public.miembros where grupo_id = grupo;
  delete from public.grupos where id = grupo;
  delete from public.personas where owner_id = '${otra.usuario}' and id = any (fichas)
    and id <> all (${ids(suyasDeAntes)});
${[...(await vuelve("movimientos", movs)), ...(await vuelve("planes_de_cuotas", planes)), ...(await vuelve("personas", [persona]))].join("\n")}
${(await crudas("pagos_entre_personas", pagos))
  .map(
    (f) =>
      `  insert into public.pagos_entre_personas select * from jsonb_populate_record(null::public.pagos_entre_personas, ${q(f)});`,
  )
  .join("\n")}
end;
$deshacer$;`;

// Lo de Splitwise que parece estar en la app, y al revés, sin que el pase lo diga
const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const mismoTotal = (f: FilaDeSplitwise, m: { monto: string; moneda: string }) =>
  m.moneda === f.moneda && Math.abs(Number(m.monto) * 100 - f.total) <= 1;
const sinUsar = new Set(movs);
for (const f of yaEstan) {
  const suya = [...sinUsar].find(
    (m) =>
      mismoTotal(f, m) &&
      dias(m.fecha, f.fecha) <= 10 &&
      (m.pagado_por === null) === f.neto > 0 &&
      (m.reparto === "mitad") === Math.abs(f.neto) < f.total,
  );
  if (suya) sinUsar.delete(suya);
  else problemas.push(`${f.fecha} ${f.descripcion}: no está igual en la app`);
}
const gastos = await leer("movimientos", `${mias} and tipo = 'gasto' and fecha >= '${desde}-01'`);
for (const f of nuevas)
  for (const m of gastos)
    if (
      dias(m.fecha, f.fecha) <= 10 &&
      (mismoTotal(f, m) || mismoTotal({ ...f, total: Math.abs(f.neto) }, m))
    )
      avisos.push(
        `«${f.fecha} ${f.descripcion}» de Splitwise se parece a «${m.fecha} ${m.descripcion}» de la app (${m.reparto})`,
      );
// Las cuotas que vencieron antes del arranque tienen que estar en Splitwise: en el grupo cuentan solo por ahí
const cuotasAntesDe = (mes: string) =>
  planes.flatMap((p) =>
    planDe(p)
      .cuotas.filter((c) => c.mes < mes)
      .map((c) => ({ p, c })),
  );
for (const { p, c } of cuotasAntesDe(desde))
  if (
    !viejas.some(
      (f) =>
        mesDe(f.fecha) === c.mes &&
        f.moneda === p.moneda &&
        Math.abs(Number(v(c.monto)) * 100 - f.total) <= 1 &&
        (p.pagado_por === null) === f.neto > 0,
    )
  )
    problemas.push(`La cuota ${c.numero} de «${p.descripcion}» no está en Splitwise`);

const antes = await datos();
const eraTodo = await foto();
// lo que no es de nadie del grupo ni lo toca el pase
const ajeno = `not (j ? 'gasto_id' and j ->> 'gasto_id' is not null)`;
await db.exec(sql);
const despues = await datos();
for (const { problema } of (await db.query<{ problema: string }>(CONTROL_DE_GRUPOS)).rows)
  problemas.push(problema);

const [grupo] = await leer("grupos", "true");
const miembros = await leer("miembros", "true");
const yo = miembros.find((m) => m.usuario_id === YO)?.id ?? "";
const ella = miembros.find((m) => m.usuario_id === otra.usuario)?.id ?? "";
const [cerrada] = await leer("personas", `${mias} and id = '${otra.persona}'`);
if (!grupo || !cerrada) throw new Error("No se armó el grupo");
const delGrupo = {
  grupo,
  gastos: await leer("gastos_de_grupo", "true"),
  partes: await leer("partes", "true"),
  pagos: await leer("pagos_de_grupo", "true"),
  historial: await leer("historial_de_grupo", "true"),
};
if (delGrupo.historial.length !== viejas.length) problemas.push("Falta historial");

// Cuentas aparte: lo que tiene que dar, hecho con el CSV y con las filas de antes, sin mirar el grupo
const loQuePasa: DatosCompartidos = {
  ...antes,
  movimientos: antes.movimientos.filter((m) => movs.some((x) => x.id === m.id)),
  fijos: [],
  pagos: antes.pagos.filter((p) => alGrupo.some((x) => x.id === p.id)),
};
const conDaily = { ...persona, daily_suma_a_cuenta: true };
const sumaDe = (filas: readonly FilaDeSplitwise[], moneda: "ARS" | "USD") =>
  sum(
    filas.filter((f) => f.moneda === moneda).map((f) => neto(f)),
    moneda,
  );
let mayor = 0n;
const igual = (que: string, tiene: Money, da: Money, margen = 0) => {
  const d = sub(tiene, da).amount;
  const abs = d < 0n ? -d : d;
  if (abs > mayor) mayor = abs;
  if (abs > BigInt(margen)) problemas.push(`${que}: tiene que dar ${v(tiene)} y da ${v(da)}`);
};
// un centavo por compra en cuotas: hoy cada cuota se redondea sola, y desde el grupo cierran
const centavos = planes.length * 2;
const tabla: string[] = [];
for (const moneda of ["ARS", "USD"] as const) {
  const saldoEn = (mes: string, de = yo) => cuentaDelGrupo(delGrupo, de, mes, moneda).saldo;
  // el historial, mes a mes contra el archivo
  let mes = mesDe(viejas[0]?.fecha ?? `${desde}-01`);
  for (; mes < desde; mes = sumarMeses(mes, 1)) {
    const tiene = sumaDe(
      viejas.filter((f) => mesDe(f.fecha) <= mes),
      moneda,
    );
    igual(`El saldo de ${mes} en Splitwise`, tiene, saldoEn(mes));
    if (mes >= sumarMeses(desde, -6))
      tabla.push(`${mes} ${moneda}: ${v(tiene)}, ${v(saldoEn(mes))}`);
  }
  // desde el arranque: lo que dice Splitwise hoy, más lo de la app que no estaba ahí
  const enLosDos = sumaDe(
    recientes.filter((f) => yaEstan.has(f)),
    moneda,
  );
  // la marca que se borra tiene que cubrir justo las cuotas que ahora quedan como saldadas: si no, tapaba otra cosa
  if (!pase.pagos)
    igual(
      `La cuenta de antes sin el Daily, hasta las cuotas de ${pase.cuotasDesde}`,
      zero(moneda),
      cuentaAl(
        { ...persona, daily_suma_a_cuenta: false },
        antes,
        sumarMeses(pase.cuotasDesde, -1),
        moneda,
      ).saldo,
    );
  const previas = sum(
    cuotasAntesDe(pase.cuotasDesde)
      .filter(({ p }) => p.moneda === moneda)
      .map(({ p, c }) =>
        p.pagado_por ? neg(miParteDeCuota(p, c)) : sub(c.monto, miParteDeCuota(p, c)),
      ),
    moneda,
  );
  const hoy = money(plata(saldos[moneda] ?? 0), moneda);
  for (const m of meses.filter((x) => x >= desde)) {
    const deLaApp = sub(sub(cuentaAl(conDaily, loQuePasa, m, moneda).saldo, previas), enLosDos);
    const sinCrear = sumaDe([...noCrear], moneda);
    igual(`El saldo de ${m}`, add(sub(hoy, sinCrear), deLaApp), saldoEn(m), centavos);
  }
  const [era, es] = [gastoDe(antes, moneda), gastoDe(despues, moneda)];
  for (const [i, m] of meses.entries()) {
    const suma = sum(
      nuevas
        .filter((f) => !f.esPago && f.moneda === moneda && mesDe(f.fecha) === m)
        .map((f) => (f.neto > 0 ? sub(monto(f), neto(f)) : neg(neto(f)))),
      moneda,
    );
    igual(`Tu gasto de ${m}`, add(era[i] ?? zero(moneda), suma), es[i] ?? zero(moneda), centavos);
    igual(`Los dos saldos de ${m}`, neg(saldoEn(m)), saldoEn(m, ella));
    igual(`La cuenta de antes en ${m}`, zero(moneda), cuentaAl(cerrada, despues, m, moneda).saldo);
  }
}
const fin = cuentaDelGrupo(delGrupo, yo, desde, "ARS");
if (v(fin.saldo) !== pase.saldo)
  problemas.push(`Al terminar ${desde} el saldo es ${v(fin.saldo)} y el pase dice ${pase.saldo}`);

const { rows: suyas } = await db.query<{ n: number }>(
  `select ((select count(*) from public.movimientos where owner_id = $1 and gasto_id is not null)
    + (select count(*) from public.planes_de_cuotas where owner_id = $1 and gasto_id is not null))::int as n`,
  [otra.usuario],
);

// Nada más cambió: afuera de las tablas del grupo, solo las filas que pasan, los pagos, y la ficha
const DEL_GRUPO =
  /^(grupos|miembros|fichas_de_miembros|gastos_de_grupo|partes|pagos_de_grupo|actividad_de_grupo|historial_de_grupo|mis_pagos_de_grupo)$/;
const ahora = await foto(ajeno);
// correrlo dos veces o deshacerlo después de un cambio no hace nada
const rechaza = async (que: string, previo: string, sentencia: string) => {
  await db.exec(`begin; ${previo}; savepoint paso`);
  const paso = await db.exec(sentencia).then(
    () => true,
    () => false,
  );
  await db.exec("rollback");
  if (paso) problemas.push(`${que} tendría que fallar`);
};
await rechaza("Repetir el pase", "select 1", sql);
await rechaza("Deshacer con cambios", "update public.gastos_de_grupo set version = 2", deshacer);
await db.exec(deshacer);
const volvio = await foto();
for (const [t, h] of Object.entries(eraTodo))
  if (volvio[t] !== h) problemas.push(`Al deshacer, ${t} no queda como estaba`);
const pasan = [...movs, ...planes].map((f) => q(f.id)).join(", ") || "null";
const sinLasQuePasan = await foto(`coalesce(j ->> 'id', '') <> all (array[${pasan}])`);
for (const [t, h] of Object.entries(ahora))
  if (
    !DEL_GRUPO.test(t) &&
    !["pagos_entre_personas", "personas"].includes(t) &&
    sinLasQuePasan[t] !== h
  )
    problemas.push(`Cambió ${t}`);
await db.close();

console.log(`Sobre el respaldo del ${creado}, desde ${desde}:
- Historial: ${viejas.length} filas (${viejas.filter((f) => f.esPago).length} pagos, ${viejas.filter((f) => f.moneda === "USD").length} en dólares), de ${viejas[0]?.fecha} a ${viejas.at(-1)?.fecha}.
- De la app pasan ${movs.filter((m) => m.es_daily).length} gastos del Daily, ${movs.filter((m) => !m.es_daily).length} únicos, ${planes.length} compras en cuotas y ${alGrupo.length} pagos${pagos.length > alGrupo.length ? ` (${pagos.length} era una marca y se borra)` : ""}. Las cuotas cuentan desde ${pase.cuotasDesde}.
- De Splitwise se crean ${nuevas.length} (${nuevas.filter((f) => f.neto < 0).length} que pagó la otra persona) y ${yaEstan.size} ya estaban. En la otra cuenta quedan ${suyas[0]?.n} filas.
- Últimos meses, Splitwise y el grupo:
${tabla.map((t) => `    ${t}`).join("\n")}
- ${desde}: venía ${v(fin.venia)}, Daily ${v(fin.daily.efecto)}, del mes ${v(fin.delMes.efecto)}, pagos ${v(fin.pagos)}. Saldo ${v(fin.saldo)}.
- ${sumarMeses(desde, 1)}: ${v(cuentaDelGrupo(delGrupo, yo, sumarMeses(desde, 1), "ARS").saldo)}.
- La cuenta de antes: hoy ${v(cuentaAl(persona, antes, desde, "ARS").saldo)}, después ${v(cuentaAl(cerrada, despues, desde, "ARS").saldo)}.
- La mayor diferencia en cualquier control: ${mayor} centavos.`);
for (const a of avisos) console.log(`! ${a}`);
if (problemas.length) {
  console.error(`No cierra:\n${problemas.map((p) => `- ${p}`).join("\n")}`);
  process.exit(1);
}
if (modo === "ensayar") {
  console.log("Cierra, y deshacerlo deja todo como estaba. Producción no se tocó.");
  process.exit();
}

if (existsSync(DESHACER)) throw new Error(`Ya hay un ${DESHACER}: miralo antes de seguir`);
writeFileSync(DESHACER, deshacer);
try {
  await enProduccion(sql);
} catch (e) {
  // no hay nada que deshacer
  unlinkSync(DESHACER);
  throw e;
}
console.log("Hecho en producción. Corré npm run respaldo para controlar que haya quedado igual.");
