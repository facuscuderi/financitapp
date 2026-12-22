import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  borrar,
  claveDeTabla,
  consultas,
  dinero,
  type Fila,
  sesionActual,
  supabase,
} from "../../data";
import { neg } from "../../domain";
import {
  ANTERIOR,
  BANCOS,
  type Buzon,
  cablesDe,
  DESPUES,
  delAviso,
  estadoDe,
  loQueLlego,
  type Movida,
  movimientoDelAviso,
  NUMERO,
  type Paso,
  pasoInicial,
  recordado,
  recordar,
  SANTANDER,
} from "../conexion";
import {
  Amount,
  Brand,
  Button,
  ButtonLink,
  Connection,
  CopyField,
  cx,
  Details,
  EmptyState,
  Icon,
  Loading,
  Modal,
  Notice,
  Section,
  Sheet,
  Skeleton,
  Steps,
  useCopy,
} from "../ds";
import { cuandoLlego } from "../formato";
import { useCambios } from "../useCambios";
import "./conexion.css";

/**
 * El dominio de los emails de la app, el que tenga Email Routing hacia el Worker. Null mientras no haya uno: no se
 * muestra ninguna dirección, porque con un dominio ajeno los avisos del banco le llegarían a otro. Para probar en
 * local, `VITE_DOMINIO_MAILS` en `.env.local`.
 */
const DOMINIO_PROPIO: string | null = null;
const DOMINIO: string | null = import.meta.env.VITE_DOMINIO_MAILS || DOMINIO_PROPIO;

const GMAIL_REENVIO = "https://mail.google.com/mail/#settings/fwdandpop";
const GMAIL_FILTROS = "https://mail.google.com/mail/#settings/filters";

/** Lo que dura cada movida antes de pasar al paso que sigue. */
const DURA: Record<Movida, number> = { pedido: 900, union: 720, aviso: 2500 };
const quieto = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const GUARDADO = "fa-conexion";
function leerPaso(b: Buzon | null): Paso | null {
  try {
    return recordado(b, localStorage.getItem(GUARDADO));
  } catch {
    return null;
  }
}
function guardarPaso(clave: string, paso: Paso) {
  try {
    localStorage.setItem(GUARDADO, recordar(clave, paso));
  } catch {
    // sin almacenamiento, al volver a abrir arranca de lo que sabe la base
  }
}

const abrirPestania = (url: string) => window.open(url, "_blank", "noopener");

interface Comun {
  abierto: boolean;
  onCerrar: () => void;
}

/**
 * Un banco que llega por mail: sin conectar, el modal con los pasos; conectado, el panel lateral. Se monta de nuevo en
 * cada apertura (`key`), así arranca de lo que dice la base.
 */
export function ConexionBanco(p: Comun & { onCargar: () => void }) {
  const q = useQuery({
    ...consultas.buzon(),
    // se mira seguido, y siempre al volver de la pestaña de Gmail
    refetchOnWindowFocus: "always",
    refetchInterval: p.abierto ? 4000 : false,
  });
  if (!q.data)
    return (
      <Modal open={p.abierto} onClose={p.onCerrar} title="Conectar tu banco">
        {q.isError ? (
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudo ver tu conexión"
            actions={[
              { label: "Probar de nuevo", icon: "refresh", onClick: () => void q.refetch() },
            ]}
          >
            Revisá internet y probá de nuevo.
          </EmptyState>
        ) : (
          <Loading label="Cargando tu conexión">
            <Skeleton kind="table" rows={4} columns={["1fr"]} />
          </Loading>
        )}
      </Modal>
    );
  return <Conexion {...p} buzon={q.data[0] ?? null} />;
}

function Conexion(p: Comun & { onCargar: () => void; buzon: Buzon | null }) {
  // al desconectar, el panel sigue mostrando lo que había mientras se cierra
  const [ultimo, setUltimo] = useState(p.buzon);
  if (p.buzon && p.buzon !== ultimo) setUltimo(p.buzon);
  const [tramite, setTramite] = useState(() => estadoDe(p.buzon) === "sin");
  // el primer aviso llegó pero no se entendió: está conectado, y el panel dice qué pasó
  if (tramite && p.abierto && p.buzon?.sin_leer_at && !p.buzon.ultimo_at) setTramite(false);
  return (
    <>
      <ModalConexion abierto={p.abierto && tramite} onCerrar={p.onCerrar} buzon={p.buzon} />
      {ultimo && !tramite && (
        <PanelConectado
          abierto={p.abierto}
          onCerrar={p.onCerrar}
          onCargar={p.onCargar}
          buzon={ultimo}
        />
      )}
    </>
  );
}

const ESCENA = [
  { label: "Santander", brand: "santander" },
  { label: "Tu email", icon: "letter" },
  { label: "Financitapp" },
] as const;

