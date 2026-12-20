import { Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { pidioLinkAca, sesionActual, supabase } from "../../data/supabase";
import {
  Button,
  Icon,
  Illustration,
  Loading,
  Logo,
  Mark,
  Notice,
  TextField,
  ThemeToggle,
  useToast,
} from "../ds";
import { useTheme } from "../theme";
import "./login.css";

// Login validado en el canvas (Login.dc.html y sus láminas de estado): link mágico por mail o passkey.
type Paso = "inicio" | "enviado" | "entrando" | "pasar";
type Falla = "vencido" | "sinAcceso" | "muchos" | "otra" | "passkey";

const SIN_ACCESO = new Set(["otp_disabled", "signup_disabled", "user_not_found"]);
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Sin WebAuthn (navegadores viejos, algunos in-app) no se ofrece la passkey.
const hayPasskey = typeof window !== "undefined" && "PublicKeyCredential" in window;

/** ¿Volvemos de un link? Con PKCE trae `code`; si falló, `error_code` en la query o en el hash. */
function leerVuelta() {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return {
    code: q.get("code"),
    // Token de un solo uso sin PKCE: lo genera `scripts/sesion-dev.mjs` para entrar en desarrollo sin mail.
    tokenHash: q.get("token_hash"),
    error: q.get("error_code") || h.get("error_code") || q.get("error") || h.get("error"),
  };
}

// El token se gasta al verificarlo: una sola verificación por token aunque el efecto corra dos veces (StrictMode).
const verificaciones = new Map<string, ReturnType<typeof sesionActual>>();
function verificar(tokenHash: string) {
  let p = verificaciones.get(tokenHash);
  if (!p) {
    p = supabase.auth
      .verifyOtp({ token_hash: tokenHash, type: "email" })
      .then(({ data }) => data.session);
    verificaciones.set(tokenHash, p);
  }
  return p;
}

export function Login() {
  const navigate = useNavigate();
  const toast = useToast();
  const { theme, setPref } = useTheme();
  const [vuelta] = useState(leerVuelta);
  // Un link abierto en otro dispositivo (el celu) no se canjea acá: con PKCE el `code` solo sirve en el navegador
  // que lo pidió. Esta pantalla lo pasa a la compu; mandarlo por WhatsApp es seguro porque solo no sirve.
  const ajeno = !!vuelta.code && !pidioLinkAca;
  const [paso, setPaso] = useState<Paso>(
    ajeno ? "pasar" : vuelta.code || vuelta.tokenHash ? "entrando" : "inicio",
  );
  const [falla, setFalla] = useState<Falla | null>(vuelta.error ? "vencido" : null);
  const [espera, setEspera] = useState<number | null>(null);
  const linkParaPasar = vuelta.code
    ? `${window.location.origin}/login?code=${encodeURIComponent(vuelta.code)}`
    : "";
  const [mail, setMail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mailInvalido, setMailInvalido] = useState(false);
  const [passkeyEnCurso, setPasskeyEnCurso] = useState(false);

  // Con sesión (o al canjear el link) va directo al dashboard; si el link no se pudo canjear, venció o se usó.
  useEffect(() => {
    let vivo = true;
    const listo = vuelta.tokenHash ? verificar(vuelta.tokenHash) : sesionActual();
    listo.then((s) => {
      if (!vivo) return;
      if (s) navigate({ to: "/", replace: true });
      else if ((vuelta.code && pidioLinkAca) || vuelta.tokenHash) {
        setPaso("inicio");
        setFalla("vencido");
      }
    });
    if (vuelta.code || vuelta.tokenHash || vuelta.error)
      window.history.replaceState(null, "", "/login");
    return () => {
      vivo = false;
    };
  }, [navigate, vuelta]);

  async function mandar(reenvio = false) {
    setEnviando(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: mail.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/login` },
    });
    setEnviando(false);
    if (!error) {
      setFalla(null);
      setPaso("enviado");
      if (reenvio) toast.show({ message: "Te mandamos otro link", icon: "letter" });
      return;
    }
    const code = "code" in error ? String(error.code) : "";
    // El freno por usuario dice cuántos segundos faltan; el tope por hora del mail gratis, no.
    const seg = /after (\d+) seconds?/.exec(error.message)?.[1];
    setEspera(seg ? Number(seg) : null);
    setPaso("inicio");
    setFalla(
      SIN_ACCESO.has(code)
        ? "sinAcceso"
        : code === "over_email_send_rate_limit" || error.status === 429
          ? "muchos"
          : "otra",
    );
  }

  // La passkey se pide al navegador y se valida en Supabase en un solo paso. Si se cancela o no hay una
  // registrada para este sitio, el mismo aviso: probá de nuevo o entrá con el link.
  async function entrarConPasskey() {
    setPasskeyEnCurso(true);
    const { data, error } = await supabase.auth.signInWithPasskey();
    setPasskeyEnCurso(false);
    if (!error && data.session) {
      navigate({ to: "/", replace: true });
      return;
    }
    setFalla("passkey");
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = MAIL.test(mail.trim());
    setMailInvalido(!ok);
    if (ok) mandar();
  }

  const errorMail =
    falla === "sinAcceso"
      ? "Ese mail no tiene acceso. Por ahora la app es solo para Facu."
      : mailInvalido
        ? "Escribí un mail completo, como tu@mail.com."
        : undefined;

  return (
    <div className="lg">
      <div className="lg__hoja">
        <section className="lg__form">
          <header className="lg__top">
            <Logo size={22} animate />
            <ThemeToggle theme={theme} onChange={(t, from) => setPref(t, from)} />
          </header>

          <div className="lg__cuerpo">
            {paso === "inicio" && (
              <form onSubmit={onSubmit} noValidate>
                <h1 className="lg__h1">Entrá a Financitapp</h1>
                <p className="lg__p">Te mandamos un link a tu mail. Sin contraseña.</p>
                <div className="lg__campos">
                  <TextField
                    id="mail"
                    label="Mail"
                    type="email"
                    autoComplete="email"
                    placeholder="tu@mail.com"
                    icon="letter"
                    size="lg"
                    value={mail}
                    onChange={(e) => {
                      setMail(e.target.value);
                      setMailInvalido(false);
                      if (falla === "sinAcceso") setFalla(null);
                    }}
                    error={errorMail}
                  />
                  {falla === "vencido" && (
                    <Notice tone="error">El link venció o ya lo usaste. Pedí uno nuevo.</Notice>
                  )}
                  {falla === "muchos" && (
                    <Notice tone="error">
                      {espera
                        ? `Esperá ${espera} segundos y pedilo de nuevo.`
                        : "Ya pediste 2 links en la última hora, el máximo del mail gratis. Usá el último que te llegó o probá en un rato."}
                    </Notice>
                  )}
                  {falla === "passkey" && (
                    <Notice tone="error">
                      No se completó la passkey. Probá de nuevo o entrá con el link.
                    </Notice>
                  )}
                  {falla === "otra" && (
                    <Notice tone="error">No pudimos mandar el link. Probá de nuevo.</Notice>
                  )}
                  <Button type="submit" variant="primary" size="lg" disabled={enviando}>
                    Mandarme el link
                  </Button>
                  {hayPasskey && (
                    <>
                      <div className="lg__o">o</div>
                      <Button
                        variant="secondary"
                        size="lg"
                        icon="lock-keyhole-minimalistic"
                        disabled={passkeyEnCurso}
                        onClick={entrarConPasskey}
                      >
                        Entrar con passkey
                      </Button>
                    </>
                  )}
                </div>
              </form>
            )}

            {paso === "enviado" && (
              <>
                <h1 className="lg__h1">Revisá tu mail</h1>
                <p className="lg__p">
                  Te mandamos un link a {mail.trim()}. Sirve una sola vez y vence a los 15 minutos.
                </p>
                <div className="lg__campos">
                  <Button
                    variant="secondary"
                    size="lg"
                    icon="refresh"
                    disabled={enviando}
                    onClick={() => mandar(true)}
                  >
                    Reenviar el link
                  </Button>
                  <Button variant="ghost" size="md" icon="pen" onClick={() => setPaso("inicio")}>
                    Cambiar mail
                  </Button>
                  <p className="lg__k">Si no llega, revisá spam o reenviá el link.</p>
                </div>
              </>
            )}

            {paso === "pasar" && (
              <>
                <h1 className="lg__h1">Seguí en la compu</h1>
                <p className="lg__p">
                  Abriste el link en otro dispositivo. Mandá este a la compu donde lo pediste y
                  abrilo en el mismo navegador. Hacelo enseguida: vence en unos minutos.
                </p>
                <div className="lg__campos">
                  {typeof navigator.share === "function" && (
                    <Button
                      variant="primary"
                      size="lg"
                      icon="share"
                      onClick={() =>
                        navigator.share({ url: linkParaPasar }).catch(() => {
                          /* cancelado */
                        })
                      }
                    >
                      Compartir link
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="lg"
                    icon="copy"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(linkParaPasar)
                        .then(() => toast.show({ message: "Link copiado", icon: "copy" }))
                        .catch(() => {
                          /* sin permiso para el portapapeles */
                        })
                    }
                  >
                    Copiar link
                  </Button>
                  <p className="lg__k">
                    Solo funciona en el navegador donde lo pediste, así que mandarlo por WhatsApp es
                    seguro.
                  </p>
                </div>
              </>
            )}

            {paso === "entrando" && (
              <Loading label="Entrando a Financitapp" className="lg__cargando">
                <div>
                  <Mark size={44} animate filled={6} decorative />
                  <h1 className="lg__h1 lg__h1--entrando">Entrando</h1>
                  <p className="lg__p">Estamos validando tu acceso.</p>
                </div>
              </Loading>
            )}
          </div>

          <footer className="lg__pie">
            <Link to="/bienvenida" className="lg__volver">
              <Icon name="alt-arrow-left" size={16} />
              Volver a la landing
            </Link>
          </footer>
        </section>

        <aside className="lg__panel">
          <Illustration
            name={paso === "enviado" || paso === "pasar" ? "enviado" : "ingresar"}
            width={360}
            height={240}
            label={
              paso === "enviado" || paso === "pasar"
                ? "Un link saliendo de un mail, con el visto"
                : "Un mail que se escribe y un link que llega a la app"
            }
          />
        </aside>
      </div>
    </div>
  );
}
