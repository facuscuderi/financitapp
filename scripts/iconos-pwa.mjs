// Exporta los íconos de la app desde public/favicon.svg, el único dibujo: anillo blanco sobre recuadro negro.
// Uso: node scripts/iconos-pwa.mjs  →  los PNG de public/. Si cambia el dibujo, subir el ?v de index.html y vite.config.ts.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const favicon = await readFile("public/favicon.svg", "utf8");

/** El mismo dibujo con el negro hasta el borde, para donde el sistema recorta. `lado`: del lienzo; más lado = más aire. */
function sinEsquinas(lado = 48) {
  const o = (48 - lado) / 2;
  const svg = favicon
    .replace('viewBox="0 0 48 48"', `viewBox="${o} ${o} ${lado} ${lado}"`)
    .replace(/<rect [^>]*fill/, `<rect x="${o}" y="${o}" width="${lado}" height="${lado}" fill`);
  if (/ rx=/.test(svg)) throw new Error("El recuadro de favicon.svg cambió: revisar sinEsquinas");
  return svg;
}

const salidas = [
  // navegadores que no leen el SVG
  ["public/favicon-48.png", 48, favicon],
  ["public/pwa-192.png", 192, favicon],
  ["public/pwa-512.png", 512, favicon],
  // iOS redondea las esquinas solo, casi con el mismo radio del favicon
  ["public/apple-touch-icon.png", 180, sinEsquinas()],
  // Android recorta, a veces en círculo: el anillo va al 60 % para que le quede aire
  ["public/pwa-maskable-512.png", 512, sinEsquinas(60)],
];

for (const [archivo, px, svg] of salidas) {
  const png = await sharp(Buffer.from(svg), { density: 72 * Math.ceil(px / 48) })
    .resize(px, px)
    .png({ compressionLevel: 9 })
    .toBuffer();
  await writeFile(archivo, png);
  console.log(archivo, px);
}
