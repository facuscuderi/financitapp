// Los dibujos animados de los mails: un sobre que se abre y la carta que sale, armada con piezas de la app. Mismo trazo que las
// ilustraciones del design system (1,5; 2 lo activo; un solo acento), pero cada cuadro sale de `t`, porque un mail no anima: va en GIF.
// Empieza y termina con la carta completa: Outlook muestra solo el primer cuadro, y el GIF se queda quieto en el último.

export const ANCHO = 560;
export const ALTO = 360;
/** Lo que dura una vuelta, en segundos. */
export const DURA = 7;

const TEMAS = {
  // la portada es oscura en los dos temas del correo: Gmail da vuelta los colores del texto, pero no los de una imagen
  oscuro: {
    fondo: "#1A1917",
    sobre: "#23221F",
    dentro: "#121110",
    trazo: "#4A463F",
    tinta: "#F2F0EB",
    pista: "#3A3733",
  },
  claro: {
    fondo: "#EEEDE8",
    sobre: "#FFFFFF",
    dentro: "#E2E0DA",
    trazo: "#CFCCC4",
    tinta: "#1C1B18",
    pista: "#CFCCC4",
  },
};
const CARTA = {
  papel: "#FFFFFF",
  borde: "#E2E0DA",
  linea: "#E9E7E1",
  trazo: "#CFCCC4",
  tinta: "#1C1B18",
  tinta2: "#57534C",
  tinta3: "#6E6A63",
};
const COBALTO = "#2346E8";

const limitar = (x) => Math.min(1, Math.max(0, x));
const sale = (x) => 1 - (1 - x) ** 3;
const entraYSale = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
/** Cuánto va de algo que empieza en `desde` y dura `dura`, de 0 a 1. */
const va = (t, desde, dura, curva = sale) => curva(limitar((t - desde) / dura));
const n = (x) => Number(x.toFixed(2));
const miles = (x) => String(Math.round(x)).replace(/\B(?=(\d{3})+$)/g, ".");

const tramo = (cx, cy, r, i, gap = 7) => {
  const a = (g) => ((-90 + g) * Math.PI) / 180;
  const p = (g) => `${n(cx + r * Math.cos(a(g)))} ${n(cy + r * Math.sin(a(g)))}`;
  return `M${p(i * 60 + gap)}A${r} ${r} 0 0 1 ${p((i + 1) * 60 - gap)}`;
};
const anillo = (cx, cy, r, sw, pista, tinta, lleno) =>
  Array.from({ length: 6 }, (_, i) => {
    const d = tramo(cx, cy, r, i);
    return `<path d="${d}" stroke="${pista}" stroke-width="${sw}" stroke-linecap="butt"/><path d="${d}" stroke="${tinta}" stroke-width="${sw}" stroke-linecap="butt" opacity="${n(lleno(i))}"/>`;
  }).join("");
const texto = (x, y, s, { c, t = 12, w = 400, fin = false, o = 1, e = 0 }) =>
  `<text x="${x}" y="${n(y)}" fill="${c}" stroke="none" font-size="${t}" font-weight="${w}" letter-spacing="${e}em" opacity="${n(o)}"${fin ? ' text-anchor="end"' : ""}>${s}</text>`;
/** El visto: `o` lo que ya se ve del círculo y `d` lo que ya se dibujó. */
const visto = (cx, cy, r, o, d) =>
  o <= 0
    ? ""
    : `<g transform="translate(${cx} ${cy}) scale(${n(0.6 + 0.4 * o)})" opacity="${n(o)}"><circle r="${r}" fill="${COBALTO}"/><path d="M${n(-0.38 * r)} ${n(0.03 * r)}L${n(-0.1 * r)} ${n(0.31 * r)}L${n(0.4 * r)} ${n(-0.29 * r)}" stroke="#fff" stroke-width="${n(Math.max(1.5, r * 0.15))}" pathLength="100" stroke-dasharray="${n(100 * d)} 200"/></g>`;

const X = 158;
const FIN = 402;

