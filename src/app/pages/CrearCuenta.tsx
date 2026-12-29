import { useLocation, useNavigate, useParams } from "@tanstack/react-router";
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from "react";
import {
  abrirInvitacion,
  crear,
  crearCuenta,
  FallaDeInvitacion,
  type InvitacionAbierta,
  nuevaId,
  sesionActual,
  supabase,
} from "../../data";
import { quienTeInvito } from "../../data/supabase";
import { deApple, faltaInstalar } from "../avisos";
import {
  Brand,
  Button,
  CheckTile,
  Illustration,
  type IllustrationName,
  Loading,
  Logo,
  Modal,
  Notice,
  Select,
  Skeleton,
  TextField,
  ThemeToggle,
} from "../ds";
import { PRIVACIDAD_PUBLICA } from "../landing/publica";
import {
  A_LA_VISTA,
  BANCOS_Y_BILLETERAS,
  mediosNuevos,
  type Opcion,
  REDES,
  type TarjetaNueva,
  tarjetaNueva,
} from "../medios";
import { PasosDeInicio } from "../panel/PasosDeInicio";
import { useTheme } from "../theme";
import { useCambios } from "../useCambios";
import "./login.css";

// Crear la cuenta con una invitación (CrearCuenta.dc.html): la misma hoja del Login. El primer paso vive en el link de la invitación;
// los otros dos, ya con sesión, en /empezar: el link se gasta y no queda en la dirección ni en el historial.

const hayPasskey = typeof window !== "undefined" && "PublicKeyCredential" in window;

function Hoja(p: {
  dibujo: IllustrationName;
  dice: string;
  paso?: 1 | 2 | 3;
  children: ReactNode;
}) {
  const { theme, setPref } = useTheme();
  return (
    <div className="lg">
      <div className="lg__hoja">
        <section className="lg__form lg__form--pasos">
          <header className="lg__top">
            <Logo size={22} />
            <ThemeToggle theme={theme} onChange={(t, from) => setPref(t, from)} />
          </header>
          {p.children}
          <footer className="lg__pie">
            <span className="lg__k">{p.paso ? `Paso ${p.paso} de 3` : ""}</span>
            {PRIVACIDAD_PUBLICA && (
              <a className="lg__volver" href="/privacidad" target="_blank" rel="noopener">
                Qué pasa con tus datos
              </a>
            )}
          </footer>
        </section>
        <aside className="lg__panel">
          <Illustration name={p.dibujo} width={360} height={240} label={p.dice} />
        </aside>
      </div>
    </div>
  );
}

type Estado =
  | { que: "abriendo" }
  | { que: "vencida" }
  | { que: "sin_red" }
  | { que: "otra_cuenta" }
  | { que: "lista"; invitacion: InvitacionAbierta };

