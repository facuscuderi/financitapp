import { basename, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, runnerImport } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { PRIVACIDAD_PUBLICA } from "./src/app/landing/publica.ts";

// Los componentes del DS no hacen nada al importarse. Dicho explícito, el barrel (`ds/index.ts`, que importa
// los CSS) deja de arrastrarlos a todos al arranque: los gráficos, el DatePicker o las ilustraciones viajan
// con la pantalla que los usa. Si un componente necesitara correr algo al importarse, sacarlo de acá.
// Lo del grupo, igual: `src/data/index.ts` lo nombra, pero al abrir la app no hace falta.
const SIN_EFECTOS =
  /\/src\/(app\/ds\/[A-Za-z]+\.tsx|data\/grupo(Cuenta)?\.ts|app\/(use)?[Gg]rupo\.ts)$/;
const sinEfectos: Plugin = {
  name: "sin-efectos",
  transform(_code, id) {
    if (SIN_EFECTOS.test(id)) return { moduleSideEffects: false };
  },
};

// La landing sale escrita en el HTML: Google y quien llega con mala señal la leen sin JS. `Marcado.tsx` corre acá, en el
// build, y su HTML va a dos lados: a landing.html, la que da el Worker en `/` sin sesión, y a `virtual:landing`, para
// mostrarla igual adentro de la app (el service worker siempre abre index.html). `/privacidad` sale igual, en privacidad.html.
const CARPETA_LANDING = "src/app/landing";
const escribir = async (cual: "html" | "privacidad") =>
  (
    await runnerImport<Record<typeof cual, () => string>>(`./${CARPETA_LANDING}/html.tsx`, {
      configFile: false,
      logLevel: "error",
      // los estilos no hacen falta para escribir el HTML
      plugins: [
        {
          name: "sin-css",
          enforce: "pre",
          resolveId: (id) => (id.endsWith(".css") ? "\0sin-css" : undefined),
          load: (id) => (id === "\0sin-css" ? "" : undefined),
        },
      ],
    })
  ).module[cual]();

/** Las páginas que se leen sin la app, y qué escribe cada una. */
const SUELTAS = new Map<string, "html" | "privacidad">([
  ["landing.html", "html"],
  ["privacidad.html", "privacidad"],
]);

const landing: Plugin = {
  name: "landing",
  resolveId: (id) => (id === "virtual:landing" ? "\0landing" : undefined),
  async load(id) {
    if (id !== "\0landing") return;
    for (const f of ["Marcado.tsx", "datos.ts", "publica.ts"])
      this.addWatchFile(resolve(CARPETA_LANDING, f));
    return `export default ${JSON.stringify(await escribir("html"))}`;
  },
  transformIndexHtml: {
    order: "pre",
    async handler(html, { filename }) {
      const cual = SUELTAS.get(basename(filename));
      if (!cual) return;
      const cuerpo = await escribir(cual);
      // con una función: un «$ 4» del texto no es un reemplazo
      return html.replace('<div id="landing"></div>', () => `<div id="landing">${cuerpo}</div>`);
    },
  },
};

/** Quien solo pasa a mirar la landing o la privacidad no se baja la app entera: ahí no se registra el service worker. */
const landingSinSW: Plugin = {
  name: "landing-sin-sw",
  enforce: "post", // después de VitePWA, que es quien lo agrega
  transformIndexHtml: {
    order: "post",
    handler(html, { filename }) {
      if (!SUELTAS.has(basename(filename))) return;
      return html.replace(/<script id="vite-plugin-pwa:register-sw"[^>]*><\/script>/, "");
    },
  },
};

// Presupuesto de carga (CLAUDE.md, «Performance»): el JS comprimido que baja antes de ver algo. El arranque es lo
// que pide index.html (la app y sus librerías); cada pantalla suma su archivo y lo que comparte con otras. La landing
// va aparte: landing.html pide solo lo suyo, sin React.
const PRESUPUESTO = { arranque: 210, pantalla: 270, landing: 30 }; // kB en gzip

