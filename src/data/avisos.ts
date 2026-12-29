/**
 * Los avisos push de este navegador (docs/plan-avisos.md, etapa 1): activarlos, probarlos y las bajas. Las direcciones quedan en
 * la tabla `dispositivos`; la app lee el nombre y las fechas, nunca la dirección. No se exporta desde `index.ts`: baja aparte.
 *
 * En `localStorage` queda de quién es la suscripción de este navegador y con qué id se guardó. Sin esa marca, o si es de otra
 * cuenta, la suscripción se corta: nadie recibe acá los avisos de quien entró antes.
 */
import { queryOptions } from "@tanstack/react-query";
import { nombreDelDispositivo, puedeRecibir } from "../app/avisos";
import { MARCA_DE_AVISOS } from "./avisosAca";
import { sesionActual, supabase, usuarioGuardado } from "./supabase";

export interface Dispositivo {
  id: string;
  nombre: string;
  ultimo_at: string | null;
  created_at: string;
}

export const CLAVE_DISPOSITIVOS = ["dispositivos"] as const;

/** Dónde te llegan, del primero que activaste al último. */
export const dispositivos = () =>
  queryOptions({
    queryKey: CLAVE_DISPOSITIVOS,
    staleTime: 0,
    queryFn: async ({ signal }): Promise<Dispositivo[]> => {
      const { data, error } = await supabase
        .from("dispositivos")
        .select("id,nombre,ultimo_at,created_at")
        .order("created_at")
        .abortSignal(signal);
      if (error) throw new Error(error.message);
      return data;
    },
  });

/** Qué te avisa y si dice los montos: vale para todos tus dispositivos. Lo respeta el envío (`tomar_avisos` y `worker/avisos/textos.ts`). */
export interface Preferencias {
  gastos: boolean;
  cambios: boolean;
  pagos: boolean;
  montos: boolean;
}
export const TODO: Preferencias = { gastos: true, cambios: true, pagos: true, montos: true };

export const CLAVE_PREFERENCIAS = ["preferencias-de-avisos"] as const;

/** Sin fila, todo prendido. */
export const preferencias = () =>
  queryOptions({
    queryKey: CLAVE_PREFERENCIAS,
    staleTime: 0,
    queryFn: async ({ signal }): Promise<Preferencias> => {
      const { data, error } = await supabase
        .from("preferencias_de_avisos")
        .select("gastos,cambios,pagos,montos")
        .abortSignal(signal);
      if (error) throw new Error(error.message);
      return data[0] ?? TODO;
    },
  });

/** Guarda solo esa: otra que hayas cambiado desde otro dispositivo queda como estaba. */
export async function guardarPreferencia(cual: keyof Preferencias, valor: boolean): Promise<void> {
  const { error } = await supabase
    .from("preferencias_de_avisos")
    .upsert({ [cual]: valor }, { onConflict: "owner_id" });
  if (error) throw new Error(error.message);
}

