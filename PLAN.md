# Financitapp — Plan de ejecución

> Fuente de verdad del producto: el Google Doc del proyecto. Fuente de verdad visual: Claude Design.
> Este archivo es el roadmap vivo: cada fase se tilda acá a medida que se cierra.

---

## 0. Cómo trabajamos

- **Dos carriles en paralelo** para no bloquearnos:
  - **Carril D (diseño):** branding → design system → pantallas → landing unlog → login. Todo en Claude Design, vos validás ahí. **No se codea UI sin pantalla validada.**
  - **Carril T (técnico, sin UI):** infra, modelo de datos, motor de cálculo, importadores, precios. Avanza mientras vos validás diseño.
- Los dos carriles se juntan en la **Fase 5 (construcción de UI)**.
- Código: push directo a `main`, deploy automático a Cloudflare en cada push.
- Cada fase cierra con un **checkpoint de validación tuyo** (✅ marcado abajo).

---

## 1. Stack propuesto

| Capa                  | Elección                                                                                                                                                                                | Por qué                                                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Front                 | **React + TypeScript + Vite**, SPA                                                                                                                                                      | App de un solo usuario detrás de login: SPA = navegación instantánea, sin SSR que esperar.                    |
| Routing / data        | **TanStack Router + TanStack Query** (cache persistida en IndexedDB)                                                                                                                    | Prefetch al hover/intención, cambio de página sin spinners, datos que abren al instante y se revalidan atrás. |
| Estilos               | **CSS con tokens propios** (variables CSS generadas desde el DS) — Tailwind v4 solo como motor, **sin su paleta ni escalas default**                                                    | DS 100% nuestro, cero look "de librería".                                                                     |
| Primitivas accesibles | **Radix Primitives / Base UI** (headless, sin estilos)                                                                                                                                  | Foco, teclado, portales de modales/sheets resueltos; lo visual es 100% nuestro.                               |
| Motion                | **Motion (ex Framer Motion)** + CSS para lo chico                                                                                                                                       | Microinteracciones con springs finos, layout animations.                                                      |
| Gráficos              | **visx + D3** (primitivas), componentes de chart propios                                                                                                                                | Nada de Recharts/Chart.js con look genérico; control total del pixel.                                         |
| Íconos                | **@solar-icons/react**, siempre `linear`                                                                                                                                                | Pedido del doc.                                                                                               |
| Back / DB / Auth      | **Supabase** (Postgres + Auth + RLS)                                                                                                                                                    | Pedido del doc. Login con magic link o passkey.                                                               |
| Edge                  | **Cloudflare Workers** (assets estáticos + API) · **Cron Triggers** (precios, devengo Nexo) · **KV / Cache API** (cache de cotizaciones) · **Email Workers** (automatización de gastos) | Todo en el free tier.                                                                                         |
| PWA                   | vite-plugin-pwa                                                                                                                                                                         | Ícono iOS/Android, instalable.                                                                                |
| Tests                 | Vitest para el motor de cálculo                                                                                                                                                         | La plata no se testea a ojo.                                                                                  |

Dinero: siempre `numeric` con moneda explícita (ARS / USD / USDT / BTC…) y **snapshot de tipo de cambio por fecha**, para poder ver todo en ARS o USD históricamente.

---

## 2. APIs (todo gratis) — validadas en Fase 0

Detalle, endpoints y resultados de la prueba en [docs/data-providers.md](docs/data-providers.md).

| Necesidad | Proveedor | Respaldo |
| --- | --- | --- |
| Dólar en vivo | DolarApi | Bluelytics |
| Dólar histórico (desde 2018) | ArgentinaDatos | — |
| CEDEARs / acciones AR (vivo + histórico) | Data912 | Yahoo `.BA` |
| FCI (PER3A = Balanz Performance III A) | ArgentinaDatos | — |
| Cripto (precio + logos) | CoinGecko | Binance API pública |
| Logos acciones/CEDEARs | Parqet | Financial Modeling Prep + logo manual |

