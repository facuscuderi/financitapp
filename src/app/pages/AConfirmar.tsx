import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import {
  borrar,
  consultas,
  dinero,
  editar,
  type Fila,
  mesDeImpactoDe,
  miParteDe,
} from "../../data";
import { type Money, neg, sum } from "../../domain";
import {
  Amount,
  Button,
  cx,
  EmptyState,
  Icon,
  Loading,
  marca,
  Skeleton,
  Table,
  type TableColumn,
} from "../ds";
import { cuandoLlego, fechaCorta, nombreMes } from "../formato";
import { useCambios } from "../useCambios";
import { Encabezado } from "./Encabezado";
import "./aconfirmar.css";

type Mov = Fila<"movimientos">;
type Persona = Fila<"personas">;
type Medio = Fila<"medios_de_pago">;
type Reparto = Pick<Mov, "reparto" | "reparto_con">;

/** Medios que van al daily del mes: débito, saldo y efectivo (una transferencia o un débito automático, no). */
const DAILY = new Set(["debito", "saldo", "efectivo"]);

const FUENTES = [
  { origen: "mail_mp", nombre: "Mercado Pago", como: "Mail de cada pago y transferencia" },
  { origen: "mail_modo", nombre: "MODO", como: "Mail de cada pago con QR" },
  { origen: "mail_santander", nombre: "Santander", como: "Mail de cada compra con débito" },
  { origen: "apple_pay", nombre: "Apple Pay", como: "Atajo del iPhone en cada compra" },
];

/** El gesto de confirmar (tachar y plegar) y el de descartar duran esto; recién ahí cambia la lista. */
const DURA = { ok: 1180, out: 540 };
const quieto = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Lo que hace falta del catálogo para describir un movimiento. */
interface Catalogo {
  personas: Persona[];
  medios: Medio[];
  cierres: Fila<"cierres_de_tarjeta">[];
}

function nombreDe(cat: Catalogo, id: string) {
  return cat.personas.find((p) => p.id === id)?.nombre ?? "otra persona";
}

/** Cómo queda un movimiento confirmado con un reparto: el mes en que suma y si va al daily. */
function confirmado(m: Mov, r: Reparto, cat: Catalogo): Partial<Mov> {
  const medio = cat.medios.find((x) => x.id === m.medio_id);
  return {
    ...r,
    estado: "confirmado",
    es_daily: m.tipo === "gasto" && !m.pagado_por && !!medio && DAILY.has(medio.tipo),
    mes_impacto: mesDeImpactoDe(m.fecha, medio, cat.cierres, m.pagado_por),
  };
}

/** «Daily de diciembre», «Únicos de enero», «Ingresos de diciembre». */
function vaA(m: Mov, cat: Catalogo): string {
  // lo confirmado dice dónde quedó; lo pendiente, dónde quedaría con su medio
  const c = m.estado === "confirmado" ? m : { ...m, ...confirmado(m, m, cat) };
  const mes = nombreMes(c.mes_impacto);
  if (c.tipo === "ingreso") return `Ingresos de ${mes}`;
  return c.es_daily ? `Daily de ${mes}` : `Únicos de ${mes}`;
}

/** «al daily de diciembre», para el aviso. */
const adonde = (va: string) =>
  `${va.startsWith("Daily") ? "al" : "a los"} ${va.charAt(0).toLowerCase()}${va.slice(1)}`;

function etiquetaReparto(m: Mov, cat: Catalogo): string {
  if (m.tipo === "ingreso") return "Ingreso";
  const con = m.reparto_con;
  if (m.reparto === "mio") return "Todo tuyo";
  if (m.reparto === "otro") return `Todo de ${nombreDe(cat, con[0] ?? "")}`;
  if (m.reparto === "mitad") return `Mitad con ${nombreDe(cat, con[0] ?? m.pagado_por ?? "")}`;
  return `Con ${con.map((id) => nombreDe(cat, id)).join(" y ")}`;
}

function medioTexto(m: Mov, cat: Catalogo): string {
  if (m.pagado_por) return `Pagó ${nombreDe(cat, m.pagado_por)}`;
  return cat.medios.find((x) => x.id === m.medio_id)?.nombre ?? "Sin medio";
}

/** Tu parte con signo: un gasto resta, un ingreso suma. */
function tuParte(m: Mov): Money {
  const total = dinero(m.monto, m.moneda);
  return m.tipo === "ingreso" ? total : neg(miParteDe(m, total));
}

interface Saliendo {
  fila: Mov;
  pos: number;
  kind: "ok" | "out";
  label?: string;
  alto: number;
}

