# Financitapp: contexto para Claude

Leé esto antes de arrancar. Está pensado para que un chat nuevo no tenga que reconstruir nada.

## Dónde está cada cosa

- Roadmap y estado de fases: `PLAN.md`. Spec de Facu en texto: `docs/spec.md` (no bajes el Google Doc salvo que él diga que lo cambió).
- Marca: `docs/brand.md`. Reglas anti-slop: `docs/taste-rules.md`. APIs: `docs/data-providers.md`.
- Design system: fuente en `design/system/` (cómo regenerar y publicar: su `README.md`).
- Pantallas: fuente del canvas en `design/screens/project/` (`canvas.json` + un `.dc.html` por pantalla).

## Artifacts (slugs)

| Qué | Slug | Link |
| --- | --- | --- |
| Design system (validado, Fase 2) | `776f75d0-ca0b-488a-b0a7-4d41b1219724` | https://claude.ai/artifact/FkQb8NfwTmvxT79K65TR4f |
| Pantallas (canvas Design, Fase 3) | `06961da6-cc32-4b9b-83b7-6fddf1462a18` | https://claude.ai/artifact/1pAzciTLddJhh5h7M5uBwM |
| Marca (canvas, Fase 1) | `ebd70ac4-9fad-410a-bcf7-911f78fd9272` | https://claude.ai/artifact/W87C188ZzqjMhaZ3qs1GMo |

Antes de publicar, `get_artifact` da la versión viva (`base_version`). Publicá solo los archivos que cambiaron.

## Canvas de pantallas

- Instalado con el DS: `project/ds/financitapp/` tiene `tokens.css` (generado por nosotros, está en el repo),
  y `tokens.json`, `components/bundle.js|css` y `fonts/` copiados del DS con `copy_file`.
- Cada pantalla monta los componentes reales: `<x-import component-from-global-scope="Financitapp.Panel" …>`.
  Datos de muestra en `renderVals()`; el layout y los textos, en markup.
- Una pantalla = un `.dc.html` con su entrada en `boards` y `order` de `canvas.json`. Frames de escritorio a 1440 de ancho, `expand: "fill"`.
- El navegador integrado no tiene sesión de claude.ai: no se puede ver el canvas renderizado. Se revisa
  calculando medidas sobre el código y Facu valida en el canvas.

## Reglas de Facu

- Hablar siempre en español rioplatense, con voseo.
- Push directo a `main`, sin ramas ni PRs. Deploy automático en Cloudflare.
- No se codea UI sin pantalla validada en el canvas.
- Íconos Solar lineal siempre (nunca rellenos). Vidrio solo en perillas (toggle de tema y switch).
- Campos sin hover. Foco visible solo con teclado. Sin rebotes.
- Datos de muestra plausibles y en formato argentino; el único dato real usado hasta ahora es el total de Balanz al 11/12/2026 ($ 11.353.028).