Todas se consumen **desde un Worker** (no desde el browser): cache en KV, un solo lugar si una API cambia, sin problemas de CORS ni keys expuestas.

----------------------------------------------- | --------------------------------- | ---------------------------------------- |
| Dólar en vivo (oficial, MEP, CCL, blue, cripto) | DolarApi.com                      | Bluelytics                               |
| Dólar histórico (para llevar 2019→hoy a USD)    | ArgentinaDatos API                | Bluelytics histórico                     |
| Cripto (precio, histórico, logos)               | CoinGecko (plan demo)             | Binance API pública (ticker sin key)     |
| CEDEARs / acciones AR (precio en pesos)         | Data912 (mercado AR en vivo)      | Yahoo Finance tickers `.BA` (no oficial) |
| FCI (valor cuotaparte, ej. PER3A)               | API de CAFCI                      | ArgentinaDatos FCI                       |
| Logos de acciones/CEDEARs                       | logo.dev (free con token público) | Financial Modeling Prep image URL        |
| Logos cripto                                    | CoinGecko                         | —                                        |

Todas se consumen **desde un Worker** (no desde el browser): cache en KV, un solo lugar si una API cambia, sin problemas de CORS ni keys expuestas.

---

## 3. Respuestas a las dudas del doc (viabilidad)

**¿Balanz se puede leer directo?** No hay API pública para cuentas retail, y yo no puedo loguearme con tu usuario y clave. Pero no hace falta: los exports que bajaste (`ordenes.xlsx` + `resultados_por_info_completa.xlsx`) tienen todo el histórico (órdenes desde abr-2025, lotes, dividendos, MEP/CCL de cada operación). Armamos un **importador de esos exports**; los repetís cuando quieras y deduplica por id de orden. Los precios en vivo salen de la API de mercado, no de Balanz.

**¿Nexo actualizado todos los días?** Nexo no tiene API para usuarios. Solución en dos capas:

1. **Devengo estimado diario:** un cron calcula el interés del día con el APY de cada bolsillo (flexible y fijo) → saldo "en vivo" estimado.
2. **Conciliación con el CSV:** cuando importás el CSV (dedupe por `Transaction ID`), los estimados se reemplazan por los reales y se muestra el desvío. El fixed term se modela como depósito con fecha de desbloqueo y pago trimestral esperado.

**¿Binance?** Tiene API key de **solo lectura** gratis → sync automático de saldo y trades por cron. Por ahora: import del PDF de órdenes (5 compras de BTC) y las compras nuevas se cargan a mano.

**¿Gastos automáticos (MP, MODO, Santander, Apple Pay)?** Viable sin pagar nada:

- **Mails de notificación → Email Worker:** MP, MODO y Santander mandan un mail por cada transferencia/pago. Un filtro de Gmail los reenvía a una dirección de Cloudflare, el Worker los parsea (monto, comercio, hora, medio) y crea un movimiento **"a confirmar"**.
- **Apple Pay NFC → Atajo de iOS:** la automatización "Transacción" de Wallet dispara un Atajo con comercio y monto que pega a nuestra API.
- **Bandeja "A confirmar":** cada movimiento llega con botones rápidos: _Todo mío · Mitad con Agos · Personalizado_. Débito/saldo → daily del mes; crédito → mes siguiente o cuotas.

**¿Cuándo vence la tarjeta?** Cada tarjeta guarda su **calendario de cierres/vencimientos** (lo cargás una vez cuando el banco lo publica, con regla por defecto si falta un mes). El mes de impacto de cada consumo en crédito se calcula solo contra ese calendario.

**Vender para gastar vs. vender para rotar:** el **cash dentro de cada plataforma es un activo más**. Vender META deja pesos en Balanz (no es ganancia ni egreso, es rotación); comprar GOOGL los consume. Solo un **retiro explícito** sale de inversiones y aparece como ingreso en finanzas personales. Las transferencias entre plataformas (USDT de Nexo → Binance) son movimientos internos, no P&L. Así los gráficos y el beneficio histórico dan bien.

