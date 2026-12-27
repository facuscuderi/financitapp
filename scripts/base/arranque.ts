/**
 * Arranca el grupo con lo que ya está cargado con la otra persona (docs/plan-grupo-del-mes.md): los gastos sueltos desde el mes
 * de arranque y las compras en cuotas que siguen. Cada fila es la misma, con su medio, su nota y su origen; a la otra persona se
 * le crea la suya. Los pagos entre los dos y lo de antes quedan en la cuenta de antes.
 *
 * Uso: npm run arrancar-grupo -- 2026-12 "Casa"           lo ensaya en local sobre el último respaldo y dice cómo queda
 *      npm run arrancar-grupo -- 2026-12 "Casa" aplicar    además, si el ensayo cierra, lo hace en producción
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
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
  sub,
  sum,
  sumarMeses,
  toDecimalString,
  zero,
} from "../../src/domain";
import { abrir, elUltimo } from "./archivos";
import { CONTROL_DE_GRUPOS } from "./grupo";
import { baseLocal } from "./local";
import { restaurar } from "./restaurar";

const [desde = "", nombre = "", modo = "ensayar"] = process.argv.slice(2);
if (!/^\d{4}-\d{2}$/.test(desde) || !nombre || !["ensayar", "aplicar"].includes(modo))
  throw new Error('Uso: npm run arrancar-grupo -- 2026-12 "Casa" [aplicar]');
const YO = "3520fc22-63a2-4fdf-9904-2d5d783479fa";

const archivo = elUltimo();
const { creado, migraciones, volcado } = abrir(archivo);
const minutos = (Date.now() - Date.parse(creado)) / 60_000;
if (modo === "aplicar" && (minutos > 15 || !migraciones.some((m) => m.endsWith("_grupo_cuotas"))))
  throw new Error("Hace falta un respaldo de hace menos de 15 minutos, con la migración aplicada");

const db = await baseLocal();
await restaurar(db, volcado);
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
const movs = await leer(
  "movimientos",
  `${mias} and ${con} and gasto_id is null and tipo = 'gasto' and estado = 'confirmado' and mes_impacto >= '${desde}'`,
);
const planes = (await leer("planes_de_cuotas", `${mias} and ${con} and gasto_id is null`)).filter(
  (p) => sumarMeses(p.primer_mes, p.cantidad - 1) >= desde,
);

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
];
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
    }) v (id, total, mes) on v.id = p.id and v.total = p.total and v.mes = p.primer_mes and p.gasto_id is null) then
    raise exception 'Algo cambió desde el respaldo';
  end if;
  grupo := public.crear_grupo(${q(nombre)}, ${q(otra.persona)}, ${q(desde)});
  select m.id into strict yo from public.miembros m where m.grupo_id = grupo and m.usuario_id = '${YO}';
  select m.id into strict ella from public.miembros m where m.grupo_id = grupo and m.usuario_id = '${otra.usuario}';
${llamadas.join("\n")}
  perform set_config('request.jwt.claims', '', true);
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
const antes = await datos();
await db.exec(sql);
const despues = await datos();
for (const { problema } of (await db.query<{ problema: string }>(CONTROL_DE_GRUPOS)).rows)
  problemas.push(problema);

const [grupo] = await leer("grupos", "true");
const miembros = await leer("miembros", "true");
const yo = miembros.find((m) => m.usuario_id === YO)?.id ?? "";
if (!grupo) throw new Error("No se armó el grupo");
const delGrupo = {
  grupo,
  gastos: await leer("gastos_de_grupo", "true"),
  partes: await leer("partes", "true"),
  pagos: await leer("pagos_de_grupo", "true"),
};
let mayor = 0n;
const igual = (que: string, a: Money, b: Money) => {
  const d = sub(a, b).amount;
  if ((d < 0n ? -d : d) > mayor) mayor = d < 0n ? -d : d;
  // un centavo por compra en cuotas: hoy cada cuota se redondea sola, y desde el grupo cierran
  if (mayor > BigInt(planes.length * 2)) problemas.push(`${que}: ${toDecimalString(b)}`);
};
for (const moneda of ["ARS", "USD"] as const) {
  const [era, es] = [gastoDe(antes, moneda), gastoDe(despues, moneda)];
  for (const [i, mes] of meses.entries()) {
    igual(`Tu gasto de ${mes}`, era[i] ?? zero(moneda), es[i] ?? zero(moneda));
    igual(
      `El saldo de ${mes}`,
      cuentaAl(persona, antes, mes, moneda).saldo,
      add(
        cuentaAl(persona, despues, mes, moneda).saldo,
        cuentaDelGrupo(delGrupo, yo, mes, moneda).saldo,
      ),
    );
  }
}
const { rows: suyas } = await db.query<{ n: number }>(
  `select ((select count(*) from public.movimientos where owner_id = $1 and gasto_id is not null)
    + (select count(*) from public.planes_de_cuotas where owner_id = $1 and gasto_id is not null))::int as n`,
  [otra.usuario],
);
await db.close();

console.log(`Sobre el respaldo del ${creado}, desde ${desde}:
- Pasan ${movs.filter((m) => m.es_daily).length} gastos del Daily, ${movs.filter((m) => !m.es_daily).length} únicos y ${planes.length} compras en cuotas. En la otra cuenta quedan ${suyas[0]?.n} filas.
- La mayor diferencia en tu gasto o en el saldo de un mes: ${mayor} centavos.`);
for (const mes of [desde, sumarMeses(desde, 1)])
  console.log(
    `- ${mes}: la cuenta de antes, ${toDecimalString(cuentaAl(persona, despues, mes, "ARS").saldo)}; el grupo, ${toDecimalString(cuentaDelGrupo(delGrupo, yo, mes, "ARS").saldo)}. Hoy, ${toDecimalString(cuentaAl(persona, antes, mes, "ARS").saldo)}.`,
  );
if (problemas.length) {
  console.error(`No cierra:\n${problemas.map((p) => `- ${p}`).join("\n")}`);
  process.exit(1);
}
if (modo === "ensayar") {
  console.log("Cierra. Producción no se tocó.");
  process.exit();
}

const env = readFileSync(join(import.meta.dirname, "../../.env.local"), "utf8");
const token = /^SUPABASE_ACCESS_TOKEN="?([^"\r\n]+)/m.exec(env)?.[1];
const res = await fetch(
  "https://api.supabase.com/v1/projects/omddarsajjgyhezclhvn/database/query",
  {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ query: sql }),
  },
);
if (!res.ok) throw new Error(`No se hizo nada: ${res.status} ${await res.text()}`);
console.log("Hecho en producción. Corré npm run respaldo para controlar que haya quedado igual.");
