import type { ReactNode } from "react";
import { Logo, ThemeToggle } from "../ds";

// La política de privacidad validada en el canvas (Privacidad.dc.html). Como la landing, corre una sola vez en el build y
// sale escrita en privacidad.html. Si cambia qué se guarda o a quién se le pide algo, se cambia acá y en `ACTUALIZADA`.

const ACTUALIZADA = { fecha: "2026-12-28", texto: "28 de diciembre de 2026" };
const CASILLA = "privacidad@financitapp.com";

const Fila = ({ que, children }: { que: string; children: ReactNode }) => (
  <div className="pv__fila">
    <dt>{que}</dt>
    <dd>{children}</dd>
  </div>
);

const Seccion = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <section className="pv__sec">
    <h2>{titulo}</h2>
    <dl>{children}</dl>
  </section>
);

export function Privacidad() {
  return (
    <div className="lnd pv">
      <div className="lnd__hoja pv__hoja">
        <header className="lnd__top">
          <a className="pv__logo" href="/" aria-label="Financitapp, ir a la entrada">
            <Logo size={20} />
          </a>
          <ThemeToggle theme="light" onChange={() => {}} />
        </header>

        <main className="pv__col">
          <h1>Qué pasa con tus datos</h1>
          <p className="pv__p">
            Financitapp guarda lo que hace falta para sacar tus cuentas. No los vende, no muestra
            publicidad y nunca te pide la clave del banco.
          </p>
          <p className="pv__k">
            Actualizado el <time dateTime={ACTUALIZADA.fecha}>{ACTUALIZADA.texto}</time>
          </p>

          <Seccion titulo="Qué se guarda">
            <Fila que="Tu cuenta">Tu nombre y el mail con que entrás.</Fila>
            <Fila que="Lo que cargás">
              Gastos, ingresos, cuotas, cuentas, inversiones y facturas, y el nombre de las personas
              con quienes compartís gastos. El PDF de una factura se lee en tu navegador y no se
              sube.
            </Fila>
            <Fila que="Los avisos del banco">
              Solo si los conectás. Tu Gmail reenvía esos avisos, y de cada uno queda el pago; el
              mail, no.
              <p className="pv__aviso">
                Pagaste <mark>$ 18.400,00</mark> en <mark>Panadería Sol</mark> el{" "}
                <mark>14/12/2026</mark> a las <mark>18:42</mark> con tu{" "}
                <mark>tarjeta de crédito</mark> terminada en 4821. Si no reconocés este consumo,
                comunicate con nosotros.
              </p>
              <p className="pv__k">
                Queda lo marcado y la dirección que reenvía los avisos. En una transferencia,
                también el CUIT y el CBU de quien la recibe.
              </p>
            </Fila>
            <Fila que="Las notificaciones en tus dispositivos">
              Si las activás, la dirección que tu navegador da para mandarlas y el nombre del
              dispositivo. Se borran cuando las apagás o cerrás sesión.
            </Fila>
            <Fila que="Cómo la usás">
              Qué pantallas abrís, cuántas veces por día y si es desde el teléfono o la compu. Sin
              montos ni nombres.
            </Fila>
          </Seccion>

          <Seccion titulo="Quién los ve">
            <Fila que="Vos">
              Nadie más que use Financitapp puede ver lo tuyo, tampoco las personas con quienes
              compartís gastos.
            </Fila>
            <Fila que="Financitapp">
              Ve tu nombre, tu mail y cuánto usás la app, nunca tus movimientos, tus saldos ni tus
              inversiones. Como mantiene la base de datos, podría llegar a ellos, pero no los abre.
            </Fila>
            <Fila que="Quien te invitó">
              Ve el mail con que te invitó y desde qué día tenés tu cuenta.
            </Fila>
          </Seccion>

          <Seccion titulo="Dónde están">
            <Fila que="Supabase">
              Guarda la base de datos y maneja la entrada con tu mail. Sus servidores están en
              Estados Unidos.
            </Fila>
            <Fila que="Cloudflare">
              Sirve la página, manda las invitaciones, recibe los avisos del banco y cuenta las
              visitas sin usar cookies.
            </Fila>
            <Fila que="Parqet y Binance">
              Solo para tus inversiones: tu navegador les pide logos y precios. Ven tu dirección IP
              y qué activos pide, nunca cuánto tenés.
            </Fila>
            <Fila que="Las notificaciones que recibís">
              Viajan cifradas por el servicio de tu navegador (Apple, Google, Mozilla o Microsoft),
              que no puede leerlas. Las de un gasto que compartís muestran su nombre y sus montos,
              también con la pantalla bloqueada. Lo cambiás en Configuración.
            </Fila>
            <Fila que="Tu navegador">
              Una copia para que la app abra rápido, que se borra al cerrar sesión, y una cookie
              propia que recuerda que entraste.
            </Fila>
          </Seccion>

          <Seccion titulo="Qué podés pedir">
            <Fila que="Una copia">De todo lo que hay sobre vos, gratis y en hasta 10 días.</Fila>
            <Fila que="Que se corrija">
              Casi todo lo cambiás vos en la app. Lo que no puedas, en hasta 5 días hábiles.
            </Fila>
            <Fila que="Que se borre">
              Tu cuenta y todo lo tuyo, en hasta 5 días hábiles. No se puede deshacer.
            </Fila>
            <Fila que="Cómo">
              Escribí a{" "}
              <a className="pv__lnk" href={`mailto:${CASILLA}`}>
                {CASILLA}
              </a>{" "}
              desde el mail con que entrás. Financitapp es responsable de estos datos. Si no te
              responde o no estás de acuerdo, podés reclamar ante la{" "}
              <a
                className="pv__lnk"
                href="https://www.argentina.gob.ar/aaip"
                target="_blank"
                rel="noopener"
              >
                Agencia de Acceso a la Información Pública
              </a>
              , que controla la ley 25.326.
            </Fila>
          </Seccion>

          <section className="pv__sec">
            <h2>Si algo cambia</h2>
            <p className="pv__p">
              Se actualiza esta página y su fecha. Si cambia quién ve tus datos o para qué, la app
              te pregunta antes.
            </p>
          </section>
        </main>

        <footer className="pv__pie">
          <a href="/">Ir a la entrada</a>
          <a href="#landing" data-lnd="arriba">
            Volver arriba
          </a>
        </footer>
      </div>
    </div>
  );
}
