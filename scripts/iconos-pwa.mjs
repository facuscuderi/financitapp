// Exporta los íconos de la PWA (iOS y Android) desde el anillo «Cuotas» del logo: tinta sobre papel,
// 6 tramos con 4 pagados, misma geometría que src/app/ds/Logo.tsx (radio 15, trazo 5, cortes de 14°).
// Uso: node scripts/iconos-pwa.mjs  →  public/pwa-192.png, pwa-512.png (también maskable) y apple-touch-icon.png
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const PAPEL = "#F6F5F2"; // fondo de la app en claro (gris 50)
const TINTA = "#1C1B18"; // texto (gris 900); los tramos pendientes, la misma tinta al 22 %

/** SVG del ícono: el anillo centrado en un lienzo de `lado` unidades del de 48 (más lado = más aire). */
function svg(lado) {
  const c = 24;
  const r = 15;
  const corte = 7;
  const tramos = Array.from({ length: 6 }, (_, i) => {
    const a0 = ((-90 + i * 60 + corte) * Math.PI) / 180;
    const a1 = ((-90 + (i + 1) * 60 - corte) * Math.PI) / 180;
    const p = (a) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`;
    const op = i < 4 ? "" : ' stroke-opacity="0.22"';
    return `<path d="M${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}"${op}/>`;
  }).join("");
  const o = (48 - lado) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${o} ${o} ${lado} ${lado}">
<rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill="${PAPEL}"/>
<g fill="none" stroke="${TINTA}" stroke-width="5">${tramos}</g></svg>`;
}

// El anillo (35 de diámetro con el trazo) ocupa el 55 % del ícono: entra holgado en la zona segura
// del maskable (círculo del 80 %) y en la máscara redondeada de iOS.
const NORMAL = svg(64);

const salidas = [
  ["public/pwa-192.png", 192],
  ["public/pwa-512.png", 512],
  ["public/apple-touch-icon.png", 180],
];

for (const [archivo, px] of salidas) {
  const png = await sharp(Buffer.from(NORMAL), { density: (72 * px) / 64 })
    .resize(px, px)
    .png({ compressionLevel: 9 })
    .toBuffer();
  await writeFile(archivo, png);
  console.log(archivo, px);
}
