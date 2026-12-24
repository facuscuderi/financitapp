/**
 * La lente de vidrio líquido de la barra del teléfono (`TabBar`): agranda lo que tiene debajo y, contra el borde,
 * lo curva y separa los colores, como en iOS. Safari no aplica un filtro SVG a lo que hay detrás de un elemento, así
 * que se dibuja píxel por píxel en un canvas: se lee la barra ya dibujada (`Fuente`) y se la muestrea corrida.
 */

export type Rgb = [number, number, number];

/** La barra dibujada una vez, con los íconos y los textos en su lugar y sin fondo. */
export interface Fuente {
  /** RGBA con el color ya multiplicado por la opacidad. */
  px: Uint8ClampedArray;
  ancho: number;
  alto: number;
  /** Píxeles por cada px de CSS. */
  escala: number;
  /** Aire alrededor de la barra, en px de CSS. */
  margen: number;
}

export interface Lente {
  /** Centro de la lente en la barra, y su tamaño, en px de CSS. */
  cx: number;
  ancho: number;
  alto: number;
  /** 0 = apoyada (no se nota), 1 = levantada. */
  fuerza: number;
  barra: { ancho: number; alto: number };
  /** El tono de la barra y el de la página que se ve por afuera de ella. */
  tono: Rgb;
  pagina: Rgb;
  /** Luz del borde de la barra, de 0 a 1. */
  luz: number;
  /** Cuánto se marca el contorno de la lente, de 0 a 1. */
  contorno: number;
}

/** Cuánto agranda. */
const AUMENTO = 1.15;
/** Ancho del borde curvo, en px. */
const BISEL = 14;
/** Cuánto corre el borde lo que hay adentro (lo trae del centro) y lo de afuera de la barra (lo mete en la lente). */
const CORRE = 13;
const CORRE_AFUERA = 8.2;
/** Arriba y abajo corre menos: ahí solo se ve el borde de la barra, no los textos dados vuelta. */
const ACHATA = 0.5;
/** El rojo dobla menos que el azul: por eso se ven los colores. */
const CANAL = [0.84, 1, 1.16] as const;
/** Opacidad de la página que se ve por el borde. */
const AFUERA = 0.94;

/**
 * Dibuja la lente en `out` (RGBA de `w` por `h` píxeles), con su centro en el centro. Corre en cada cuadro mientras el
 * dedo está apoyado: por eso no arma objetos y saltea lo que no hace falta (el medio, sin curva; el vidrio, vacío).
 */
