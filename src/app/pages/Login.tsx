import { useNavigate } from "@tanstack/react-router";
import { type FormEvent, useEffect, useState } from "react";
import { pidioLinkAca, sesionActual, supabase } from "../../data/supabase";
import {
  Button,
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

// Login validado en el canvas (Login.dc.html y sus láminas de estado). La passkey llega en el paso 6.
type Paso = "inicio" | "enviado" | "entrando";
type Falla = "vencido" | "otroNavegador" | "sinAcceso" | "muchos" | "otra";

const SIN_ACCESO = new Set(["otp_disabled", "signup_disabled", "user_not_found"]);
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ¿Volvemos de un link? Con PKCE trae `code`; si falló, `error_code` en la query o en el hash. */
function leerVuelta() {
  const q = new URLSearchParams(window.location.search);
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return {
    code: q.get("code"),
    error: q.get("error_code") || h.get("error_code") || q.get("error") || h.get("error"),
  };
}

export function Login() {
  const navigate = useNavigate();
  const toast = useToast();
  const { theme, setPref } = useTheme();
  const [vuelta] = useState(leerVuelta);
  // Un link abierto en otro navegador no se puede canjear acá: se avisa enseguida, sin pasar por «Entrando».
  const ajeno = !!vuelta.code && !pidioLinkAca;
  const [paso, setPaso] = useState<Paso>(vuelta.code && !ajeno ? "entrando" : "inicio");
  const [falla, setFalla] = useState<Falla | null>(
    vuelta.error ? "vencido" : ajeno ? "otroNavegador" : null,
  );
  const [mail, setMail] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mailInvalido, setMailInvalido] = useState(false);

  // Con sesión (o al canjear el link) va directo al dashboard; si el link no se pudo canjear, venció o se usó.
  useEffect(() => {
    let vivo = true;
    sesionActual().then((s) => {
      if (!vivo) return;
      if (s) navigate({ to: "/", replace: true });
      else if (vuelta.code) {
        setPaso("inicio");
        setFalla(pidioLinkAca ? "vencido" : "otroNavegador");
      }
    });
    if (vuelta.code || vuelta.error) window.history.replaceState(null, "", "/login");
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
    setPaso("inicio");
    setFalla(
      SIN_ACCESO.has(code)
        ? "sinAcceso"
        : code === "over_email_send_rate_limit" || error.status === 429
          ? "muchos"
          : "otra",
    );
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
                  {falla === "otroNavegador" && (
                    <Notice tone="error">
                      Este link era para el navegador donde lo pediste. Abrilo allá o pedí uno nuevo
                      desde acá.
                    </Notice>
                  )}
                  {falla === "muchos" && (
                    <Notice tone="error">
                      Pediste varios links seguidos. Esperá unos minutos y probá de nuevo.
                    </Notice>
                  )}
                  {falla === "otra" && (
                    <Notice tone="error">No pudimos mandar el link. Probá de nuevo.</Notice>
                  )}
                  <Button type="submit" variant="primary" size="lg" disabled={enviando}>
                    Mandarme el link
                  </Button>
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
        </section>

        <aside className="lg__panel">
          <Illustration
            name={paso === "enviado" ? "enviado" : "ingresar"}
            width={360}
            height={240}
            label={
              paso === "enviado"
                ? "Un link saliendo de un mail, con el visto"
                : "Un mail que se escribe y un link que llega a la app"
            }
          />
        </aside>
      </div>
    </div>
  );
}