---

## 4. Modelo de dominio (resumen)

**Finanzas personales**

- `movimiento`: monto, moneda, fecha, medio de pago (débito/saldo, crédito, transferencia), categoría, **tipo** (daily · recurrente · cuota · único del mes · vivir solo/fijo), mes de impacto calculado.
- `cuota`: plan de N cuotas (2–24) que genera las imputaciones mes a mes.
- `reparto`: qué parte es mía y qué parte de otra persona (100%, 50%, 1/3, custom).
- `cuenta compartida` (Agustina, Yami, Agos): saldo corrido "quién le debe a quién", gastos que paga cada uno (incluye cuotas que paga otro y yo debo mi parte, montos variables como Netflix), pagos/liquidaciones. Lo de familia **también** impacta en el gasto global (mi parte); la cuenta es el "aislado".
- Agos: el daily compartido **no** genera deuda (queda la base modelada para que a futuro ella tenga cuenta).
- `freelance`: facturas, impuestos, neto → alimenta el ingreso del mes.

**Inversiones**

- `plataforma` (Balanz, Nexo, Binance…) · `activo` (CEDEAR, acción, FCI, bono, cripto, stable) · `operación` (compra, venta, dividendo, interés, cupón, comisión, transferencia, exchange, depósito/retiro) · `lote` (para costo y resultado realizado/no realizado, como Balanz).
- Métricas: tenencia, costo, P&L realizado + no realizado + dividendos + intereses, en ARS y USD (MEP de cada fecha), por período (24h, 7d, 1m, 6m, 1a, histórico). Vistas Total / Tradicional / Cripto.

---

## 5. Fases

### Fase 0 — Fundaciones _(cerrada el 13/12/2026)_

- [x] Bootstrap del repo (Vite + React + TS, estructura, Biome, Vitest) y primer push a `main`.
- [x] Worker en Cloudflare con deploy automático en cada push (Workers Builds). Producción: https://financitapp.facundoscuderi00.workers.dev
- [x] Spike de APIs: cobertura confirmada para los 12 CEDEARs, PER3A y BTC/USDT/NEXO → [docs/data-providers.md](docs/data-providers.md).
- [x] Antiwebslop (129 patrones) + guía de ilustraciones destilados en [docs/taste-rules.md](docs/taste-rules.md), con la lista de choques a debatir.
- ✅ _Validás: proveedores elegidos y reglas anti-slop._

### Fase 1 — Branding _(Carril D, Claude Design)_