/** Paso 1, `/invitacion/<token>`: el nombre viene de la ficha de quien invita y se puede cambiar; el mail, no. */
export function CrearCuenta() {
  const { token } = useParams({ from: "/invitacion/$token" });
  const navigate = useNavigate();
  const [estado, setEstado] = useState<Estado>({ que: "abriendo" });
  const [nombre, setNombre] = useState("");
  const [intentado, setIntentado] = useState(false);
  const [enCurso, setEnCurso] = useState(false);
  const [fallo, setFallo] = useState(false);

  const abrir = useCallback(async () => {
    setEstado({ que: "abriendo" });
    // crear otra cuenta acá cerraría la que está abierta
    if (await sesionActual()) return setEstado({ que: "otra_cuenta" });
    try {
      const invitacion = await abrirInvitacion(token);
      setNombre(invitacion.nombre);
      setEstado({ que: "lista", invitacion });
    } catch (e) {
      const no = e instanceof FallaDeInvitacion && e.codigo === "no_sirve";
      setEstado({ que: no ? "vencida" : "sin_red" });
    }
  }, [token]);
  useEffect(() => void abrir(), [abrir]);

  async function crearla(e: FormEvent) {
    e.preventDefault();
    setIntentado(true);
    if (!nombre.trim() || enCurso) return;
    setEnCurso(true);
    setFallo(false);
    try {
      await crearCuenta(token, nombre.trim());
      navigate({ to: "/empezar", replace: true });
    } catch (error) {
      setEnCurso(false);
      const codigo = error instanceof FallaDeInvitacion ? error.codigo : "";
      if (["no_sirve", "ya_tiene_cuenta", "sin_sesion"].includes(codigo))
        setEstado({ que: "vencida" });
      else setFallo(true);
    }
  }

  if (estado.que === "abriendo")
    return (
      <Hoja dibujo="invitacion" dice="Alguien te invita y tu nombre aparece en la cuenta nueva">
        <Loading label="Abriendo la invitación" className="lg__cargando lg__cuerpo">
          <div className="lg__esqueleto">
            <Skeleton width="70%" height={32} />
            <Skeleton width="100%" height={18} />
            <Skeleton width="100%" height={48} />
          </div>
        </Loading>
      </Hoja>
    );
  if (estado.que === "sin_red")
    return (
      <Hoja dibujo="cortado" dice="Una invitación que no llega a la cuenta nueva">
        <div className="lg__cuerpo">
          <h1 className="lg__h1">No se pudo abrir la invitación</h1>
          <p className="lg__p">
            Fijate si tenés conexión y probá de nuevo. El link sigue sirviendo.
          </p>
          <div className="lg__campos">
            <Button variant="primary" size="lg" icon="refresh" onClick={abrir}>
              Probar de nuevo
            </Button>
          </div>
        </div>
      </Hoja>
    );
  if (estado.que === "otra_cuenta")
    return (
      <Hoja dibujo="invitacion" dice="Alguien te invita y tu nombre aparece en la cuenta nueva">
        <div className="lg__cuerpo">
          <h1 className="lg__h1">Acá ya hay una cuenta abierta</h1>
          <p className="lg__p">
            Para crear otra, abrí el link en otro teléfono o navegador, o cerrá sesión primero.
          </p>
          <div className="lg__campos">
            <Button variant="primary" size="lg" onClick={() => navigate({ to: "/" })}>
              Ir a Financitapp
            </Button>
          </div>
        </div>
      </Hoja>
    );
  if (estado.que === "vencida")
    return (
      <Hoja dibujo="cortado" dice="Una invitación que no llega a la cuenta nueva">
        <div className="lg__cuerpo">
          <h1 className="lg__h1">Esta invitación ya no sirve</h1>
          <p className="lg__p">
            Venció o ya la usaste. Si creaste tu cuenta, entrá con tu mail o tu passkey.
          </p>
          <div className="lg__campos">
            <Button variant="primary" size="lg" onClick={() => navigate({ to: "/login" })}>
              Entrar
            </Button>
            <p className="lg__k">
              Si todavía no tenés cuenta, pedile una invitación nueva a quien te la mandó.
            </p>
          </div>
        </div>
      </Hoja>
    );

  const { de, mail } = estado.invitacion;
  return (
    <Hoja
      dibujo="invitacion"
      dice="Alguien te invita y tu nombre aparece en la cuenta nueva"
      paso={1}
    >
      <form className="lg__cuerpo" onSubmit={crearla} noValidate>
        <h1 className="lg__h1">Creá tu cuenta</h1>
        <p className="lg__p">
          {de ? `${de} te invitó a Financitapp.` : "Te invitaron a Financitapp."} Tus gastos, tus
          cuentas y tus inversiones los ves solo vos.
        </p>
        <div className="lg__campos">
          <TextField
            label="Tu nombre"
            autoComplete="given-name"
            size="lg"
            maxLength={60}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            hint="Así te ven las personas con las que compartís gastos."
            error={intentado && !nombre.trim() ? "Poné tu nombre" : undefined}
          />
          <div className="lg__dato">
            <span className="fa-field__label">Tu mail</span>
            <span>{mail}</span>
          </div>
          {fallo && (
            <Notice tone="error">No se pudo crear la cuenta. Probá de nuevo en un rato.</Notice>
          )}
          <Button type="submit" variant="primary" size="lg" disabled={enCurso}>
            Crear mi cuenta
          </Button>
          <p className="lg__k">
            Sin contraseña. Si tu mail es otro, pedile a {de ?? "quien te invitó"} una invitación
            nueva.
          </p>
        </div>
      </form>
    </Hoja>
  );
}