/** Entrar: tu mes, que se arma mientras sale. `t` va desde que la carta empieza a salir. */
function mes(t) {
  const filas = [
    ["Alquiler", 640000],
    ["Vuelo a Bariloche", 82733],
    ["Fiambrería La Nonna", 9800],
  ];
  const c = CARTA;
  return [
    texto(X + 22, 92, "Diciembre", { c: c.tinta3, w: 500 }),
    texto(X + 22, 120, `$ ${miles(1218430 * va(t, 0.35, 0.9))}`, {
      c: c.tinta,
      t: 22,
      w: 600,
      e: -0.015,
    }),
    anillo(FIN - 40, 104, 17, 4.5, c.linea, c.tinta, (i) =>
      i < 4 ? va(t, 0.5 + i * 0.13, 0.2) : 0,
    ),
    `<path d="M${X + 22} 138.5H${FIN - 22}" stroke="${c.linea}"/>`,
    ...filas.map(([q, m], i) => {
      const o = va(t, 0.95 + i * 0.18, 0.35);
      const y = 161 + i * 25 + 5 * (1 - o);
      return (
        texto(X + 22, y, q, { c: c.tinta2, t: 12.5, o }) +
        texto(FIN - 22, y, `−$ ${miles(m)}`, { c: c.tinta2, t: 12.5, o, fin: true })
      );
    }),
    visto(FIN, 60, 17, va(t, 1.75, 0.25), va(t, 1.9, 0.3)),
  ].join("");
}

/** La invitación: los tres pasos de crear la cuenta, que se van tildando y llenan el anillo. */
function cuenta(t) {
  const c = CARTA;
  const pasos = ["Tu nombre", "Tu passkey", "Con qué pagás"];
  const hecho = (i) => va(t, 0.75 + i * 0.45, 0.25);
  return [
    texto(X + 22, 92, "Financitapp", { c: c.tinta3, w: 500 }),
    texto(X + 22, 120, "Tu cuenta", { c: c.tinta, t: 22, w: 600, e: -0.015 }),
    anillo(FIN - 40, 104, 17, 4.5, c.linea, c.tinta, (i) => hecho(i / 2)),
    `<path d="M${X + 22} 138.5H${FIN - 22}" stroke="${c.linea}"/>`,
    ...pasos.map((q, i) => {
      const y = 161 + i * 25;
      return (
        texto(X + 22, y, q, { c: c.tinta2, t: 12.5 }) +
        `<circle cx="${FIN - 31}" cy="${y - 4}" r="8" stroke="${c.trazo}"/>` +
        visto(FIN - 31, y - 4, 9, hecho(i), va(t, 0.85 + i * 0.45, 0.25))
      );
    }),
  ].join("");
}

const ESCENAS = { entrar: mes, invitacion: cuenta };
export const NOMBRES = Object.keys(ESCENAS);

/** Un cuadro. La carta completa, baja, el sobre se cierra, alguien toca el sello, y todo de vuelta. */
export function cuadro(escena, t, tema = "oscuro") {
  const k = TEMAS[tema];
  const SALE = 2.45;
  const baja = va(t, 0.7, 0.55, entraYSale);
  const sube = va(t, SALE, 0.75);
  const y = 196 * (baja - sube);
  const cierra = va(t, 1.15, 0.3, entraYSale) - va(t, 2.2, 0.32, entraYSale);
  const punta = 116 + 184 * cierra;
  const sello = va(t, 1.45, 0.2) * (1 - va(t, 2.18, 0.14));
  const toque = 1 - 0.14 * (va(t, 1.98, 0.1) - va(t, 2.1, 0.1));
  // la carta entra con lo suyo puesto y sale en blanco
  const contenido = ESCENAS[escena](t < 1.3 ? 99 : t - SALE);
  const solapa = `<path d="M128 206L280 ${n(punta)}L432 206" fill="${cierra > 0.5 ? k.sobre : k.dentro}" stroke="${k.trazo}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}" viewBox="0 0 ${ANCHO} ${ALTO}" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" font-family="'Schibsted Grotesk'">
<rect width="${ANCHO}" height="${ALTO}" fill="${k.fondo}"/>
<g transform="translate(28 24) scale(.6875)">${anillo(24, 24, 15, 5, k.pista, k.tinta, (i) => (i < 4 ? 1 : 0))}</g>
${texto(68, 47.5, "financitapp", { c: k.tinta, t: 21, w: 600, e: -0.03 })}
<g transform="translate(0 40)">
<path d="M128 206H432V400H128Z" fill="${k.dentro}"/>
${cierra <= 0.5 ? solapa : ""}
<g transform="translate(0 ${n(y)})"><rect x="${X}" y="60" width="${FIN - X}" height="300" rx="12" fill="${CARTA.papel}"/>${contenido}</g>
<path d="M128 206L280 300L432 206V400H128Z" fill="${k.sobre}" stroke="${k.trazo}"/>
${cierra > 0.5 ? solapa : ""}
${sello > 0 ? `<g transform="translate(280 ${n(punta - 14)}) scale(${n(toque * (0.6 + 0.4 * sello))})" opacity="${n(sello)}"><circle r="20" fill="${COBALTO}"/><path d="M-7.5 0H7M1.5 -5.5L7 0L1.5 5.5" stroke="#fff" stroke-width="2"/></g>` : ""}
</g>
</svg>`;
}
