import { type CSSProperties, useState } from "react";
import marcas from "./marcas/marcas.json";
import { cx } from "./util";

// Logos de bancos, billeteras, tarjetas e inversiones (webp de 96 px, fuentes en marcas.json). Como archivos y
// no en base64 dentro del JS (`?no-inline`): no pesan en el arranque y el service worker los guarda.
const files = import.meta.glob<string>("./marcas/*.webp", {
  eager: true,
  query: "?no-inline",
  import: "default",
});

interface BrandInfo {
  id: string;
  name: string;
  group: string;
  src: string;
}

const BRANDS: Record<string, BrandInfo> = {};
for (const m of marcas as Array<{ id: string; nombre: string; grupo: string }>) {
  const src = files[`./marcas/${m.id}.webp`];
  if (src) BRANDS[m.id] = { id: m.id, name: m.nombre, group: m.grupo, src };
}

export const brands = Object.values(BRANDS).map(({ id, name, group }) => ({ id, name, group }));

export interface BrandProps {
  /** Una de `brands` (mercadopago, santander, visa, balanz…). */
  id?: string;
  /** Para lectores de pantalla y para la inicial cuando no hay logo. */
  name?: string;
  /** Imagen de afuera (una cripto, una acción); le gana al logo propio. */
  src?: string;
  /** 24 por defecto; 18 en filas de tabla, 20 en grupos, 32 en formularios, 40 en encabezados. */
  size?: number;
  /** Si al lado ya está el nombre escrito. */
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** El ícono de la app del banco o la billetera; sin logo, la inicial sobre gris. */
export function Brand({ id, name, src, size = 24, decorative, className, style }: BrandProps) {
  const b = id ? BRANDS[id] : undefined;
  // una imagen de afuera que no carga (un ticker sin logo) queda en la inicial, no en una imagen rota
  const [rota, setRota] = useState<string | null>(null);
  const img = (src && src !== rota ? src : undefined) || b?.src;
  const label = name || b?.name || "";
  return (
    <span
      className={cx("fa-brand", !img && "fa-brand--inicial", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.46), ...style }}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      {img ? (
        <img
          src={img}
          alt=""
          width={size}
          height={size}
          draggable={false}
          onError={() => src && setRota(src)}
        />
      ) : (
        (label.trim().charAt(0) || "?").toUpperCase()
      )}
    </span>
  );
}

/** Marca como id (`'santander'`) o como objeto, para Table y Select. */
export type BrandRef = string | { id?: string; name?: string; src?: string };

export function brandOf(b: BrandRef | null | undefined, size: number) {
  if (!b) return null;
  const o = typeof b === "string" ? { id: b } : b;
  return <Brand id={o.id} name={o.name} src={o.src} size={size} decorative />;
}

const LETRAS = "abcdefghijklmnopqrstuvwxyzáéíóúüñ0123456789";
const ALIAS: Record<string, string> = {
  master: "mastercard",
  amex: "amex",
  bna: "nacion",
  mp: "mercadopago",
};

/** Reconoce la marca por el nombre de un medio ("Visa Galicia" → visa: una tarjeta muestra su red). */
export function marca(nombre: string | null | undefined): string | null {
  const s = String(nombre ?? "").toLowerCase();
  if (!s) return null;
  const en = (n: string) => {
    let i = s.indexOf(n);
    while (i >= 0) {
      const a = s[i - 1];
      const z = s[i + n.length];
      if ((!a || !LETRAS.includes(a)) && (!z || !LETRAS.includes(z))) return true;
      i = s.indexOf(n, i + 1);
    }
    return false;
  };
  const ids: string[] = [];
  for (const k in ALIAS) {
    const id = ALIAS[k];
    if (id && en(k)) ids.push(id);
  }
  for (const b of brands) if (en(b.name.toLowerCase()) && !ids.includes(b.id)) ids.push(b.id);
  const red = ids.find((id) => BRANDS[id]?.group === "Tarjetas");
  return red || (ids.length === 1 ? (ids[0] ?? null) : null);
}
