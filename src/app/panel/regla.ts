/**
 * Las reglas de los pagos que llegan solos, sin la UI: una fila por destinatario, los pagos que todavía no tienen
 * regla, qué va a pasar con ellos y los cambios que se guardan. Lo que decide con cada pago nuevo es el Worker
 * (`decidir`, en `worker/mercadopago/pagos.ts`); lo que comparten está en `src/data/reglas.ts`.
 */
import {
  aTexto,
  borrar,
  type Cambio,
  conOtroNombre,
  crear,
  type Destino,
  destinoDelPago,
  dinero,
  editar,
  type Fila,
  mesDelPago,
  montoVigenteDe,
  nombreAprendido,
  normalizar,
  nuevaId,
} from "../../data";
import { type Fecha, fromMinor, type Mes, type Money, neg } from "../../domain";
import type { IconName } from "../ds";
import { esCasa } from "../fijos";
import { diaReciente, nombreMes } from "../formato";

type Regla = Fila<"mp_reglas">;
type Pago = Fila<"pagos_mp">;
type Mov = Fila<"movimientos">;
type Fijo = Fila<"fijos">;

/** Qué se hace con el pago: va a un fijo, llega a Confirmaciones con un nombre o no se anota. */
export type TipoRegla = "fijo" | "nombre" | "nada";

export interface DatosDeReglas {
  reglas: readonly Regla[];
  pagos: readonly Pago[];
  movimientos: readonly Mov[];
  planes: readonly Fila<"planes_de_cuotas">[];
  fijos: readonly Fijo[];
  montos: readonly Fila<"fijo_montos">[];
}

/** Lo que se hace con un destinatario: en la base puede ser más de una fila (una cuenta que cobra dos fijos). */
export interface GrupoDeRegla {
  id: string;
  filas: Regla[];
  tipo: TipoRegla;
  fijos: Fijo[];
  nombre: string;
  actualiza: boolean;
  /** El fijo o el nombre que le pusiste. */
  titulo: string;
  /** A quién se le paga. De una cuenta no se sabe el nombre, y su CBU no se muestra nunca. */
  quien: string;
  ultimo: Pago | null;
}

/** Un destinatario sin regla, por su último pago. */
export interface PagoSinRegla {
  id: string;
  nombre: string;
  pago: Pago;
  /** El movimiento que dejó en Confirmaciones, si sigue ahí. */
  pendiente: Mov | null;
  /** Todos los de este destinatario que siguen en Confirmaciones, el más nuevo primero. */
  pendientes: { pago: Pago; mov: Mov }[];
  /** Ya lo confirmaste. */
  confirmado: boolean;
}

/** «Alquiler y Expensas», «Luz, Gas y Agua». */
const juntar = (xs: readonly string[]) =>
  xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;

/** Cómo se llama el destinatario de una clave; `nombres` son formas de escribirlo que ya se vieron («AySA»). */
function quienEs(clave: string, nombres: readonly string[]): string {
  if (clave.startsWith("cuenta:")) return "Cuenta bancaria";
  if (clave.startsWith("usuario:")) return "Usuario de Mercado Pago";
  const s = clave.slice("nombre:".length);
  return nombres.find((n) => normalizar(n) === s) ?? s.charAt(0).toUpperCase() + s.slice(1);
}

/** El nombre con que quedó cada pago, por su id: el del movimiento o el plan de cuotas que dejó. */
function nombresDePagos(d: DatosDeReglas): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of [...d.planes, ...d.movimientos])
    if (f.origen_ref) out.set(f.origen_ref, nombreAprendido(f.descripcion));
  return out;
}

/** Los pagos del más nuevo al más viejo; los del mismo día, por cuándo llegaron. */
const porFecha = (pagos: readonly Pago[]) =>
  pagos
    .slice()
    .sort((a, b) => `${b.fecha} ${b.created_at}`.localeCompare(`${a.fecha} ${a.created_at}`, "en"));

