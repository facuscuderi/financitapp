import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { lazy, type ReactNode, Suspense, useEffect, useState } from "react";
import {
  type Borrado,
  consultas,
  editar,
  type Fila,
  papelera,
  recuperar,
  supabase,
} from "../../data";
import { soyAdmin } from "../../data/admin";
import type { Money } from "../../domain";
import { SANTANDER, ultimoDe } from "../conexion";
import { disponibles, useEsDelWorker } from "../conexiones";
import { CLASES, cambiosDeRapida, claseDe, diaCorto, resumenesDe, textoDeCierre } from "../config";
import {
  Amount,
  Button,
  EmptyState,
  type IconName,
  Loading,
  marca,
  Notice,
  Select,
  Skeleton,
  type TabItem,
  Table,
  type TableColumn,
  Tabs,
  useToast,
} from "../ds";
import { cuandoLlego, diaReciente, hoy, nombreMes } from "../formato";
import { estadoDeCuenta, textoDeCuenta } from "../invitacion";
import {
  type AperturaConfig,
  type Integracion,
  ModalResumen,
  PanelConfig,
  type Passkey,
  type QueAbrir,
} from "../panel/PanelConfig";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { type AperturaRegla, PanelRegla } from "../panel/PanelRegla";
import {
  type DatosDeReglas,
  type GrupoDeRegla,
  gruposDeReglas,
  iconoDeRegla,
  importeDe,
  queHace,
  queHaceCorto,
} from "../panel/regla";
import { DIAS_DE_PAPELERA, type FilaPapelera, filasDePapelera } from "../papelera";
import { enCompartido } from "../personas";
import { useCambios } from "../useCambios";
import { useReglas } from "../useReglas";
import { Encabezado } from "./Encabezado";
import { TemaTabs } from "./TemaTabs";
import "./config.css";

const Avisos = lazy(() => import("./Avisos").then((m) => ({ default: m.Avisos })));

type Seccion =
  "medios" | "cierres" | "personas" | "notificaciones" | "integ" | "reglas" | "acceso" | "papelera";

const SECCIONES: TabItem[] = [
  { value: "medios", label: "Medios de pago", icon: "card" },
  { value: "cierres", label: "Cierres de tarjetas", icon: "calendar" },
  { value: "personas", label: "Personas", icon: "users-group-rounded" },
  { value: "notificaciones", label: "Notificaciones", icon: "bell" },
  { value: "integ", label: "Integraciones", icon: "plug-circle" },
  { value: "reglas", label: "Reglas de pagos", icon: "filter" },
  { value: "acceso", label: "Acceso", icon: "passkey" },
  { value: "papelera", label: "Papelera", icon: "trash-bin-minimalistic" },
];

/** La sección del hash (`/configuracion#acceso`), así se puede linkear una. */
function seccionDelHash(): Seccion {
  // «#avisos» era el nombre de antes: lo llevan las que ya se mandaron
  const h = window.location.hash.slice(1).replace(/^avisos$/, "notificaciones");
  return SECCIONES.some((s) => s.value === h) ? (h as Seccion) : "medios";
}

let vez = 0;

