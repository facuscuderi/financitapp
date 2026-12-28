// Los CSS de las pantallas y los paneles, en el orden de la cascada. Las pantallas bajan aparte (carga diferida),
// pero el CSS va en un solo archivo y en este orden: antes que el del Shell (`shell.css`, `factura.css`), que gana
// los empates de especificidad (`.sec__head` contra `.movs-cabeza`). Cada pantalla sigue importando el suyo; este
// archivo solo fija dónde cae. Un CSS nuevo de pantalla o de panel va acá también.
import "./panel/panel.css";
import "./pages/daily.css";
import "./pages/inversiones.css";
import "./landing/landing.css";
import "./landing/privacidad.css";
import "./pages/login.css";
import "./pages/confirmaciones.css";
import "./panel/imagen.css";
import "./pages/cuentas.css";
import "./pages/grupo.css";
import "./pages/config.css";
import "./pages/avisos.css";
import "./panel/ofrecer.css";
import "./panel/conexion.css";
import "./pages/fijos.css";
import "./pages/dashboard.css";
import "./pages/freelance.css";
import "./pages/gasto.css";
import "./pages/movimientos.css";
import "./pages/bancos.css";
import "./pages/mas.css";
import "./pages/admin.css";