/** Las reglas, una por destinatario, en el orden en que se cargaron. */
export function gruposDeReglas(d: DatosDeReglas): GrupoDeRegla[] {
  const porClave = new Map<string, Regla[]>();
  for (const r of d.reglas) porClave.set(r.clave, [...(porClave.get(r.clave) ?? []), r]);
  const nombres = nombresDePagos(d);
  const pagos = porFecha(d.pagos);
  return [...porClave].map(([clave, filas]) => {
    const fijos = d.fijos.filter((f) => filas.some((r) => r.fijo_id === f.id));
    const nombre = filas.find((r) => r.nombre)?.nombre ?? "";
    const tipo: TipoRegla = filas.some((r) => r.ignorar)
      ? "nada"
      : filas.some((r) => r.fijo_id)
        ? "fijo"
        : "nombre";
    const suyos = pagos.filter((p) => p.clave === clave);
    const quien = quienEs(clave, [
      nombre,
      ...fijos.map((f) => f.descripcion),
      ...suyos.map((p) => nombres.get(p.id) ?? ""),
    ]);
    return {
      id: filas[0]?.id ?? clave,
      filas,
      tipo,
      fijos,
      nombre,
      actualiza: filas.some((r) => r.fijo_id && r.actualiza_monto),
      titulo: (tipo === "fijo" && juntar(fijos.map((f) => f.descripcion))) || nombre || quien,
      quien,
      ultimo: suyos[0] ?? null,
    };
  });
}

/** Un fijo que ya no suma más desde `mes`. */
const termino = (f: Fijo, mes: Mes) => f.hasta !== null && f.hasta < mes;

/** Va a un solo fijo, y ese junta todos los pagos del mes. */
const suma = (fijos: readonly Fijo[]) => fijos.length === 1 && !!fijos[0]?.suma_pagos;

/** La columna «Qué se hace con el pago». */
export function queHace(g: GrupoDeRegla, hoyF: Fecha): string {
  if (g.tipo === "nombre") return "Va a Confirmaciones con este nombre";
  if (g.tipo === "nada") return "No se anota";
  // sin un fijo que siga, el Worker lo manda a confirmar
  if (g.fijos.every((f) => termino(f, mesDelPago(hoyF))))
    return "Va a Confirmaciones, el fijo terminó";
  if (!g.actualiza) return "Va al fijo sin cambiar el importe";
  return suma(g.fijos) ? "Suma al importe del fijo" : "Actualiza el importe del fijo";
}

/** Lo mismo en un teléfono, donde no entra la frase. */
export function queHaceCorto(g: GrupoDeRegla, hoyF: Fecha): string {
  if (g.tipo === "nombre") return "Solo el nombre";
  if (g.tipo === "nada") return "No se anota";
  if (g.fijos.every((f) => termino(f, mesDelPago(hoyF)))) return "El fijo terminó";
  if (!g.actualiza) return "Va al fijo";
  return suma(g.fijos) ? "Suma al fijo" : "Actualiza el fijo";
}

export const iconoDeFijo = (f: Pick<Fijo, "grupo"> | undefined): IconName =>
  esCasa(f?.grupo ?? null) ? "home-smile" : "refresh";

export function iconoDeRegla(g: GrupoDeRegla): IconName {
  if (g.tipo === "nombre") return "pen";
  return g.tipo === "nada" ? "minus-circle" : iconoDeFijo(g.fijos[0]);
}

/** Lo que salió, en negativo. */
export const importeDe = (p: Pago): Money => neg(dinero(p.monto, p.moneda));

/**
 * Los destinatarios que ya cobraron algo y no tienen regla, el más nuevo primero. De cada uno va el pago que sigue
 * en Confirmaciones o, si no hay, el último.
 */
