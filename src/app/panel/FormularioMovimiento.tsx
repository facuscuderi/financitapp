import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  aTexto,
  type ContextoDelGasto,
  consultas,
  esPlan,
  type FallaDeGrupo,
  miParteDe,
  nuevaId,
} from "../../data";
import { type Currency, mesDe, neg } from "../../domain";
import { enVista } from "../cambio";
import {
  Amount,
  AmountInput,
  Button,
  CheckTile,
  DatePicker,
  Details,
  Notice,
  Section,
  Select,
  Sheet,
  SuggestField,
  Tabs,
  TextField,
  useToast,
} from "../ds";
import { hoy, nombreMes } from "../formato";
import { type GastoAbierto, gastoEnCache, leerGasto } from "../gastoAbierto";
import { type GrupoCon, textoDeFalla } from "../grupo";
import { useCambio } from "../useCambio";
import { useCambios } from "../useCambios";
import { avisoDeGuardado, useCambiosDeGrupo } from "../useCambiosDeGrupo";
import { useDolarDelGrupo } from "../useDolarDelGrupo";
import { useDatosDelGrupo, useGrupos } from "../useGrupo";
import { MONEDAS, opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import {
  aDondeVa,
  calcularEnGrupo,
  destinoDe,
  formDeGasto,
  gastoDeLaBase,
  guardadoDeGasto,
  juntar,
  loCargo,
  mesesParaElegir,
  miFilaSuelta,
  parecidoA,
} from "./enGrupo";
import {
  aFecha,
  type Base,
  CUENTAS,
  calcular,
  cambiosDe,
  cambiosDeBorrar,
  DAILY,
  type Form,
  formDe,
  guardadoDe,
  type Linea,
  medioDelDaily,
  monedaDe,
  nombreDe,
  opcionesDeCuotas,
  puedeConModo,
  VOS,
} from "./formulario";
import { NuevoEnCatalogo } from "./NuevoEnCatalogo";
import type { Apertura, PropsDelPanel } from "./PanelMovimiento";
import { ConSuCuenta, type DatosDelPago, usePago } from "./pago";
import { QuienPago } from "./QuienPago";
import { Repetido } from "./Repetido";
import { nombresUsados, sugerir } from "./sugerencias";
import { ValorDeLinea } from "./ValorDeLinea";
import "./panel.css";

type Props = PropsDelPanel & { a: Apertura; abierto: boolean };

/** Un gasto del grupo que se abre: de qué grupo es, cómo estaba y lo último de la base, cuando llega. */
interface DelGrupo {
  g: GrupoCon;
  inicial: GastoAbierto;
  fresco: GastoAbierto | null;
}

export function FormularioMovimiento(p: Props) {
  const gasto = gastoDeLaBase(p.a.base);
  if (gasto) return <ConSuGasto {...p} gasto={gasto} />;
  if (p.a.pago) return <ConSuCuenta a={p.a.pago}>{(x) => <GastoOPago {...p} x={x} />}</ConSuCuenta>;
  return <Formulario {...p} />;
}

/** Un pago entre los dos, en lugar del gasto: sus campos y cómo se guarda (da si se pudo). */
interface EnPago {
  cuerpo: ReactNode;
  guardar: () => boolean;
}

/** Con una persona, el mismo panel carga un gasto o un pago. Lo que escribiste en uno sigue ahí al volver del otro. */
function GastoOPago(p: Props & { x: DatosDelPago }) {
  const [que, setQue] = useState("gasto");
  const pago = usePago(p.x, "segmented");
  return (
    <Formulario
      {...p}
      pago={que === "pago" ? pago : undefined}
      tabs={
        <Tabs
          items={[
            { value: "gasto", icon: "arrow-right-up", label: "Gasto" },
            { value: "pago", icon: "hand-money", label: "Pago" },
          ]}
          value={que}
          onChange={setQue}
          aria-label="Qué cargás"
        />
      }
    />
  );
}

/** Trae el gasto del grupo antes de abrir: casi siempre ya está en la cache, y atrás se mira si cambió. */
function ConSuGasto(p: Props & { gasto: string }) {
  const qc = useQueryClient();
  const { show } = useToast();
  const { grupos, listo } = useGrupos();
  const [inicial, setInicial] = useState<GastoAbierto | null>(null);
  const [fresco, setFresco] = useState<GastoAbierto | null>(null);
  const cerrar = useRef(p.onCerrar);
  cerrar.current = p.onCerrar;
  useEffect(() => {
    if (!listo) return;
    let sigue = true;
    const ya = grupos.map((g) => gastoEnCache(qc, p.gasto, g.yo)).find((x) => x);
    if (ya) setInicial((x) => x ?? ya);
    const noEsta = (message: string) => {
      if (!sigue || ya) return;
      show({ icon: "close-circle", message });
      cerrar.current();
    };
    leerGasto(qc, p.gasto, true).then(
      (x) => {
        if (!x || (!ya && x.gasto.borrado_at)) return noEsta(textoDeFalla("no_encontrado", ""));
        if (!sigue) return;
        setInicial((y) => y ?? x);
        setFresco(x);
      },
      () => noEsta("No se pudo abrir. Revisá la conexión y probá de nuevo."),
    );
    return () => {
      sigue = false;
    };
  }, [qc, show, p.gasto, listo, grupos]);
  const g = inicial && grupos.find((x) => x.id === inicial.gasto.grupo_id);
  if (!inicial || !g) return null;
  return <Formulario {...p} grupo={{ g, inicial, fresco }} />;
}

/** Lo que se dice arriba del panel cuando la otra persona lo tocó mientras lo tenías abierto. */
interface Aviso {
  texto: ReactNode;
  accion?: { label: string; onClick: () => void };
  /** El total que había, si chocaron en eso. */
  decia?: number | null;
}

/** Los que se arreglan en el panel: vuelve a abrirse con lo que habías puesto. */
const SE_CORRIGEN = new Set([
  "importe",
  "mes",
  "antes_del_arranque",
  "cuotas",
  "partes",
  "sin_dividir",
  "vino_del_banco",
]);

function Formulario(p: Props & { grupo?: DelGrupo; tabs?: ReactNode; pago?: EnPago }) {
  const { a, pago } = p;
  const qc = useQueryClient();
  const cat = useCatalogo();
  const { cambio } = useCambio(mesDe(hoy()), "ARS");
  const guardar = useCambios();
  const enGrupo = useCambiosDeGrupo();
  const { show } = useToast();
  const { grupos, fichas, listo: gruposListos, reintentar } = useGrupos();

  // el gasto del grupo tal como estaba al abrirlo (o al juntarlo con lo que cambió la otra persona)
  const [ga, setGa] = useState<GastoAbierto | null>(p.grupo?.inicial ?? null);
  const [moneda, setMoneda] = useState<Currency>(
    () => (ga?.gasto.moneda as Currency | undefined) ?? monedaDe(a.base),
  );
  const guardado = useMemo(() => (ga ? guardadoDeGasto(ga) : guardadoDe(a.base)), [ga, a.base]);
  const desdeElGrupo = a.base.kind === "nuevo" && !!a.base.con;
  /** Lo que arranca como en Daily: el saldo del banco, con MODO. */
  const comoDaily = (a.daily || desdeElGrupo) && a.modo === "nuevo";
  // una fila sin medio (vino de la planilla) sigue sin medio hasta que elijas uno
  const [f, setF] = useState<Form>(() =>
    ga && p.grupo
      ? formDeGasto(ga, p.grupo.g)
      : {
          ...formDe(a.base, cat),
          ...(guardado?.sinMedio ? { medio: null } : {}),
          // el medio sale del catálogo, que puede llegar después
          ...(comoDaily ? { medio: null, conModo: true } : {}),
        },
  );
  // en Daily se repiten los mismos lugares: el Concepto sugiere los que ya cargaste
  const usados = useQuery({ ...consultas.ultimosDelDaily(), enabled: !!a.daily });
  const nombres = useMemo(
    () => (a.daily ? nombresUsados(usados.data ?? [], hoy()) : []),
    [a.daily, usados.data],
  );
  const [intentado, setIntentado] = useState(false);
  // mientras no toques la fecha, el medio, quién pagó, el tipo ni cada cuánto, se respeta lo guardado
  const [tocado, setTocado] = useState(false);
  /** Cambia para volver a dibujar los campos que guardan su propio texto. */
  const [serie, setSerie] = useState(0);
  const marcar = (x: Partial<Form>) => {
    if ("fecha" in x || "medio" in x || "quien" in x || "frec" in x || "tipo" in x) setTocado(true);
  };
  const set = (x: Partial<Form>) => {
    marcar(x);
    setF((s) => ({ ...s, ...x }));
  };

  const activos = cat.medios.filter((m) => !m.borrado_at || m.id === f.medio);
  const paraPagar = a.daily
    ? activos.filter((m) => DAILY.has(m.tipo) || m.id === f.medio)
    : activos;
  const cuentas = activos.filter((m) => CUENTAS.has(m.tipo) || m.id === f.medio);
  // sin elegir (o si el catálogo llegó después de abrir), el primero de la lista; en Daily, el saldo del banco
  const primero = a.daily
    ? medioDelDaily(activos)
    : f.tipo === "ingreso"
      ? cuentas[0]
      : ((desdeElGrupo ? medioDelDaily(activos) : undefined) ?? activos[0]);
  const sinMedio = !!guardado?.sinMedio && !f.medio && !tocado;
  const form: Form = {
    ...f,
    medio: sinMedio ? null : (f.medio ?? primero?.id ?? null),
  };
  // lo que ya era del daily sigue ahí aunque lo pases a efectivo
  const enDaily = a.daily || desdeElGrupo || guardado?.esDaily;
  const respeta = tocado ? undefined : guardado;
  const c = calcular(form, cat, moneda, respeta, enDaily);

  // si es con alguien de un grupo, se guarda en el grupo: a dónde va y cómo queda salen de `enGrupo.ts`
  const vaEnGrupo = aDondeVa(form, c, cat, respeta, enDaily);
  const destino = ga ? null : destinoDe(form, c, vaEnGrupo.mes, grupos);
  const g = p.grupo?.g ?? (destino && !destino.no ? destino.g : undefined);
  const { datos } = useDatosDelGrupo(g);
  // el saldo se dice en la moneda de la pantalla del grupo, aunque el gasto esté en la otra
  const vista = a.base.kind === "nuevo" || a.base.kind === "gasto" ? a.base.moneda : "ARS";
  const dolar = useDolarDelGrupo(datos, g, moneda === "USD" ? moneda : vista);
  const [idNuevo] = useState(nuevaId);
  const id = ga?.gasto.id ?? idNuevo;
  const cg = g
    ? calcularEnGrupo({
        id,
        f: form,
        c,
        cat,
        g,
        abierto: ga,
        datos,
        vista,
        cambio: dolar.cambio,
        guardado: respeta,
        enDaily,
      })
    : null;

  // lo que está en dólares, cuánto es en pesos el día que se paga (o al dólar de hoy, si todavía falta)
  const pesos =
    moneda === "USD" && c.total
      ? enVista(
          c.total,
          "ARS",
          { medio_id: form.medio, pagado_por: c.pagadoPor },
          cg ? cg.va.mes : c.mes,
          aFecha(form.fecha),
          cat,
          cambio,
        )
      : null;
  const enPesos =
    pesos &&
    miParteDe(
      {
        pagado_por: c.pagadoPor,
        ...c.reparto,
        solo_mio: c.soloMio && aTexto(c.soloMio),
        monto: c.total ? aTexto(c.total) : undefined,
        moneda,
      },
      pesos,
    );
  const lineas: Linea[] = cg
    ? cg.resumen
    : [...c.resumen, ...(destino?.no ? [{ label: "Grupo", value: destino.no }] : [])];
  const resumen: Linea[] =
    enPesos && enPesos.amount !== 0n
      ? [...lineas, { label: "En pesos", value: form.tipo === "gasto" ? neg(enPesos) : enPesos }]
      : lineas;

  const antesDelGrupo =
    ga && g && cg?.queda === "grupo" && cg.va.mes < g.desde && c.cuotas === 1
      ? `El grupo arranca en ${nombreMes(g.desde)}`
      : undefined;
  const { medio: faltaMedio, ...otrosErrores } = c.errores;
  const errores = {
    ...otrosErrores,
    // en el grupo, con qué pagaste es un dato tuyo: sin medios cargados se puede guardar igual
    ...(faltaMedio && !(cg && !activos.length) ? { medio: faltaMedio } : {}),
    ...(cg?.errorDeSolo ? { soloMio: cg.errorDeSolo } : {}),
    ...(antesDelGrupo ? { fecha: antesDelGrupo } : {}),
  } as typeof c.errores & { fecha?: string };
  const err = intentado ? errores : {};
  const gasto = form.tipo === "gasto";
  const nombre = form.nombre.trim() || a.titulo;

  // ---------- guardar en el grupo ----------

  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [reabierto, setReabierto] = useState(false);
  const [repetido, setRepetido] = useState<GastoAbierto | null>(null);
  /** El modal se cierra con lo que mostraba. */
  const [ultimoRepetido, setUltimoRepetido] = useState<GastoAbierto | null>(null);
  if (repetido && repetido !== ultimoRepetido) setUltimoRepetido(repetido);
  const montado = useRef(true);
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  const vivo = useRef({ form, f, ga });
  vivo.current = { form, f, ga };

  function cerrar() {
    setReabierto(false);
    setAviso(null);
    p.onCerrar();
  }

  /** Pone lo de la otra persona sin perder lo tuyo. Con `avisar`, dice qué cambió. */
  function juntarCon(fresco: GastoAbierto, avisar: boolean) {
    const era = vivo.current.ga;
    if (!era || !g) return;
    const mio = vivo.current.f;
    const j = juntar(formDeGasto(era, g), mio, formDeGasto(fresco, g));
    setGa(fresco);
    setF(j.form);
    setSerie((n) => n + 1);
    if (!avisar && !j.chocan.length) return;
    const sim = simbolo(fresco.gasto.moneda).trim();
    const plata = (v: number | null) => <Amount value={v ?? 0} currency={sim} size="sm" />;
    const total = j.chocan.length === 1 ? j.total : null;
    if (total)
      setAviso({
        texto: (
          <>
            {g.nombre} cambió el total a {plata(total.suyo)} mientras lo editabas. El tuyo,{" "}
            {plata(total.mio)}, no se guardó.
          </>
        ),
        decia: total.era,
        accion: {
          label: "Usar el mío",
          onClick: () => {
            setF((s) => ({ ...s, monto: total.mio }));
            setSerie((n) => n + 1);
            setAviso(null);
          },
        },
      });
    else if (j.chocan.length)
      setAviso({
        texto: `${g.nombre} cambió ${j.chocan.join(" y ")} mientras lo editabas. Lo tuyo no se guardó: revisalo y guardá de nuevo.`,
        accion: {
          label: "Usar lo mío",
          onClick: () => {
            setF(mio);
            setSerie((n) => n + 1);
            setAviso(null);
          },
        },
      });
    else
      setAviso({
        texto: `${g.nombre} lo cambió mientras lo editabas. Lo tuyo sigue acá: revisalo y guardá de nuevo.`,
      });
  }

  // abrió con lo que había en la cache: si en la base ya era otro, se pone al día
  const fresco = p.grupo?.fresco;
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo cuando llega lo de la base
  useEffect(() => {
    const era = vivo.current.ga;
    if (!fresco || !era) return;
    if (fresco.gasto.borrado_at) return seBorro();
    if (fresco.gasto.version !== era.gasto.version) juntarCon(fresco, false);
    else if (!era.cargo) setGa({ ...era, cargo: fresco.cargo });
  }, [fresco]);

  function seBorro() {
    const era = vivo.current.ga;
    if (!era || !g) return;
    setAviso({
      texto: `${g.nombre} lo borró mientras lo tenías abierto.`,
      accion: {
        label: "Recuperar",
        onClick: async () => {
          setAviso(null);
          if (!(await enGrupo.recuperar(g, "gasto", era.gasto.id, era.gasto.descripcion))) return;
          const x = await leerGasto(qc, era.gasto.id, true).catch(() => null);
          if (x && montado.current) juntarCon(x, false);
        },
      },
    });
  }

  async function preguntarPor(gastoId: string, yo: string) {
    const x =
      gastoEnCache(qc, gastoId, yo) ?? (await leerGasto(qc, gastoId, true).catch(() => null));
    if (x && montado.current) setRepetido(x);
    return !!x;
  }

  /** La base dijo que no: lo que se puede arreglar vuelve a abrir el panel. Da si ya se avisó. */
  function alFallar(x: FallaDeGrupo): boolean {
    if (!montado.current || !g) return false;
    if (x.codigo === "repetido" && x.detalle) {
      void preguntarPor(x.detalle, g.yo);
      return true;
    }
    if (x.codigo === "version" && ga) {
      void leerGasto(qc, ga.gasto.id, true).then((nuevo) => {
        if (!nuevo || !montado.current) return;
        if (nuevo.gasto.borrado_at) seBorro();
        else juntarCon(nuevo, true);
        setReabierto(true);
      });
      return true;
    }
    if (x.codigo === "borrado" && ga) {
      seBorro();
      setReabierto(true);
      return true;
    }
    if (SE_CORRIGEN.has(x.codigo)) setReabierto(true);
    return false;
  }

  /** Tu movimiento o tu compra, si ya la tenías y ahora pasa al grupo. */
  const mia = ga ? ga.mia : miFilaSuelta(a.base);
  function guardarEnGrupo(seguro: boolean): Promise<boolean> {
    if (!g || !cg?.x) return Promise.resolve(false);
    const en: ContextoDelGasto = {
      yo: g.yo,
      fichas,
      desde: g.desde,
      antes: ga ? { gasto: ga.gasto, partes: ga.partes } : undefined,
      mia,
    };
    return enGrupo.guardar(g, cg.x, en, {
      aviso: avisoDeGuardado(cg.x, g, !ga, mesDe(hoy())),
      repetido: seguro,
      alFallar,
    });
  }

  /** Desde Confirmaciones, la fila hace su gesto y recién ahí se guarda. */
  function mandar(seguro: boolean) {
    if (a.modo !== "confirmar" || !p.onConfirmar) return void guardarEnGrupo(seguro);
    p.onConfirmar({ enGrupo: () => guardarEnGrupo(seguro) }, c, form);
  }

  function esElMismo() {
    if (!repetido || !g) return;
    setRepetido(null);
    setReabierto(false);
    const { mia: era } = repetido;
    const llego = mia && !esPlan(mia) ? mia : null;
    if (!llego) {
      const message =
        repetido.cargo?.miembro_id === g.yo
          ? "Quedó el que ya habías cargado"
          : `Quedó el que cargó ${g.nombre}`;
      // la compra en cuotas que tenías suelta sobra: es la misma
      if (mia && !ga) guardar(cambiosDeBorrar(a.base), { aviso: message });
      else show({ icon: "check-circle", message });
    }
    // el que ya estaba lo pagaste vos: pasa a ser este pago
    else if (era && repetido.gasto.pagado_por === g.yo) {
      const ligar = () => enGrupo.ligar(g, era, llego);
      if (a.modo === "confirmar" && p.onConfirmar) p.onConfirmar({ enGrupo: ligar }, c, form);
      else void ligar();
    } else
      show({
        icon: "close-circle",
        message: textoDeFalla("no_pagaste", g.nombre),
        duration: 6000,
      });
  }

  function guardarTodo() {
    if (Object.keys(errores).length) {
      setIntentado(true);
      return;
    }
    // sin saber todavía si hay un grupo, algo compartido no se puede guardar en el lugar que va
    if (!gruposListos && (c.pagadoPor || c.con.length)) {
      reintentar();
      show({ icon: "close-circle", message: textoDeFalla("no_se_pudo", "") });
      return;
    }
    if (g && ga && cg?.queda === "tuyo") {
      void enGrupo.sacar(g, ga, {
        aviso: `${nombre} quedó fuera del grupo, todo tuyo`,
        cambios: (fila) => {
          const base: Base = esPlan(fila) ? { kind: "plan", fila } : { kind: "mov", fila };
          return cambiosDe(form, c, base);
        },
        alFallar,
      });
      cerrar();
      return;
    }
    if (g && cg?.x) {
      const igual = ga ? undefined : parecidoA(cg.x, datos?.gastos ?? []);
      if (igual)
        void preguntarPor(igual.id, g.yo).then((ok) => {
          if (!ok) mandar(false);
          cerrar();
        });
      else {
        mandar(false);
        cerrar();
      }
      return;
    }
    const cambios = cambiosDe(form, c, a.base);
    if (a.modo === "confirmar" && p.onConfirmar) p.onConfirmar({ cambios }, c, form);
    else
      guardar(cambios, {
        aviso: `${a.modo === "nuevo" ? "Cargaste" : "Guardaste"} ${form.nombre.trim()}`,
      });
    cerrar();
  }

  function borrarTodo() {
    if (g && ga) void enGrupo.borrar(g, ga, alFallar);
    else guardar(cambiosDeBorrar(a.base), { aviso: `Borraste ${nombre}` });
    cerrar();
  }

  // ---------- los campos ----------

  // sumar un medio sin salir de la carga (se edita y borra en Configuración)
  const [nuevoMedio, setNuevoMedio] = useState(false);
  const mensual = form.frec === "mensual";
  const conModo = puedeConModo(c);
  const pagueYo = form.quien === VOS;
  const tarjeta = activos.find((m) => m.tipo === "credito" && !m.borrado_at);

  function setCuotas(v: string) {
    const medio =
      // en el grupo, en cuotas es con tarjeta: así se sabe en qué mes suma cada una
      g && v !== "1" && pagueYo && tarjeta && c.medio?.tipo !== "credito"
        ? { medio: tarjeta.id }
        : {};
    set(v === "1" ? { frec: "una", cuotas: 1 } : { frec: "cuotas", cuotas: Number(v), ...medio });
  }
  function setMedio(v: string) {
    const tipo = cat.medios.find((m) => m.id === v)?.tipo;
    set({
      medio: v,
      ...(g && tarjeta && tipo !== "credito" ? { frec: "una" as const, cuotas: 1 } : {}),
    });
  }
  function setQuien(x: Partial<Form>) {
    if (x.quien === undefined) return set(x);
    // con alguien del grupo, lo de siempre es a medias; y a dónde va se vuelve a elegir
    const de = [x.quien, form.quien].find((q) => grupos.some((y) => y.persona === q));
    set({
      ...x,
      ...(de && { rep: "mitad" as const, con: x.quien === VOS ? [de] : [] }),
      vaA: "daily",
      mesVa: undefined,
    });
  }

  const campos = {
    concepto: (
      <SuggestField
        key="concepto"
        label="Concepto"
        value={f.nombre}
        onChange={(v) => set({ nombre: v })}
        suggestions={gasto ? sugerir(nombres, f.nombre) : []}
        placeholder={gasto ? "Ej. Verdulería Don Tito" : "Ej. Sueldo"}
        error={err.nombre}
      />
    ),
    monto: (
      <AmountInput
        key={`monto-${serie}`}
        label={gasto ? "Monto total" : "Monto"}
        size="md"
        currency={simbolo(moneda).trim()}
        defaultValue={f.monto ?? undefined}
        onChange={(v) => set({ monto: v })}
        placeholder="0"
        error={err.monto}
        hint={
          aviso?.decia != null ? (
            <>
              Antes decía <Amount value={aviso.decia} currency={simbolo(moneda).trim()} size="sm" />
            </>
          ) : undefined
        }
      />
    ),
    cuotas: (
      <Select
        key="cuotas"
        label="Cuotas"
        options={opcionesDeCuotas(c.total, simbolo(moneda).trim(), true)}
        // un gasto recurrente no va en cuotas: el campo queda en su lugar, apagado
        value={mensual ? "" : String(c.cuotas)}
        placeholder="Todos los meses"
        disabled={mensual}
        showHint
        onChange={setCuotas}
      />
    ),
    medio: (
      <Select
        key="medio"
        label="Con qué pagaste"
        options={paraPagar.map(opcionDeMedio)}
        // si pagó otra persona no hay medio tuyo: el campo queda en su lugar, apagado
        value={pagueYo ? (form.medio ?? undefined) : ""}
        placeholder={pagueYo ? undefined : `Pagó ${nombreDe(cat, form.quien)}`}
        disabled={!pagueYo}
        onChange={setMedio}
        error={err.medio}
        action={
          a.daily
            ? undefined
            : {
                label: "Agregar medio de pago",
                icon: "add-circle",
                onClick: () => setNuevoMedio(true),
              }
        }
      />
    ),
    conModo: (
      <CheckTile
        key="modo"
        brand="modo"
        label="Con MODO"
        checked={conModo && form.conModo}
        disabled={!conModo}
        onChange={(on) => set({ conModo: on })}
      />
    ),
    fecha: (
      <DatePicker
        key="fecha"
        label="Fecha"
        time
        value={form.fecha}
        onChange={(d) => set({ fecha: d })}
        error={err.fecha}
      />
    ),
    quien: (
      <QuienPago
        key="quien"
        valor={form}
        cat={cat}
        onChange={setQuien}
        solo={ga && g ? [g.persona] : undefined}
      />
    ),
    // si pagó la otra persona no se sabe con qué: se elige. En cuotas va siempre a lo del mes
    vaA: cg?.va.eligeVa && (
      <div key="va" className="panel-va">
        <span className="fa-field__label">Va a</span>
        <Tabs
          items={[
            { value: "daily", icon: "cart-large-minimalistic", label: "Daily" },
            { value: "mes", icon: "calendar", label: "Del mes" },
          ]}
          value={cg.va.esDaily ? "daily" : "mes"}
          onChange={(v) => set({ vaA: v as "daily" | "mes" })}
          variant="segmented"
          aria-label="A dónde va"
        />
      </div>
    ),
    mes: cg?.va.eligeMes && (
      <Select
        key="mes"
        label={c.cuotas > 1 ? "Primera cuota" : "Mes"}
        options={mesesParaElegir(cg.va.mes, mesDe(hoy()))}
        value={cg.va.mes}
        onChange={(v) => set({ mesVa: v })}
      />
    ),
    // lo que no se divide: en lo del daily y en el grupo, o si ya lo tenía cargado
    soloMio: gasto &&
      form.frec === "una" &&
      (c.reparto.reparto === "mitad" || c.reparto.reparto === "varios") &&
      (a.daily || cg || c.esDaily || f.soloMio != null) && (
        <AmountInput
          key={`solo-${serie}`}
          label="Solo mío"
          size="md"
          currency={simbolo(moneda).trim()}
          defaultValue={f.soloMio ?? undefined}
          onChange={(v) => set({ soloMio: v })}
          placeholder="0"
          error={err.soloMio}
        />
      ),
  };
  const asiQueda = (
    <Section title="Así queda">
      <Details items={resumen.map((l) => ({ label: l.label, value: <ValorDeLinea l={l} /> }))} />
    </Section>
  );
  const nota = (
    <TextField
      label="Nota"
      defaultValue={f.nota}
      onChange={(e) => set({ nota: e.target.value })}
      placeholder="Opcional"
      hint={cg && !ga ? "Solo la ves vos" : undefined}
    />
  );

  return (
    <>
      <Sheet
        open={(p.abierto || reabierto) && !repetido}
        onClose={cerrar}
        title={ga ? ga.gasto.descripcion : a.titulo}
        description={ga && g ? loCargo(ga, g) : a.desc}
        width={480}
        footer={
          <>
            <Button variant="ghost" onClick={cerrar}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={pago ? () => pago.guardar() && cerrar() : guardarTodo}
            >
              {a.modo === "confirmar" ? "Confirmar" : "Guardar"}
            </Button>
          </>
        }
        footerStart={
          a.modo === "editar" ? (
            <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
              Borrar
            </Button>
          ) : undefined
        }
      >
        {p.tabs}
        {aviso && !pago && (
          <Notice icon="refresh" action={aviso.accion}>
            {aviso.texto}
          </Notice>
        )}
        {pago ? (
          pago.cuerpo
        ) : ga && g ? (
          <>
            {/* partido en lo que ven los dos y lo que es solo tuyo */}
            <Section
              title="Lo ven los dos"
              action={
                <span className="panel-sacar">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void enGrupo.sacar(g, ga, { alFallar });
                      cerrar();
                    }}
                  >
                    Sacar del grupo
                  </Button>
                </span>
              }
            >
              <div className="panel-form">
                {campos.concepto}
                {campos.monto}
                {campos.cuotas}
                {campos.fecha}
                {campos.quien}
                {campos.vaA}
                {campos.mes}
                {campos.soloMio}
              </div>
            </Section>
            <Section title="Solo lo ves vos">
              <div className="panel-form">
                {pagueYo && campos.medio}
                {pagueYo && campos.conModo}
                {nota}
              </div>
            </Section>
            {asiQueda}
          </>
        ) : (
          <>
            {a.modo === "nuevo" && !p.tabs && (
              <Tabs
                items={[
                  { value: "gasto", icon: "arrow-right-up", label: "Gasto" },
                  { value: "ingreso", icon: "arrow-left-down", label: "Ingreso" },
                ]}
                value={form.tipo}
                onChange={(v) => {
                  setTocado(true);
                  setF((s) => ({
                    ...s,
                    tipo: v as Form["tipo"],
                    medio: null,
                    // un ingreso no va en cuotas
                    ...(v === "ingreso" && s.frec === "cuotas" ? { frec: "una", cuotas: 1 } : {}),
                  }));
                }}
                aria-label="Qué cargás"
              />
            )}
            <div className="panel-form">
              {campos.concepto}
              <div className={a.daily ? undefined : "panel-f2"}>
                {campos.monto}
                {/* el daily sale de tu saldo en pesos */}
                {!a.daily && (
                  <Select
                    label="Moneda"
                    options={MONEDAS}
                    value={moneda}
                    onChange={(v) => setMoneda(v as Currency)}
                  />
                )}
              </div>
              {gasto && !a.daily && campos.cuotas}
              {!a.daily && !desdeElGrupo && (
                <CheckTile
                  icon="refresh"
                  label="Recurrente"
                  checked={mensual}
                  // al sacarlo vuelven las cuotas que habías elegido
                  onChange={(on) =>
                    set({ frec: on ? "mensual" : form.cuotas > 1 ? "cuotas" : "una" })
                  }
                />
              )}
              {gasto ? (
                campos.medio
              ) : (
                <Select
                  label="Dónde entró"
                  options={cuentas.map(opcionDeMedio)}
                  value={form.medio ?? undefined}
                  onChange={(v) => set({ medio: v })}
                  error={err.medio}
                />
              )}
              {gasto && campos.conModo}
              {campos.fecha}
              {gasto && campos.quien}
              {campos.vaA}
              {campos.mes}
              {campos.soloMio}
            </div>
            {asiQueda}
            {/* los fijos no llevan nota */}
            {form.frec !== "mensual" && nota}
          </>
        )}
      </Sheet>
      {ultimoRepetido && g && (
        <Repetido
          abierto={!!repetido}
          g={g}
          otro={ultimoRepetido}
          onDistintos={() => {
            setRepetido(null);
            setReabierto(false);
            mandar(true);
          }}
          onMismo={esElMismo}
          // cerrarlo sin contestar vuelve al panel, con todo lo que habías puesto
          onCerrar={() => {
            setRepetido(null);
            setReabierto(true);
          }}
        />
      )}
      <NuevoEnCatalogo
        que={nuevoMedio ? "medio" : null}
        cat={cat}
        onCerrar={() => setNuevoMedio(false)}
        onAgregado={(m) => {
          setNuevoMedio(false);
          set({ medio: m });
        }}
      />
    </>
  );
}
