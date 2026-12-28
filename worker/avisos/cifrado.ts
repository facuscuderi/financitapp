/**
 * Lo que pide Web Push para mandar un aviso (docs/plan-avisos.md), con Web Crypto y sin librería: el contenido cifrado para
 * un solo navegador (RFC 8291) y la firma que dice quién lo manda (VAPID, RFC 8292). El servicio que lo entrega no puede leerlo.
 */

const texto = (s: string) => new TextEncoder().encode(s);

export const deBase64url = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const aBase64url = (b: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

function juntar(...partes: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const todo = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    todo.set(p, i);
    i += p.length;
  }
  return todo;
}

/** Las dos claves que da el navegador al activar los avisos. */
export interface ClavesDelNavegador {
  /** Su clave pública, en base64url. */
  p256dh: string;
  /** El secreto que comparte con quien le manda, en base64url. */
  auth: string;
}

const CURVA = { name: "ECDH", namedCurve: "P-256" };

async function hkdf(clave: Uint8Array<ArrayBuffer>, sal: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey("raw", clave, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: sal, info },
    k,
    n * 8,
  );
  return new Uint8Array(bits);
}

/** El tamaño de registro que se declara. Apple, Google y Mozilla aceptan hasta 4 KB en total. */
const REGISTRO = 4096;
/** Lo que entra de mensaje: el registro menos el encabezado (86), la marca de fin (1) y el sello de AES-GCM (16). */
export const MAXIMO = REGISTRO - 86 - 17;

/** Cifra un mensaje para un navegador. `fijo` es solo para probar contra el ejemplo del RFC: en serio, todo sale al azar. */
export async function cifrar(
  mensaje: string,
  destino: ClavesDelNavegador,
  fijo?: { sal: Uint8Array<ArrayBuffer>; par: CryptoKeyPair },
): Promise<Uint8Array<ArrayBuffer>> {
  const contenido = texto(mensaje);
  if (contenido.length > MAXIMO) throw new Error("El aviso es demasiado largo");
  const sal = fijo?.sal ?? crypto.getRandomValues(new Uint8Array(16));
  const par =
    fijo?.par ?? ((await crypto.subtle.generateKey(CURVA, false, ["deriveBits"])) as CryptoKeyPair);
  const suya = deBase64url(destino.p256dh);
  const mia = new Uint8Array((await crypto.subtle.exportKey("raw", par.publicKey)) as ArrayBuffer);
  const compartido = new Uint8Array(
    await crypto.subtle.deriveBits(
      // los tipos de Workers la llaman `$public`; el nombre de verdad es este
      {
        name: "ECDH",
        public: await crypto.subtle.importKey("raw", suya, CURVA, false, []),
      } as unknown as Parameters<SubtleCrypto["deriveBits"]>[0],
      par.privateKey,
      256,
    ),
  );
  const base = await hkdf(
    compartido,
    deBase64url(destino.auth),
    juntar(texto("WebPush: info\0"), suya, mia),
    32,
  );
  const [cek, nonce] = await Promise.all([
    hkdf(base, sal, texto("Content-Encoding: aes128gcm\0"), 16),
    hkdf(base, sal, texto("Content-Encoding: nonce\0"), 12),
  ]);
  const clave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // el 2 marca el fin del último registro, que es el único
  const cifrado = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    clave,
    juntar(contenido, Uint8Array.of(2)),
  );
  const largo = new Uint8Array(4);
  new DataView(largo.buffer).setUint32(0, REGISTRO);
  return juntar(sal, largo, Uint8Array.of(mia.length), mia, new Uint8Array(cifrado));
}

/** Con qué se firma: la clave privada y la pública, que es la que el navegador ata a la suscripción. */
export interface Vapid {
  privada: CryptoKey;
  publica: string;
}

/** Lee el secreto `VAPID_CLAVE`: la clave privada como JWK, que ya trae la pública (`x` e `y`). */
export async function leerVapid(secreto: string): Promise<Vapid> {
  const jwk = JSON.parse(secreto) as JsonWebKey;
  if (jwk.crv !== "P-256" || !jwk.d || !jwk.x || !jwk.y) throw new Error("VAPID_CLAVE no es P-256");
  const privada = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const publica = aBase64url(juntar(Uint8Array.of(4), deBase64url(jwk.x), deBase64url(jwk.y)));
  return { privada, publica };
}

const HORA = 3600;
/** A quién le escribe el servicio si algo anda mal: una casilla que se lee. */
const CONTACTO = "mailto:privacidad@financitapp.com";

/** El encabezado `Authorization` para un servicio (`origen`: «https://web.push.apple.com»), que vale 12 horas. */
export async function firmaVapid(vapid: Vapid, origen: string, ahora = Date.now()) {
  const parte = (o: object) => aBase64url(texto(JSON.stringify(o)));
  const exp = Math.floor(ahora / 1000) + 12 * HORA;
  const cuerpo = `${parte({ typ: "JWT", alg: "ES256" })}.${parte({ aud: origen, exp, sub: CONTACTO })}`;
  const firma = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    vapid.privada,
    texto(cuerpo),
  );
  return `vapid t=${cuerpo}.${aBase64url(firma)}, k=${vapid.publica}`;
}
