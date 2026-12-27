/**
 * Lo que se hace con cada pago que llega solo, venga de la API de Mercado Pago o del mail del banco: se decide una
 * sola vez (`decidir`) y queda anotado en `pagos_mp`, la memoria de lo ya leído de las dos fuentes.
 *
 * Un mismo pago puede llegar por los dos lados (Mercado Pago con la Visa de Santander): el segundo es repetido.
 */
import { type Fila, selectDe } from "../src/data/tablas";
import { type Mes, sumarDias } from "../src/domain";
import {
  type Cargado,
  type Contexto,
  decidir,
  movimientoDe,
  nombreAprendido,
  type OrigenDeSalida,
  type Regla,
  type Salida,
} from "./mercadopago/pagos";
import {
  type ConfigSupabase,
  insertarNuevas,
  llamar,
  seleccionar,
  seleccionarTodo,
  upsert,
} from "./supabase";

/** Así empieza el id de un pago que llegó por mail; los de Mercado Pago, con `pago:` o `salida:`. */
export const DE_MAIL = "mail:";
/** Marca, entre lo ya cargado, a lo que es un pago de la otra fuente y no un movimiento o plan tuyo. */
const OTRO_PAGO = "otro-pago|";

interface Visto extends Cargado {
  readonly clave: string;
  readonly resultado: string;
  readonly fijo_id: string | null;
  readonly mes: Mes | null;
  readonly repetido_de: string | null;
  readonly repetido_del_pago: string | null;
}

/** El último nombre que le diste a cada destinatario: sale del movimiento o plan que dejó su pago anterior. */
async function nombresAprendidos(
  cfg: ConfigSupabase,
  dueno: string,
  vistos: readonly Visto[],
): Promise<Map<string, string>> {
  const claves = new Map(vistos.map((v) => [v.id, v.clave]));
  const pedir = (tabla: string, fecha: string) =>
    seleccionarTodo<{ origen_ref: string; descripcion: string }>(
      cfg,
      `${tabla}?select=origen_ref,descripcion&owner_id=eq.${dueno}&origen=in.(mercado_pago,mail_santander)&order=${fecha},id`,
    );
  const filas = await Promise.all([
    pedir("planes_de_cuotas", "fecha_compra"),
    pedir("movimientos", "fecha"),
  ]);
  const out = new Map<string, string>();
  for (const f of filas.flat()) {
    const clave = claves.get(f.origen_ref);
    if (clave) out.set(clave, nombreAprendido(f.descripcion));
  }
  return out;
}

/** Los pagos que ya llegaron por la otra fuente y todavía no se emparejaron con uno de esta. */
function deLaOtraFuente(vistos: readonly Visto[], origen: OrigenDeSalida): Cargado[] {
  const porMail = origen === "mail_santander";
  const usados = new Set(vistos.map((v) => v.repetido_del_pago));
  return vistos
    .filter(
      (v) => v.id.startsWith(DE_MAIL) !== porMail && !v.repetido_del_pago && !usados.has(v.id),
    )
    .map((v) => ({ id: OTRO_PAGO + v.id, fecha: v.fecha, monto: v.monto, moneda: v.moneda }));
}

export interface Cuenta {
  a_confirmar: number;
  fijo: number;
  repetido: number;
  ignorado: number;
}

