import { createContext, useContext } from "react";
import type { Fila } from "../../data";
import type { Fecha } from "../../domain";

/** Lo que el panel trae completo de un PDF (o de la lectura que no cerró, para corregir a mano). */
export interface Prefill {
  tipo: "C" | "E";
  numero: number | null;
  fecha: Fecha | null;
  /** En la moneda de la factura. */
  monto: number | null;
  concepto: string;
  /** El cliente que ya existe. */
  cliente: string | null;
  /** Un cliente nuevo que sale del PDF: se crea al guardar la factura. */
  clienteNuevo: { nombre: string; pais: string | null } | null;
  cuit: string | null;
  razonSocial: string | null;
  dolar: number | null;
  /** El archivo de donde salió. */
  archivo: string;
}

/** Qué abre el panel de factura; `vez` cambia en cada apertura y el formulario arranca de cero. */
export interface AperturaFactura {
  /** Cambia con cada lectura: el formulario se rearma con lo leído. */
  vez: number;
  /** Cambia solo al abrir el panel: mientras siga abierto, el panel no vuelve a entrar. */
  sesion: number;
  base:
    | {
        kind: "nueva";
        prefill?: Prefill;
        /** Marca lo que falta apenas abre (completar a mano). */
        marcar?: boolean;
        /** Los campos entran de a uno: se acaba de leer el PDF con el panel abierto. */
        lee?: boolean;
      }
    | { kind: "factura"; fila: Fila<"facturas"> };
}

/** El PDF arriba del panel abierto: arrastrando encima, leyendo, leído o con un error. */
export interface SoltarEnPanel {
  encima: boolean;
  leyendo: boolean;
  error: { titulo: string; texto: string } | null;
}

export interface Lector {
  /** Abre el panel: nueva factura o una que ya está. */
  abrir: (base: AperturaFactura["base"]) => void;
  /** Elegir un PDF con el selector de archivos: con el panel abierto lo completa; si no, lo lee en la hoja. */
  elegirPdf: () => void;
  /** Leer un archivo (el selector o soltarlo). */
  leer: (archivo: File) => void;
}

export const LectorContext = createContext<Lector | null>(null);

/** Cargar, editar y leer facturas desde cualquier pantalla. */
export function useLector(): Lector {
  const l = useContext(LectorContext);
  if (!l) throw new Error("useLector fuera de <FacturaProvider>");
  return l;
}
