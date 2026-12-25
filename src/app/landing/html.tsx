import { renderToStaticMarkup } from "react-dom/server";
import { hoy } from "../formato";
import { Marcado } from "./Marcado";

/** El HTML de la landing. Lo pide el build (`landing` en vite.config.ts), nunca el navegador: los meses son los del deploy. */
export const html = () => renderToStaticMarkup(<Marcado hoy={hoy()} />);