/** Procesa las salidas que no se vieron antes. Null si no hay ninguna nueva. */
export async function procesarSalidas(
  cfg: ConfigSupabase,
  dueno: string,
  salidas: readonly Salida[],
  de: {
    readonly origen: OrigenDeSalida;
    /** Cómo llamar a una transferencia a alguien que no conocés todavía. */
    readonly nombreDe: (s: Salida) => string | Promise<string>;
    /** Pagos de antes, que trae la persona: también pueden estar cargados desde la planilla. */
    readonly deAntes?: boolean;
    /** Qué se hizo con cada una, y con qué nombre quedó. */
    readonly alDecidir?: (s: Salida, que: keyof Cuenta, nombre: string | null) => void;
  },
): Promise<Cuenta | null> {
  const mio = `owner_id=eq.${dueno}`;
  const vistos = await seleccionarTodo<Visto>(
    cfg,
    `pagos_mp?select=id,fecha,monto::text,moneda,clave,resultado,fijo_id,mes,repetido_de,repetido_del_pago&${mio}&order=id`,
  );
  const yaVistos = new Set(vistos.map((v) => v.id));
  const nuevas = salidas
    .filter((s) => !yaVistos.has(s.id))
    .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
  const [primeraSalida] = nuevas;
  if (!primeraSalida) return null;

  const primera = sumarDias(primeraSalida.fecha, -1);
  const cargadoPor = de.deAntes ? "manual,apple_pay,sheet" : "manual,apple_pay";
  const [reglas, fijos, montos, medios, cierres, movs, planes, nombres] = await Promise.all([
    seleccionar<Regla>(cfg, `mp_reglas?select=clave,nombre,fijo_id,actualiza_monto,ignorar&${mio}`),
    seleccionar<Fila<"fijos">>(cfg, `fijos?select=${selectDe("fijos")}&${mio}&tipo=eq.gasto`),
    seleccionarTodo<Fila<"fijo_montos">>(
      cfg,
      `fijo_montos?select=${selectDe("fijo_montos")}&${mio}&order=id`,
    ),
    seleccionar<Fila<"medios_de_pago">>(
      cfg,
      `medios_de_pago?select=${selectDe("medios_de_pago")}&${mio}`,
    ),
    seleccionar<Fila<"cierres_de_tarjeta">>(
      cfg,
      `cierres_de_tarjeta?select=${selectDe("cierres_de_tarjeta")}&${mio}`,
    ),
    // entra también la fila que te creó otra persona del grupo por algo que pagaste vos: nace `manual` y sin `pagado_por`. Una
    // que vino de un pago y se ligó al grupo conserva su origen y no entra: si no, haría pasar por repetido a otro pago igual
    seleccionarTodo<Cargado>(
      cfg,
      `movimientos?select=id,fecha,monto::text,moneda&${mio}&tipo=eq.gasto&pagado_por=is.null&origen=in.(${cargadoPor})&fecha=gte.${primera}&order=id`,
    ),
    seleccionarTodo<Cargado>(
      cfg,
      `planes_de_cuotas?select=id,fecha:fecha_compra,monto:total::text,moneda&${mio}&pagado_por=is.null&origen=in.(${cargadoPor})&fecha_compra=gte.${primera}&order=id`,
    ),
    nombresAprendidos(cfg, dueno, vistos),
  ]);

  const usados = new Set(vistos.map((v) => v.repetido_de));
  let cargados = [
    ...deLaOtraFuente(vistos, de.origen),
    ...[...movs, ...planes].filter((c) => !usados.has(c.id)),
  ];
  const fijosPagos = new Set(
    vistos.filter((v) => v.resultado === "fijo").map((v) => `${v.fijo_id}|${v.mes}`),
  );
  const cuenta: Cuenta = { a_confirmar: 0, fijo: 0, repetido: 0, ignorado: 0 };

  for (const s of nuevas) {
    const ctx: Contexto = { reglas, fijos, montos, cargados, fijosPagos, medios, cierres };
    const d = decidir(s, ctx);
    // un fijo espera al cobro: si la compra se anula, no hay que sacarle nada
    if (s.sinCobrar && d.que === "fijo") continue;
    if (d.que === "fijo" && d.suma) {
      // suma y lo anota en `pagos_mp` de una: si algo falla, no queda sumado a medias ni se suma dos veces
      const sumado = await llamar<boolean>(cfg, "sumar_pago", {
        p_owner: dueno,
        p_id: s.id,
        p_fecha: s.fecha,
        p_monto: s.monto,
        p_moneda: s.moneda,
        p_clave: s.claves[0],
        p_fijo: d.fijo.id,
        p_mes: d.mes,
      });
      // false: lo sumó otra pasada que corría a la vez
      if (sumado) {
        cuenta.fijo += 1;
        de.alDecidir?.(s, "fijo", d.fijo.descripcion);
      }
      continue;
    }
    const repetido = d.que === "repetido" ? d.de : null;
    let nombre = s.nombre;
    const otroPago = repetido?.startsWith(OTRO_PAGO) ? repetido.slice(OTRO_PAGO.length) : null;
    if (d.que === "fijo") {
      nombre = d.fijo.descripcion;
      if (d.monto) {
        const fila = { fijo_id: d.fijo.id, mes: d.mes, ...d.monto };
        await upsert(
          cfg,
          "fijo_montos",
          [{ ...fila, owner_id: dueno }],
          "fijo_id,mes,solo_ese_mes",
        );
      }
      fijosPagos.add(`${d.fijo.id}|${d.mes}`);
    } else if (d.que === "repetido") {
      cargados = cargados.filter((c) => c.id !== d.de);
    } else if (d.que === "a_confirmar") {
      nombre = d.nombre ?? nombres.get(s.claves[0]) ?? s.nombre ?? (await de.nombreDe(s));
      await insertarNuevas(
        cfg,
        "movimientos",
        [movimientoDe(s, nombre, d.nota, { medios, cierres }, dueno, de.origen)],
        "owner_id,origen,origen_ref",
      );
    }
    // al final: si algo de lo anterior falla, la próxima vez lo vuelve a intentar sin duplicar
    await insertarNuevas(
      cfg,
      "pagos_mp",
      [
        {
          owner_id: dueno,
          id: s.id,
          fecha: s.fecha,
          monto: s.monto,
          moneda: s.moneda,
          clave: s.claves[0],
          resultado: d.que,
          fijo_id: d.que === "fijo" ? d.fijo.id : null,
          mes: d.que === "fijo" ? d.mes : null,
          repetido_de: otroPago ? null : repetido,
          repetido_del_pago: otroPago,
        },
      ],
      "owner_id,id",
    );
    cuenta[d.que] += 1;
    de.alDecidir?.(s, d.que, nombre);
  }
  return cuenta;
}
