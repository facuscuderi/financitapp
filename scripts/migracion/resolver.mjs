// Deja correr los scripts de migración con el TypeScript nativo de Node: el motor (`src/domain`)
// importa sin extensión, como pide Vite; acá se completa con `.ts` cuando falta.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context);
      }
      throw error;
    }
  },
});
