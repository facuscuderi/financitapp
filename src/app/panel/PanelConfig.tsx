import { useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState } from "react";
import { crear, editar, type Fila, nuevaId, supabase } from "../../data";
import { type Fecha, mesDe, partesDeFecha } from "../../domain";
import {
  CLASES,
  type Clase,
  cambiosDeRapida,
  cierreDeOpcion,
  claseDe,
  diaCorto,
  OPCIONES_DE_CIERRE,
  resumenesDe,
  tipoDe,
} from "../config";
import {
  Button,
  DatePicker,
  Details,
  type IconName,
  Modal,
  Notice,
  Section,
  Select,
  Sheet,
  Switch,
  type TabItem,
  Tabs,
  TextField,
  useToast,
} from "../ds";
import { hoy, MESES, nombreDelDia, nombreMes } from "../formato";
import { EN_COMPARTIDO, enCompartido } from "../personas";
import { useCambios } from "../useCambios";
import { useGrupos } from "../useGrupo";
import { CuentaDePersona } from "./CuentaDePersona";
import "./panel.css";

// conectar el banco es lo más pesado de Configuración y se abre poco: baja aparte, después de la pantalla
const conexion = () => import("./ConexionBanco");
const ConexionBanco = lazy(() => conexion().then((m) => ({ default: m.ConexionBanco })));

/** «Sábado 12 de diciembre de 2026». */
function diaLargo(f: Fecha): string {
  return `${nombreDelDia(f, "", true)} de ${partesDeFecha(f).anio}`;
}

const aDate = (f: Fecha) => {
  const { anio, mes, dia } = partesDeFecha(f);
  return new Date(anio, mes - 1, dia);
};

export interface Passkey {
  id: string;
  nombre: string;
  creada: Fecha;
}

export interface Integracion {
  id: string;
  grupo: "Gastos" | "Inversiones";
  nombre: string;
  como: string;
  va: string;
  ultimo: string;
  texto: string;
  /** Todavía no llegó nada por acá. */
  vacia: boolean;
}

export type QueAbrir =
  | { kind: "medio"; medio: Fila<"medios_de_pago"> | null }
  | { kind: "persona"; persona: Fila<"personas"> | null }
  | { kind: "passkey"; passkey: Passkey }
  | { kind: "integ"; integ: Integracion };

export type AperturaConfig = { vez: number } & QueAbrir;

interface Datos {
  medios: Fila<"medios_de_pago">[];
  personas: Fila<"personas">[];
  cierres: Fila<"cierres_de_tarjeta">[];
}

/** Panel lateral de Configuración: un medio de pago, una persona, una passkey o una integración. */
export function PanelConfig(
  p: { apertura: AperturaConfig | null; onCerrar: () => void; onCargar: () => void } & Datos,
) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  useEffect(() => {
    void conexion();
  }, []);
  if (!ultima) return null;
  const abierto = !!p.apertura;
  const comun = { abierto, onCerrar: p.onCerrar };
  if (ultima.kind === "medio")
    return (
      <PanelMedio
        key={ultima.vez}
        {...comun}
        medio={ultima.medio}
        medios={p.medios}
        cierres={p.cierres}
      />
    );
  if (ultima.kind === "persona")
    return (
      <PanelPersona key={ultima.vez} {...comun} persona={ultima.persona} personas={p.personas} />
    );
  if (ultima.kind === "passkey")
    return <PanelPasskey key={ultima.vez} {...comun} passkey={ultima.passkey} />;
  if (ultima.integ.id === "santander")
    return (
      <Suspense fallback={null}>
        <ConexionBanco key={ultima.vez} {...comun} onCargar={p.onCargar} />
      </Suspense>
    );
  return <PanelInteg {...comun} integ={ultima.integ} />;
}

interface Comun {
  abierto: boolean;
  onCerrar: () => void;
}

const DIAS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: `Día ${i + 1}`,
}));

const ICONO_CLASE: Record<Clase, IconName> = {
  daily: "wallet-2",
  credito: "card",
  otro: "hand-money",
};
const TIPOS: TabItem[] = (Object.keys(CLASES) as Clase[]).map((c) => ({
  value: c,
  label: CLASES[c],
  icon: ICONO_CLASE[c],
}));

