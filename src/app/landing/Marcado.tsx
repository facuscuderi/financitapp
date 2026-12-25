import { type Fecha, partesDeFecha } from "../../domain";
import {
  Amount,
  AmountInput,
  Icon,
  Logo,
  MonthPicker,
  Table,
  type TableColumn,
  Tabs,
  ThemeToggle,
} from "../ds";
import { formatAmount } from "../ds/format";
import { MESES, nombreDelDia } from "../formato";
import { SECTIONS } from "../shell/nav";
import {
  ALQUILER,
  CUANTOS_MESES,
  ENTRA,
  GASTOS,
  type GastoDeEjemplo,
  gastado,
  INVERTIDO,
  MES_DEL_AJUSTE,
  queda,
  TOTAL_A_MEDIAS,
} from "./datos";
import { PRIVACIDAD_PUBLICA } from "./publica";

// La landing validada en el canvas (Landing.dc.html, 25/12/2026). Este componente corre una sola vez, en el build
// (`html.tsx`): de acá sale el HTML, sin React en el navegador. Por eso no lleva estado ni eventos: lo que se toca
// está en `activar.ts`, que encuentra cada pieza por su `data-*`.

const plata = (v: number) => formatAmount(v, { decimals: 0 });
const nada = () => {};

const COLUMNAS: TableColumn[] = [
  {
    key: "nombre",
    label: "Concepto",
    lead: { icon: (r) => r.icon, pre: (r) => r.cuota?.(0) ?? null },
  },
  { key: "medio", label: "Medio", muted: true, width: 200, mobile: false },
  { key: "parte", label: "Tu parte", amount: true, width: 150 },
];
const FILAS = GASTOS.map((g) => ({ ...g, id: g.nombre, parte: -g.monto(0) }));