export function pagosSinRegla(d: DatosDeReglas): PagoSinRegla[] {
  const conRegla = new Set(d.reglas.map((r) => r.clave));
  const conFijo = new Set(d.reglas.map((r) => r.fijo_id));
  const nombres = nombresDePagos(d);
  const pendientes = new Map(
    d.movimientos.flatMap((m) =>
      m.origen_ref && m.estado === "a_confirmar" ? [[m.origen_ref, m] as const] : [],
    ),
  );
  const out = new Map<string, PagoSinRegla>();
  for (const p of porFecha(d.pagos)) {
    // una transferencia que llegó sin su cuenta no dice a quién fue
    if (conRegla.has(p.clave) || p.clave === "cuenta:desconocida") continue;
    // fue a un fijo por la otra clave del mismo destinatario (el usuario de Mercado Pago, no el nombre)
    if (p.resultado === "fijo" && conFijo.has(p.fijo_id)) continue;
    const pendiente = pendientes.get(p.id) ?? null;
    const ya = out.get(p.clave);
    if (ya?.pendiente && pendiente) ya.pendientes.push({ pago: p, mov: pendiente });
    if (ya && (ya.pendiente || !pendiente)) continue;
    const nombre = nombres.get(p.id);
    const fijo = d.fijos.find((f) => f.id === p.fijo_id)?.descripcion;
    out.set(p.clave, {
      id: p.id,
      nombre:
        nombre ??
        (p.clave.startsWith("nombre:") ? quienEs(p.clave, []) : fijo) ??
        quienEs(p.clave, []),
      pago: p,
      pendiente,
      pendientes: pendiente ? [{ pago: p, mov: pendiente }] : [],
      confirmado: !pendiente && nombre !== undefined,
    });
  }
  return [...out.values()].sort((a, b) => b.pago.fecha.localeCompare(a.pago.fecha));
}

export interface FormRegla {
  tipo: TipoRegla;
  /** Id del pago con que se arma una regla nueva. */
  pago: string | null;
  fijos: string[];
  actualiza: boolean;
  nombre: string;
}

export const formDeRegla = (g: GrupoDeRegla | null): FormRegla => ({
  tipo: g?.tipo ?? "fijo",
  pago: null,
  fijos: g?.fijos.map((f) => f.id) ?? [],
  // al pasar una de nombre a fijo, lo de siempre es que actualice
  actualiza: g?.tipo === "fijo" ? g.actualiza : true,
  nombre: g?.nombre ?? "",
});

export interface OpcionDeFijo {
  fijo: Fijo;
  monto: Money | null;
}

/** Los fijos a los que puede ir un pago: los que pagás vos, siguen y están en su moneda. Los ya elegidos quedan. */
export function fijosParaElegir(
  d: DatosDeReglas,
  moneda: string | null,
  hoyF: Fecha,
  elegidos: readonly string[] = [],
): OpcionDeFijo[] {
  const mes = mesDelPago(hoyF);
  return d.fijos
    .filter(
      (f) =>
        elegidos.includes(f.id) ||
        (f.tipo === "gasto" &&
          !f.pagado_por &&
          !termino(f, mes) &&
          (moneda === null || f.moneda === moneda)),
    )
    .map((fijo) => {
      const m = montoVigenteDe(fijo.id, d.montos, mes);
      return { fijo, monto: m ? neg(dinero(m.monto, fijo.moneda)) : null };
    });
}

/** El fijo que se llama como el pago, si hay uno. */
function parecido(d: DatosDeReglas, p: PagoSinRegla | undefined, hoyF: Fecha): string[] {
  if (!p) return [];
  const f = fijosParaElegir(d, p.pago.moneda, hoyF).find(
    (x) => normalizar(x.fijo.descripcion) === normalizar(p.nombre),
  );
  return f ? [f.fijo.id] : [];
}

/** Elegir otro pago: el fijo que se había elegido solo se va con el de antes; el que elegiste vos queda. */
export function conPago(f: FormRegla, id: string, d: DatosDeReglas, hoyF: Fecha): FormRegla {
  const pagos = pagosSinRegla(d);
  const de = (x: string | null) => pagos.find((p) => p.id === x);
  const nuevo = de(id);
  const solo = !f.fijos.length || parecido(d, de(f.pago), hoyF).join() === f.fijos.join();
  const sirven = new Set(
    fijosParaElegir(d, nuevo?.pago.moneda ?? null, hoyF).map((x) => x.fijo.id),
  );
  return {
    ...f,
    pago: id,
    fijos: solo ? parecido(d, nuevo, hoyF) : f.fijos.filter((x) => sirven.has(x)),
  };
}