/** Configuración: una sección por tab (medios, cierres, personas, notificaciones, integraciones, reglas de pagos, acceso y papelera) y el tema arriba. */
export function Configuracion() {
  const [seccion, setSeccion] = useState<Seccion>(seccionDelHash);
  const [apertura, setApertura] = useState<AperturaConfig | null>(null);
  const [resumen, setResumen] = useState<FilaCierre | null>(null);
  const [mov, setMov] = useState<Apertura | null>(null);
  const [regla, setRegla] = useState<AperturaRegla | null>(null);
  const [pkFallo, setPkFallo] = useState(false);
  const [lugarDeAvisos, setLugarDeAvisos] = useState<HTMLElement | null>(null);
  const conPasskeys = (usePasskeys().data ?? []).length > 0;
  const personas = useQuery(consultas.personas());
  const medios = useQuery(consultas.medios());
  const cierres = useQuery(consultas.cierres());

  useEffect(() => {
    const alCambiar = () => setSeccion(seccionDelHash());
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, []);
  const elegir = (v: string) => {
    setSeccion(v as Seccion);
    history.replaceState(history.state, "", `#${v}`);
  };
  const abrir = (a: QueAbrir) => setApertura({ ...a, vez: ++vez });

  const listas = [personas, medios, cierres];
  const cargando = listas.some((q) => !q.data && q.isPending);
  const error = listas.some((q) => !q.data && q.isError);
  const datos = {
    personas: personas.data ?? [],
    medios: (medios.data ?? []).filter((m) => !m.borrado_at),
    cierres: cierres.data ?? [],
  };

  const accion: Partial<Record<Seccion, ReactNode>> = {
    medios: (
      <Button
        variant="secondary"
        size="sm"
        icon="add-circle"
        onClick={() => abrir({ kind: "medio", medio: null })}
      >
        Agregar medio de pago
      </Button>
    ),
    personas: (
      <Button
        variant="secondary"
        size="sm"
        icon="add-circle"
        onClick={() => abrir({ kind: "persona", persona: null })}
      >
        Agregar persona
      </Button>
    ),
    // el botón lo pone la sección, que sabe si acá te llegan
    notificaciones: <div ref={setLugarDeAvisos} />,
    integ: (
      <Link to="/confirmaciones" className="lnk">
        Ver Confirmaciones
      </Link>
    ),
    reglas: <AgregarRegla abrir={(datos) => setRegla({ grupo: null, datos, vez: ++vez })} />,
    // sin passkeys, el botón va abajo, en el vacío
    acceso: conPasskeys ? <CrearPasskey onFallo={setPkFallo} /> : null,
  };

  return (
    <>
      <Encabezado
        titulo="Configuración"
        // en el teléfono, el tema está en Más
        acciones={<TemaTabs />}
      />
      <div className="pagina">
        <section className="cfg">
          <div className="sec__head cfg-cabeza">
            <Tabs
              items={SECCIONES}
              value={seccion}
              onChange={elegir}
              variant="line"
              aria-label="Secciones de Configuración"
              className="cfg-tabs"
            />
            {accion[seccion]}
          </div>
          {seccion === "acceso" ? (
            <Acceso
              fallo={pkFallo}
              onFallo={setPkFallo}
              abrir={(passkey) => abrir({ kind: "passkey", passkey })}
            />
          ) : seccion === "notificaciones" ? (
            <Suspense
              fallback={
                <Loading label="Cargando las notificaciones">
                  <Skeleton kind="table" rows={3} head={false} columns={["1fr", 120]} />
                </Loading>
              }
            >
              <Avisos lugar={lugarDeAvisos} />
            </Suspense>
          ) : seccion === "integ" ? (
            <Integraciones abrir={(integ) => abrir({ kind: "integ", integ })} />
          ) : seccion === "reglas" ? (
            <Reglas abrir={(grupo, datos) => setRegla({ grupo, datos, vez: ++vez })} />
          ) : seccion === "papelera" ? (
            <Papelera />
          ) : error ? (
            <EmptyState
              size="page"
              illustration="error"
              title="No se pudo traer tu configuración"
              actions={[
                {
                  label: "Probar de nuevo",
                  icon: "refresh",
                  onClick: () => {
                    for (const q of listas) void q.refetch();
                  },
                },
              ]}
            >
              Revisá la conexión y probá de nuevo. No se perdió nada.
            </EmptyState>
          ) : cargando ? (
            <Loading label="Cargando tu configuración">
              <Skeleton kind="table" rows={6} columns={["1fr", 180, 200, 140, 140]} />
            </Loading>
          ) : seccion === "medios" ? (
            <Medios medios={datos.medios} abrir={(medio) => abrir({ kind: "medio", medio })} />
          ) : seccion === "cierres" ? (
            <Cierres medios={datos.medios} cierres={datos.cierres} abrir={setResumen} />
          ) : (
            <Personas
              personas={datos.personas}
              abrir={(persona) => abrir({ kind: "persona", persona })}
            />
          )}
        </section>
      </div>
      <PanelConfig
        apertura={apertura}
        onCerrar={() => setApertura(null)}
        onCargar={() => {
          setApertura(null);
          setMov({
            base: { kind: "nuevo", moneda: "ARS" },
            modo: "nuevo",
            titulo: "Nuevo movimiento",
            vez: ++vez,
          });
        }}
        {...datos}
      />
      <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />
      <PanelRegla apertura={regla} onCerrar={() => setRegla(null)} />
      <ModalResumen resumen={resumen} cierres={datos.cierres} onCerrar={() => setResumen(null)} />
    </>
  );
}

const ICONO_CLASE: Record<string, IconName> = {
  daily: "wallet-2",
  credito: "card",
  otro: "hand-money",
};

interface FilaMedio {
  id: string;
  nombre: string;
  tipo: string;
  banco: string;
  cierre: string;
  vence: string;
  [k: string]: unknown;
}

const COLS_MEDIOS: TableColumn<FilaMedio>[] = [
  {
    key: "nombre",
    label: "Medio",
    lead: {
      brand: (r) => marca(r.nombre),
      icon: (r) => ICONO_CLASE[r.clase as string],
    },
  },
  { key: "tipo", label: "Tipo", tag: true, width: 180 },
  { key: "banco", label: "Banco", muted: true, width: 200, mobile: false },
  { key: "cierre", label: "Cierre", muted: true, width: 140, mobile: false },
  { key: "vence", label: "Vencimiento", muted: true, width: 140, mobile: false },
];

function Medios(p: {
  medios: Fila<"medios_de_pago">[];
  abrir: (m: Fila<"medios_de_pago">) => void;
}) {
  if (!p.medios.length)
    return (
      <p className="cfg-prosa">
        No tenés medios de pago. Sumá uno para elegirlo al cargar un gasto.
      </p>
    );
  const filas: FilaMedio[] = p.medios.map((m) => {
    const clase = claseDe(m.tipo);
    const cred = clase === "credito";
    return {
      id: m.id,
      nombre: m.nombre,
      clase,
      tipo: m.tipo === "efectivo" ? "Efectivo" : CLASES[clase],
      banco: m.banco ?? "",
      cierre: cred ? textoDeCierre(m) : "",
      vence: cred && m.dia_vencimiento ? `Día ${m.dia_vencimiento}` : "",
    };
  });
  return (
    <>
      <Table
        caption="Medios de pago, con su tipo, banco y días de cierre y vencimiento"
        columns={COLS_MEDIOS}
        rows={filas}
        animateRows
        onRowClick={(r) => {
          const m = p.medios.find((x) => x.id === r.id);
          if (m) p.abrir(m);
        }}
      />
      <span className="k">
        Tocá uno para editarlo o borrarlo. Lo de saldo va al daily; lo de efectivo, solo si lo
        cargás desde Daily; lo de crédito, al mes en que vence el resumen.
      </span>
    </>
  );
}

interface FilaCierre {
  id: string;
  tarjeta: string;
  medioId: string;
  mes: string;
  cierre: string;
  vence: string | null;
  gasto: string;
  delBanco: boolean;
  [k: string]: unknown;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const COLS_CIERRES: TableColumn<FilaCierre>[] = [
  { key: "gastoTxt", label: "Va al gasto de", lead: {} },
  { key: "compras", label: "Compras", muted: true, width: 200, mobile: false },
  { key: "cierreTxt", label: "Cierre", muted: true, width: 170 },
  { key: "venceTxt", label: "Vencimiento", muted: true, width: 170, mobile: false },
  { key: "fechas", label: "Fechas", tag: true, width: 140, mobile: false },
];

function Cierres(p: {
  medios: Fila<"medios_de_pago">[];
  cierres: Fila<"cierres_de_tarjeta">[];
  abrir: (r: FilaCierre) => void;
}) {
  const hoyF = hoy();
  const filas: FilaCierre[] = p.medios
    .filter((m) => m.tipo === "credito")
    .flatMap((m) =>
      resumenesDe(m, p.cierres, hoyF).map((r) => ({
        ...r,
        id: `${m.id}:${r.mes}`,
        tarjeta: m.nombre,
        gastoTxt: `${cap(nombreMes(r.gasto))} ${r.gasto.slice(0, 4)}`,
        compras: `Del ${diaMes(r.desde)} al ${diaMes(r.cierre)}`,
        cierreTxt: diaCorto(r.cierre),
        venceTxt: r.vence ? diaCorto(r.vence) : "",
        fechas: r.delBanco ? "Del banco" : "Estimadas",
      })),
    );
  if (!filas.length)
    return (
      <p className="cfg-prosa">
        No tenés tarjetas de crédito. Cuando sumes una en Medios de pago, sus cierres aparecen acá.
      </p>
    );
  return (
    <>
      <Table
        caption="Próximos resúmenes de cada tarjeta, con sus fechas de cierre y vencimiento"
        columns={COLS_CIERRES}
        rows={filas}
        groupBy={(r) => r.tarjeta}
        groupBrand={(k) => marca(k)}
        onRowClick={p.abrir}
      />
      <span className="k">
        Cargá las fechas cuando el banco las publica. Las que faltan se estiman con el día de
        cierre.
      </span>
    </>
  );
}

const diaMes = (f: string) => `${Number(f.slice(8))}/${Number(f.slice(5, 7))}`;

interface FilaPersona {
  id: string;
  nombre: string;
  cuentaTxt: string;
  dailyTxt: string;
  suCuentaTxt: string;
  [k: string]: unknown;
}

const COLS_PERSONAS: TableColumn<FilaPersona>[] = [
  { key: "nombre", label: "Persona", lead: { icon: () => "user-circle" } },
  { key: "cuentaTxt", label: "Compartido", muted: true, width: 240 },
  { key: "dailyTxt", label: "Daily compartido", muted: true, width: 240, mobile: false },
];
/** Si creó su cuenta. Va solo a quien puede invitar: a los demás les diría «Sin cuenta» de alguien que la tiene. */
const COL_SU_CUENTA: TableColumn<FilaPersona> = {
  key: "suCuentaTxt",
  label: "Cuenta",
  muted: true,
  width: 160,
  mobile: false,
};

function Personas(p: { personas: Fila<"personas">[]; abrir: (x: Fila<"personas">) => void }) {
  const guardar = useCambios();
  // la del botón rápido va primera
  const lista = [...p.personas].sort((a, b) => Number(b.boton_rapido) - Number(a.boton_rapido));
  const rapida = lista.find((x) => x.boton_rapido);
  const invita = !!useQuery(soyAdmin()).data;
  const invitaciones = useQuery(consultas.invitaciones()).data;
  if (!lista.length)
    return (
      <p className="cfg-prosa">
        No tenés personas. Sumá a alguien para dividir gastos y llevar su cuenta.
      </p>
    );
  function setRapida(id: string) {
    const x = lista.find((y) => y.id === id);
    if (!x || x.boton_rapido) return;
    guardar([...cambiosDeRapida(lista, id), editar("personas", x, { boton_rapido: true })], {
      aviso: `El botón rápido ahora dice Mitad con ${x.nombre}`,
    });
  }
  return (
    <>
      <Table
        caption="Personas con las que dividís gastos"
        columns={invita && invitaciones ? [...COLS_PERSONAS, COL_SU_CUENTA] : COLS_PERSONAS}
        rows={lista.map((x) => ({
          id: x.id,
          nombre: x.nombre,
          cuentaTxt: enCompartido(x) ? "En el menú" : "No está en el menú",
          dailyTxt: x.daily_suma_a_cuenta ? "Suma a su cuenta" : "No suma a su cuenta",
          suCuentaTxt: textoDeCuenta(
            estadoDeCuenta(invitaciones?.find((i) => i.persona_id === x.id)),
          ),
        }))}
        animateRows
        onRowClick={(r) => {
          const x = lista.find((y) => y.id === r.id);
          if (x) p.abrir(x);
        }}
      />
      <span className="k">Tocá una para editarla o borrarla.</span>
      <Select
        label="Botón rápido en Confirmaciones"
        hint="La persona elegida va primera en todas las listas."
        options={lista.map((x) => ({ value: x.id, label: `Mitad con ${x.nombre}` }))}
        value={rapida?.id}
        placeholder="Elegí una persona"
        onChange={setRapida}
        className="cfg-rapida"
      />
    </>
  );
}

const ORIGENES_GASTO: {
  id: string;
  origen: string;
  nombre: string;
  como: string;
  texto: string;
}[] = [
  {
    id: "mp",
    origen: "mercado_pago",
    nombre: "Mercado Pago",
    como: "Cada pago y transferencia de tu cuenta",
    texto:
      "Tus pagos se leen solos cada 10 minutos y llegan a Confirmaciones. Los de un fijo, como la luz o las expensas, le ponen el importe del mes. Las transferencias a otros bancos pueden tardar hasta medio día, y el saldo de Cuentas se actualiza con ellas.",
  },
  {
    id: "santander",
    origen: "mail_santander",
    nombre: "Santander",
    como: "Mail de cada pago y transferencia",
    texto: "",
  },
  {
    id: "applepay",
    origen: "apple_pay",
    nombre: "Apple Pay",
    como: "Atajo del iPhone en cada compra",
    texto:
      "En el iPhone, una automatización de Atajos con tus tarjetas de Wallet manda cada compra a Confirmaciones.",
  },
];

const ORIGENES_INV: { origen: string; nombre: string; como: string; texto: string }[] = [
  {
    origen: "balanz",
    nombre: "Balanz",
    como: "Importás las órdenes y los resultados",
    texto:
      "Por ahora se importa desde la compu con ordenes.xlsx y resultados_por_info_completa.xlsx. Lo que ya estaba no se duplica; los precios se actualizan solos.",
  },
  {
    origen: "binance",
    nombre: "Binance",
    como: "Solo, cada 5 minutos",
    texto:
      "Las compras, las ventas, las conversiones, los pases desde Nexo y los rendimientos de cada mes llegan solos con una key que solo puede leer. El saldo se compara con el de Binance.",
  },
  {
    origen: "nexo",
    nombre: "Nexo",
    como: "Importás el CSV; el interés se estima a diario",
    texto:
      "Por ahora se importa desde la compu con el CSV de transacciones. Entre un import y otro, el interés de cada bolsillo se estima día a día.",
  },
];

const COLS_INTEG: TableColumn<Integracion & { [k: string]: unknown }>[] = [
  {
    key: "nombre",
    label: "Plataforma",
    lead: { brand: (r) => marca(r.nombre), icon: () => "letter" },
  },
  { key: "como", label: "Cómo llega", muted: true, width: 360, mobile: false },
  { key: "va", label: "Va a", muted: true, width: 160, mobile: false },
  { key: "ultimo", label: "Último", muted: true, width: 160 },
];

function Integraciones(p: { abrir: (r: Integracion) => void }) {
  const auto = useQuery(consultas.ultimosAutomaticos());
  const balanz = useQuery(consultas.ultimaImportada("balanz"));
  const binance = useQuery(consultas.ultimaImportada("binance"));
  const nexo = useQuery(consultas.ultimaImportada("nexo"));
  const buzon = useQuery(consultas.buzon());
  const sincros = useQuery(consultas.sincronizaciones());
  const delWorker = useEsDelWorker();
  const imports: Record<string, string | undefined> = {
    balanz: balanz.data?.[0]?.created_at,
    binance: binance.data?.[0]?.created_at,
    nexo: nexo.data?.[0]?.created_at,
  };
  const filas: (Integracion & { [k: string]: unknown })[] = [
    ...disponibles(ORIGENES_GASTO, delWorker).map((o) => {
      const ult = auto.data?.find((m) => m.origen === o.origen)?.created_at;
      const banco = o.id === SANTANDER.id;
      const mio = buzon.data?.[0] ?? null;
      return {
        id: o.id,
        grupo: "Gastos" as const,
        // sin conectar todavía no se sabe qué banco es: se elige en el modal
        nombre: banco && !mio ? "Tu banco" : o.nombre,
        como: o.como,
        va: "Confirmaciones",
        ultimo: banco ? (buzon.data ? ultimoDe(mio) : "") : ult ? cuandoLlego(ult) : "Sin conectar",
        texto: o.texto,
        vacia: !ult,
      };
    }),
    ...disponibles(ORIGENES_INV, delWorker).map((o) => {
      const sincro = sincros.data?.find((s) => s.origen === o.origen);
      const ult = sincro?.al_dia_at ?? imports[o.origen];
      return {
        id: o.origen,
        grupo: "Inversiones" as const,
        nombre: o.nombre,
        como: o.como,
        va: "Inversiones",
        ultimo: ult ? cuandoLlego(ult) : "Todavía no",
        texto: sincro?.avisos.length
          ? `${o.texto} Para revisar: ${sincro.avisos.join(" ")}`
          : o.texto,
        vacia: !ult,
      };
    }),
  ];
  return (
    <>
      <Table
        caption="Plataformas de donde llegan los movimientos"
        columns={COLS_INTEG}
        rows={filas}
        groupBy={(r) => r.grupo}
        onRowClick={(r) => p.abrir(r)}
      />
      <span className="k">
        {delWorker
          ? "Los gastos llegan a Confirmaciones; las inversiones se suman a sus tenencias."
          : "Los gastos llegan a Confirmaciones."}
      </span>
    </>
  );
}

/** Las passkeys del usuario, de Supabase Auth: nombre y fecha de creación. */
function usePasskeys() {
  return useQuery({
    queryKey: ["passkeys"],
    queryFn: async (): Promise<Passkey[]> => {
      const { data, error } = await supabase.auth.passkey.list();
      if (error) throw error;
      return (data ?? []).map((k) => {
        const creada = hoy(new Date(k.created_at));
        return {
          id: k.id,
          nombre: k.friendly_name?.trim() || `Passkey del ${diaMes(creada)}`,
          creada,
        };
      });
    },
  });
}

/** «Crear passkey»: el navegador pide Face ID o la huella; al volver, la nueva se suma a la lista. */
function CrearPasskey(p: {
  onFallo: (v: boolean) => void;
  variant?: "primary" | "secondary";
  size?: "sm" | "md";
}) {
  const qc = useQueryClient();
  const { show } = useToast();
  const [enCurso, setEnCurso] = useState(false);
  async function crear() {
    setEnCurso(true);
    p.onFallo(false);
    const { error } = await supabase.auth.registerPasskey();
    setEnCurso(false);
    if (error) {
      p.onFallo(true);
      return;
    }
    show({ icon: "check-circle", message: "Creaste la passkey. La próxima vez entrá con ella" });
    void qc.invalidateQueries({ queryKey: ["passkeys"] });
  }
  return (
    <Button
      variant={p.variant ?? "secondary"}
      size={p.size ?? "sm"}
      icon="passkey"
      onClick={crear}
      disabled={enCurso || !("PublicKeyCredential" in window)}
    >
      Crear passkey
    </Button>
  );
}

function Acceso(p: { fallo: boolean; onFallo: (v: boolean) => void; abrir: (k: Passkey) => void }) {
  const passkeys = usePasskeys();
  const lista = passkeys.data ?? [];
  return (
    <>
      {passkeys.isPending ? (
        <Loading label="Cargando tus passkeys">
          <Skeleton kind="table" rows={2} columns={["1fr", 240]} />
        </Loading>
      ) : passkeys.isError && !passkeys.data ? (
        <p className="cfg-prosa">No se pudieron traer tus passkeys. Probá de nuevo en un rato.</p>
      ) : lista.length ? (
        <>
          <Table
            caption="Passkeys con las que entrás a Financitapp"
            columns={[
              {
                key: "nombre",
                label: "Passkey",
                lead: { icon: () => "passkey" },
              },
              { key: "creadaTxt", label: "Creada", muted: true, width: 240 },
            ]}
            rows={lista.map((k) => ({ id: k.id, nombre: k.nombre, creadaTxt: diaCorto(k.creada) }))}
            animateRows
            onRowClick={(r) => {
              const k = lista.find((x) => x.id === r.id);
              if (k) p.abrir(k);
            }}
          />
          <span className="k">
            Entrás con Face ID o la huella, sin esperar el mail. Tocá una para cambiarle el nombre o
            borrarla.
          </span>
        </>
      ) : (
        <EmptyState
          size="page"
          illustration="passkey"
          title="Entrá sin esperar el mail"
          actions={[
            <CrearPasskey key="crear" onFallo={p.onFallo} variant="primary" size="md" />,
            // el error va pegado al botón, en su propia línea
            p.fallo && (
              <div key="aviso" className="cfg-aviso-vacio">
                <Notice tone="error">No se completó la passkey. Probá de nuevo.</Notice>
              </div>
            ),
          ]}
        >
          Creá una passkey y la próxima vez entrás con Face ID o la huella.
        </EmptyState>
      )}
      {p.fallo && lista.length > 0 && (
        <div className="cfg-aviso">
          <Notice tone="error">No se completó la passkey. Probá de nuevo.</Notice>
        </div>
      )}
    </>
  );
}

/** El botón de Reglas de pagos: el panel necesita los pagos que ya llegaron, así que espera a tenerlos. */
function AgregarRegla(p: { abrir: (datos: DatosDeReglas) => void }) {
  const { datos } = useReglas();
  return (
    <Button
      variant="secondary"
      size="sm"
      icon="add-circle"
      disabled={!datos}
      onClick={() => datos && p.abrir(datos)}
    >
      Agregar regla
    </Button>
  );
}

interface FilaRegla {
  id: string;
  titulo: string;
  quien: string;
  hace: string;
  corto: string;
  ultimo: string;
  monto: Money | null;
  icon: IconName;
  [k: string]: unknown;
}

const COLS_REGLAS: TableColumn<FilaRegla>[] = [
  {
    key: "titulo",
    label: "Concepto",
    lead: { brand: (r) => marca(r.titulo), icon: (r) => r.icon },
  },
  { key: "quien", label: "A quién le pagás", muted: true, width: 210, mobile: false },
  {
    key: "hace",
    label: <EnDosLargos largo="Qué se hace con el pago" corto="Qué se hace" />,
    muted: true,
    width: 270,
    render: (_, r) => <EnDosLargos largo={r.hace} corto={r.corto} />,
  },
  { key: "ultimo", label: "Último pago", muted: true, width: 130, mobile: false },
  {
    key: "monto",
    label: "Monto",
    align: "right",
    width: 150,
    mobile: false,
    // cada fila en su moneda: la de una columna `amount` es una sola para toda la tabla
    render: (_, r) =>
      r.monto && (
        <Amount
          money={r.monto}
          currency={r.monto.currency === "ARS" ? "$" : "US$"}
          size="sm"
          tabular
        />
      ),
  },
];

/** Un texto que en el teléfono va más corto. */
function EnDosLargos(p: { largo: string; corto: string }) {
  return (
    <>
      <span className="cfg-largo">{p.largo}</span>
      <span className="cfg-corto">{p.corto}</span>
    </>
  );
}

/** Qué se hace con cada pago que llega solo (Mercado Pago y el mail del banco), según a quién se le paga. */
function Reglas(p: { abrir: (g: GrupoDeRegla, datos: DatosDeReglas) => void }) {
  const { datos, error, reintentar } = useReglas();
  if (!datos)
    return error ? (
      <div className="cfg-aviso">
        <Notice tone="error">
          No se pudieron traer las reglas. Revisá la conexión y{" "}
          <button type="button" className="lnk" onClick={reintentar}>
            probá de nuevo
          </button>
          .
        </Notice>
      </div>
    ) : (
      <Loading label="Cargando las reglas de pagos">
        <Skeleton kind="table" rows={6} columns={["1fr", 210, 270, 130, 150]} />
      </Loading>
    );
  const grupos = gruposDeReglas(datos);
  if (!grupos.length)
    return (
      <p className="cfg-prosa">
        Sin reglas, todo lo que llega solo pasa por Confirmaciones. Agregá una para que las expensas
        o la luz vayan directo a su fijo.
      </p>
    );
  const hoyF = hoy();
  return (
    <>
      <Table
        caption="Reglas de los pagos que llegan solos: a quién le pagás y qué se hace con el pago"
        columns={COLS_REGLAS}
        rows={grupos.map(
          (g): FilaRegla => ({
            id: g.id,
            titulo: g.titulo,
            quien: g.quien,
            hace: queHace(g, hoyF),
            corto: queHaceCorto(g, hoyF),
            ultimo: g.ultimo ? diaReciente(g.ultimo.fecha, hoyF) : "",
            monto: g.ultimo && importeDe(g.ultimo),
            icon: iconoDeRegla(g),
          }),
        )}
        animateRows
        onRowClick={(r) => {
          const g = grupos.find((x) => x.id === r.id);
          if (g) p.abrir(g, datos);
        }}
      />
      <span className="k">
        Valen para los pagos que llegan solos. Desde el 25, un pago cuenta para el fijo del mes que
        viene
        {grupos.some((g) => g.fijos.some((f) => f.suma_pagos)) &&
          "; el que se suma a un fijo, para el mes en que vence la tarjeta"}
        .
      </span>
    </>
  );
}

/** Lo que borraste en los últimos 7 días, con el botón para devolverlo a donde estaba. */
function Papelera() {
  const qc = useQueryClient();
  const { show, dismiss } = useToast();
  const borrados = useQuery(papelera());
  const hay = (...tablas: string[]) => (borrados.data ?? []).some((b) => tablas.includes(b.tabla));
  // los nombres que en la fila son un id: se piden solo si hacen falta
  const personas = useQuery({
    ...consultas.personas(),
    enabled: hay("pagos_entre_personas", "pagos_de_grupo"),
  });
  const clientes = useQuery({ ...consultas.clientes(), enabled: hay("facturas") });
  const activos = useQuery({
    ...consultas.activos(),
    enabled: hay("operaciones", "plazos_fijos"),
  });

  function volver(b: Borrado, nombre: string) {
    const hecho = recuperar(qc, b).then(
      () => true,
      () => false,
    );
    const aviso = show({
      icon: "check-circle",
      message: `Recuperaste ${nombre}`,
      action: {
        label: "Deshacer",
        onClick: async () => {
          if (!(await hecho)) return;
          recuperar(qc, b, true).catch(() =>
            show({
              icon: "close-circle",
              message: "No se pudo deshacer. Probá de nuevo en un rato.",
            }),
          );
        },
      },
    });
    void hecho.then((ok) => {
      if (ok) return;
      dismiss(aviso);
      show({
        icon: "close-circle",
        message: `No se pudo recuperar ${nombre}. Probá de nuevo en un rato.`,
      });
    });
  }

  if (!borrados.data)
    return borrados.isError ? (
      <div className="cfg-aviso">
        <Notice tone="error">
          No se pudo traer la papelera. Revisá la conexión y{" "}
          <button type="button" className="lnk" onClick={() => void borrados.refetch()}>
            probá de nuevo
          </button>
          .
        </Notice>
      </div>
    ) : (
      <Loading label="Cargando la papelera">
        <Skeleton kind="table" rows={4} columns={["1fr", 150, 150, 140, 120, 160, 140]} />
      </Loading>
    );
  const filas = filasDePapelera(borrados.data, {
    personas: personas.data,
    clientes: clientes.data,
    activos: activos.data,
  });
  if (!filas.length)
    return (
      <p className="cfg-prosa">
        No hay nada borrado. Si borrás algo sin querer, lo encontrás acá durante {DIAS_DE_PAPELERA}{" "}
        días.
      </p>
    );
  const columnas: TableColumn<FilaPapelera>[] = [
    {
      key: "nombre",
      label: "Concepto",
      lead: { brand: (r) => marca(r.nombre), icon: (r) => r.icon },
    },
    { key: "tipo", label: "Tipo", tag: true, width: 150, mobile: false },
    { key: "fecha", label: "Fecha", muted: true, width: 150, mobile: false },
    { key: "borrado", label: "Borrado", muted: true, width: 140, mobile: false },
    { key: "seVa", label: "Se va", muted: true, width: 120, mobile: false },
    {
      key: "monto",
      label: "Monto",
      align: "right",
      width: 160,
      mobile: false,
      // cada fila en su moneda: la de una columna `amount` es una sola para toda la tabla
      render: (_, r) =>
        r.monto && (
          <Amount
            money={r.monto}
            currency={r.monto.currency === "ARS" ? "$" : "US$"}
            size="sm"
            tabular
          />
        ),
    },
    {
      key: "accion",
      label: "",
      align: "right",
      width: 140,
      render: (_, r) => (
        <Button
          variant="secondary"
          size="sm"
          icon="undo-left"
          aria-label={`Recuperar ${r.nombre}`}
          onClick={() => volver(r.borrada, r.nombre)}
        >
          Recuperar
        </Button>
      ),
    },
  ];
  return (
    <>
      <Table
        caption={`Lo que borraste en los últimos ${DIAS_DE_PAPELERA} días`}
        columns={columnas}
        rows={filas}
        animateRows
      />
      <span className="k">
        Lo que borrás queda {DIAS_DE_PAPELERA} días acá y después se va solo. Al recuperarlo vuelve
        tal como estaba.
      </span>
    </>
  );
}
