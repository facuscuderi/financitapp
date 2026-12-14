# Design system de Financitapp

Fuente de lo publicado en [Financitapp — Design System](https://claude.ai/artifact/FkQb8NfwTmvxT79K65TR4f).

- `src/`: componentes (`bundle.src.js`, `bundle.css`), tipos (`index.d.ts`) y textos del brand book.
- `build.py`, `previews.py`, `readmes.py`, `cover.py`: tokens y armado de `project/`.
- `project/`: lo que se sube al artifact (tokens, fuentes, bundle, previews y README por componente).
  Los SVG de logos e íconos viven como assets del artifact; los originales están en `public/` y en el
  canvas de marca.

Los tokens finales mandan sobre `docs/brand.md` cuando difieran. La app (Fase 5) va a portar estos
componentes a React + TypeScript dentro de `src/`; esto es la referencia, no código de producción.

## Regenerar y publicar

1. Editá `src/` (o los textos en `previews.py` / `readmes.py`) y corré `python -I build.py`.
   Íconos Solar y fuentes salen de `vendor/`; el build reescribe `project/`, `assets/` y `qa/`
   (estas dos últimas no van al repo).
2. QA local: servir esta carpeta (`python -m http.server 8766`) y abrir `qa/<Componente>.html`
   (`?theme=dark` para oscuro).
3. Publicar en el artifact (`776f75d0-ca0b-488a-b0a7-4d41b1219724`) con `publish_files`, modo patch,
   **solo los archivos que cambiaron** de `project/`. Íconos nuevos: `upload_asset` desde `assets/Icons`
   y sumar su registro (blob id y `size_bytes` del servidor) en `design-system.json`.
4. `design-system.json` (el índice) se publica último, en su propia llamada, como `project/design-system.json`.
5. Si el canvas de pantallas tiene que ver el cambio, copiar `components/bundle.js` y `bundle.css` a
   `project/ds/financitapp/components/` del canvas con `copy_file`.
