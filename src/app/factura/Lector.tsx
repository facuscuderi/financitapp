import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { consultas, dinero, type Fila } from "../../data";
import { type Fecha, mesDe, money, partesDeFecha } from "../../domain";
import { Amount, formatAmount } from "../ds";
import { hoy as hoyDe, MESES, nombreMes } from "../formato";
import { useCambios } from "../useCambios";
import { type Lectura, leerFactura } from "./arca";
import {
  type AperturaFactura,
  type Lector,
  LectorContext,
  type Prefill,
  type SoltarEnPanel,
} from "./contexto";
import {
  aliasDe,
  asiQueda,
  type Caso,
  cambiosDeNueva,
  casoDe,
  clienteDe,
  esCategoria,
  laMasTarde,
  tasaIibb,
  yaCargada,
} from "./factura";
import type { Boton, FilaLeida, Resultado } from "./LeerFactura";
import { contenidoDePdf, esPdf } from "./pdf";
import "./factura.css";

// La pieza que lee y el panel de factura bajan aparte: no pesan en el arranque de la app. Se piden cuando la app
// queda quieta, y si no llegaron, al empezar a arrastrar o al abrir el panel.
const piezas = () => import("./LeerFactura");
const panel = () => import("../panel/PanelFactura");
const LeerFactura = lazy(() => piezas().then((m) => ({ default: m.LeerFactura })));
const ValorAsi = lazy(() => piezas().then((m) => ({ default: m.ValorAsi })));
const PanelFactura = lazy(() => panel().then((m) => ({ default: m.PanelFactura })));
const cargarPiezas = () => {
  void piezas();
  void panel();
};

/** Lo que tarda la línea en recorrer el papel, más un respiro para ver lo último que encontró. */
const T_LEER = 1750;
const ESPERA_MINIMA = 500;

interface Datos {
  facturas: Fila<"facturas">[];
  clientes: Fila<"clientes">[];
  categoria: string | null;
  mep: { tasa: string; fecha: Fecha } | null;
}

interface Analisis {
  lectura: Lectura;
  datos: Datos;
  caso: Caso;
  cliente: Fila<"clientes"> | null;
  repetida: Fila<"facturas"> | null;
  /** No era un PDF (una imagen, un .docx). */
  noPdf: boolean;
}

interface EstadoLectura {
  id: number;
  /** La pieza montada: sigue la misma de «arrastrando» a «leyendo», así el papel apoya y se corre. */
  montaje: number;
  fase: "arrastrando" | "leyendo" | "resultado" | "cerrando";
  archivo: string;
  desde: number;
  analisis: Analisis | null;
  alias: string;
  dolar: number | null;
}

interface Vuelo {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  contenido: ReactNode;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const conArchivo = (e: DragEvent) =>
  !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
const cuitLindo = (c: string) =>
  c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : c;
const fechaLarga = (f: Fecha) => {
  const { anio, mes, dia } = partesDeFecha(f);
  return `${dia} de ${MESES[mes - 1]} de ${anio}`;
};
const rect = (sel: string) => document.querySelector(sel)?.getBoundingClientRect() ?? null;

/** Lo leído, listo para el panel: lo que se pudo y, si el cliente es nuevo, su nombre. */
function prefillDe(a: Analisis, archivo: string, alias?: string, dolar?: number | null): Prefill {
  const f = a.lectura.f;
  const mep = a.datos.mep ? Number(a.datos.mep.tasa) : null;
  return {
    tipo: f.tipo ?? "C",
    numero: f.numero,
    fecha: f.fecha,
    monto: f.monto ? Number(f.monto) : null,
    concepto: f.descripcion ?? "",
    cliente: a.cliente?.id ?? null,
    clienteNuevo:
      !a.cliente && f.razonSocial
        ? { nombre: alias || aliasDe(f.razonSocial, f.cuit), pais: f.pais }
        : null,
    cuit: f.cuit,
    razonSocial: f.razonSocial,
    dolar: f.tipo === "E" ? (dolar ?? mep) : null,
    archivo,
  };
}

/**
 * Cargar facturas desde cualquier pantalla: soltar el PDF sobre la hoja (o elegirlo) lo lee en el navegador,
 * muestra lo que encontró y lo guarda; el panel de factura sirve para cargar a mano, editar y corregir.
 */
export function FacturaProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const guardar = useCambios();
  const navigate = useNavigate();
  const [apertura, setApertura] = useState<AperturaFactura | null>(null);
  const [soltar, setSoltar] = useState<SoltarEnPanel>({
    encima: false,
    leyendo: false,
    error: null,
  });
  const [lec, setLec] = useState<EstadoLectura | null>(null);
  const [vuelos, setVuelos] = useState<Vuelo[]>([]);
  const [volando, setVolando] = useState(false);
  const [marco, setMarco] = useState<Element | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const vez = useRef(0);
  const token = useRef(0);
  const timers = useRef<number[]>([]);
  // los listeners de la ventana leen siempre lo último
  const ahora = useRef({ apertura, lec });
  const panelUsado = useRef(false);
  if (apertura) panelUsado.current = true;
  ahora.current = { apertura, lec };

