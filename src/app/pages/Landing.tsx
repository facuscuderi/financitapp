import { ButtonLink, Illustration, Logo, ThemeToggle } from "../ds";
import { useTheme } from "../theme";
import "./landing.css";

// Landing sin sesión (Landing.dc.html): logo y tema arriba, qué es la app, «Entrar» y el mes armándose solo.
export function Landing() {
  const { theme, setPref } = useTheme();
  return (
    <div className="lnd">
      <div className="lnd__hoja">
        <header className="lnd__top">
          <Logo size={20} />
          <ThemeToggle theme={theme} onChange={(t, from) => setPref(t, from)} />
        </header>
        <main className="lnd__cuerpo">
          <div className="lnd__texto">
            <h1 className="lnd__h">Cuánto te queda cada mes.</h1>
            <p className="lnd__p">
              Cargás cada gasto una vez. El mes se arma solo: tu parte, las cuotas que vienen y lo
              que te deben o debés.
            </p>
            <ButtonLink to="/login" variant="primary" size="lg" className="lnd__accion">
              Entrar
            </ButtonLink>
          </div>
          <Illustration
            name="landing"
            className="lnd__dibujo"
            label="Un gasto entra al mes y queda confirmado"
          />
        </main>
      </div>
    </div>
  );
}