const presupuesto: Plugin = {
  name: "presupuesto",
  applyToEnvironment: (env) => env.name === "client",
  generateBundle(_opciones, bundle) {
    const chunks = new Map<string, { code: string; imports: string[] }>();
    for (const c of Object.values(bundle)) if (c.type === "chunk") chunks.set(c.fileName, c);
    const kb = (archivos: Set<string>) =>
      [...archivos].reduce((t, f) => t + gzipSync(chunks.get(f)?.code ?? "").length, 0) / 1024;
    const conImports = (desde: string, sumar = new Set<string>()) => {
      if (sumar.has(desde)) return sumar;
      sumar.add(desde);
      for (const i of chunks.get(desde)?.imports ?? []) conImports(i, sumar);
      return sumar;
    };
    const entradaDe = (html: string) =>
      Object.values(bundle).find(
        (c) => c.type === "chunk" && c.isEntry && c.facadeModuleId?.endsWith(html),
      )?.fileName;
    const entrada = entradaDe("/index.html");
    const deLanding = entradaDe("/landing.html");
    if (!entrada || !deLanding) this.error("Presupuesto: falta index.html o landing.html");
    const arranque = conImports(entrada);
    const total = kb(arranque);
    const suelta = kb(conImports(deLanding));
    const pantallas = Object.values(bundle)
      .filter(
        (c) =>
          c.type === "chunk" && /\/src\/app\/pages\/[A-Z]\w+\.tsx$/.test(c.facadeModuleId ?? ""),
      )
      .map((c) => ({ nombre: c.name, kb: kb(conImports(c.fileName, new Set(arranque))) }))
      .sort((a, b) => b.kb - a.kb);
    const peor = pantallas[0];
    const linea = `Presupuesto de carga (gzip): arranque ${total.toFixed(0)} de ${PRESUPUESTO.arranque} kB; la pantalla más pesada, ${peor?.nombre} con ${peor?.kb.toFixed(0)} de ${PRESUPUESTO.pantalla} kB; la landing ${suelta.toFixed(0)} de ${PRESUPUESTO.landing} kB`;
    if (
      total > PRESUPUESTO.arranque ||
      (peor && peor.kb > PRESUPUESTO.pantalla) ||
      suelta > PRESUPUESTO.landing
    )
      this.warn(`${linea}. ¡Se pasó! Ver «Performance» en CLAUDE.md.`);
    else this.info(linea);
  },
};

export default defineConfig({
  plugins: [
    react(),
    sinEfectos,
    landing,
    presupuesto,
    cloudflare(),
    // PWA instalable. El service worker guarda solo la app (JS, CSS, fuentes, íconos) para abrir al instante;
    // nada de Supabase ni de /api: los datos siempre van a la red. Solo en el entorno del cliente, no en el Worker.
    ...VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "favicon-48.png", "apple-touch-icon.png"],
      manifest: {
        name: "Financitapp",
        short_name: "Financitapp",
        description: "Cuánto te queda cada mes.",
        lang: "es-AR",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#F6F5F2",
        theme_color: "#F6F5F2",
        icons: [
          { src: "/pwa-192.png?v=3", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png?v=3", sizes: "512x512", type: "image/png" },
          {
            src: "/pwa-maskable-512.png?v=3",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Nombre de la copia guardada. Cambiarlo hace que todos la bajen de cero y borra la anterior: es la salida si
        // quedó algo roto adentro (22/12/2026: un archivo guardado como HTML dejaba la app en blanco al refrescar;
        // 25/12/2026: la landing guardada en lugar de la app).
        cacheId: "financitapp-3",
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
        // los decodificadores de pdf.js (JPEG 2000 y JBIG2) solo sirven para PDFs escaneados: se bajan si hacen falta
        globIgnores: [
          "**/pdfjs-openjpeg*",
          "**/pdfjs-jbig2*",
          // las páginas sueltas, su JS (`main` si son dos) y la imagen para compartir: en la app va pages/Landing.tsx
          "landing.html",
          "privacidad.html",
          "assets/landing-*",
          "assets/main-*",
          "compartir.png",
          "mail-logo.png",
          // lo baja el service worker al instalarse, no la copia de la app
          "avisos-sw.js",
        ],
        // Los avisos push (public/avisos-sw.js). Si cambia ese archivo, subir la versión: sin eso, a los que ya tienen la app
        // instalada les podría quedar el viejo.
        importScripts: ["/avisos-sw.js?v=1"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/(privacidad|robots\.txt|sitemap\.xml|compartir\.png|mail-logo\.png|mail-[a-z]+\.gif|avisos-sw\.js)$/,
        ],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }).map((p): Plugin => ({ ...p, applyToEnvironment: (env) => env.name === "client" })),
    landingSinSW,
  ],
  // Dos entradas: la app y la landing suelta, y la privacidad cuando esté publicada. Solo para el navegador, el Worker tiene
  // la suya.
  environments: {
    client: {
      build: {
        rolldownOptions: {
          input: {
            index: "index.html",
            landing: "landing.html",
            ...(PRIVACIDAD_PUBLICA && { privacidad: "privacidad.html" }),
          },
        },
      },
    },
  },
  build: {
    // Lo único que pasa de 500 kB es pdf.js (unpdf), que baja solo al leer una factura. La app la cuida el presupuesto.
    chunkSizeWarningLimit: 1400,
    // Un solo CSS, en el orden de siempre: partido por pantalla, el del Shell quedaría antes que el de las pantallas
    // y los empates de especificidad se darían vuelta (`.sec__head` contra `.movs-cabeza`). Pesa 18 kB comprimido.
    cssCodeSplit: false,
    rolldownOptions: {
      output: {
        // Las librerías del arranque, cada una en su archivo: cambian poco, así que entre deploys el navegador las
        // reusa y solo baja el código de la app. Solo las que se usan siempre: un grupo arrastra al arranque todo
        // lo que agarra (unpdf o jsQR acá dejarían de bajar recién cuando se leen facturas).
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "supabase", test: /node_modules[\\/]@supabase[\\/]/ },
            { name: "tanstack", test: /node_modules[\\/]@tanstack[\\/]/ },
          ],
        },
      },
    },
  },
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
  },
});
