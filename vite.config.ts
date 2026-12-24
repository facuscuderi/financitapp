import { gzipSync } from "node:zlib";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Los componentes del DS no hacen nada al importarse. Dicho explícito, el barrel (`ds/index.ts`, que importa
// los CSS) deja de arrastrarlos a todos al arranque: los gráficos, el DatePicker o las ilustraciones viajan
// con la pantalla que los usa. Si un componente necesitara correr algo al importarse, sacarlo de acá.
const dsSinEfectos: Plugin = {
  name: "ds-sin-efectos",
  transform(_code, id) {
    if (/\/src\/app\/ds\/[A-Za-z]+\.tsx$/.test(id)) return { moduleSideEffects: false };
  },
};

// Presupuesto de carga (CLAUDE.md, «Performance»): el JS comprimido que baja antes de ver algo. El arranque es lo
// que pide index.html (la app y sus librerías); cada pantalla suma su archivo y lo que comparte con otras.
const PRESUPUESTO = { arranque: 210, pantalla: 270 }; // kB en gzip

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
    const entrada = Object.values(bundle).find((c) => c.type === "chunk" && c.isEntry);
    if (!entrada) return;
    const arranque = conImports(entrada.fileName);
    const total = kb(arranque);
    const pantallas = Object.values(bundle)
      .filter(
        (c) =>
          c.type === "chunk" && /\/src\/app\/pages\/[A-Z]\w+\.tsx$/.test(c.facadeModuleId ?? ""),
      )
      .map((c) => ({ nombre: c.name, kb: kb(conImports(c.fileName, new Set(arranque))) }))
      .sort((a, b) => b.kb - a.kb);
    const peor = pantallas[0];
    const linea = `Presupuesto de carga (gzip): arranque ${total.toFixed(0)} de ${PRESUPUESTO.arranque} kB; la pantalla más pesada, ${peor?.nombre} con ${peor?.kb.toFixed(0)} de ${PRESUPUESTO.pantalla} kB`;
    if (total > PRESUPUESTO.arranque || (peor && peor.kb > PRESUPUESTO.pantalla))
      this.warn(`${linea}. ¡Se pasó! Ver «Performance» en CLAUDE.md.`);
    else this.info(linea);
  },
};

export default defineConfig({
  plugins: [
    react(),
    dsSinEfectos,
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
        // quedó algo roto adentro (22/12/2026: un archivo guardado como HTML dejaba la app en blanco al refrescar).
        cacheId: "financitapp-2",
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
        // los decodificadores de pdf.js (JPEG 2000 y JBIG2) solo sirven para PDFs escaneados: se bajan si hacen falta
        globIgnores: ["**/pdfjs-openjpeg*", "**/pdfjs-jbig2*"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }).map((p): Plugin => ({ ...p, applyToEnvironment: (env) => env.name === "client" })),
  ],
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