export function dibujarLente(
  out: Uint8ClampedArray,
  w: number,
  h: number,
  escala: number,
  f: Fuente,
  l: Lente,
): void {
  const { px, ancho: fw } = f;
  const fila = fw * 4;
  const maxX = fw - 1;
  const maxY = f.alto - 1;
  const { cx, fuerza, luz, tono, pagina } = l;
  const r = l.alto / 2;
  const recto = Math.max(l.ancho / 2 - r, 0);
  const R = l.barra.alto / 2;
  const medio = l.barra.ancho / 2;
  const barraRecto = medio - R;
  const achica = 1 / (1 + (AUMENTO - 1) * fuerza);
  const afueraDe = (r + 0.5 / escala) ** 2;
  for (let j = 0, o = 0; j < h; j++) {
    const y = (j + 0.5 - h / 2) / escala;
    for (let i = 0; i < w; i++, o += 4) {
      const x = (i + 0.5 - w / 2) / escala;
      const ax = (x < 0 ? -x : x) - recto;
      const qx = ax <= 0 ? 0 : x < 0 ? -ax : ax;
      const cuadrado = qx * qx + y * y;
      if (cuadrado >= afueraDe) {
        out[o + 3] = 0;
        continue;
      }
      const largo = Math.sqrt(cuadrado);
      const borde = r - largo; // cuánto falta para el borde
      const t = borde < BISEL ? (1 - Math.max(borde, 0) / BISEL) * fuerza : 0;
      const nx = largo ? qx / largo : 0;
      const ny = largo ? y / largo : 0;
      // en el medio los tres colores salen del mismo lugar
      const corre = t > 0 ? CORRE * t * t * Math.sqrt(Math.sqrt(t)) : 0;
      const afuera = CORRE_AFUERA * t;
      // el borde de la barra solo se ve si, corrido, el punto llega hasta ahí
      const ex = Math.max(Math.abs(cx + x - medio) - barraRecto, 0);
      const alcance = R - 2 - afuera * 1.16;
      const mira = t > 0 && (alcance < 0 || ex * ex + y * y > alcance * alcance);
      let opaco = 0;
      let c0 = 0;
      let c1 = 0;
      let c2 = 0;
      for (let c = 0; c < 3; c++) {
        const k = CANAL[c] as number;
        let fondo = tono[c] as number;
        let a = 0;
        if (mira) {
          // el borde de la barra, visto a través del vidrio
          const bx = Math.max(Math.abs(cx + x + nx * afuera * k - medio) - barraRecto, 0);
          const by = y + ny * afuera * k;
          const d = Math.sqrt(bx * bx + by * by) - R;
          const fuera = d <= -0.5 ? 0 : d >= 0.5 ? 1 : d + 0.5;
          const cerca = d + 0.6;
          const brillo = cerca > -2 && cerca < 2 ? Math.exp(-2 * cerca * cerca) * luz * fuerza : 0;
          a = 1 - (1 - fuera * AFUERA) * (1 - brillo);
          fondo += ((pagina[c] as number) - fondo) * fuera;
          fondo += (255 - fondo) * brillo;
        }
        // lo que hay en la barra, entre los cuatro píxeles más cercanos
        const u = (cx + x * achica - nx * corre * k + f.margen) * f.escala - 0.5;
        const v = (R + y * achica - ny * corre * k * ACHATA + f.margen) * f.escala - 0.5;
        let tinta = 0;
        let color = 0;
        if (u >= 0 && v >= 0 && u < maxX && v < maxY) {
          const x0 = u | 0;
          const y0 = v | 0;
          const p = y0 * fila + x0 * 4;
          const q = p + fila;
          const a0 = px[p + 3] as number;
          const a1 = px[p + 7] as number;
          const a2 = px[q + 3] as number;
          const a3 = px[q + 7] as number;
          if (a0 + a1 + a2 + a3 > 0) {
            const dx = u - x0;
            const dy = v - y0;
            const w0 = (1 - dx) * (1 - dy);
            const w1 = dx * (1 - dy);
            const w2 = (1 - dx) * dy;
            const w3 = dx * dy;
            tinta = (a0 * w0 + a1 * w1 + a2 * w2 + a3 * w3) / 255;
            color =
              (px[p + c] as number) * w0 +
              (px[p + 4 + c] as number) * w1 +
              (px[q + c] as number) * w2 +
              (px[q + 4 + c] as number) * w3;
          }
        }
        const valor = color + fondo * (1 - tinta);
        if (c === 0) c0 = valor;
        else if (c === 1) c1 = valor;
        else c2 = valor;
        const cubre = 1 - (1 - a) * (1 - tinta);
        if (cubre > opaco) opaco = cubre;
        // en el medio, si no hay nada para el rojo tampoco para los otros dos
        if (t === 0 && tinta === 0) break;
      }
      if (borde >= 4) {
        if (opaco === 0) {
          out[o + 3] = 0;
          continue;
        }
        const resto = 1 - opaco;
        out[o] = (c0 - (tono[0] as number) * resto) / opaco;
        out[o + 1] = (c1 - (tono[1] as number) * resto) / opaco;
        out[o + 2] = (c2 - (tono[2] as number) * resto) / opaco;
        out[o + 3] = 255 * opaco;
        continue;
      }
      // el contorno: una línea fina oscura y, adentro, la luz que agarra el canto de arriba y el de abajo
      const linea = (borde >= 1.1 ? 0 : borde <= 0.1 ? 1 : 1.1 - borde) * l.contorno * fuerza;
      const canto = Math.exp(-3 * (borde - 1.5) * (borde - 1.5)) * ny * ny * luz * 0.7 * fuerza;
      const resto = (1 - opaco) * (1 - canto) * (1 - linea);
      const total = 1 - resto;
      const cubre = Math.min(borde * escala + 0.5, 1);
      out[o + 3] = 255 * cubre * total;
      if (total <= 0) continue;
      // con un solo valor de opacidad por píxel, el color se despeja contra el tono de la barra
      out[o] = ((c0 + (255 - c0) * canto) * (1 - linea) - (tono[0] as number) * resto) / total;
      out[o + 1] = ((c1 + (255 - c1) * canto) * (1 - linea) - (tono[1] as number) * resto) / total;
      out[o + 2] = ((c2 + (255 - c2) * canto) * (1 - linea) - (tono[2] as number) * resto) / total;
    }
  }
}

/** Un resorte sin rebote: va hacia `a` y llega sin pasarse. `w` es la velocidad (más alto, más rápido). */
export function resorte(s: { x: number; v: number }, a: number, w: number, dt: number): void {
  const d = s.x - a;
  const c = s.v + w * d;
  const e = Math.exp(-w * dt);
  s.x = a + (d + c * dt) * e;
  s.v = (s.v - w * c * dt) * e;
}

/** El contorno de una cápsula centrada en (cx, cy), para `clip-path: path()`. */
export function capsula(cx: number, cy: number, ancho: number, alto: number): string {
  const r = alto / 2;
  const m = Math.max(ancho / 2 - r, 0);
  const n = (v: number) => v.toFixed(2);
  return `M${n(cx - m)} ${n(cy - r)}H${n(cx + m)}A${n(r)} ${n(r)} 0 0 1 ${n(cx + m)} ${n(cy + r)}H${n(cx - m)}A${n(r)} ${n(r)} 0 0 1 ${n(cx - m)} ${n(cy - r)}Z`;
}