/**
 * Pasos 2 y 3, `/empezar`: la passkey y con qué pagás. En una pestaña del iPhone sigue cómo poner la app en el inicio. A quien no creó
 * la passkey, ahí se le ofrece de nuevo (`#sin-passkey`): la app del inicio no comparte la sesión con Safari, y el link del mail no
 * sirve para entrar porque se abre en Safari.
 */
export function Empezar() {
  const { hash } = useLocation();
  const [conPasskey, setConPasskey] = useState(false);
  if (hash === "inicio" || hash === "sin-passkey")
    return <PasoInicio sinPasskey={hash === "sin-passkey"} />;
  if (hash === "medios" || !hayPasskey) return <PasoMedios conPasskey={conPasskey} />;
  return <PasoPasskey onCreada={() => setConPasskey(true)} />;
}

/** Crear la passkey desde un botón. `alCrear` corre si quedó lista. */
function useCrearPasskey(alCrear: () => void) {
  const [fallo, setFallo] = useState(false);
  const [enCurso, setEnCurso] = useState(false);
  async function crearla() {
    setEnCurso(true);
    setFallo(false);
    const lista = await supabase.auth.registerPasskey().then(
      (r) => !r.error,
      () => false,
    );
    setEnCurso(false);
    if (lista) alCrear();
    else setFallo(true);
  }
  return { fallo, enCurso, crearla };
}

/** Si la cuenta ya tiene una passkey. Si no se pudo saber, no. */
const tienePasskey = () =>
  supabase.auth.passkey.list().then(
    (r) => !!r.data?.length,
    () => false,
  );

/** El final en una pestaña del iPhone (canvas: AvisosCuentaCelu.dc.html). Sin passkey, primero el botón para crearla. */
function PasoInicio({ sinPasskey }: { sinPasskey: boolean }) {
  const navigate = useNavigate();
  const { fallo, enCurso, crearla } = useCrearPasskey(() =>
    navigate({ to: "/empezar", hash: "inicio", replace: true }),
  );
  const aparato = deApple(navigator) ?? "iPhone";
  // Chrome, Firefox y Edge también existen ahí
  const enSafari = !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);
  return (
    <Hoja dibujo="avisos" dice="Una notificación que llega a un teléfono">
      <div className="lg__cuerpo lg__cuerpo--ancho">
        <h1 className="lg__h1">Tu cuenta está lista. Poné Financitapp en tu inicio</h1>
        <p className="lg__p">
          Se abre como una app, a pantalla completa, y te puede avisar cuando{" "}
          {quienTeInvito() ?? "alguien"} cargue un gasto.
        </p>
        <div className="lg__campos">
          {sinPasskey && (
            <>
              <p className="lg__k">
                Primero creá tu passkey: es como vas a entrar desde el ícono. El link del mail se
                abre en el navegador, no en la app.
              </p>
              {fallo && <Notice tone="error">No se completó la passkey. Probá de nuevo.</Notice>}
              <Button
                variant="primary"
                size="lg"
                icon="passkey"
                className="lg__passkey"
                disabled={enCurso}
                onClick={crearla}
              >
                Crear passkey
              </Button>
            </>
          )}
          <PasosDeInicio>
            Abrí Financitapp desde el ícono nuevo y entrá con{" "}
            {aparato === "iPhone" ? "Face ID" : "tu passkey"}.
          </PasosDeInicio>
          <Button
            variant="secondary"
            size="lg"
            className="lg__final"
            onClick={() => navigate({ to: "/", replace: true })}
          >
            {enSafari ? "Seguir en Safari" : "Seguir acá"}
          </Button>
        </div>
      </div>
    </Hoja>
  );
}