const COPIAR_EMAIL = "Copiar tu email de Financitapp";

/** Conectar un banco: un modal, porque es un trámite y no una carga. La escena muestra qué se conecta con qué; los pasos, qué hacer. */
function ModalConexion({ abierto, onCerrar, buzon }: Comun & { buzon: Buzon | null }) {
  const qc = useQueryClient();
  const { copied, copy } = useCopy();
  const [paso, setPaso] = useState<Paso>(() => pasoInicial(buzon, leerPaso(buzon)));
  const [mov, setMov] = useState<Movida | null>(null);
  const [primero, setPrimero] = useState<Fila<"movimientos"> | null>(null);
  const [creando, setCreando] = useState(false);
  const [fallo, setFallo] = useState(false);
  // el pedido de Gmail que ya se mostró: volver atrás no lo trae de nuevo
  const visto = useRef(buzon?.verificacion_at ?? null);
  const banco = SANTANDER;
  const clave = buzon?.clave;
  const mail = buzon && DOMINIO ? `${buzon.clave}@${DOMINIO}` : "";

  function irA(sigue: Paso) {
    setPaso(sigue);
    if (clave) guardarPaso(clave, sigue);
  }

  // lo que llegó: primero se ve moverse, después pasa al paso que sigue
  const llego = abierto && !mov ? loQueLlego(buzon, paso, visto.current) : null;
  const ultimoAt = buzon?.ultimo_at ?? null;
  useEffect(() => {
    if (llego === "pedido") {
      visto.current = buzon?.verificacion_at ?? null;
      setMov("pedido");
    }
    if (llego !== "aviso" || !ultimoAt) return;
    let vigente = true;
    void qc.invalidateQueries({ queryKey: claveDeTabla("movimientos") });
    qc.fetchQuery({ ...consultas.ultimosAutomaticos(), staleTime: 0 })
      .catch(() => [])
      .then((movs) => {
        if (!vigente) return;
        setPrimero(movimientoDelAviso(movs, ultimoAt));
        setPaso("aviso");
        setMov("aviso");
      });
    return () => {
      vigente = false;
    };
  }, [llego, ultimoAt, buzon?.verificacion_at, qc]);

  useEffect(() => {
    if (!mov) return;
    const reloj = window.setTimeout(
      () => {
        setMov(null);
        setPaso(DESPUES[mov]);
        if (clave) guardarPaso(clave, DESPUES[mov]);
      },
      quieto() ? 0 : DURA[mov],
    );
    return () => window.clearTimeout(reloj);
  }, [mov, clave]);

  async function crearDireccion() {
    if (buzon) return irA("conectar");
    setCreando(true);
    setFallo(false);
    const id = (await sesionActual())?.user.id;
    // la clave la pone la base; si ya había una (de otra pestaña), se usa esa
    const { error } = id
      ? await supabase.from("buzones").insert({ owner_id: id })
      : { error: { code: "sin_sesion" } };
    const ok = !error || error.code === "23505";
    if (ok) await qc.invalidateQueries({ queryKey: claveDeTabla("buzones") });
    setCreando(false);
    if (ok) setPaso("conectar");
    else setFallo(true);
  }
  async function pedirReenvio() {
    await copy(mail);
    abrirPestania(GMAIL_REENVIO);
    // si volviste atrás y el pedido ya había llegado, no hay otro que esperar
    irA(buzon?.verificacion_at ? "confirmar" : "pedido");
  }
  function confirmar() {
    abrirPestania(buzon?.verificacion_link ?? GMAIL_REENVIO);
    setMov("union");
  }
  async function armarFiltro() {
    await copy(banco.remitente);
    abrirPestania(GMAIL_FILTROS);
    irA("aviso");
  }

  const recien = paso === "recien";
  const atras = ANTERIOR[paso];
  const enlazado = NUMERO[paso] >= 3;
  const espera = !mov && (paso === "pedido" || paso === "aviso");
  const pago = primero && dinero(primero.monto, primero.moneda);
  const resta = pago && primero.tipo === "gasto" ? neg(pago) : pago;
  const moneda = primero?.moneda === "USD" ? "US$" : undefined;

  const boton: Record<Exclude<Paso, "recien">, { label: string; onClick: () => void }> = {
    banco: { label: "Continuar", onClick: () => void crearDireccion() },
    conectar: { label: "Copiar y abrir Gmail", onClick: () => void pedirReenvio() },
    pedido: { label: "Abrir Gmail de nuevo", onClick: () => void pedirReenvio() },
    confirmar: {
      label: buzon?.verificacion_link ? "Confirmar en Gmail" : "Abrir Gmail",
      onClick: confirmar,
    },
    filtro: { label: "Copiar y abrir filtros", onClick: () => void armarFiltro() },
    aviso: { label: "Abrir filtros de nuevo", onClick: () => void armarFiltro() },
  };

  const footer = (
    <div className="conexion-pie">
      {recien ? (
        <>
          <Button size="lg" onClick={onCerrar}>
            Cerrar
          </Button>
          <ButtonLink to="/confirmar" size="lg" variant="primary">
            Ver en A confirmar
          </ButtonLink>
        </>
      ) : (
        <>
          {atras && (
            <Button
              size="lg"
              icon="alt-arrow-left"
              onClick={() => {
                if (mov === "aviso") return;
                setMov(null);
                irA(atras);
              }}
            >
              Volver
            </Button>
          )}
          <Button
            size="lg"
            variant={paso === "pedido" || paso === "aviso" ? "secondary" : "primary"}
            disabled={!DOMINIO}
            // mientras algo avanza no hace nada, pero sigue prendido: apagado perdería el foco del teclado
            onClick={() => {
              if (!creando && !mov) boton[paso].onClick();
            }}
          >
            {boton[paso].label}
          </Button>
        </>
      )}
    </div>
  );

  return (
    <Modal
      open={abierto}
      onClose={onCerrar}
      title={
        recien
          ? `${banco.nombre} conectado`
          : paso === "banco"
            ? "Conectar tu banco"
            : `Conectar ${banco.nombre}`
      }
      description={
        recien ? "Lo que pagues llega solo a A confirmar." : "Se hace una sola vez, desde la compu."
      }
      footer={footer}
    >
      <div className="conexion">
        <Connection
          label={
            recien
              ? `${banco.nombre}, tu email y Financitapp están conectados`
              : enlazado
                ? `Tu email ya está conectado con Financitapp. Falta ${banco.nombre}`
                : `Falta conectar ${banco.nombre}, tu email y Financitapp`
          }
          nodes={ESCENA}
          cables={cablesDe(paso, mov)}
          travel={
            mov === "pedido"
              ? { path: "second", content: <Icon name="letter" size={16} /> }
              : mov === "aviso"
                ? {
                    path: "through",
                    content: resta ? (
                      <Amount money={resta} currency={moneda} decimals={0} size="sm" />
                    ) : (
                      <Icon name="letter" size={16} />
                    ),
                  }
                : null
          }
        />
        <Steps
          current={NUMERO[paso]}
          waiting={espera}
          items={[
            {
              id: "banco",
              title: "Elegí tu banco",
              doneTitle: banco.nombre,
              children: (
                <>
                  <div className="conexion-bancos" role="radiogroup" aria-label="Tu banco">
                    {BANCOS.map((b) => (
                      // biome-ignore lint/a11y/useSemanticElements: una opción con logo; el radio nativo no lleva
                      <button
                        key={b.id}
                        type="button"
                        role="radio"
                        aria-checked={b.id === banco.id}
                        disabled={!b.remitente}
                        className={cx("conexion-banco", b.id === banco.id && "is-elegido")}
                      >
                        <Brand id={b.id} size={24} decorative />
                        {b.nombre}
                      </button>
                    ))}
                  </div>
                  <p className="cfg-prosa">Por ahora leemos solo los avisos de Santander.</p>
                  {!DOMINIO && (
                    <Notice>Todavía no se puede conectar: faltan los emails de Financitapp.</Notice>
                  )}
                  {fallo && (
                    <Notice tone="error">No se pudo crear tu email. Probá de nuevo.</Notice>
                  )}
                </>
              ),
            },
            {
              id: "conectar",
              title: "Sumá tu email de Financitapp en Gmail",
              doneTitle: "Email sumado",
              children: (
                <>
                  <p className="cfg-prosa">
                    En Gmail, abrí Reenvío y correo POP/IMAP, tocá Agregar una dirección de reenvío
                    y pegá este email. Es solo tuyo.
                  </p>
                  <CopyField
                    label="Tu email de Financitapp"
                    value={mail}
                    copyLabel={COPIAR_EMAIL}
                    copied={copied === mail}
                    onCopy={() => void copy(mail)}
                  />
                  {paso === "pedido" && (
                    <p className="conexion-espera">
                      {mov
                        ? "Llegó el pedido de Gmail."
                        : "Esperando el pedido de Gmail. Suele tardar un minuto."}
                    </p>
                  )}
                </>
              ),
            },
            {
              id: "confirmar",
              title: "Confirmá el reenvío",
              doneTitle: "Reenvío confirmado",
              children: (
                <>
                  <Details
                    items={[
                      ...(buzon?.verificacion_de
                        ? [{ label: "Tu email", value: buzon.verificacion_de }]
                        : []),
                      ...(buzon?.verificacion_codigo
                        ? [{ label: "Código", value: buzon.verificacion_codigo }]
                        : []),
                    ]}
                  />
                  <p className="cfg-prosa">
                    {buzon?.verificacion_link
                      ? "Si ese email es el tuyo, confirmalo: se abre una página de Google y después volvés acá. El código va solo si Google te lo pide."
                      : "Si ese email es el tuyo, pegá el código en Reenvío y correo POP/IMAP, al lado de tu email de Financitapp."}
                  </p>
                </>
              ),
            },
            {
              id: "filtro",
              title: "Elegí qué mails llegan",
              doneTitle: `Llegan solo los de ${banco.nombre}`,
              children: (
                <>
                  <p className="cfg-prosa">
                    En Gmail, creá un filtro con este remitente. Después marcá Reenviar a y elegí tu
                    email de Financitapp.
                  </p>
                  <CopyField
                    label="De"
                    value={banco.remitente}
                    copyLabel="Copiar el remitente"
                    copied={copied === banco.remitente}
                    onCopy={() => void copy(banco.remitente)}
                  />
                  <CopyField
                    label="Reenviar a"
                    value={mail}
                    copyLabel={COPIAR_EMAIL}
                    copied={copied === mail}
                    onCopy={() => void copy(mail)}
                  />
                  {paso === "aviso" && (
                    <p className="conexion-espera">
                      {mov
                        ? "Llegó el primer aviso."
                        : "Esperando tu próximo pago. Mientras, podés cerrar."}
                    </p>
                  )}
                </>
              ),
            },
          ]}
        />
        {recien && primero && resta && (
          <div className="conexion-primero">
            <Section title="Primer aviso">
              <div className="conexion-fila">
                <Brand id={banco.id} size={18} decorative />
                <span className="conexion-fila__que">{primero.descripcion}</span>
                <span className="k">{cuandoLlego(primero.created_at)}</span>
                <Amount money={resta} currency={moneda} size="sm" tabular />
              </div>
            </Section>
          </div>
        )}
        {/* siempre montado: los lectores de pantalla leen lo que cambia adentro */}
        <span className="fa-sr" role="status">
          {mov === "pedido"
            ? "Llegó el pedido de Gmail."
            : mov === "aviso"
              ? "Llegó el primer aviso."
              : recien
                ? `${banco.nombre} conectado`
                : ""}
        </span>
      </div>
    </Modal>
  );
}