/** A confirmar: lo que llegó solo (mails y Apple Pay) espera que digas de quién es. */
export function AConfirmar() {
  const pend = useQuery(consultas.aConfirmar());
  const hechos = useQuery(consultas.ultimosConfirmados());
  const personas = useQuery(consultas.personas());
  const medios = useQuery(consultas.medios());
  const cierres = useQuery(consultas.cierres());
  const autos = useQuery(consultas.ultimosAutomaticos());
  const guardar = useCambios();

  const cat: Catalogo = useMemo(
    () => ({
      personas: personas.data ?? [],
      medios: medios.data ?? [],
      cierres: cierres.data ?? [],
    }),
    [personas.data, medios.data, cierres.data],
  );
  const rapida = cat.personas.find((p) => p.boton_rapido);

  // Filas en pleno gesto: siguen en su lugar hasta terminar de plegarse aunque la lista ya cambió.
  const [saliendo, setSaliendo] = useState<Record<string, Saliendo>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const despues = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, quieto() ? 0 : ms));
  };

  const filas = useMemo(() => {
    const out = [...(pend.data ?? [])];
    const enLista = new Set(out.map((m) => m.id));
    for (const s of Object.values(saliendo).sort((a, b) => a.pos - b.pos))
      if (!enLista.has(s.fila.id)) out.splice(s.pos, 0, s.fila);
    return out;
  }, [pend.data, saliendo]);
  const vivos = filas.filter((m) => !saliendo[m.id]);
  const total = sum(
    vivos.filter((m) => m.moneda === "ARS").map((m) => dinero(m.monto, m.moneda)),
    "ARS",
  );

  function empezar(m: Mov, kind: Saliendo["kind"], el: HTMLElement | null, label?: string) {
    const pos = filas.findIndex((x) => x.id === m.id);
    const alto = el?.getBoundingClientRect().height ?? 48;
    setSaliendo((s) => ({ ...s, [m.id]: { fila: m, pos, kind, label, alto } }));
    despues(DURA[kind], () =>
      setSaliendo((s) => {
        const { [m.id]: _, ...resto } = s;
        return resto;
      }),
    );
  }

  // Confirmar: los botones se van, aparece de quién es, una línea tacha la fila y se pliega. A mitad del gesto
  // se guarda: la fila pasa a confirmados mientras termina de irse.
  function confirmar(m: Mov, r: Reparto, el: HTMLElement | null) {
    const hecho = { ...m, ...confirmado(m, r, cat) };
    empezar(m, "ok", el, etiquetaReparto(hecho, cat));
    despues(700, () =>
      guardar([editar("movimientos", m, confirmado(m, r, cat))], {
        aviso: `${m.descripcion}, ${adonde(vaA(hecho, cat))}`,
      }),
    );
  }

  function descartar(m: Mov, el: HTMLElement | null) {
    empezar(m, "out", el);
    despues(DURA.out, () =>
      guardar([borrar("movimientos", m)], { aviso: `Descartaste ${m.descripcion}` }),
    );
  }

  const cargando = !pend.data && pend.isPending;
  const error = !pend.data && pend.isError;

  const cols: TableColumn<Mov & { tuParte: Money }>[] = [
    { key: "descripcion", label: "Movimiento", lead: { pre: (r) => fechaCorta(r.fecha) } },
    {
      key: "medio",
      label: "Medio",
      muted: true,
      width: 180,
      mobile: false,
      render: (_, r) => medioTexto(r, cat),
      brand: (r) => (r.pagado_por ? null : marca(medioTexto(r, cat))),
    },
    {
      key: "reparto",
      label: "Reparto",
      tag: true,
      width: 180,
      mobile: false,
      render: (_, r) => <span className="fa-tag">{etiquetaReparto(r, cat)}</span>,
    },
    {
      key: "va",
      label: "Va a",
      muted: true,
      width: 220,
      mobile: false,
      render: (_, r) => vaA(r, cat),
    },
    { key: "tuParte", label: "Tu parte", amount: true, tone: "auto", sign: "always", width: 160 },
  ];

  const ultimoDe = (origen: string) => autos.data?.find((m) => m.origen === origen)?.created_at;

  return (
    <>
      <Encabezado titulo="A confirmar" />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudo traer lo que falta confirmar"
            actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: () => pend.refetch() }]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya confirmaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando lo que falta confirmar">
          <div className="pagina conf-cargando">
            <div className="conf-resumen">
              <div className="conf-total">
                <Skeleton kind="label" width={110} />
                <Skeleton kind="amount-xl" width={260} />
              </div>
            </div>
            <Skeleton kind="table" rows={4} columns={["1fr", 150, 150, 120]} />
          </div>
        </Loading>
      ) : (
        <div className="pagina">
          {/* 1. Lo que falta confirmar: un solo número grande, y de dónde llega todo */}
          <section className="conf-resumen">
            <div className="conf-total">
              <span className="k">Por confirmar</span>
              <Amount money={total} size="xl" />
              <span className="k">
                {!vivos.length
                  ? "Nada pendiente"
                  : vivos.length === 1
                    ? "1 movimiento que llegó solo"
                    : `${vivos.length} movimientos que llegaron solos`}
              </span>
            </div>
            <div className="conf-fuentes">
              <span className="k conf-fuentes__titulo">Llegan solos de</span>
              {FUENTES.map((f) => {
                const u = ultimoDe(f.origen);
                return (
                  <div key={f.origen} className="fila">
                    <span className="conf-fuentes__nombre">{f.nombre}</span>
                    <span className="k conf-fuentes__como">{f.como}</span>
                    <span className="k">{u ? cuandoLlego(u) : "Todavía nada"}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Cada movimiento con los botones rápidos: todo mío, mitad con la persona de siempre o descartar */}
          <section className="sec">
            <div className="sec__head">
              <h2 className="h2">Para confirmar</h2>
              <span className="k conf-regla">
                Lo de débito y saldo va al daily; lo de crédito, al mes que viene.
              </span>
            </div>
            {filas.length ? (
              <div>
                {filas.map((m) => (
                  <Pendiente
                    key={m.id}
                    m={m}
                    cat={cat}
                    rapida={rapida}
                    saliendo={saliendo[m.id]}
                    onMio={(el) => confirmar(m, { reparto: "mio", reparto_con: [] }, el)}
                    onMitad={(el) =>
                      rapida && confirmar(m, { reparto: "mitad", reparto_con: [rapida.id] }, el)
                    }
                    onDescartar={(el) => descartar(m, el)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState size="page" illustration="al-dia" title="Estás al día">
                No queda nada para confirmar. Lo próximo que pagues con Mercado Pago, MODO,
                Santander o Apple Pay aparece acá.
              </EmptyState>
            )}
          </section>

          {/* 3. Lo que ya confirmaste, para revisar */}
          <section className="sec">
            <div className="sec__head">
              <h2 className="h2">Últimos confirmados</h2>
              <Link className="lnk" to="/movimientos">
                Ver movimientos
              </Link>
            </div>
            {hechos.data?.length ? (
              <Table
                caption="Últimos movimientos confirmados, con tu parte de cada uno"
                columns={cols}
                rows={hechos.data.map((m) => ({ ...m, tuParte: tuParte(m) }))}
                animateRows
              />
            ) : hechos.data ? (
              <p className="k">Todavía no confirmaste nada.</p>
            ) : (
              <Skeleton kind="table" rows={4} columns={["1fr", 180, 180, 220, 160]} />
            )}
          </section>
        </div>
      )}
    </>
  );
}

function Pendiente(p: {
  m: Mov;
  cat: Catalogo;
  rapida: Persona | undefined;
  saliendo: Saliendo | undefined;
  onMio: (el: HTMLElement | null) => void;
  onMitad: (el: HTMLElement | null) => void;
  onDescartar: (el: HTMLElement | null) => void;
}) {
  const { m, cat, saliendo } = p;
  const ref = useRef<HTMLDivElement>(null);
  const importe = m.tipo === "ingreso" ? dinero(m.monto, m.moneda) : neg(dinero(m.monto, m.moneda));
  return (
    <div
      ref={ref}
      className={cx("pend", saliendo && (saliendo.kind === "ok" ? "is-ok" : "is-out"))}
      style={saliendo ? ({ "--alto": `${saliendo.alto}px` } as CSSProperties) : undefined}
    >
      <span className="fa-tag is-fixed">{fechaCorta(m.fecha)}</span>
      <span className="pend__linea">
        <span className="pend__nombre">{m.descripcion}</span>
        <span className="pend__dato pend__dato--medio">{medioTexto(m, cat)}</span>
        <span className="pend__dato">{vaA(m, cat)}</span>
        <span className="pend__monto">
          <Amount money={importe} size="sm" tone={m.tipo === "ingreso" ? "up" : "down"} tabular />
        </span>
        <span className="pend__tachado" aria-hidden="true" />
      </span>
      <span className="pend__acc">
        <span className="pend__btns">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => p.onMio(ref.current)}
            disabled={!!saliendo}
          >
            Todo mío
          </Button>
          {p.rapida && m.tipo === "gasto" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => p.onMitad(ref.current)}
              disabled={!!saliendo}
            >
              Mitad con {p.rapida.nombre}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            icon="close-circle"
            iconOnly
            aria-label={`Descartar ${m.descripcion}`}
            onClick={() => p.onDescartar(ref.current)}
            disabled={!!saliendo}
          />
        </span>
        <span className="pend__ok" aria-live="polite">
          <Icon name="check-circle" size={18} />
          {saliendo?.label}
        </span>
      </span>
    </div>
  );
}