function PasoPasskey({ onCreada }: { onCreada: () => void }) {
  const navigate = useNavigate();
  const seguir = () => navigate({ to: "/empezar", hash: "medios" });
  const { fallo, enCurso, crearla } = useCrearPasskey(() => {
    onCreada();
    seguir();
  });
  return (
    <Hoja
      dibujo="passkey"
      dice="Una llave dentro del marco de Face ID y un link que llega a la app"
      paso={2}
    >
      <div className="lg__cuerpo">
        <h1 className="lg__h1">Entrá sin esperar el mail</h1>
        <p className="lg__p">Creá una passkey y la próxima vez entrás con Face ID o la huella.</p>
        <div className="lg__campos">
          {fallo && (
            <Notice tone="error">
              No se completó la passkey. Probá de nuevo o dejala para después.
            </Notice>
          )}
          <Button variant="primary" size="lg" icon="passkey" disabled={enCurso} onClick={crearla}>
            Crear passkey
          </Button>
          <Button variant="ghost" size="md" onClick={seguir}>
            Ahora no
          </Button>
          <p className="lg__k">
            Sin passkey entrás con un link que te mandamos por mail. La podés crear después en
            Configuración.
          </p>
        </div>
      </div>
    </Hoja>
  );
}

const DIAS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: `Día ${i + 1}`,
}));
const opcionDe = (b: { id: string; nombre: string }) => ({
  value: b.id,
  label: b.nombre,
  brand: b.id,
});
// en una tarjeta, primero los bancos
const EMISORES = [...BANCOS_Y_BILLETERAS]
  .sort((a, b) => Number(a.tipo === "saldo") - Number(b.tipo === "saldo"))
  .map(opcionDe);