  useEffect(() => {
    setMarco(document.querySelector(".hoja-marco"));
    const quieto = window.setTimeout(cargarPiezas, 2000);
    return () => {
      clearTimeout(quieto);
      for (const t of timers.current) clearTimeout(t);
    };
  }, []);
  const luego = useCallback((ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const abrir = useCallback((base: AperturaFactura["base"]) => {
    cargarPiezas();
    vez.current += 1;
    setSoltar({ encima: false, leyendo: false, error: null });
    setApertura({ base, vez: vez.current, sesion: vez.current });
  }, []);

  /** Lee el archivo y junta lo que hace falta para decidir: las facturas, los clientes, la categoría y el MEP. */
  const analizar = useCallback(
    async (archivo: File): Promise<Analisis> => {
      const [facturas, clientes, perfiles, mep] = await Promise.all([
        qc.ensureQueryData(consultas.facturas()),
        qc.ensureQueryData(consultas.clientes()),
        qc.ensureQueryData(consultas.perfil()),
        qc.ensureQueryData(consultas.mep()).catch(() => []),
      ]);
      const datos: Datos = {
        facturas,
        clientes,
        categoria: perfiles[0]?.monotributo_categoria ?? null,
        mep: mep[0] ? { tasa: mep[0].tasa, fecha: mep[0].fecha } : null,
      };
      const bytes = new Uint8Array(await archivo.arrayBuffer());
      let lectura: Lectura;
      let noPdf = false;
      if (!esPdf(archivo.name, archivo.type, bytes)) {
        noPdf = true;
        lectura = { ...leerFactura([], null), imagen: false };
      } else {
        try {
          const c = await contenidoDePdf(bytes);
          lectura = leerFactura(c.textos, c.qr);
        } catch {
          noPdf = true;
          lectura = { ...leerFactura([], null), imagen: false };
        }
      }
      const f = lectura.f;
      const cliente = f.tipo ? clienteDe(f, facturas, clientes) : null;
      const repetida = f.tipo && f.numero ? yaCargada(facturas, f.tipo, f.numero) : null;
      return { lectura, datos, caso: casoDe(lectura, cliente, repetida), cliente, repetida, noPdf };
    },
    [qc],
  );

  /** Guarda lo leído: la pieza se va, el monto y el comprobante viajan a donde impactan y entra la factura. */
  const guardarLectura = useCallback(
    (s: EstadoLectura) => {
      const a = s.analisis;
      const f = a?.lectura.f;
      if (!a || !f?.tipo || !f.numero || !f.fecha || !f.monto) return;
      const hoyF = hoyDe();
      const nombre = a.cliente?.nombre ?? (s.alias.trim() || aliasDe(f.razonSocial ?? "", f.cuit));
      const mep = a.datos.mep?.tasa ?? null;
      const dolar = f.tipo === "E" ? (s.dolar ? String(s.dolar) : mep) : null;
      const monto = money(f.monto, f.tipo === "E" ? "USD" : "ARS");
      const { cambios } = cambiosDeNueva({
        tipo: f.tipo,
        numero: f.numero,
        fecha: f.fecha,
        cobro: hoyF,
        monto,
        descripcion: f.descripcion ?? "",
        cliente: a.cliente ? { id: a.cliente.id } : { nuevo: nombre, pais: f.pais },
        cuit: f.cuit,
        razonSocial: f.razonSocial,
        dolar,
        medio: null,
        nota: null,
        tasa: tasaIibb(a.datos.facturas),
      });
      const cobro = laMasTarde(f.fecha, hoyF);
      const aviso = `Cargaste la ${f.tipo} ${f.numero} de ${nombre}: entra a ingresos de ${nombreMes(mesDe(cobro))}`;

      // si la pantalla tiene adónde llegar (Freelance), el monto y el comprobante vuelan hasta ahí
      const de1 = rect('[data-lf="monto"]');
      const de2 = rect('[data-lf="comprobante"]');
      const a1 = rect('[data-blanco="bruto"]');
      const a2 = rect('[data-blanco="tabla"]');
      const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (de1 && de2 && a1 && a2 && !quieto) {
        const sim = f.tipo === "E" ? "US$" : "$";
        setVuelos([
          {
            id: "monto",
            x: de1.left + 108,
            y: de1.top + 4,
            dx: a1.left - de1.left - 108,
            dy: a1.top - de1.top + 30,
            contenido: <Amount money={monto} currency={sim} size="sm" sign="always" tone="up" />,
          },
          {
            id: "comprobante",
            x: de2.left + 108,
            y: de2.top + 4,
            dx: a2.left - de2.left - 108,
            dy: a2.top - de2.top + 52,
            contenido: (
              <>
                <span className="fa-tag">
                  {f.tipo} {f.numero}
                </span>
                {nombre}
              </>
            ),
          },
        ]);
        setVolando(false);
        setLec({ ...s, fase: "cerrando" });
        luego(40, () => setVolando(true));
        luego(300, () => setLec(null));
        // aterriza a los 560 ms: recién ahí cambian los números y entra la fila
        luego(600, () => void guardar(cambios, { aviso }));
        luego(1000, () => {
          setVuelos([]);
          setVolando(false);
        });
      } else {
        setLec({ ...s, fase: "cerrando" });
        luego(280, () => setLec(null));
        void guardar(cambios, { aviso });
      }
    },
    [guardar, luego],
  );

  /** Leer en la hoja: la pieza aparece (o sigue, si venía arrastrando), lee y decide. */
  const leerEnHoja = useCallback(
    async (archivo: File) => {
      const id = ++token.current;
      const desde = performance.now();
      setLec((prev) => ({
        id,
        montaje: prev?.fase === "arrastrando" ? prev.montaje : id,
        fase: "leyendo",
        archivo: archivo.name,
        desde,
        analisis: null,
        alias: "",
        dolar: null,
      }));
      let a: Analisis;
      try {
        a = await analizar(archivo);
      } catch {
        a = {
          lectura: { ...leerFactura([], null), imagen: false },
          datos: { facturas: [], clientes: [], categoria: null, mep: null },
          caso: "no-arca",
          cliente: null,
          repetida: null,
          noPdf: true,
        };
      }
      if (token.current !== id) return;
      const f = a.lectura.f;
      const alias = !a.cliente && f.razonSocial ? aliasDe(f.razonSocial, f.cuit) : "";
      setLec((s) => (s && s.id === id ? { ...s, analisis: a, alias } : s));
      const pasaron = performance.now() - desde;
      await esperar(Math.max(T_LEER - pasaron, ESPERA_MINIMA));
      if (token.current !== id) return;
      if (a.caso === "directo") {
        const s = ahora.current.lec;
        if (s && s.id === id) guardarLectura(s);
      } else setLec((s) => (s && s.id === id ? { ...s, fase: "resultado" } : s));
    },
    [analizar, guardarLectura],
  );

  /** Leer con el panel abierto: el formulario se rearma con lo que leyó, campo por campo. */
  const leerEnPanel = useCallback(
    async (archivo: File) => {
      setSoltar({ encima: false, leyendo: true, error: null });
      const a = await analizar(archivo).catch(() => null);
      if (!a || a.caso === "no-arca" || a.caso === "ajena") {
        setSoltar({
          encima: false,
          leyendo: false,
          error:
            a?.caso === "ajena"
              ? { titulo: "No es una factura tuya", texto: "Acá van las que emitís vos." }
              : {
                  titulo: "No es una factura de ARCA",
                  texto: "Elegí otro PDF o completala a mano.",
                },
        });
        return;
      }
      vez.current += 1;
      const n = vez.current;
      setApertura((ap) => ({
        vez: n,
        sesion: ap?.sesion ?? n,
        base: {
          kind: "nueva",
          prefill: prefillDe(a, archivo.name),
          lee: true,
          marcar: a.caso === "falta",
        },
      }));
      setSoltar({ encima: false, leyendo: false, error: null });
    },
    [analizar],
  );

  const leer = useCallback(
    (archivo: File) => {
      if (ahora.current.apertura?.base.kind === "nueva") void leerEnPanel(archivo);
      else if (!ahora.current.apertura) void leerEnHoja(archivo);
    },
    [leerEnHoja, leerEnPanel],
  );

  const elegirPdf = useCallback(() => input.current?.click(), []);

  const cerrarLectura = useCallback(() => {
    token.current += 1;
    setLec((s) => (s ? { ...s, fase: "cerrando" } : s));
    luego(280, () => setLec((s) => (s?.fase === "cerrando" ? null : s)));
  }, [luego]);

  // soltar el PDF: la hoja entera lo recibe (o el panel, si está abierto para cargar una)
  useEffect(() => {
    let arrastres = 0;
    const enter = (e: DragEvent) => {
      if (!conArchivo(e)) return;
      e.preventDefault();
      cargarPiezas();
      arrastres++;
      const { apertura: ap, lec: l } = ahora.current;
      if (ap?.base.kind === "nueva") setSoltar((s) => ({ ...s, encima: true }));
      else if (!ap && (!l || l.fase === "resultado")) {
        token.current += 1;
        const id = token.current;
        setLec({
          id,
          montaje: id,
          fase: "arrastrando",
          archivo: "",
          desde: 0,
          analisis: null,
          alias: "",
          dolar: null,
        });
      }
    };
    // sin esto, el navegador abre el PDF y te saca de la app
    const over = (e: DragEvent) => {
      if (conArchivo(e)) e.preventDefault();
    };
    const leave = (e: DragEvent) => {
      if (!conArchivo(e)) return;
      arrastres = Math.max(0, arrastres - 1);
      if (arrastres) return;
      setSoltar((s) => (s.encima ? { ...s, encima: false } : s));
      setLec((l) => (l?.fase === "arrastrando" ? null : l));
    };
    const drop = (e: DragEvent) => {
      if (!conArchivo(e)) return;
      e.preventDefault();
      arrastres = 0;
      const archivo = e.dataTransfer?.files[0];
      setSoltar((s) => (s.encima ? { ...s, encima: false } : s));
      if (!archivo) {
        setLec((l) => (l?.fase === "arrastrando" ? null : l));
        return;
      }
      const ap = ahora.current.apertura;
      if (ap && ap.base.kind !== "nueva") return;
      leer(archivo);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [leer]);

  // Esc cierra el resultado
  useEffect(() => {
    if (lec?.fase !== "resultado") return;
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"].fa-sheet'))
        cerrarLectura();
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [lec?.fase, cerrarLectura]);

  const valor = useMemo<Lector>(() => ({ abrir, elegirPdf, leer }), [abrir, elegirPdf, leer]);

  // ---- lo que muestra la pieza ----
  const vista = lec ? vistaDe(lec) : null;
  function vistaDe(s: EstadoLectura) {
    const a = s.analisis;
    const l = a?.lectura;
    const f = l?.f;
    const sinArca = !!a && (a.caso === "no-arca" || a.caso === "ajena");
    let filas: FilaLeida[] | null = null;
    if (a && f) {
      if (sinArca) filas = [{ k: "comprobante", label: "Comprobante", falta: true }];
      else {
        const sim = f.tipo === "E" ? "US$" : "$";
        const nombre = a.cliente?.nombre ?? (s.alias.trim() || null);
        const meta = !f.cuit
          ? (f.pais ?? undefined)
          : f.tipo === "E"
            ? (f.pais ?? undefined)
            : `${a.cliente ? "" : "Nuevo, "}CUIT ${cuitLindo(f.cuit)}`;
        filas = [
          f.numero
            ? {
                k: "comprobante",
                label: "Comprobante",
                texto: `Factura ${f.tipo} ${f.numero}`,
                meta: f.puntoDeVenta ? `Punto de venta ${f.puntoDeVenta}` : undefined,
              }
            : { k: "comprobante", label: "Comprobante", falta: true },
          f.fecha
            ? { k: "fecha", label: "Fecha", texto: fechaLarga(f.fecha) }
            : { k: "fecha", label: "Fecha", falta: true },
          nombre || f.razonSocial
            ? { k: "cliente", label: "Cliente", texto: nombre ?? f.razonSocial ?? "", meta }
            : { k: "cliente", label: "Cliente", falta: true },
          f.descripcion
            ? { k: "concepto", label: "Qué facturaste", texto: f.descripcion }
            : { k: "concepto", label: "Qué facturaste", falta: true },
          f.monto
            ? {
                k: "monto",
                label: "Monto",
                monto: money(f.monto, f.tipo === "E" ? "USD" : "ARS"),
                sim,
              }
            : { k: "monto", label: "Monto", falta: true },
        ];
      }
    }
    const qr = !a
      ? null
      : sinArca
        ? { ok: false, texto: "Sin QR de ARCA" }
        : l?.qr === "coincide"
          ? { ok: true, texto: "El QR de ARCA coincide con lo que leí" }
          : l?.qr === "distinto"
            ? { ok: false, texto: "El QR de ARCA no coincide con lo que leí" }
            : { ok: false, texto: "No se lee el QR" };
    return {
      fase: s.fase,
      archivo: s.archivo,
      letra: f?.tipo ?? "",
      sinArca,
      clienteFalta: !!l?.faltan.includes("cliente"),
      filas,
      qr,
      desde: s.desde,
      resultado:
        s.fase === "resultado" || (s.fase === "cerrando" && a && a.caso !== "directo")
          ? resultadoDe(s)
          : null,
      onCerrar: cerrarLectura,
    };
  }

  function resultadoDe(s: EstadoLectura): Resultado | null {
    const a = s.analisis;
    if (!a) return null;
    const l = a.lectura;
    const f = l.f;
    const hoyF = hoyDe();
    const nombre = a.cliente?.nombre ?? s.alias;
    const deshacerYAbrir = (base: AperturaFactura["base"]) => {
      token.current += 1;
      setLec(null);
      abrir(base);
    };
    const corregir: Boton = {
      label: "Corregir a mano",
      variant: "ghost",
      icon: "pen",
      onClick: () =>
        deshacerYAbrir({
          kind: "nueva",
          prefill: prefillDe(a, s.archivo, s.alias, s.dolar),
          marcar: true,
        }),
    };
    const guardarB: Boton = {
      label: "Guardar factura",
      variant: "primary",
      icon: "check",
      onClick: () => guardarLectura(s),
    };
    const otro: Boton = {
      label: "Elegir otro PDF",
      variant: "ghost",
      icon: "document-text",
      onClick: () => {
        cerrarLectura();
        elegirPdf();
      },
    };
    const conAsi = a.caso === "confirmar" || a.caso === "e" || a.caso === "nueva";
    const mep = a.datos.mep;
    const resumen =
      conAsi && f.tipo && f.fecha && f.monto
        ? asiQueda({
            tipo: f.tipo,
            monto: money(f.monto, f.tipo === "E" ? "USD" : "ARS"),
            dolar: f.tipo === "E" ? (s.dolar ? String(s.dolar) : (mep?.tasa ?? null)) : null,
            fecha: f.fecha,
            cobro: laMasTarde(f.fecha, hoyF),
            hoy: hoyF,
            medio: null,
            otras: a.datos.facturas,
            tasa: tasaIibb(a.datos.facturas),
            categoria: esCategoria(a.datos.categoria) ? a.datos.categoria : null,
          }).map((x) => ({ label: x.label, value: <ValorAsi l={x} /> }))
        : null;
    const rep = a.repetida;
    const comun = { resumen, alias: null, dolar: null };
    switch (a.caso) {
      case "confirmar":
      case "directo":
        return {
          ...comun,
          titulo: `Factura ${f.tipo} ${f.numero} de ${nombre}`,
          error: null,
          botones: [corregir, guardarB],
        };
      case "e": {
        const dolarArca = f.dolarArca ? formatAmount(Number(f.dolarArca), { decimals: 0 }) : null;
        const cuando = mep
          ? mep.fecha === hoyF
            ? "El MEP de hoy."
            : `El MEP del ${fechaLarga(mep.fecha).replace(/ de \d{4}$/, "")}.`
          : "";
        return {
          ...comun,
          titulo: `Factura E ${f.numero} de ${nombre}`,
          error: null,
          dolar: {
            valor: s.dolar ?? (mep ? Number(mep.tasa) : null),
            set: (v) => setLec((x) => (x ? { ...x, dolar: v } : x)),
            hint: `${cuando}${dolarArca ? ` ARCA la informa al oficial, a ${dolarArca}.` : ""}`.trim(),
          },
          botones: [corregir, guardarB],
        };
      }
      case "nueva":
        return {
          ...comun,
          titulo: `Factura ${f.tipo} ${f.numero}, de un cliente nuevo`,
          error: null,
          alias: { valor: s.alias, set: (v) => setLec((x) => (x ? { ...x, alias: v } : x)) },
          dolar:
            f.tipo === "E"
              ? {
                  valor: s.dolar ?? (mep ? Number(mep.tasa) : null),
                  set: (v) => setLec((x) => (x ? { ...x, dolar: v } : x)),
                  hint: "Si lo dejás vacío, el MEP de hoy.",
                }
              : null,
          botones: [corregir, guardarB],
        };
      case "repetida": {
        const cli = a.datos.clientes.find((c) => c.id === rep?.cliente_id)?.nombre;
        const fechaRep = rep ? fechaLarga(rep.fecha).replace(/ de \d{4}$/, "") : "";
        return {
          ...comun,
          titulo: "Esta factura ya está cargada",
          error: (
            <>
              Ya cargaste la {f.tipo} {f.numero}: {[cli, fechaRep].filter(Boolean).join(", ")}
              {rep && (
                <>
                  ,{" "}
                  <Amount
                    money={dinero(rep.monto, rep.moneda)}
                    currency={rep.moneda === "USD" ? "US$" : "$"}
                    size="sm"
                  />
                </>
              )}
              .
            </>
          ),
          botones: [
            corregir,
            {
              label: `Ver la ${f.tipo} ${f.numero}`,
              variant: "secondary",
              icon: "document-text",
              onClick: () => {
                if (!rep) return;
                void navigate({ to: "/freelance" });
                deshacerYAbrir({ kind: "factura", fila: rep });
              },
            },
          ],
        };
      }
      case "no-arca":
        return {
          ...comun,
          titulo: "No es una factura de ARCA",
          error: a.noPdf
            ? "No es un PDF. Soltá el PDF de la factura que bajaste de ARCA."
            : l.otroComprobante
              ? "Es un comprobante de ARCA, pero no una factura C ni E."
              : l.imagen
                ? "El PDF es una imagen y no tiene el QR de ARCA. Si es una factura, cargala a mano."
                : "No tiene el código de comprobante ni el QR de ARCA. Si es una factura, cargala a mano.",
          botones: [
            otro,
            {
              label: "Cargar a mano",
              variant: "secondary",
              icon: "pen",
              onClick: () => deshacerYAbrir({ kind: "nueva" }),
            },
          ],
        };
      case "ajena":
        return {
          ...comun,
          titulo: "No es una factura tuya",
          error: `La emitió el CUIT ${cuitLindo(l.emisor ?? "")}. Acá van las facturas que emitís vos.`,
          botones: [otro],
        };
      case "falta": {
        const soloCliente = l.faltan.length === 1 && l.faltan[0] === "cliente";
        const NOMBRES = {
          comprobante: "el número",
          fecha: "la fecha",
          cliente: "el cliente",
          concepto: "qué facturaste",
          monto: "el monto",
        };
        const lista = l.faltan.map((x) => NOMBRES[x]);
        const texto =
          lista.length > 1
            ? `${lista.slice(0, -1).join(", ")} y ${lista.at(-1)}`
            : (lista[0] ?? "");
        return {
          ...comun,
          titulo: soloCliente ? "Falta el cliente" : "Faltan datos",
          error: soloCliente
            ? l.imagen
              ? "El PDF es una imagen: leí el resto, pero no el CUIT. Elegí el cliente y queda."
              : "Es a consumidor final, sin CUIT. Elegí el cliente y queda."
            : `No pude leer ${texto}. Completalo a mano y queda.`,
          botones: [{ ...corregir, label: "Completar a mano", variant: "primary" }],
        };
      }
      case "distinta":
        return {
          ...comun,
          titulo: "El QR no coincide",
          error: "Lo que dice el PDF no coincide con el QR de ARCA. Revisala antes de guardarla.",
          botones: [{ ...corregir, variant: "primary" }],
        };
    }
  }

  return (
    <LectorContext.Provider value={valor}>
      {children}
      {vista &&
        marco &&
        createPortal(
          <Suspense fallback={null}>
            <LeerFactura key={lec?.montaje} {...vista} />
          </Suspense>,
          marco,
        )}
      {vuelos.map((v) => (
        <div
          key={v.id}
          className={`vuelo${volando ? " vuelo--llego" : ""}`}
          style={{
            left: v.x,
            top: v.y,
            transform: volando ? `translate(${v.dx}px, ${v.dy}px)` : "none",
          }}
          aria-hidden="true"
        >
          {v.contenido}
        </div>
      ))}
      {/* se monta la primera vez que se abre y queda, para que cierre con su animación */}
      {panelUsado.current && (
        <Suspense fallback={null}>
          <PanelFactura apertura={apertura} soltar={soltar} onCerrar={() => setApertura(null)} />
        </Suspense>
      )}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = "";
          if (archivo) leer(archivo);
        }}
      />
    </LectorContext.Provider>
  );
}
