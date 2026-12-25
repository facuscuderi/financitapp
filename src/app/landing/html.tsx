import { renderToStaticMarkup } from "react-dom/server";
import { hoy } from "../formato";
import { Marcado } from "./Marcado";
import { Privacidad } from "./Privacidad";

/** El HTML de la landing. Lo pide el build (`landing` en vite.config.ts), nunca el navegador: los meses son los del deploy. */
export const html = () => renderToStaticMarkup(<Marcado hoy={hoy()} />);

/** El HTML de `/privacidad`, también escrito en el build. */
export const privacidad = () => renderToStaticMarkup(<Privacidad />);