function PanelMedio(
  p: Comun & {
    medio: Fila<"medios_de_pago"> | null;
    medios: Fila<"medios_de_pago">[];
    cierres: Fila<"cierres_de_tarjeta">[];
  },
) {
  const m = p.medio;
  const guardar = useCambios();
  const [nombre, setNombre] = useState(m?.nombre ?? "");
  const [clase, setClase] = useState<Clase>(m ? claseDe(m.tipo) : "daily");
  const [banco, setBanco] = useState(m?.banco ?? "");
  const [cierre, setCierre] = useState(
    m?.cierre_ultimo != null ? `u${m.cierre_ultimo}` : String(m?.dia_cierre ?? 24),
  );
  const regla = cierreDeOpcion(cierre, m?.dia_cierre ?? null);
  const [vence, setVence] = useState(m?.dia_vencimiento ?? 5);
  const [intentado, setIntentado] = useState(false);
  const cred = clase === "credito";
  const hoyF = hoy();
  const mes = nombreMes(mesDe(hoyF));

  const resumen = (() => {
    if (!cred)
      return [
        {
          label: "Lo que pagues hoy va a",
          value:
            m?.tipo === "efectivo" && clase === "daily"
              ? `Únicos de ${mes}, o Daily si lo cargás ahí`
              : clase === "daily"
                ? `Daily de ${mes}`
                : `Únicos de ${mes}`,
        },
        { label: "Fijos y cuotas", value: "Van a su grupo, como siempre" },
      ];
    const r = resumenesDe(
      { id: m?.id ?? "", ...regla, dia_vencimiento: vence },
      m ? p.cierres : [],
      hoyF,
      1,
    )[0];
    if (!r) return [];
    const ban = r.delBanco ? ", del banco" : "";
    return [
      { label: "Lo que compres hoy va a", value: `Gasto de ${nombreMes(r.gasto)}` },
      { label: "Cierra", value: diaCorto(r.cierre) + ban },
      ...(r.vence ? [{ label: "Vence", value: diaCorto(r.vence) + ban }] : []),
    ];
  })();

  function aceptar() {
    const n = nombre.trim();
    if (!n) {
      setIntentado(true);
      return;
    }
    const b = banco.trim();
    const campos = {
      nombre: n,
      tipo: tipoDe(clase, b, m?.tipo),
      banco: b || null,
      dia_cierre: cred ? regla.dia_cierre : null,
      cierre_ultimo: cred ? regla.cierre_ultimo : null,
      dia_vencimiento: cred ? vence : null,
    };
    if (m) guardar([editar("medios_de_pago", m, campos)], { aviso: `Guardaste ${n}` });
    else
      guardar(
        [
          crear("medios_de_pago", {
            id: nuevaId(),
            ...campos,
            orden: Math.max(0, ...p.medios.map((x) => x.orden)) + 1,
            borrado_at: null,
            cuenta_id: null,
            created_at: new Date().toISOString(),
          }),
        ],
        { aviso: `Sumaste ${n} a tus medios de pago` },
      );
    p.onCerrar();
  }

  function borrarlo() {
    if (!m) return;
    guardar([editar("medios_de_pago", m, { borrado_at: new Date().toISOString() })], {
      aviso: `Borraste ${m.nombre}. Lo que ya cargaste con él queda igual`,
    });
    p.onCerrar();
  }

  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={m ? m.nombre : "Nuevo medio de pago"}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={aceptar}>
            {m ? "Guardar" : "Agregar"}
          </Button>
        </>
      }
      footerStart={
        m ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarlo}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <div className="panel-form">
        <TextField
          label="Nombre"
          defaultValue={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. Visa BBVA"
          error={intentado && !nombre.trim() ? "Ponele un nombre" : undefined}
        />
        <div className="panel-campo">
          <span className="fa-field__label">Tipo</span>
          <div>
            <Tabs
              items={TIPOS}
              value={clase}
              onChange={(v) => setClase(v as Clase)}
              variant="segmented"
              aria-label="Tipo de medio"
            />
          </div>
        </div>
        <TextField
          label="Banco o billetera"
          defaultValue={banco}
          onChange={(e) => setBanco(e.target.value)}
          placeholder="Ej. Galicia"
        />
        {cred && (
          <div className="panel-f2">
            <Select
              label="Día de cierre"
              options={OPCIONES_DE_CIERRE}
              value={cierre}
              onChange={setCierre}
            />
            <Select
              label="Día de vencimiento"
              options={DIAS}
              value={String(vence)}
              onChange={(v) => setVence(Number(v))}
            />
          </div>
        )}
      </div>
      <Section title="Así queda">
        <Details items={resumen} />
      </Section>
    </Sheet>
  );
}

