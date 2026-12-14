# Design system de Financitapp

Fuente de lo publicado en [Financitapp — Design System](https://claude.ai/artifact/FkQb8NfwTmvxT79K65TR4f).

- `src/`: componentes (`bundle.src.js`, `bundle.css`), tipos (`index.d.ts`) y textos del brand book.
- `build.py`, `previews.py`, `readmes.py`, `cover.py`: tokens y armado de `project/`.
- `project/`: lo que se sube al artifact (tokens, fuentes, bundle, previews y README por componente).
  Los SVG de logos e íconos viven como assets del artifact; los originales están en `public/` y en el
  canvas de marca.

Los tokens finales mandan sobre `docs/brand.md` cuando difieran. La app (Fase 5) va a portar estos
componentes a React + TypeScript dentro de `src/`; esto es la referencia, no código de producción.

`build.py` lee íconos y fuentes desde la carpeta de trabajo donde se armó (`SCR`); para regenerar,
apuntá esas rutas a `public/` o a una copia local de los SVG de Solar.
