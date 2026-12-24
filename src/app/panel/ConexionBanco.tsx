import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { borrar, claveDeTabla, consultas, dinero, sesionActual, supabase } from "../../data";
import { neg } from "../../domain";
import {
  ANTERIOR,
  type Aviso,
  BANCOS,
  type Buzon,
  cablesDe,
  conPago,
  DESPUES,
  delAviso,
  estadoDe,
  etiquetaDe,
  loQueLlego,
  type Movida,
  NUMERO,
  type Paso,
  pasoInicial,
  quePaso,
  recordado,
  recordar,
  SANTANDER,
  type Visto,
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
import { cuandoLlego, fechaCorta, hoy } from "../formato";
import { useCambios } from "../useCambios";
import "./conexion.css";

/** El dominio de los emails de la app: su Email Routing manda todo al Worker (`worker/mails/recibir.ts`). */
const DOMINIO = "financitapp.com";

// a la bandeja, no derecho a «Reenvío»: con ese link Gmail no muestra «Agregar una dirección de reenvío»
const GMAIL = "https://mail.google.com/mail/";
/** Gmail con los mails del banco ya buscados: al crear el filtro, «De» viene completo. */
const gmailBuscando = (remitente: string) =>
  `${GMAIL}#search/${encodeURIComponent(`from:${remitente}`)}`;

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
  const qc = useQueryClient();
  // se mira seguido, y siempre al volver de la pestaña de Gmail
  const seguido = {
    refetchOnWindowFocus: "always",
    refetchInterval: p.abierto ? 4000 : false,
  } as const;
  const q = useQuery({ ...consultas.buzon(), ...seguido });
  const avisos = useQuery({ ...consultas.avisosDelBanco(), ...seguido });
  // cada aviso nuevo puede haber dejado un movimiento
  const ultimo = avisos.data?.[0]?.id;
  useEffect(() => {
    if (ultimo) void qc.invalidateQueries({ queryKey: claveDeTabla("movimientos") });
  }, [ultimo, qc]);
  if (!q.data || !avisos.data)
    return (
      <Modal open={p.abierto} onClose={p.onCerrar} title="Conectar tu banco">
        {q.isError || avisos.isError ? (
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudo ver tu conexión"
            actions={[
              {
                label: "Probar de nuevo",
                icon: "refresh",
                onClick: () => void Promise.all([q.refetch(), avisos.refetch()]),
              },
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
  return <Conexion {...p} buzon={q.data[0] ?? null} avisos={avisos.data} />;
}

interface Llegado {
  buzon: Buzon | null;
  /** Del más nuevo al más viejo. */
  avisos: readonly Aviso[];
}

function Conexion(p: Comun & Llegado & { onCargar: () => void }) {
  // al desconectar, el panel sigue mostrando lo que había mientras se cierra
  const [ultimo, setUltimo] = useState(p.buzon);
  if (p.buzon && p.buzon !== ultimo) setUltimo(p.buzon);
  const [tramite, setTramite] = useState(() => estadoDe(p.buzon) === "sin");
  // el primer aviso llegó pero no se entendió: está conectado, y el panel dice qué pasó
  if (tramite && p.abierto && p.buzon?.sin_leer_at && !p.buzon.ultimo_at) setTramite(false);
  return (
    <>
      <ModalConexion
        abierto={p.abierto && tramite}
        onCerrar={p.onCerrar}
        buzon={p.buzon}
        avisos={p.avisos}
      />
      {ultimo && !tramite && (
        <PanelConectado
          abierto={p.abierto}
          onCerrar={p.onCerrar}
          onCargar={p.onCargar}
          buzon={ultimo}
          avisos={p.avisos}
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
function ModalConexion({ abierto, onCerrar, buzon, avisos }: Comun & Llegado) {
  const qc = useQueryClient();
  const { copied, copy } = useCopy();
  const [paso, setPaso] = useState<Paso>(() => pasoInicial(buzon, leerPaso(buzon)));
  const [mov, setMov] = useState<Movida | null>(null);
  const [creando, setCreando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const visto = useRef<Visto>({
    pedido: buzon?.verificacion_at ?? null,
    // si cerraste esperando tu mail, el que llegó mientras tanto todavía no se vio
    aviso: paso === "probando" ? null : (avisos[0]?.id ?? null),
  });
  const banco = SANTANDER;
  const clave = buzon?.clave;
  const mail = buzon ? `${buzon.clave}@${DOMINIO}` : "";

  function irA(sigue: Paso) {
    setPaso(sigue);
    if (clave) guardarPaso(clave, sigue);
  }

  // lo que llegó: primero se ve moverse, después pasa al paso que sigue
  const llego = abierto && !mov ? loQueLlego(buzon, avisos, paso, visto.current) : null;
  const ultimoAviso = avisos[0]?.id ?? null;
  useEffect(() => {
    if (llego === "pedido") {
      visto.current = { ...visto.current, pedido: buzon?.verificacion_at ?? null };
      setMov("pedido");
    } else if (llego === "noes") {
      visto.current = { ...visto.current, aviso: ultimoAviso };
      setPaso("noes");
      if (clave) guardarPaso(clave, "noes");
    } else if (llego === "aviso") {
      // lo que se leyó se escribe antes que la hora del último: se piden de nuevo para tenerlo seguro
      let vigente = true;
      void qc.refetchQueries({ queryKey: claveDeTabla("avisos_del_banco") }).then(() => {
        if (!vigente) return;
        setPaso("probando");
        setMov("aviso");
      });
      return () => {
        vigente = false;
      };
    }
  }, [llego, ultimoAviso, buzon?.verificacion_at, clave, qc]);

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
    abrirPestania(GMAIL);
    // si volviste atrás y el pedido ya había llegado, no hay otro que esperar
    irA(buzon?.verificacion_at ? "confirmar" : "pedido");
  }
  function confirmar() {
    abrirPestania(buzon?.verificacion_link ?? GMAIL);
    setMov("union");
  }
  function armarFiltro() {
    abrirPestania(gmailBuscando(banco.remitente));
    irA("filtrado");
  }
  async function probar() {
    visto.current = { ...visto.current, aviso: ultimoAviso };
    await copy(mail);
    abrirPestania(gmailBuscando(banco.remitente));
    irA("probando");
  }

  const recien = paso === "recien";
  const atras = ANTERIOR[paso];
  const enlazado = NUMERO[paso] >= 1;
  const espera = !mov && (paso === "pedido" || paso === "probando");
  const pagos = conPago(avisos);
  const [primero] = pagos;
  const sumoAlgo = pagos.some((a) => a.resultado === "a_confirmar");

  const boton: Record<Exclude<Paso, "recien">, { label: string; onClick: () => void }> = {
    banco: { label: "Continuar", onClick: () => void crearDireccion() },
    conectar: { label: "Copiar y abrir Gmail", onClick: () => void pedirReenvio() },
    pedido: { label: "Abrir Gmail de nuevo", onClick: () => void pedirReenvio() },
    confirmar: {
      label: buzon?.verificacion_link ? "Confirmar en Gmail" : "Abrir Gmail",
      onClick: confirmar,
    },
    filtro: { label: "Abrir Gmail", onClick: armarFiltro },
    filtrado: { label: "Ya lo creé", onClick: () => irA("probar") },
    probar: { label: "Copiar y abrir Gmail", onClick: () => void probar() },
    noes: { label: "Copiar y abrir Gmail", onClick: () => void probar() },
    probando: { label: "Abrir Gmail de nuevo", onClick: () => void probar() },
  };

  const campoEmail = (
    <CopyField
      label="Tu email de Financitapp"
      value={mail}
      copyLabel={COPIAR_EMAIL}
      copied={copied === mail}
      onCopy={() => void copy(mail)}
    />
  );

  const footer = (
    <div className="conexion-pie">
      {recien && !sumoAlgo ? (
        <Button size="lg" variant="primary" onClick={onCerrar}>
          Listo
        </Button>
      ) : recien ? (
        <>
          <Button size="lg" onClick={onCerrar}>
            Cerrar
          </Button>
          <ButtonLink to="/confirmaciones" size="lg" variant="primary">
            Ver en Confirmaciones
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
            variant={paso === "pedido" || paso === "probando" ? "secondary" : "primary"}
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
        recien
          ? "Lo que pagues llega solo a Confirmaciones."
          : paso === "banco"
            ? "Son tres pasos en Gmail, desde la compu. Se hace una sola vez."
            : "Se hace una sola vez, desde la compu."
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
                    content: primero ? (
                      <MontoDe aviso={primero} decimals={0} />
                    ) : (
                      <Icon name="letter" size={16} />
                    ),
                  }
                : null
          }
        />
        {paso === "banco" ? (
          <div className="conexion-elegir">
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
            {fallo && <Notice tone="error">No se pudo crear tu email. Probá de nuevo.</Notice>}
          </div>
        ) : (
          <Steps
            current={NUMERO[paso]}
            waiting={espera}
            items={[
              {
                id: "conectar",
                title: paso === "confirmar" ? "Confirmá que es tu Gmail" : "Conectá tu Gmail",
                doneTitle: "Gmail conectado",
                children:
                  paso === "confirmar" ? (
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
                          ? "¿Es el tuyo? Confirmalo en la página de Google y volvé acá."
                          : "¿Es el tuyo? Pegá el código en Reenvío y correo POP/IMAP, al lado de tu email de Financitapp."}
                      </p>
                      {buzon?.verificacion_link && buzon.verificacion_codigo && (
                        <p className="conexion-nota">El código va solo si Google te lo pide.</p>
                      )}
                    </>
                  ) : (
                    <>
                      <ol className="conexion-clics">
                        <li>
                          Tocá{" "}
                          <span className="conexion-ico" role="img" aria-label="la rueda">
                            <Icon name="settings" size={16} />
                          </span>{" "}
                          arriba a la derecha y <b>Ver toda la configuración</b>.
                        </li>
                        <li>
                          Entrá en <b>Reenvío y correo POP/IMAP</b>.
                        </li>
                        <li>
                          Tocá <b>Agregar una dirección de reenvío</b> y pegá este email.
                        </li>
                      </ol>
                      {campoEmail}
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
                id: "filtro",
                title: "Elegí qué mails llegan",
                doneTitle: `Llegan solo los de ${banco.nombre}`,
                children: (
                  <>
                    <p className="cfg-prosa">
                      Gmail se abre con los mails de {banco.nombre} ya buscados.
                    </p>
                    <ol className="conexion-clics">
                      <li>
                        En el buscador, tocá{" "}
                        <span className="conexion-ico" role="img" aria-label="el ícono de opciones">
                          <OpcionesDeGmail />
                        </span>{" "}
                        y después <b>Crear filtro</b>.
                      </li>
                      <li>
                        Marcá <b>Reenviarlo a</b> y elegí tu email de <b>@{DOMINIO}</b>.
                      </li>
                      <li>
                        Tocá <b>Crear filtro</b> y verificá que sos vos.
                      </li>
                    </ol>
                    {paso === "filtrado" && (
                      <button type="button" className="lnk conexion-lnk" onClick={armarFiltro}>
                        Abrir Gmail de nuevo
                      </button>
                    )}
                  </>
                ),
              },
              {
                id: "probar",
                title: "Probalo con un pago que ya hiciste",
                doneTitle: "Financitapp lee tus avisos",
                children: (
                  <>
                    {paso === "noes" && (
                      <Notice tone="error">
                        Llegó tu mail, pero no es un aviso de pago. Probá con uno que diga
                        «Pagaste».
                      </Notice>
                    )}
                    <ol className="conexion-clics">
                      <li>
                        Abrí un mail de {banco.nombre} que diga <b>Pagaste</b>.
                      </li>
                      <li>
                        Tocá <b>Reenviar</b>, pegá este email y envialo.
                      </li>
                    </ol>
                    {campoEmail}
                    {paso === "probando" ? (
                      <p className="conexion-espera">
                        {mov ? "Llegó tu mail." : "Esperando tu mail. Suele tardar un minuto."}
                      </p>
                    ) : (
                      <p className="conexion-nota">
                        ¿Ahora no? Podés cerrar: se conecta solo con tu próximo pago.
                      </p>
                    )}
                  </>
                ),
              },
            ]}
          />
        )}
        {recien && pagos.length > 0 && (
          <div className="conexion-primero">
            <Section
              title={pagos.length > 1 ? "Lo que leyó de tus mails" : "Lo que leyó de tu mail"}
            >
              <ListaDeAvisos avisos={pagos} />
            </Section>
            <p className="conexion-nota">
              {[
                quePaso(pagos),
                "Si reenviás más, aparecen acá.",
                // el que llegó por el filtro ya probó que anda
                pagos.every((a) => a.a_mano) &&
                  "Tu próximo pago tiene que aparecer solo; si no aparece, revisá el filtro en Gmail.",
              ]
                .filter(Boolean)
                .join(" ")}
            </p>
          </div>
        )}
        {/* siempre montado: los lectores de pantalla leen lo que cambia adentro */}
        <span className="fa-sr" role="status">
          {mov === "pedido"
            ? "Llegó el pedido de Gmail."
            : mov === "aviso"
              ? "Llegó tu mail."
              : paso === "noes"
                ? "Llegó tu mail, pero no es un aviso de pago."
                : recien
                  ? `${banco.nombre} conectado`
                  : ""}
        </span>
      </div>
    </Modal>
  );
}

/** El ícono «Mostrar opciones de búsqueda» del buscador de Gmail, como se ve ahí. */
function OpcionesDeGmail() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3 6h10M17 6h4M3 12h4M11 12h10M3 18h8M15 18h6M17 3.5v5M7 9.5v5M15 15.5v5" />
    </svg>
  );
}

function MontoDe({ aviso, decimals }: { aviso: Aviso; decimals?: 0 }) {
  if (!aviso.monto || !aviso.moneda) return null;
  return (
    <Amount
      money={neg(dinero(aviso.monto, aviso.moneda))}
      currency={aviso.moneda === "USD" ? "US$" : undefined}
      decimals={decimals}
      size="sm"
      tabular={decimals === undefined}
    />
  );
}

/** Lo que se leyó de cada mail. Lo que no fue a Confirmaciones lleva una etiqueta que dice por qué. */
function ListaDeAvisos({ avisos }: { avisos: readonly Aviso[] }) {
  return (
    <ul className="conexion-lista">
      {avisos.map((a) => {
        const etiqueta = etiquetaDe(a);
        return (
          <li key={a.id} className="conexion-fila">
            <Brand id={SANTANDER.id} size={18} decorative />
            <span className="conexion-fila__que">
              {a.nombre ?? (a.a_mano ? "Un mail que reenviaste" : `Aviso de ${SANTANDER.nombre}`)}
            </span>
            {etiqueta && <span className="fa-tag">{etiqueta}</span>}
            <span className="k">{fechaCorta(a.fecha ?? hoy(new Date(a.llego_at)))}</span>
            <MontoDe aviso={a} />
          </li>
        );
      })}
    </ul>
  );
}

/** El banco ya conectado: qué entra, desde dónde y, si pasó, el aviso que no se entendió. */
function PanelConectado({
  abierto,
  onCerrar,
  onCargar,
  buzon,
  avisos,
}: Comun & { onCargar: () => void; buzon: Buzon; avisos: readonly Aviso[] }) {
  const guardar = useCambios();
  const { copied, copy } = useCopy();
  const sinLeer = estadoDe(buzon) === "sin_leer" ? buzon.sin_leer_at : null;
  const mail = `${buzon.clave}@${DOMINIO}`;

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
          { label: "Llega a", value: "Confirmaciones" },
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
      <CopyField
        label="Tu email de Financitapp"
        value={mail}
        copyLabel={COPIAR_EMAIL}
        copied={copied === mail}
        onCopy={() => void copy(mail)}
      />
      <p className="conexion-nota">
        ¿Te falta uno de antes? Reenviá su mail a este email. Para mandar varios juntos, marcalos en
        Gmail y elegí «Reenviar como archivo adjunto».
      </p>
      {avisos.length > 0 && (
        <Section title="Últimos avisos">
          <ListaDeAvisos avisos={avisos} />
        </Section>
      )}
    </Sheet>
  );
}
