// Deja correr los scripts de migración con el TypeScript nativo de Node: el motor (`src/domain`)
// importa sin extensión, como pide Vite; acá se completa con `.ts` (o el `index.ts` de una carpeta) cuando falta.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
        try {
          return nextResolve(`${specifier}.ts`, context);
        } catch {
          return nextResolve(`${specifier}/index.ts`, context);
        }
      }
      throw error;
    }
  },
});
