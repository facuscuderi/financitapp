# Marca de Financitapp

Aprobada por Facu el 13/12/2026. La fuente de verdad visual es el canvas
[Financitapp — Marca](https://claude.ai/artifact/W87C188ZzqjMhaZ3qs1GMo) (láminas Marca · 01 a 05).
Este archivo resume lo que el código necesita; si hay diferencias, manda el canvas.

## Logo

- **Anillo de cuotas**: 6 tramos, 4 pagados. Grilla de 48, radio 15, trazo 5 (un tercio del radio),
  cortes de 14°, puntas rectas. Los tramos pendientes son la misma tinta al 22 %.
- Siempre monocromático (tinta sobre papel, o al revés en oscuro). Nunca en color, girado,
  deformado ni con efectos.
- Versión chica (≤ 20 px): cortes de 20° y trazo 6.
- **Favicon** (pedido de Facu, 22/12/2026): siempre la versión chica en blanco sobre un recuadro negro `#121110`, igual en claro y
  oscuro, nunca sobre transparente. El anillo ocupa el 75 % del recuadro (2 px de aire a 16 px; con 1 quedaba pegado), con esquinas de 10 en 48 y los
  tramos pendientes al 35 %: al 22 % se pierden sobre el negro.
- **Ícono de la app** (pedido de Facu, 24/12/2026): el mismo dibujo del favicon en todos lados. `node scripts/iconos-pwa.mjs` saca los
  PNG de `favicon.svg`: en iOS y Android el negro llega al borde porque el sistema recorta, y en Android el anillo baja al 60 %.
- Logotipo: anillo + `financitapp` en Schibsted Grotesk 600, interletrado −0,03 em.
  El anillo mide 1,5 veces el cuerpo del texto y la separación es 0,4 veces.
- Aire mínimo: medio diámetro del anillo. Mínimos: logotipo 96 px de ancho, anillo 16 px.
- Animación: los tramos se completan en sentido horario, 90 ms cada uno, sin rebote. Solo en splash,
  login y primera carga. Con `prefers-reduced-motion`, aparece directo en 4 de 6.
- Archivos: [`brand/mark.svg`](brand/mark.svg) (usa `currentColor`), [`../public/favicon.svg`](../public/favicon.svg)
  (con su recuadro), de donde salen los PNG.

## Color

Grises cálidos (matiz de papel), mismo matiz en claro y oscuro.

| Paso | Claro | Oscuro |
|---|---|---|
| 0 | `#FFFFFF` | `#121110` |
| 50 | `#F6F5F2` | `#1A1917` |
| 100 | `#EEEDE8` | `#23221F` |
| 200 | `#E2E0DA` | `#2F2D29` |
| 300 | `#CFCCC4` | `#3E3B36` |
| 400 | `#A9A59C` | `#5C5850` |
| 500 | `#6E6A63` | `#9A958B` |
| 600 | `#66625B` | `#ADA89E` |
| 700 | `#57534C` | `#C2BDB3` |
| 800 | `#2E2C28` | `#DAD6CD` |
| 900 | `#1C1B18` | `#F2F0EB` |

Roles: fondo de la app 50 (oscuro 0), superficie 0 (oscuro 50), superficie hundida 100, borde 200,
texto 900, secundario 700, terciario 500, deshabilitado 300.

**Cobalto**, el único color de la interfaz (la marca no lo usa): 50 `#EEF1FF`, 100 `#DCE2FF`,
200 `#B5C2FF`, 300 `#8A9EFF`, 400 `#5B7BFF`, 500 `#2346E8` (claro), 600 `#1A36B8`,
700 `#142A8C`. En oscuro el acento es `#6A87FF` y el relleno del botón principal `#3D5EF5`. Solo para foco, acción principal (una por pantalla), selección y el dato destacado
de un gráfico.

**Datos**: verde y rojo solo para suba/baja o a favor/en contra.
Sube 50 `#E6F4EC`, 200 `#B7DFC6`, 400 `#6BBF8E`, 600 `#187A42`, 800 `#136135`; en oscuro `#3DD68C`.
Baja 50 `#FBEAE8`, 200 `#F4BDB7`, 400 `#E8786C`, 600 `#C4352A`, 800 `#9C2318`; en oscuro `#FF6B5E`.
Las intensidades (heatmaps, categorías) van en grises.

**Ajustes de contraste (Fase 2).** Para pasar AA (4,5:1) también sobre la superficie hundida, el
gris 500 claro bajó de `#75716A` a `#6E6A63`, el verde 600 de `#1F8A4C` a `#187A42`, el rojo 600 de
`#D33A2C` a `#C4352A` y el acento oscuro de `#5B7BFF` a `#6A87FF`. Los bordes de controles usan
`#858178` (claro) y `#76726A` (oscuro) para llegar a 3:1. Los tokens finales viven en el design system.

## Tipografía y cifras

- Una sola familia: **Schibsted Grotesk** 400/500/600/700 (Google Fonts).
- Escala: cifra protagonista 56/60 600 −0,03 em · título de pantalla 32/38 600 −0,02 em ·
  sección 22/28 600 −0,01 em · texto 15/23 400 · texto chico 13/18 400 · etiqueta 12/16 500.
- Importes en formato argentino: `$ 1.210.777,32`, `US$ 7.812,40`, `+ $ 4.212.910,50`,
  `− $ 82.733,00` (menos tipográfico U+2212), `0,10277 BTC`, `+ 2,4 %`, `$ 11,3 M` (compacto solo en ejes).
- **Centavos**: mismo color del número, al 65 % de opacidad si es tinta y llenos en verde, rojo o gris (con menos no llegan a 4,5:1). Van más chicos en todos los tamaños, en proporción: 85 % del cuerpo en tablas y texto (sm), 78 % en md, 70 % en lg y 62 % en xl, siempre en peso 500.
- **Cifras tabulares** solo en tablas y columnas. En Schibsted, `tnum` también ensancha `.` y `,`:
  los separadores van envueltos con `font-feature-settings: normal`. Las cifras grandes usan dígitos
  proporcionales.

## Íconos, gráficos, ilustración

- Íconos: Solar lineal, trazo 1,5, siempre en gris (normal 500, activo 900, deshabilitado 300).
- Gráficos: una idea por gráfico, grillas de 1 px en gris 100, sin ejes cerrados, el último punto o
  el mes actual destacado (cobalto o tinta), distribución con el anillo segmentado en grises,
  tooltip con el dato completo.
- Ilustración: piezas reales del producto, trazo 1,5 (2 para el dato activo), un solo acento cobalto.
  Animadas solo en vacío, éxito, error, landing y login. Ver también [taste-rules.md](taste-rules.md).

## Movimiento y voz

- Duraciones: 120 ms (hover, toggles, foco), 180 ms (menús, tooltips), 280 ms (paneles, cambios de
  vista), 90 ms por tramo del anillo. Curva de salida `cubic-bezier(0.2, 0, 0, 1)`; arrastre con
  resorte sin rebote. Solo opacidad y posición. Sin conteo en los números.
- Voz: rioplatense con voseo, dato concreto + acción que sigue. Sin exclamaciones, sin emojis, sin vender.