export const alternarFijo = (f: FormRegla, id: string): FormRegla => ({
  ...f,
  fijos: f.fijos.includes(id) ? f.fijos.filter((x) => x !== id) : [...f.fijos, id],
});

export interface ErroresRegla {
  pago?: string;
  fijo?: string;
  nombre?: string;
}

export function erroresDe(f: FormRegla, nueva: boolean): ErroresRegla {
  const e: ErroresRegla = {};
  if (nueva && !f.pago) e.pago = "Elegí a quién le pagás";
  if (f.tipo === "fijo" && !f.fijos.length) e.fijo = "Elegí a qué fijo va";
  if (f.tipo === "nombre" && !f.nombre.trim()) e.nombre = "Poné un concepto";
  return e;
}

/** En el orden de los fijos, igual que en la tabla. */
const elegidosDe = (f: FormRegla, d: DatosDeReglas): Fijo[] =>
  d.fijos.filter((x) => f.fijos.includes(x.id));

/** Lo que dice el campo Fijo. */
export const textoFijos = (f: FormRegla, d: DatosDeReglas) =>
  juntar(elegidosDe(f, d).map((x) => x.descripcion)) || "Elegí a qué fijo va";

/** El mes en que pesa un pago: lo calculó el Worker al dejarlo en Confirmaciones, con el vencimiento de su tarjeta. */
const impactoDe = (p: Pago, mov: Mov | null): Mes => mov?.mes_impacto ?? mesDelPago(p.fecha);

/**
 * Adónde va el pago con que se arma la regla. Igual que con los que lleguen, un segundo pago del mes no pisa el importe
 * del primero (`otro`) y queda para confirmar. Que sea muy distinto no lo frena: acá lo estás eligiendo vos.
 */
function destinoDe(
  f: FormRegla,
  p: PagoSinRegla,
  d: DatosDeReglas,
): { va: Destino | null; otro: Fijo | null } {
  const x = destinoDelPago(p.pago, elegidosDe(f, d), d.montos, impactoDe(p.pago, p.pendiente));
  if (!x) return { va: null, otro: null };
  const otro =
    f.actualiza &&
    !x.fijo.suma_pagos &&
    d.pagos.some((y) => y.resultado === "fijo" && y.fijo_id === x.fijo.id && y.mes === x.mes);
  return otro ? { va: null, otro: x.fijo } : { va: x, otro: null };
}

interface Sumado {
  /** Los pagos que se suman, el más viejo primero, con el mes de cada uno. */
  pagos: { pago: Pago; mov: Mov; fijo: Fijo; mes: Mes }[];
  /** Cómo queda el fijo en cada mes que toca, en orden. */
  meses: { fijo: Fijo; mes: Mes; total: Money; solo_ese_mes: boolean }[];
}

/**
 * Los pagos que se suman a un fijo que los junta: no solo el elegido, todos los de ese destinatario que siguen en
 * Confirmaciones, cada uno en su mes. Null si el fijo no suma pagos o la regla no toca el importe.
 */