/** El menú de la app, quieto: el de verdad necesita el router. */
function Menu() {
  const secciones = SECTIONS.map((s) =>
    s.id === "compartido"
      ? { ...s, items: [{ id: "juli", label: "Juli", icon: "user-circle" as const, to: "" }] }
      : s,
  );
  return (
    <div className="lnd__menu fa-sidebar">
      <div className="fa-sidebar__brand">
        <Logo size={17} />
      </div>
      <div className="fa-sidebar__groups">
        {secciones.map((s) => (
          <div key={s.id} className="fa-navgroup">
            {s.label && <div className="fa-sidebar__label">{s.label}</div>}
            <div className="fa-sidebar__list">
              {s.items.map((it) => (
                <span key={it.id} className={it.id === "mes" ? "fa-navitem is-on" : "fa-navitem"}>
                  {it.icon && <Icon name={it.icon} size={18} />}
                  <span className="fa-navitem__label">{it.label}</span>
                  {it.id === "confirmar" && <span className="fa-navitem__badge">3</span>}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Gasto del mes con los componentes reales. Es una muestra: no se toca, no toma el foco y no se lee en voz alta. */
function App({ hoy }: { hoy: Fecha }) {
  const { anio, mes } = partesDeFecha(hoy);
  const dia = `${hoy.slice(0, 8)}14`;
  return (
    <div className="lnd__app" aria-hidden="true" inert>
      <div className="lnd__ventana">
        <Menu />
        <div className="lnd__pantalla">
          <div className="lnd__cab">
            <div>
              <div className="lnd__k">{nombreDelDia(dia, "1970-01-01", true)}</div>
              <div className="lnd__titulo">Gasto del mes</div>
            </div>
            <div className="lnd__mes">
              <MonthPicker value={new Date(anio, mes - 1, 1)} onChange={nada} />
            </div>
          </div>
          <div className="lnd__ingresos">
            <div className="lnd__k">Ingresos</div>
            <Amount value={ENTRA} />
          </div>
          <div className="lnd__barra">
            <i style={{ flex: gastado(0), background: "var(--down)" }} />
            <i style={{ flex: queda(0), background: "var(--up)" }} />
          </div>
          <div className="lnd__cifras">
            <div>
              <div className="lnd__k">Gasto, tu parte</div>
              <Amount value={-gastado(0)} tone="down" />
            </div>
            <div>
              <div className="lnd__k">Resto</div>
              <Amount value={queda(0)} tone="up" />
            </div>
          </div>
          <Table
            caption="Gastos del mes de ejemplo"
            columns={COLUMNAS}
            rows={FILAS}
            groupBy={(r) => r.grupo}
            groupTotal="parte"
            groupTone={() => "down"}
          />
        </div>
      </div>
    </div>
  );
}

function Tramo({ g, m }: { g: GastoDeEjemplo; m: number }) {
  return (
    <span className="lnd__g" style={{ flexGrow: g.monto(m) }}>
      <span>
        {g.nombre}
        {g.cuota && <em>{g.cuota(m)}</em>}
      </span>
      <b>{plata(-g.monto(m))}</b>
    </span>
  );
}

/** Los seis meses: los gastos cuelgan de arriba y lo que queda sube desde el piso, siempre a escala. */
function Meses({ nombres }: { nombres: string[] }) {
  const frase = (m: number) => `En ${nombres[m]} te ${m ? "quedarían" : "quedan"}`;
  return (
    <>
      <div className="lnd__cuando" data-lnd="cuando">
        {frase(0)}
      </div>
      <div className="lnd__queda" data-lnd="queda">
        {plata(queda(0))}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: grupo de botones, no un formulario */}
      <div className="lnd__cols" role="group" aria-label="Seis meses de ejemplo">
        {nombres.map((nombre, m) => (
          <button
            key={nombre}
            type="button"
            className={m ? "lnd__m" : "lnd__m is-on"}
            aria-label={`${nombre}, te ${m ? "quedarían" : "quedan"} ${plata(queda(m))}`}
            aria-pressed={m === 0}
            data-lnd="mes"
            data-cuando={frase(m)}
            data-queda={plata(queda(m))}
          >
            <span className="lnd__pila">
              {GASTOS.filter((g) => g.monto(m)).map((g) => (
                <Tramo key={g.nombre} g={g} m={m} />
              ))}
              <span className="lnd__q" style={{ flexGrow: queda(m) }} />
            </span>
            <span className="lnd__pie-mes">{nombre.slice(0, 3)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

const Entrar = () => (
  <a className="fa-btn fa-btn--primary fa-btn--lg lnd__entrar" href="/login" data-lnd="entrar">
    Entrar
  </a>
);

/** El anillo de la marca, asomando desde abajo del pie: cuatro cuotas pagas y dos por pagar. */
function Anillo() {
  const punto = (g: number) => {
    const a = ((g - 90) * Math.PI) / 180;
    return `${(24 + 15 * Math.cos(a)).toFixed(2)} ${(24 + 15 * Math.sin(a)).toFixed(2)}`;
  };
  return (
    <svg className="lnd__anillo" viewBox="4 4 40 40" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path
          key={i}
          d={`M${punto(i * 60 + 7)}A15 15 0 0 1 ${punto((i + 1) * 60 - 7)}`}
          className={i < 4 ? "is-paga" : i === 5 ? "is-ultima" : undefined}
        />
      ))}
    </svg>
  );
}

export function Marcado({ hoy }: { hoy: Fecha }) {
  const { anio, mes } = partesDeFecha(hoy);
  const nombres = Array.from(
    { length: CUANTOS_MESES },
    (_, m) => MESES[(mes - 1 + m) % 12] as string,
  );
  return (
    <div className="lnd">
      <div className="lnd__hoja lnd__hero" id="arriba">
        <header className="lnd__top">
          <Logo size={20} />
          <ThemeToggle theme="light" onChange={nada} />
        </header>
        <div className="lnd__texto lnd__centro">
          <h1 className="lnd__h1">Cuánto te queda este mes, y los que vienen</h1>
          <p className="lnd__p">
            Tus gastos, las cuotas y lo que compartís, cada cosa en el mes en que la pagás.
          </p>
          <Entrar />
          <p className="lnd__nota">Por ahora se entra con invitación.</p>
        </div>
        <App hoy={hoy} />
      </div>

      <main>
        <section className="lnd__sec lnd__centro">
          <h2 className="lnd__h2">Cuándo te sacás las cuotas de encima</h2>
          <p className="lnd__p">
            Las que ya tenés, el alquiler y los fijos, mes por mes hasta {nombres.at(-1)}.
          </p>
          <Meses nombres={nombres} />
        </section>

        <section className="lnd__sec">
          <div className="lnd__centro">
            <h2 className="lnd__h2">También lleva la cuenta de esto</h2>
          </div>
          <ul className="lnd__detalles">
            <li>
              <div>
                <h3>Lo que compartís</h3>
                <p>Ponés el total y te dice cuánto es tuyo.</p>
              </div>
              <div className="lnd__pieza">
                <label className="fa-sr" htmlFor="lnd-total">
                  Total de un gasto a medias
                </label>
                <div className="lnd__total" data-lnd="total">
                  <AmountInput id="lnd-total" size="md" defaultValue={TOTAL_A_MEDIAS} />
                </div>
                <small>A medias</small>
                <span className="lnd__importe" data-lnd="parte" aria-live="polite">
                  <Amount value={TOTAL_A_MEDIAS / 2} size="sm" />
                </span>
              </div>
            </li>
            <li>
              <div>
                <h3>El alquiler</h3>
                <p>Sabe cuándo ajusta y estima en cuánto queda.</p>
              </div>
              <div className="lnd__pieza">
                <small>En {nombres[MES_DEL_AJUSTE]}, cerca de</small>
                <Amount value={ALQUILER.despues} size="sm" />
              </div>
            </li>
            <li>
              <div>
                <h3>Tus inversiones</h3>
                <p>En pesos o en dólares, con el cambio de cada fecha.</p>
              </div>
              <div className="lnd__pieza" data-lnd="inversiones">
                <span className="lnd__importe" data-moneda="0">
                  <Amount value={INVERTIDO.ars} size="sm" />
                </span>
                <span className="lnd__importe" data-moneda="1" hidden>
                  <Amount value={INVERTIDO.usd} currency="US$" size="sm" />
                </span>
                <Tabs
                  items={[
                    { value: "ars", label: "ARS", icon: "banknote-2" },
                    { value: "usd", label: "USD", icon: "dollar-minimalistic" },
                  ]}
                  value="ars"
                  variant="segmented"
                  aria-label="Moneda"
                />
              </div>
            </li>
          </ul>
        </section>
      </main>

      <footer className="lnd__hoja lnd__pie lnd__centro">
        <h2 className="lnd__h2">Fijate cómo venís este mes</h2>
        <Entrar />
        <Anillo />
        <div className="lnd__base">
          <span>
            © {anio} Financitapp
            {PRIVACIDAD_PUBLICA && (
              <a className="lnd__priv" href="/privacidad">
                Privacidad
              </a>
            )}
          </span>
          <a href="#arriba" data-lnd="arriba">
            Volver arriba
          </a>
        </div>
      </footer>
    </div>
  );
}
