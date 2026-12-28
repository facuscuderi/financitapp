/** Mandar un aviso a un dispositivo: lo cifra, lo firma y se lo entrega al servicio de su navegador. */
import { type ClavesDelNavegador, cifrar, firmaVapid, type Vapid } from "./cifrado";

export interface Destino extends ClavesDelNavegador {
  /** La dirección que dio el navegador. Funciona como una llave: nunca va a un log ni a una respuesta. */
  endpoint: string;
}

export interface Aviso {
  titulo: string;
  texto: string;
  /** La dirección completa que se abre al tocarlo. */
  abre: string;
  /** En Chrome, uno con el mismo `tag` reemplaza al anterior. */
  tag?: string;
}

/** `vencido`: ese dispositivo ya no los recibe y hay que borrarlo. `despues`: el servicio no pudo ahora. `no`: rechazado. */
export type Resultado = "salio" | "vencido" | "despues" | "no";

/** Un teléfono apagado una semana no recibe todo junto: lo que no llegó en un día no llega. */
const TTL = 24 * 3600;

/**
 * El formato de Declarative Web Push: un iPhone con iOS 18.4 o más nuevo lo muestra sin pasar por el service worker. En los demás
 * lo lee `public/avisos-sw.js`.
 */
export const mensajeDe = (a: Aviso) =>
  JSON.stringify({
    web_push: 8030,
    notification: { title: a.titulo, body: a.texto, navigate: a.abre, lang: "es-AR", tag: a.tag },
  });

// Apple pide no renovar la firma más de una vez por hora: se reusa mientras viva este Worker.
const firmas = new Map<string, { firma: string; hasta: number }>();
async function firmaPara(vapid: Vapid, origen: string): Promise<string> {
  const clave = `${vapid.publica} ${origen}`;
  const previa = firmas.get(clave);
  if (previa && previa.hasta > Date.now()) return previa.firma;
  const firma = await firmaVapid(vapid, origen);
  // vale 12 horas; se cambia a las 6
  firmas.set(clave, { firma, hasta: Date.now() + 6 * 3_600_000 });
  return firma;
}

export async function mandar(destino: Destino, aviso: Aviso, vapid: Vapid): Promise<Resultado> {
  const { origin, host } = new URL(destino.endpoint);
  const [body, authorization] = await Promise.all([
    cifrar(mensajeDe(aviso), destino),
    firmaPara(vapid, origin),
  ]);
  let res: Response;
  try {
    res = await fetch(destino.endpoint, {
      method: "POST",
      headers: {
        authorization,
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        ttl: String(TTL),
        urgency: "normal",
      },
      body,
      // no se sigue a otra dirección: solo valen las de los servicios
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    console.warn("aviso: no contestó", host);
    return "despues";
  }
  if (res.ok) return "salio";
  if (res.status === 404 || res.status === 410) return "vencido";
  console.warn("aviso: no salió", host, res.status);
  return res.status === 429 || res.status >= 500 ? "despues" : "no";
}