/** El banco ya conectado: qué entra, desde dónde y, si pasó, el aviso que no se entendió. */
function PanelConectado({
  abierto,
  onCerrar,
  onCargar,
  buzon,
}: Comun & { onCargar: () => void; buzon: Buzon }) {
  const guardar = useCambios();
  const { copied, copy } = useCopy();
  const sinLeer = estadoDe(buzon) === "sin_leer" ? buzon.sin_leer_at : null;
  const mail = DOMINIO ? `${buzon.clave}@${DOMINIO}` : null;

  // borra la dirección: no se deshace, para volver a conectar se arma con una nueva
  function desconectar() {
    guardar([borrar("buzones", buzon)], {
      aviso: `Desconectaste ${SANTANDER.nombre}. Ya podés borrar el filtro en Gmail`,
      deshacer: false,
    });
    onCerrar();
  }

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      title={SANTANDER.nombre}
      description="Mail de cada pago y transferencia"
      width={480}
      footer={
        sinLeer ? (
          <>
            <Button variant="ghost" onClick={onCerrar}>
              Cerrar
            </Button>
            <Button variant="primary" onClick={onCargar}>
              Cargar movimiento
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onCerrar}>
            Listo
          </Button>
        )
      }
      footerStart={
        <Button variant="ghost" destructive onClick={desconectar}>
          Desconectar
        </Button>
      }
    >
      <Connection
        label={`${SANTANDER.nombre}, tu email y Financitapp están conectados`}
        nodes={ESCENA}
        cables={cablesDe("recien", null)}
      />
      {sinLeer && (
        <Notice tone="error">
          El aviso {delAviso(sinLeer)} no se pudo leer. Cargalo a mano; los demás siguen entrando.
        </Notice>
      )}
      <Details
        items={[
          { label: "Llega a", value: "A confirmar" },
          ...(buzon.verificacion_de ? [{ label: "Desde", value: buzon.verificacion_de }] : []),
          {
            label: "Último aviso",
            value: buzon.ultimo_at ? cuandoLlego(buzon.ultimo_at) : "Todavía no",
          },
        ]}
      />
      <p className="cfg-prosa">
        Entran tus compras con tarjeta, los débitos automáticos y las transferencias, también lo que
        pagás con MODO o Apple Pay.
      </p>
      {mail && (
        <CopyField
          label="Tu email de Financitapp"
          value={mail}
          copyLabel={COPIAR_EMAIL}
          copied={copied === mail}
          onCopy={() => void copy(mail)}
        />
      )}
    </Sheet>
  );
}