function sumanDe(f: FormRegla, p: PagoSinRegla, d: DatosDeReglas): Sumado | null {
  if (!f.actualiza || !destinoDe(f, p, d).va?.fijo.suma_pagos) return null;
  const pagos: Sumado["pagos"] = [];
  const meses = new Map<string, Sumado["meses"][number]>();
  for (const { pago, mov } of [...p.pendientes].reverse()) {
    const va = destinoDelPago(pago, elegidosDe(f, d), d.montos, impactoDe(pago, mov));
    if (!va?.fijo.suma_pagos || !va.importe) continue;
    const { fijo, mes } = va;
    pagos.push({ pago, mov, fijo, mes });
    const clave = `${fijo.id}|${mes}`;
    // el destino sale de lo guardado: lo que ya sumó otro de estos va aparte
    const lleva = meses.get(clave)?.total.amount ?? va.antes;
    const total = fromMinor(lleva + va.pago, dinero(pago.monto, pago.moneda).currency);
    meses.set(clave, { fijo, mes, total, solo_ese_mes: va.importe.solo_ese_mes });
  }
  return {
    pagos,
    meses: [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
  };
}

export interface LineaRegla {
  label: string;
  value: string | Money;
}

/** «Así queda»: qué pasa con el pago elegido (si la regla es nueva) y con los que vienen. */
export function resumenDe(
  f: FormRegla,
  p: PagoSinRegla | null,
  d: DatosDeReglas,
  hoyF: Fecha,
): LineaRegla[] {
  const out: LineaRegla[] = [];
  const este = (value: string) => {
    if (!p) return;
    const dia = diaReciente(p.pago.fecha, hoyF).toLowerCase();
    out.push({
      label: `El pago ${dia === "hoy" ? "de hoy" : `del ${dia}`}`,
      value: p.pendiente ? value : p.confirmado ? "Queda como lo confirmaste" : "Queda como está",
    });
  };
  const siguen = (value: string) => out.push({ label: "Los que vienen", value });
  if (f.tipo === "nada") {
    este("Sale de Confirmaciones");
    siguen("No pasan por Confirmaciones ni suman");
    return out;
  }
  if (f.tipo === "nombre") {
    este("Cambia de nombre en Confirmaciones");
    siguen("Llegan a Confirmaciones con este nombre");
    return out;
  }
  const juntos = p && sumanDe(f, p, d);
  if (p && juntos) {
    const n = juntos.pagos.length;
    const [uno] = juntos.meses;
    const nombre = (uno?.fijo ?? elegidosDe(f, d)[0])?.descripcion ?? "";
    if (n > 1)
      out.push({
        label: `Los ${n} pagos que llegaron`,
        value: `Salen de Confirmaciones y se suman a ${nombre}`,
      });
    else este(`Sale de Confirmaciones y se suma a ${nombre}`);
    for (const m of juntos.meses)
      out.push({ label: `${m.fijo.descripcion} en ${nombreMes(m.mes)}`, value: neg(m.total) });
  } else if (p) {
    const { va, otro } = destinoDe(f, p, d);
    if (!f.fijos.length) este("Sale de Confirmaciones y va al fijo");
    else if (va) este(`Sale de Confirmaciones y va a ${va.fijo.descripcion}`);
    else
      este(
        otro
          ? `Queda en Confirmaciones, ya hay otro de ${otro.descripcion}`
          : "Queda en Confirmaciones, el fijo no suma ese mes",
      );
    if (va && p.pendiente && f.actualiza)
      out.push({
        label: `${va.fijo.descripcion} en ${nombreMes(va.mes)}`,
        value: importeDe(p.pago),
      });
  }
  if (f.actualiza && suma(elegidosDe(f, d))) {
    siguen("Se suman al importe del fijo");
    return out;
  }
  if (f.fijos.length > 1)
    siguen(`Van al de importe más parecido${f.actualiza ? " y lo actualizan" : ""}`);
  else
    siguen(f.actualiza ? "Actualizan el importe del fijo" : "Van al fijo sin cambiar el importe");
  if (f.actualiza)
    out.push({ label: "Otro en el mes, o de importe muy distinto", value: "Va a Confirmaciones" });
  return out;
}

/** Las filas que tiene que tener un destinatario, y las que hay que tocar para llegar desde las que ya tiene. */
function cambiosDeFilas(
  f: FormRegla,
  clave: string,
  previas: readonly Regla[],
  /** Cómo se lee una que no se anota: el nombre que ya tenía o el del pago. */
  nombreSiNada: string,
  ahora: Date,
): Cambio[] {
  const antes = previas.some((r) => r.fijo_id && r.actualiza_monto);
  const quiero: Partial<Regla>[] =
    f.tipo === "fijo"
      ? f.fijos.map((fijo_id) => ({ fijo_id, ignorar: false }))
      : [
          {
            fijo_id: null,
            nombre: f.tipo === "nombre" ? f.nombre.trim() : nombreSiNada,
            ignorar: f.tipo === "nada",
          },
        ];
  const editadas: Cambio[] = [];
  const nuevas: Cambio[] = [];
  for (const q of quiero) {
    const ya = previas.find((r) => r.fijo_id === q.fijo_id);
    if (!ya)
      nuevas.push(
        crear("mp_reglas", {
          id: nuevaId(),
          clave,
          nombre: q.nombre ?? null,
          fijo_id: q.fijo_id ?? null,
          actualiza_monto: q.fijo_id ? f.actualiza : true,
          ignorar: q.ignorar ?? false,
          created_at: ahora.toISOString(),
        }),
      );
    else {
      // si no tocaste la casilla, cada fijo sigue con lo suyo
      const actualiza_monto = q.fijo_id && f.actualiza !== antes ? f.actualiza : ya.actualiza_monto;
      const c = { ...q, actualiza_monto };
      if (Object.entries(c).some(([k, v]) => ya[k as keyof Regla] !== v))
        editadas.push(editar("mp_reglas", ya, c));
    }
  }
  const sobran = previas.filter((r) => !quiero.some((q) => q.fijo_id === r.fijo_id));
  // lo que se borra va al final: si algo falla en el medio, no se pierde una regla
  return [...editadas, ...nuevas, ...sobran.map((r) => borrar("mp_reglas", r))];
}

/** Guardar una que ya estaba: vale para los pagos que vienen, los que ya llegaron no se tocan. */
export const cambiosDeEdicion = (f: FormRegla, g: GrupoDeRegla, ahora = new Date()): Cambio[] =>
  cambiosDeFilas(f, g.filas[0]?.clave ?? "", g.filas, g.nombre || g.titulo, ahora);

/** Agregar una: la regla y, si su pago seguía en Confirmaciones, lo mismo que habría hecho el Worker con él. */
export function cambiosDeNueva(
  f: FormRegla,
  p: PagoSinRegla,
  d: DatosDeReglas,
  ahora = new Date(),
): Cambio[] {
  const out = cambiosDeFilas(f, p.pago.clave, [], p.nombre, ahora);
  const mov = p.pendiente;
  if (!mov) return out;
  if (f.tipo === "nombre") {
    const descripcion = conOtroNombre(mov.descripcion, f.nombre.trim());
    if (descripcion !== mov.descripcion) out.push(editar("movimientos", mov, { descripcion }));
    return out;
  }
  if (f.tipo === "nada") {
    out.push(editar("pagos_mp", p.pago, { resultado: "ignorado" }), borrar("movimientos", mov));
    return out;
  }
  const poner = (fijo_id: string, mes: Mes, monto: string, solo_ese_mes: boolean) => {
    const ya = d.montos.find(
      (m) => m.fijo_id === fijo_id && m.mes === mes && m.solo_ese_mes === solo_ese_mes,
    );
    out.push(
      ya
        ? editar("fijo_montos", ya, { monto })
        : crear("fijo_montos", {
            id: nuevaId(),
            fijo_id,
            mes,
            monto,
            solo_ese_mes,
            created_at: ahora.toISOString(),
          }),
    );
  };
  const resuelto = (pago: Pago, m: Mov, fijo_id: string, mes: Mes) =>
    out.push(
      editar("pagos_mp", pago, { resultado: "fijo", fijo_id, mes }),
      borrar("movimientos", m),
    );
  const juntos = sumanDe(f, p, d);
  if (juntos) {
    for (const m of juntos.meses) poner(m.fijo.id, m.mes, aTexto(m.total), m.solo_ese_mes);
    for (const x of juntos.pagos) resuelto(x.pago, x.mov, x.fijo.id, x.mes);
    return out;
  }
  const { va } = destinoDe(f, p, d);
  if (!va) return out;
  if (f.actualiza && va.importe)
    poner(va.fijo.id, va.mes, va.importe.monto, va.importe.solo_ese_mes);
  resuelto(p.pago, mov, va.fijo.id, va.mes);
  return out;
}

/** Borrar la regla de un destinatario: todas sus filas. */
export const borrarRegla = (g: GrupoDeRegla): Cambio[] =>
  g.filas.map((r) => borrar("mp_reglas", r));

/** Cómo se llama en el aviso lo que se guardó. */
export function tituloDe(f: FormRegla, d: DatosDeReglas, siNada: string): string {
  if (f.tipo === "fijo") return juntar(elegidosDe(f, d).map((x) => x.descripcion));
  return f.tipo === "nombre" ? f.nombre.trim() : siNada;
}