Canvas: [Financitapp — Rutas de marca](https://claude.ai/artifact/W87C188ZzqjMhaZ3qs1GMo) (láminas "Marca · 01–05").

- [x] Concepto y personalidad de marca: 3 rutas, elegida **A "Partida doble"** (grises cálidos de papel, cobalto puntual, Schibsted Grotesk) _(13/12/2026)_.
- [x] Logo: elegido el **14 "Cuotas"**, anillo de 6 tramos con 4 pagados, siempre monocromático; versión chica a ≤20 px _(13/12/2026)_.
- [ ] Favicon e íconos PWA iOS/Android: propuestos en Marca · 05, falta exportar los archivos.
- [ ] Color: propuesto en Marca · 02 (grises 0–900 claro/oscuro, cobalto solo en la interfaz, escalas de suba/baja).
- [x] Cifras: centavos con el mismo color del número al 60 %, mismo tamaño y peso _(pedido de Facu, 13/12/2026)_. Formato argentino, signo explícito, menos tipográfico. En tablas, dígitos tabulares con punto y coma de ancho normal (en Schibsted el `tnum` también ensancha los separadores).
- [ ] Tipografía: propuesta en Marca · 03 (Schibsted Grotesk, una sola familia).
- [ ] Sistema de ilustraciones: propuesto en Marca · 04 (trazo 1,5, acento cobalto único, animadas solo en vacíos, éxito, error, landing y login).
- [ ] Lenguaje de gráficos, motion y voz: propuestos en Marca · 04 y 05.
- ✅ _Validás el branding completo._

### Fase 2 — Design System _(Carril D)_

- [ ] Tokens (color, tipo, espacio, radios, sombras, motion) light/dark.
- [ ] Componentes base: botones, inputs de monto, selects, toggles (incluido el theme toggle con microinteracción de drag), tabs, chips, tablas, modales, sheets, toasts, command/search.
- [ ] Componentes de gráficos: línea/área, barras, torta/donut, sparkline, stat tiles.
- [ ] Shell: sidebar izquierda reordenable por drag + contenedor de contenido con radius al 100%.
- [ ] Spec de microinteracciones por componente.
- ✅ _Validás el DS._

### Fase T1 — Infra + datos _(Carril T, en paralelo a Fases 1–2)_

- [ ] Esquema Supabase + migraciones versionadas en el repo + RLS + Auth.
- [ ] Motor de cálculo en TypeScript puro con tests: mes de impacto, cuotas, repartos, saldos de cuentas compartidas, lotes, P&L, conversión de monedas.
- [ ] Workers de precios + cron + histórico de tipo de cambio.

### Fase T2 — Migración de data _(Carril T)_

- [ ] Sheet "Gastos personales" 2019→hoy: parser del formato ancho (meses en columnas), detección de cuotas `N/M`, recurrentes (negrita/itálica), Daily track, Vivir solo, Gastos familia, Freelance.
- [ ] Balanz (órdenes + resultados), Nexo (CSV, 1.512 movimientos), Binance (órdenes BTC).
- [ ] **Reporte de conciliación**: tenencias calculadas vs. el resumen de Balanz al 11/12/2026 (12 CEDEARs + PER3A, $11.353.028) y saldos reales de Nexo/Binance. Lo que no cierre, se lista para que lo revises.
- ✅ _Validás que los números cierran._

### Fase 3 — Pantallas _(Carril D)_

- [ ] Inicio / resumen general.
- [ ] Gasto del mes (global) · Daily · Recurrentes y fijos (vivir solo con UI propia) · Cuotas.
- [ ] Cuentas compartidas (familia y novia) + **imagen para compartir por WhatsApp** (lista del mes + saldo, alta calidad, copiar/compartir con un botón).
- [ ] Freelance.
- [ ] Inversiones: Total / Tradicional / Cripto, filtros de período, detalle de activo, operaciones.
- [ ] Carga y edición manual de todo + bandeja "A confirmar".
- [ ] Configuración (theme, tarjetas y cierres, personas, plataformas).
- [ ] Estados: vacíos, error, carga, success con ilustraciones.
- [ ] Mobile correcto de cada pantalla.
- ✅ _Validás pantallas._

### Fase 4 — Landing unlog + Login _(Carril D)_

- [ ] Landing mínima + login.
- ✅ _Validás._

### Fase 5 — Construcción de UI _(los carriles se juntan)_

Orden propuesto (cada paso deployado y usable):

1. DS en código (tokens + componentes + charts) + shell.
2. Finanzas personales: carga manual, gasto del mes, daily, recurrentes, cuotas → **acá ya podés dejar el sheet**.
3. Cuentas compartidas + imagen para WhatsApp.
4. Inversiones.
5. Freelance + Configuración.
6. Landing + login + PWA.

### Fase 6 — Automatización

- [ ] Email Worker (MP / MODO / Santander) → bandeja "A confirmar".
- [ ] Atajo de iOS para Apple Pay.
- [ ] Sync Binance con API key de solo lectura.
- [ ] Devengo diario de Nexo + conciliación por CSV.

### Fase 7 — Pulido y futuro

- [ ] Performance (budget de carga, prefetch), accesibilidad, QA visual contra Claude Design.
- [ ] Base para multiusuario (cuenta de Agos, daily compartido).

---

## 6. Lo que necesito de vos

1. **Supabase:** cuando lleguemos a T1, switcheá el conector a la cuenta del proyecto.
2. **Calendario de cierres** de tus tarjetas de crédito (lo cargás en Configuración cuando exista).
