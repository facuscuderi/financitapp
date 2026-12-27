// Arma los GIF de los mails: `node scripts/mails/gif.mjs <carpeta> [entrar|invitacion]` (necesita Chrome). A doble densidad, tres vueltas y quieto.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { abrir } from "./chrome.mjs";
import { ALTO, ANCHO, cuadro, DURA, NOMBRES } from "./escenas.mjs";

const PASO = 30; // ms por cuadro: el GIF cuenta en centésimas
const [carpeta = "public", cual] = process.argv.slice(2);
mkdirSync(carpeta, { recursive: true });
const chrome = await abrir({ ancho: ANCHO, alto: ALTO });
for (const nombre of cual ? [cual] : NOMBRES) {
  const cuadros = [];
  const duran = [];
  let antes = "";
  for (let ms = 0; ms < DURA * 1000; ms += PASO) {
    const svg = cuadro(nombre, ms / 1000);
    if (svg === antes) duran[duran.length - 1] += PASO;
    else {
      cuadros.push(await chrome.foto(svg));
      duran.push(PASO);
      antes = svg;
    }
  }
  const gif = await sharp(cuadros, { join: { animated: true } })
    .gif({ delay: duran, loop: 3, colours: 48, dither: 0, effort: 10 })
    .toBuffer();
  writeFileSync(join(carpeta, `mail-${nombre}.gif`), gif);
  console.log(`mail-${nombre}.gif: ${cuadros.length} cuadros, ${Math.round(gif.length / 1024)} kB`);
}
await chrome.cerrar();