/** Lo que contestó el Worker («vencido», «no_salio», «sin_configurar»…) o lo que falló acá. Sin red, «sin_red». */
export class FallaDeAvisos extends Error {
  readonly codigo: string;
  constructor(codigo: string) {
    super(codigo);
    this.codigo = codigo;
  }
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/avisos/${ruta}`, init).catch(() => {
    throw new FallaDeAvisos("sin_red");
  });
  const cuerpo = await res.json().catch(() => null);
  if (!res.ok || !cuerpo) throw new FallaDeAvisos(cuerpo?.error ?? "no_se_pudo");
  return cuerpo as T;
}

const claveDelServidor = async () => (await pedir<{ clave: string }>("clave")).clave;

/** Si el Worker los tiene apagados. Sin red no se sabe: se da por prendido, y si no anda lo dice el botón. */
export const estanCaidos = () =>
  claveDelServidor().then(
    () => false,
    (e) => e instanceof FallaDeAvisos && e.codigo === "sin_configurar",
  );

interface Marca {
  usuario: string;
  id: string;
  endpoint: string;
}
function leerMarca(): Marca | null {
  try {
    return JSON.parse(localStorage.getItem(MARCA_DE_AVISOS) ?? "null") as Marca | null;
  } catch {
    return null;
  }
}

const suscripcion = async () =>
  (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null;

/**
 * De a uno, también entre pestañas: revisar mientras se activa veía una suscripción todavía sin su marca, la tomaba por ajena y la
 * cortaba. Pasa solo, porque el cartel del permiso hace como que se sale y se vuelve a la app. Adentro de uno no se llama a otro.
 */
const deAUno = <T>(fn: () => Promise<T>): Promise<T> =>
  "locks" in navigator
    ? (navigator.locks.request(MARCA_DE_AVISOS, fn) as Promise<T>)
    : Promise.resolve().then(fn);

/** Corta los avisos en este navegador, también sin red. La fila de la base, si quedó, se va cuando el servicio diga que venció. */
export const cortar = () => deAUno(cortarAca);
async function cortarAca(): Promise<void> {
  localStorage.removeItem(MARCA_DE_AVISOS);
  if (puedeRecibir()) await (await suscripcion())?.unsubscribe();
}

export async function sacar(id: string): Promise<void> {
  const { error } = await supabase.from("dispositivos").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Los apaga acá: se va la fila y se corta la suscripción. Si la base no contesta, se corta igual. */
export const apagar = () => deAUno(apagarAca);
async function apagarAca(): Promise<void> {
  const marca = leerMarca();
  // primero la fila: después de cortar, sin la marca, no se sabe cuál es
  if (marca && marca.usuario === usuarioGuardado()) await sacar(marca.id).catch(() => undefined);
  await cortarAca();
}

const conTope = <T>(p: Promise<T>, ms: number) =>
  Promise.race([
    p,
    new Promise<never>((_, no) => setTimeout(() => no(new FallaDeAvisos("tardo")), ms)),
  ]);

async function suscribir(registro: ServiceWorkerRegistration): Promise<PushSubscription> {
  const clave = await claveDelServidor();
  // una de antes puede ser de otra clave, y con esa no deja
  await (await registro.pushManager.getSubscription())?.unsubscribe();
  // la primera vez, el navegador se registra con su servicio y puede tardar medio minuto
  return conTope(
    registro.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from(
        atob(clave.replace(/-/g, "+").replace(/_/g, "/")),
        (c) => c.charCodeAt(0),
      ),
    }),
    60_000,
  );
}

/** La da de alta en tu cuenta, en lugar de la que había. Si no se puede guardar, la corta: sin fila no sirve. */
async function guardar(sub: PushSubscription): Promise<string> {
  const usuario = (await sesionActual())?.user.id;
  const { keys } = sub.toJSON();
  const previa = leerMarca();
  const { data: id, error } = await supabase.rpc("guardar_dispositivo", {
    p_endpoint: sub.endpoint,
    p_p256dh: keys?.p256dh ?? "",
    p_auth: keys?.auth ?? "",
    p_nombre: nombreDelDispositivo(navigator),
    ...(previa && previa.usuario === usuario && { p_reemplaza: previa.id }),
  });
  if (error || !usuario) {
    await sub.unsubscribe();
    throw new FallaDeAvisos("no_se_guardo");
  }
  const marca: Marca = { usuario, id, endpoint: sub.endpoint };
  localStorage.setItem(MARCA_DE_AVISOS, JSON.stringify(marca));
  return id;
}

/**
 * Pide permiso y da de alta este dispositivo. `sin-permiso`: lo rechazó o cerró la pregunta. El permiso va primero y sin nada
 * antes: el iPhone solo lo pregunta si es lo primero que pasa al tocar el botón.
 */
export async function activar(): Promise<"listo" | "sin-permiso"> {
  if ((await Notification.requestPermission()) !== "granted") return "sin-permiso";
  // la primera vez que se abre la app, el service worker puede estar instalándose
  const registro = await conTope(navigator.serviceWorker.ready, 15_000);
  await deAUno(async () => guardar(await suscribir(registro)));
  return "listo";
}

async function mirar(): Promise<string | null> {
  if (!puedeRecibir()) return null;
  const marca = leerMarca();
  const sub = await suscripcion();
  // de otra cuenta, o no se sabe de quién
  if (!marca || marca.usuario !== usuarioGuardado()) {
    if (marca || sub) await cortarAca();
    return null;
  }
  if (Notification.permission !== "granted") {
    await apagarAca();
    return null;
  }
  const { data, error } = await supabase.from("dispositivos").select("id").eq("id", marca.id);
  // sin red no se sabe: queda como estaba
  if (error) return marca.id;
  // lo sacaste desde otro dispositivo, o el servicio dijo que había vencido
  if (!data.length) {
    await cortarAca();
    return null;
  }
  if (sub?.endpoint === marca.endpoint) return marca.id;
  // el navegador la cambió o la perdió solo: se guarda la nueva en lugar de la otra
  try {
    const registro = await navigator.serviceWorker.getRegistration();
    if (!registro) return null;
    return await guardar(sub ?? (await suscribir(registro)));
  } catch {
    return null;
  }
}

let enCurso: Promise<string | null> | null = null;
/** Pone al día este navegador y da el id de su dispositivo; null si acá no te llegan. Dos a la vez miran una sola vez. */
export function revisar(): Promise<string | null> {
  enCurso ??= deAUno(mirar).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

/** Cada cuánto se prueba de nuevo con uno recién activado, y hasta cuándo. */
const OTRA_VEZ = 3000;
const HASTA = 45_000;

/**
 * Manda una de prueba a ese dispositivo. Con «vencido», el servicio dijo que ya no las recibe y su fila se borró. Recién activado,
 * Google puede tardar en reconocerlo («todavia_no»): se insiste un rato antes de darla por perdida.
 */
export async function probar(id: string): Promise<void> {
  for (const fin = Date.now() + HASTA; ; ) {
    try {
      return await mandarUna(id);
    } catch (e) {
      const falta = e instanceof FallaDeAvisos && e.codigo === "todavia_no" && Date.now() < fin;
      if (!falta) throw e;
      await new Promise((r) => setTimeout(r, OTRA_VEZ));
    }
  }
}
async function mandarUna(id: string): Promise<void> {
  const token = (await sesionActual())?.access_token ?? "";
  await pedir("prueba", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ id }),
  });
}
