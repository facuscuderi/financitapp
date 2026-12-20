import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    cloudflare(),
    // PWA instalable. El service worker guarda solo la app (JS, CSS, fuentes, íconos) para abrir al instante;
    // nada de Supabase ni de /api: los datos siempre van a la red. Solo en el entorno del cliente, no en el Worker.
    ...VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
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
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // los decodificadores de pdf.js (JPEG 2000 y JBIG2) solo sirven para PDFs escaneados: se bajan si hacen falta
        globIgnores: ["**/pdfjs-openjpeg*", "**/pdfjs-jbig2*"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }).map((p): Plugin => ({ ...p, applyToEnvironment: (env) => env.name === "client" })),
  ],
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
  },
});