function PanelPersona(
  p: Comun & { persona: Fila<"personas"> | null; personas: Fila<"personas">[] },
) {
  const x = p.persona;
  const guardar = useCambios();
  // con un grupo, el saldo es de los dos: no se borra desde acá ni se elige si suma
  const { fichas } = useGrupos();
  const enUnGrupo = !!x && fichas.some((f) => f.persona_id === x.id);
  const [nombre, setNombre] = useState(x?.nombre ?? "");
  const [visible, setVisible] = useState(x ? enCompartido(x) : true);
  const [sumaDaily, setSumaDaily] = useState(x?.daily_suma_a_cuenta ?? true);
  const [rapida, setRapida] = useState(x?.boton_rapido ?? false);
  const [intentado, setIntentado] = useState(false);
  const fija = !!x?.boton_rapido;
  const n = nombre.trim();

  function aceptar() {
    if (!n) {
      setIntentado(true);
      return;
    }
    const campos = {
      nombre: n,
      cuenta: visible ? EN_COMPARTIDO : null,
      daily_suma_a_cuenta: sumaDaily,
      boton_rapido: rapida,
    };
    const id = x?.id ?? nuevaId();
    const antes = rapida ? cambiosDeRapida(p.personas, id) : [];
    const cambio = x
      ? editar("personas", x, campos)
      : crear("personas", {
          id,
          ...campos,
          orden: Math.max(0, ...p.personas.map((y) => y.orden)) + 1,
          borrada_at: null,
          origen: "manual",
          origen_ref: null,
          created_at: new Date().toISOString(),
        });
    guardar([...antes, cambio], { aviso: x ? `Guardaste a ${n}` : `Sumaste a ${n}` });
    p.onCerrar();
  }

  function borrarla() {
    if (!x) return;
    const otra = x.boton_rapido ? p.personas.find((y) => y.id !== x.id) : undefined;
    guardar(
      [
        editar("personas", x, { borrada_at: new Date().toISOString(), boton_rapido: false }),
        ...(otra ? [editar("personas", otra, { boton_rapido: true })] : []),
      ],
      {
        aviso: `Borraste a ${x.nombre}${otra ? `. El botón rápido ahora es con ${otra.nombre}` : ""}`,
      },
    );
    p.onCerrar();
  }

  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={x ? x.nombre : "Nueva persona"}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={aceptar}>
            {x ? "Guardar" : "Agregar"}
          </Button>
        </>
      }
      footerStart={
        x && !enUnGrupo ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarla}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <div className="panel-form">
        <TextField
          label="Nombre"
          defaultValue={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. Mamá"
          error={intentado && !n ? "Ponele un nombre" : undefined}
        />
      </div>
      <div className="panel-form">
        <Switch
          label="Mostrar en Compartido"
          hint="Tiene su pestaña en el menú, con lo que se deben."
          checked={visible}
          onChange={setVisible}
        />
        {!enUnGrupo && (
          <Switch
            label="Su parte del daily suma a su cuenta"
            hint="Apagado, el daily que comparten no genera deuda."
            checked={sumaDaily}
            onChange={setSumaDaily}
          />
        )}
        <Switch
          label="Botón rápido en Confirmaciones"
          hint={
            fija ? "Para cambiarla, elegí a otra persona." : `El botón dice Mitad con ${n || "…"}.`
          }
          checked={rapida}
          onChange={setRapida}
          disabled={fija}
        />
      </div>
      {x && <CuentaDePersona persona={x} />}
    </Sheet>
  );
}