/** `conPasskey`: la creó recién, en el paso 2. */
function PasoMedios({ conPasskey }: { conPasskey: boolean }) {
  const navigate = useNavigate();
  const guardar = useCambios();
  const [sumados, setSumados] = useState<Opcion[]>([]);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [tarjetas, setTarjetas] = useState<TarjetaNueva[]>([]);
  const [nueva, setNueva] = useState(false);
  const [enCurso, setEnCurso] = useState(false);
  const vista = [...A_LA_VISTA, ...sumados];
  const otros = BANCOS_Y_BILLETERAS.filter((b) => !vista.some((v) => v.id === b.id));

  async function entrar() {
    const filas = mediosNuevos(
      vista.filter((o) => marcados.includes(o.id)),
      tarjetas,
      nuevaId,
    );
    setEnCurso(true);
    const ok = !filas.length || (await guardar(filas.map((f) => crear("medios_de_pago", f))));
    if (!ok) setEnCurso(false);
    else if (hayPasskey && faltaInstalar()) {
      const hash = conPasskey || (await tienePasskey()) ? "inicio" : "sin-passkey";
      navigate({ to: "/empezar", hash, replace: true });
    } else navigate({ to: "/", replace: true });
  }

  return (
    <Hoja dibujo="medios" dice="Tus medios de pago, que se marcan de a uno" paso={3}>
      <div className="lg__cuerpo lg__cuerpo--ancho">
        <h1 className="lg__h1">¿Con qué pagás?</h1>
        <p className="lg__p">Marcá lo que usás. Después lo cambiás en Configuración.</p>
        <div className="lg__campos">
          <section className="lg__grupo" aria-label="Efectivo, bancos y billeteras">
            <h2>Efectivo, bancos y billeteras</h2>
            <div className="lg__dos">
              {vista.map((o) => (
                <CheckTile
                  key={o.id}
                  label={o.nombre}
                  brand={o.tipo === "efectivo" ? undefined : o.id}
                  icon={o.tipo === "efectivo" ? "hand-money" : undefined}
                  checked={marcados.includes(o.id)}
                  onChange={(on) =>
                    setMarcados((m) => (on ? [...m, o.id] : m.filter((x) => x !== o.id)))
                  }
                />
              ))}
            </div>
            <Select
              options={otros.map(opcionDe)}
              value=""
              placeholder="Otro banco o billetera"
              search="Buscar"
              onChange={(id) => {
                setSumados((s) => [...s, ...otros.filter((b) => b.id === id)]);
                setMarcados((m) => [...m, id]);
              }}
            />
          </section>
          <section className="lg__grupo" aria-label="Tarjetas de crédito">
            <h2>Tarjetas de crédito</h2>
            {tarjetas.map((t) => (
              <div key={t.id} className="lg__tarjeta">
                <Brand id={t.red} size={18} decorative />
                <span className="lg__tarjeta-nombre">{t.nombre}</span>
                <span className="lg__k">
                  Cierra el {t.cierre}, vence el {t.vence}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  icon="close"
                  aria-label={`Quitar ${t.nombre}`}
                  onClick={() => setTarjetas((ts) => ts.filter((x) => x.id !== t.id))}
                />
              </div>
            ))}
            <Button
              variant="secondary"
              size="sm"
              icon="add-circle"
              className="lg__chico"
              onClick={() => setNueva(true)}
            >
              Agregar tarjeta
            </Button>
          </section>
          <Button
            variant="primary"
            size="lg"
            className="lg__final"
            disabled={enCurso}
            onClick={entrar}
          >
            Entrar a Financitapp
          </Button>
        </div>
      </div>
      <NuevaTarjeta
        abierta={nueva}
        onCerrar={() => setNueva(false)}
        onAgregar={(t) => setTarjetas((ts) => [...ts, t])}
      />
    </Hoja>
  );
}

function NuevaTarjeta(p: {
  abierta: boolean;
  onCerrar: () => void;
  onAgregar: (t: TarjetaNueva) => void;
}) {
  const [red, setRed] = useState("visa");
  const [banco, setBanco] = useState("");
  const [cierre, setCierre] = useState("24");
  const [vence, setVence] = useState("5");
  const [intentado, setIntentado] = useState(false);
  function cerrar() {
    setBanco("");
    setIntentado(false);
    p.onCerrar();
  }
  function agregar() {
    const t = tarjetaNueva({
      id: nuevaId(),
      red,
      banco,
      cierre: Number(cierre),
      vence: Number(vence),
    });
    if (!t) {
      setIntentado(true);
      return;
    }
    p.onAgregar(t);
    cerrar();
  }
  return (
    <Modal
      open={p.abierta}
      onClose={cerrar}
      size="sm"
      title="Nueva tarjeta"
      footer={
        <>
          <Button variant="ghost" onClick={cerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={agregar}>
            Agregar
          </Button>
        </>
      }
    >
      <div className="panel-form">
        <div className="panel-f2">
          <Select
            label="Tarjeta"
            options={REDES.map((r) => opcionDe({ id: r.id, nombre: r.name }))}
            value={red}
            onChange={setRed}
          />
          <Select
            label="Banco"
            options={EMISORES}
            value={banco}
            onChange={setBanco}
            placeholder="Elegí uno"
            search="Buscar"
            error={intentado && !banco ? "Elegí el banco" : undefined}
          />
        </div>
        <div className="panel-f2">
          <Select label="Día de cierre" options={DIAS} value={cierre} onChange={setCierre} />
          <Select label="Día de vencimiento" options={DIAS} value={vence} onChange={setVence} />
        </div>
        <p className="lg__k">
          Están en tu último resumen. Con esas fechas, cada compra suma en el mes en que la pagás.
        </p>
      </div>
    </Modal>
  );
}