function PanelPasskey(p: Comun & { passkey: Passkey }) {
  const k = p.passkey;
  const qc = useQueryClient();
  const { show } = useToast();
  const [nombre, setNombre] = useState(k.nombre);
  const [intentado, setIntentado] = useState(false);
  const n = nombre.trim();
  const fallo = () =>
    show({ icon: "close-circle", message: "No se pudo guardar. Probá de nuevo en un rato." });
  const listo = () => void qc.invalidateQueries({ queryKey: ["passkeys"] });

  async function aceptar() {
    if (!n) {
      setIntentado(true);
      return;
    }
    p.onCerrar();
    if (n === k.nombre) return;
    const { error } = await supabase.auth.passkey.update({ passkeyId: k.id, friendlyName: n });
    if (error) fallo();
    else show({ icon: "check-circle", message: `Guardaste ${n}` });
    listo();
  }

  // borrar no se deshace: la passkey deja de servir en el acto. Siempre queda el link por mail para entrar
  async function borrarla() {
    p.onCerrar();
    const { error } = await supabase.auth.passkey.delete({ passkeyId: k.id });
    if (error) fallo();
    else show({ icon: "check-circle", message: `Borraste ${k.nombre}. Ya no sirve para entrar` });
    listo();
  }

  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={k.nombre}
      description="Entrás con ella con Face ID o la huella, sin esperar el mail."
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={aceptar}>
            Guardar
          </Button>
        </>
      }
      footerStart={
        <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarla}>
          Borrar
        </Button>
      }
    >
      <div className="panel-form">
        <TextField
          label="Nombre"
          defaultValue={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="Ej. iPhone"
          hint="Para reconocerla en esta lista."
          error={intentado && !n ? "Ponele un nombre" : undefined}
        />
      </div>
      <Details items={[{ label: "Creada", value: diaLargo(k.creada) }]} />
    </Sheet>
  );
}

function PanelInteg(p: Comun & { integ: Integracion }) {
  const r = p.integ;
  const gasto = r.grupo === "Gastos";
  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={r.nombre}
      description={r.como}
      width={480}
      footer={
        <Button variant="primary" onClick={p.onCerrar}>
          Listo
        </Button>
      }
    >
      <Details
        items={[
          { label: "Llega a", value: r.va },
          { label: gasto ? "Último movimiento" : "Último import", value: r.ultimo },
        ]}
      />
      <p className="cfg-prosa">{r.texto}</p>
      {gasto && r.vacia && <Notice>Todavía no llegó ningún pago por acá.</Notice>}
    </Sheet>
  );
}

/** Fechas de un resumen, como las publica el banco. Pisan a las estimadas. */
export function ModalResumen(p: {
  resumen: {
    tarjeta: string;
    medioId: string;
    mes: string;
    cierre: Fecha;
    vence: Fecha | null;
    gasto: string;
    delBanco: boolean;
  } | null;
  cierres: Fila<"cierres_de_tarjeta">[];
  onCerrar: () => void;
}) {
  const [ultimo, setUltimo] = useState(p.resumen);
  if (p.resumen && p.resumen !== ultimo) setUltimo(p.resumen);
  return ultimo ? (
    <FormResumen
      key={`${ultimo.medioId}:${ultimo.mes}`}
      r={ultimo}
      abierto={!!p.resumen}
      cierres={p.cierres}
      onCerrar={p.onCerrar}
    />
  ) : null;
}

function FormResumen(p: {
  r: NonNullable<Parameters<typeof ModalResumen>[0]["resumen"]>;
  abierto: boolean;
  cierres: Fila<"cierres_de_tarjeta">[];
  onCerrar: () => void;
}) {
  const { r } = p;
  const guardar = useCambios();
  const [cierre, setCierre] = useState<Fecha>(r.cierre);
  const [vence, setVence] = useState<Fecha | null>(r.vence);
  const errVence = vence && vence <= cierre ? "Tiene que ser después del cierre" : undefined;
  const mes = MESES[Number(r.gasto.slice(5)) - 1] ?? "";

  function aceptar() {
    if (errVence) return;
    const fila = p.cierres.find((c) => c.medio_id === r.medioId && c.mes === r.mes);
    const campos = { cierre, vencimiento: vence };
    guardar(
      [
        fila
          ? editar("cierres_de_tarjeta", fila, campos)
          : crear("cierres_de_tarjeta", {
              medio_id: r.medioId,
              mes: r.mes,
              ...campos,
              created_at: new Date().toISOString(),
            }),
      ],
      { aviso: `Guardaste el resumen de ${mes} de ${r.tarjeta}` },
    );
    p.onCerrar();
  }

  return (
    <Modal
      open={p.abierto}
      onClose={p.onCerrar}
      title={`Resumen de ${mes}`}
      description={`${r.tarjeta}. ${r.delBanco ? "Fechas del banco." : "Fechas estimadas: cambialas por las del resumen."}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={aceptar}>
            Guardar
          </Button>
        </>
      }
    >
      <div className="panel-form">
        <DatePicker
          label="Cierre"
          defaultValue={aDate(r.cierre)}
          onChange={(d) => setCierre(hoy(d))}
        />
        <DatePicker
          label="Vencimiento"
          defaultValue={r.vence ? aDate(r.vence) : null}
          onChange={(d) => setVence(hoy(d))}
          error={errVence}
        />
      </div>
    </Modal>
  );
}
