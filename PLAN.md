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

### Cómo gastar menos del plan

- **Un chat por unidad de trabajo:** una pantalla (o un grupo chico de pantallas), una ronda de ajustes, una tarea técnica. Al validarse, chat nuevo. El contexto vive en el repo: `CLAUDE.md` (slugs, rutas, reglas), `PLAN.md` (estado), `docs/spec.md` (la spec en texto) y las fuentes en `design/`. Un chat nuevo arranca leyendo eso, no la conversación anterior.
- **Arranque de cada chat en una línea:** "Fase 3, pantalla X" o "ajustes a Y: …". Con eso alcanza.
- **Feedback en tanda:** todos los comentarios de una pantalla juntos en un mensaje (o como comentarios en el canvas), en vez de ida y vuelta de a uno.
- **Revisión acotada:** se revisa solo lo que cambió, en claro y oscuro, con medidas leídas del código antes que capturas. Nada de recorrer todo el sistema en cada ronda.
- **Publicar solo lo que cambió**, nunca los ~60 archivos del design system enteros.
- **Carril T en sesiones aparte:** el motor de cálculo, los importadores y la migración son tareas de código con tests que pueden correr en paralelo en su propia sesión, con un modelo más barato cuando el trabajo es mecánico (parsers, tests, migraciones).
- **Orden de pantallas por valor:** primero las que definen patrones (Dashboard, Gasto del mes, Cuentas compartidas, Inversiones); las demás reusan esos patrones y salen más rápido.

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

---

## 3. Respuestas a las dudas del doc (viabilidad)

**¿Balanz se puede leer directo?** No hay API pública para cuentas retail, y yo no puedo loguearme con tu usuario y clave. Pero no hace falta: los exports que bajaste (`ordenes.xlsx` + `resultados_por_info_completa.xlsx`) tienen todo el histórico (órdenes desde abr-2025, lotes, dividendos, MEP/CCL de cada operación). Armamos un **importador de esos exports**; los repetís cuando quieras y deduplica por id de orden. Los precios en vivo salen de la API de mercado, no de Balanz.

**¿Nexo actualizado todos los días?** Nexo no tiene API para usuarios. Solución en dos capas:

1. **Devengo estimado diario:** un cron calcula el interés del día con el APY de cada bolsillo (flexible y fijo) → saldo "en vivo" estimado.
2. **Conciliación con el CSV:** cuando importás el CSV (dedupe por `Transaction ID`), los estimados se reemplazan por los reales y se muestra el desvío. El fixed term se modela como depósito con fecha de desbloqueo y pago trimestral esperado.

**¿Binance?** Tiene API key de **solo lectura** gratis → sync automático de saldo y trades por cron. Las 5 primeras compras vinieron del PDF; desde el 24/12/2026 llega solo.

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
- [x] Worker en Cloudflare con deploy automático en cada push (Workers Builds). Producción: https://financitapp.com
- [x] Spike de APIs: cobertura confirmada para los 12 CEDEARs, PER3A y BTC/USDT/NEXO → [docs/data-providers.md](docs/data-providers.md).
- [x] Antiwebslop (129 patrones) + guía de ilustraciones destilados en [docs/taste-rules.md](docs/taste-rules.md), con la lista de choques a debatir.
- ✅ _Validás: proveedores elegidos y reglas anti-slop._

### Fase 1 — Branding _(Carril D, Claude Design)_ — **cerrada 13/12/2026**

Canvas: [Financitapp — Marca](https://claude.ai/artifact/W87C188ZzqjMhaZ3qs1GMo) (láminas Marca · 01–05). Resumen para el código: [docs/brand.md](docs/brand.md).

- [x] Concepto: de 3 rutas, elegida **A "Partida doble"** (grises cálidos de papel, cobalto puntual, Schibsted Grotesk).
- [x] Logo: **"Cuotas"**, anillo de 6 tramos con 4 pagados, siempre monocromático; versión chica a ≤20 px.
- [x] Favicon SVG (anillo blanco sobre recuadro negro, siempre igual) en `public/`. De ahí salen los PNG de iOS y Android (`scripts/iconos-pwa.mjs`).
- [x] Color: grises 0–900 claro/oscuro, cobalto solo en la interfaz, escalas de suba/baja.
- [x] Tipografía y cifras: Schibsted Grotesk; formato argentino; centavos al 60 % del color del número _(pedido de Facu)_; dígitos tabulares solo en tablas, con separadores de ancho normal.
- [x] Íconos Solar lineal, lenguaje de gráficos, ilustración, movimiento y voz.
- ✅ _Validado por Facu el 13/12/2026._

### Fase 2 — Design System _(Carril D)_ — **cerrada 14/12/2026**

- [x] Tokens (color, tipo, espacio, radios, sombras, motion) light/dark.
- [x] Componentes base: botones, inputs de monto, selects, toggles (incluido el theme toggle con microinteracción de drag), tabs, chips, tablas, modales, sheets, toasts, command/search.
- [x] Componentes de gráficos: línea, barras, anillo segmentado y stat. _Sparkline queda para Fase 3 si una pantalla lo pide._
- [x] Shell: sidebar izquierda reordenable por drag + contenedor de contenido con radius al 100%.
- [x] Spec de microinteracciones por componente (en el README de cada componente).
- Design system publicado: [Financitapp — Design System](https://claude.ai/artifact/FkQb8NfwTmvxT79K65TR4f). Fuentes en `design/system/`.
- [x] Cuatro rondas de ajustes con Facu: botones con press, foco solo con teclado, perillas de vidrio (tema y switch tipo iOS), íconos siempre lineales, sidebar por secciones, tabla agrupada por día, DatePicker con años y meses, ScrollArea con bordes que se desvanecen.
- ✅ _Validado por Facu el 14/12/2026._

### Fase T1 — Infra + datos _(Carril T, en paralelo a Fases 1–2)_

- [x] Esquema Supabase + migraciones versionadas en el repo + RLS + Auth. _En `supabase/migrations/` (16/12/2026), aplicado en el proyecto `omddarsajjgyhezclhvn`: monedas, perfil (se crea solo al registrarse), personas, medios de pago, cierres de tarjeta, movimientos (daily, únicos, ingresos y "A confirmar", con origen y id externo para no duplicar), fijos con historial de montos (aumento o solo ese mes), planes de cuotas (las cuotas salen del motor), pagos entre personas, clientes y facturas, plataformas, catálogo de activos, operaciones (una venta que retirás genera su ingreso), cotizaciones y precios por día. Plata en `numeric` con su moneda, leída como texto (`monto::text`) para el motor; repartos como en el motor (`reparto` + `reparto_con`). RLS por dueño en todo, permisos explícitos (sin sesión no se ve nada; mercado solo lectura, lo escriben los workers con la service role), probado con dos usuarios. Tipos en `src/data/database.types.ts`. El registro quedó cerrado y las passkeys activadas (Fase 5, paso 6)._
- [x] Motor de cálculo en TypeScript puro con tests: mes de impacto, cuotas, repartos, saldos de cuentas compartidas, lotes, P&L, conversión de monedas. _En `src/domain/` (16/12/2026): dinero en enteros (`bigint` en la unidad mínima de cada moneda, redondeo una sola vez, repartos sin perder centavos), fechas como strings ISO sin huso, mes de impacto por cierre de tarjeta (o el calendario del banco cuando lo carga), cuotas 1/N, repartos (todo mío, mitad, todo de otro, entre varios), cuentas compartidas con saldo corrido (el daily de Agos no genera deuda), lotes FIFO, P&L con dividendos, intereses en especie y comisiones, y tablas de cambio por fecha (la del día o la última anterior, inversa o cruzando por USD). 42 tests._
- [x] Workers de precios + cron + histórico de tipo de cambio. _En `worker/precios/` (16/12/2026): cada 15 min dólar, CEDEARs, acciones y cripto al KV (FCI cada 3 h), endpoints `/api/precios/dolar`, `/api/precios` y `/api/precios/buscar` que leen solo el cache, y un cierre diario a las 20 h que guarda en Supabase las cotizaciones y el precio de cada activo del catálogo. Histórico del dólar desde 2018 ya cargado (16.747 cotizaciones). Si una fuente falla queda el último precio con su hora. 16 tests. El secreto `SUPABASE_SECRET_KEY` quedó cargado en el Worker con wrangler el 19/12/2026 (clave `financitapp_key` de Supabase). Detalle en [docs/data-providers.md](docs/data-providers.md)._

### Fase T2 — Migración de data _(Carril T)_

- [x] Sheet "Gastos personales" 2019→hoy: parser del formato ancho (meses en columnas), detección de cuotas `N/M`, recurrentes (negrita/itálica), Daily track, Vivir solo, Gastos familia, Freelance. _Cargado en Supabase el 19/12/2026 (nov 2019 a dic 2026, con Osceara y Brandformance): 39 fijos con 650 montos, 202 planes de cuotas, 784 movimientos, las 69 facturas reales de ARCA (57 C y 12 E de exportación a Tiendamia, con razón social y CUIT; el IIBB en la columna nueva `facturas.impuestos`) y el saldo al migrar de cada cuenta compartida. Las facturas se leen de los PDF de ARCA en `datos/facturas` (`swift scripts/migracion/pdf-a-texto.swift datos/facturas datos/facturas-texto`). Parser y carga en `scripts/migracion/` (`npm run migracion -- armar|cargar|reporte|borrar`), idempotente por `origen = 'sheet'` + `origen_ref`._
- [x] Balanz (órdenes + resultados), Nexo (CSV, 1.512 movimientos), Binance (órdenes BTC). _Cargado el 19/12/2026: 1.668 operaciones desde los exports de Balanz (movimientos + boletos), Nexo y Binance, más la compra del 03/11 del sheet. Importadores en `scripts/migracion/inversiones/`, idempotentes y con comando para borrar._
- [x] **Reporte de conciliación**: tenencias calculadas vs. el resumen de Balanz al 11/12/2026 (12 CEDEARs + PER3A, $11.353.028) y saldos reales de Nexo/Binance. Lo que no cierre, se lista para que lo revises. _En `docs/migracion-inversiones.md`: Balanz cierra (−$ 0,35 de redondeo), Nexo −USD 35,90 y Binance −USD 7,65; 6 puntos para revisar._
  - [x] Finanzas: [`docs/migracion-finanzas.md`](docs/migracion-finanzas.md), mes por mes la hoja contra el motor. Cierran los 86 meses contando las diferencias conocidas (cuotas que la hoja no tenía parejas, montos negativos que van como ingreso); lo ambiguo está listado ahí.
- ✅ _Validás que los números cierran._

### Fase 3 — Pantallas _(Carril D)_ — **cerrada 15/12/2026**

Canvas: [Financitapp — Pantallas](https://claude.ai/artifact/1pAzciTLddJhh5h7M5uBwM), armado con los componentes reales del design system.


- [x] Inicio / resumen general. _Dashboard validado por Facu el 14/12/2026 y rehecho el 15/12/2026: patrimonio y mes arriba, evolución con dónde está la plata, lo que se viene y últimos movimientos._
- [x] Gasto del mes (global), vista Mes y vista 5 meses. _Validado por Facu el 15/12/2026. Resumen rehecho el 20/12/2026: la barra mide lo que entró y se parte en gasto y resto, que se corren en vivo al cargar un gasto._
- [x] Daily (detalle y lista de compras del total). _Validado por Facu el 15/12/2026._
- [x] Recurrentes y fijos (vivir solo con UI propia) · Cuotas. _En el canvas (`Fijos`, `Cuotas`). Panel de fijos (`EditarFijo`, se abre con "Cargar fijo" y tocando un fijo de las tablas): qué es, grupo (los de la casa van a Vivir solo), monto en pesos o dólares, día de pago, quién lo paga (vos con tu medio, u otra persona, como Netflix que paga Agustina) y de quién es. Si le cambiás el monto elegís si es solo diciembre (una factura que vino distinta) o de diciembre en adelante (un aumento), y la tabla anota el aumento. "Así queda" muestra tu parte, cuánto era antes, a qué grupo va, lo que te deben o debés por mes y los fijos de diciembre con el % del sueldo. Borrar: si ya se pagó este mes deja de sumar en enero ("Último pago el 9"); si no, sale de diciembre. Con Deshacer. Panel de cuotas (`CargarCuota`, se abre con "Cargar cuota" y tocando un plan de la tabla): monto total, cuántas cuotas (2, 3, 6, 9, 12, 18 o 24), qué compraste, fecha de compra, quién pagó, con qué tarjeta y de quién es (Todo mío, Mitad, Todo de otro y Entre varios, como en Movimientos: el regalo de Enzo que pagás con tu tarjeta y es entero de Agos no suma a tu gasto y Agos te debe la cuota). La primera cuota sale de la fecha y del cierre de la tarjeta (Visa cierra el 24, Master el 22): hasta el cierre, el mes que viene; después, el otro. Las flechas del mes funcionan: una compra nueva aparece en el mes de su primera cuota, como 1/N, y una vieja cargada tarde ya entra con la cuota que va. "Así queda": cada cuota (tu parte), tu parte en total, primera y última cuota, lo que te deben o debés por mes y las cuotas del mes con esta. Borrar con Deshacer. La tabla dice Primera cuota y Última cuota, y los grupos llevan el logo de la tarjeta._
- Canvas navegable en Play: sidebar y "Ver …" linkeados, toggle de tema que funciona, scroll flotante del DS en la hoja (15/12/2026).
- [x] Cuentas compartidas (familia y novia) + **imagen para compartir por WhatsApp** (lista del mes + saldo, alta calidad, copiar/compartir con un botón). _En el canvas (`Agustina`, `Agos`, `AgosImagen` a 540×675, sale a 1080×1350). Panel para saldar (`SaldarCuenta`): se abre con "Saldar" en el encabezado de cada persona, y tocando un pago de la tabla para editarlo o borrarlo; elegís si te pasó o le pasaste, el monto (arranca en lo que se deben), la fecha y la cuenta, y "Así queda" muestra el saldo de hoy, cómo queda con el pago y que el gasto del mes no cambia. Los gastos de la tabla se editan en Movimientos._
- [x] Freelance. _En el canvas. Panel de facturas (`CargarFactura`, se abre desde "Cargar factura" y tocando una factura para editarla o borrarla): factura C (pesos) o E (al exterior, en dólares, con el dólar al que la cobraste), monto, qué facturaste, cliente (se suma desde el panel), número (el que sigue de su tipo, avisa si ya existe), fecha de factura y de cobro (el cobro toma la de la factura hasta que lo cambiás) y dónde entró; "Así queda" muestra lo que cobrás (y en pesos, si es E), a qué mes de ingresos va según el cobro, lo facturado en el año y cuánto del tope de la categoría usás. La tabla suma columnas Cobrada y En dólares; los montos, en pesos. Filtro por cliente que funciona._
- [x] Inversiones: Total / Tradicional / Cripto, filtros de período, detalle de activo, operaciones. _Resumen, tenencias, operaciones y detalle de activo (`Activo`, con Meta de ejemplo: compras que seguís teniendo, precio contra costo promedio, ventas y dividendos) en el canvas. Plazo fijo de Nexo en el detalle de USDT (`ActivoUSDT`) y su panel, validados el 20/12/2026._
- [x] Carga y edición manual de todo + bandeja "A confirmar". _En el canvas (`Movimientos`, `CargarGasto`, `EditarMovimiento`, `AConfirmar`): un mismo panel para cargar, editar, borrar y confirmar, gasto o ingreso, cada cuánto (una vez, todos los meses, en cuotas), quién pagó, reparto (incluido "todo de otro": lo pagaste vos y es entero de otra persona) y "Así queda". Medios de pago y personas se suman desde el mismo panel. Panel de operaciones de inversión en el canvas (`CargarOperacion`, se abre desde "Cargar operación" en Inversiones y tocando una operación para editarla o borrarla): compra (de cualquier ticker del mercado, con buscador y lo que tenés primero), venta (con "queda en la plataforma" o "la retirás", que va a ingresos del mes), cobro (dividendo, interés, cupón) y mover plata (depositar, retirar, pasar a otra plataforma); la venta sale de la compra más vieja y "Así queda" muestra ganancia realizada, lo disponible en la plataforma y lo que te queda. El panel de facturas está en Freelance._
- [x] Configuración (theme, tarjetas y cierres, medios de pago y personas: agregar, editar y borrar; cuál es la persona de los botones rápidos y si su parte del daily suma a su cuenta; plataformas). _En el canvas (`Configuracion`): tema, medios de pago (nombre, tipo, banco y, en crédito, día de cierre y de vencimiento), cierres de tarjetas (el resumen abierto y 4 más, con fechas del banco o estimadas y a qué mes va cada uno), personas (cuenta, si el daily suma y el botón rápido) e integraciones (MP, MODO, Santander, Apple Pay, Balanz, Binance, Nexo). Editar y agregar en un panel lateral, borrar con Deshacer. Se entra tocando tu nombre abajo en el menú (Configuración y Cerrar sesión); el tema suma Sistema en todas las pantallas._
- [x] Estados: vacíos, error, carga, success con ilustraciones. _En el canvas (lámina `Estados` con el patrón, y `EstadoDashboardVacio`, `EstadoDashboardCargando`, `EstadoMovimientosError`, `EstadoInversionesPrecios`): dibujo solo en la pantalla entera vacía o que no cargó (primer uso del Dashboard, Inversiones sin inversiones, Movimientos que no cargó) y en el éxito de quedar a mano (propuesto, todavía no está en el panel de Saldar); vacíos de sección y búsquedas sin resultados en una línea con su acción; error de una sección con «Probar de nuevo» y precios caídos con el último precio y de qué hora es; carga con bloques grises que aparecen a los 300 ms y laten lento. En Play: Tweak «estado» en Dashboard, Movimientos e Inversiones, búsqueda sin resultados en Movimientos y un mes sin cuotas en Cuotas. DS: `Skeleton`, `Loading`, `EmptyState`, `Notice` e `Illustration` (movimiento, cotizacion, a-mano, error)._
- Mobile **no** pasa por el canvas _(decisión de Facu, 15/12/2026)_: se resuelve al codear cada pantalla en la Fase 5.
- ✅ _Validado por Facu el 15/12/2026 (todas las pantallas, paneles y estados)._

### Fase 4 — Landing unlog + Login _(Carril D)_ — **cerrada 16/12/2026**

- [x] Landing mínima + login.
- Landing lista en el canvas de Pantallas (`Landing.dc.html`, primera del orden): logo, una línea de qué es, la ilustración animada del mes (lienzo nuevo de landing en el DS, 400×240) y «Entrar».
- Login en el canvas de Pantallas (`Login.dc.html`, entre la Landing y el Dashboard): link mágico por mail o passkey, tema claro, oscuro y sistema. Estados en láminas: revisá tu mail, entrando y error (link vencido o usado, passkey cancelada, mail sin acceso). Dibujos nuevos en el DS: `ingresar` y `enviado`.
- ✅ _Validado por Facu el 16/12/2026._
- [x] Landing nueva, pública y con SEO (25/12/2026), en `/` para quien no entró: hero centrado del alto de la ventana con la app asomando desde abajo, los seis meses que vienen, tres detalles y un pie. Sale escrita en el HTML desde el build y carga 5 kB de JS. `/privacidad` está en código, sin publicar hasta que estén la casilla y el permiso. Falta el alta en Google Search Console. Todo en `docs/plan-landing.md`.

### Fase 5 — Construcción de UI _(los carriles se juntan)_

Orden propuesto (cada paso deployado y usable):

Cada pantalla sale responsive en el mismo paso: en mobile se adapta el layout de escritorio validado (menú como barra o drawer,
tablas que resignan columnas, paneles laterales como sheet de abajo) sin pasar por el canvas. Que se vea y funcione bien;
los retoques finos, si hacen falta, después.

1. [x] DS en código (tokens + componentes + charts) + shell. _En `src/app/` (16/12/2026): tokens del DS como variables CSS, tema claro, oscuro o sistema (`fa-theme` en `localStorage`, sin destello al cargar), componentes base (Button, Amount, Tag, Table, Select, campos de monto, Tabs, Switch y toggle de tema de vidrio, Sheet/Modal, Toast, ScrollArea, Brand, EmptyState, Notice, Skeleton/Loading, Illustration, Panel), shell con menú por secciones reordenable, menú de tu cuenta abajo y hoja que scrollea sola; en mobile, barra arriba con cajón y paneles como hoja desde abajo. Una ruta vacía por ítem del menú y catálogo de componentes en `/ds`. Charts, DatePicker, Chip y CommandMenu se portan con la primera pantalla que los use._
2. [x] Finanzas personales: carga manual, gasto del mes, daily, recurrentes, cuotas → **acá ya podés dejar el sheet**. _Pantallas en main el 19/12/2026, probadas en claro, oscuro y mobile; los datos de prueba se borraron._
   - [x] Login mínimo adelantado del paso 6 (19/12/2026), porque sin sesión RLS no deja ver nada: `/login` con link mágico (PKCE) y sus
     estados del canvas (revisá tu mail, entrando, link vencido, mail sin acceso), todo lo demás pide sesión, Cerrar sesión funciona.
     Auth configurado: registro cerrado, link de 15 min, URLs de producción y local. Usuario creado (el gmail; el registro está cerrado). Si el link se abre en el celu, «Seguí en la compu» lo pasa a la compu por WhatsApp: con PKCE solo sirve en el navegador que lo pidió. El mail gratis manda 2 links por hora (sin SMTP propio no se sube). Quedan para el paso 6 la passkey,
     la landing y el link «Volver a la landing».
   - [x] Capa de datos (19/12/2026): TanStack Query con cache persistida en IndexedDB y precarga por intención en cada ruta,
     filas con la plata como texto hasta el motor, listas por filtro que comparten cache, cambios optimistas con Deshacer
     y el puente al motor (`src/data/`, cómo se usa en «Capa de datos» de `CLAUDE.md`). Primera pantalla con datos reales:
     A confirmar (confirmar todo mío o mitad, descartar, contador en el menú); «Personalizar» y «Cargar movimiento» llegan con el panel.
   - [x] Movimientos + panel de carga y edición (19/12/2026): lista por día con subtotales, filtros con contadores, búsqueda en el mes
     o en todo el año, ARS/USD y flechas de mes; fijos, planes de cuotas y pagos entre personas entran en su fecha. Un mismo panel
     carga, edita, borra y confirma (gasto o ingreso, una vez, todos los meses o en cuotas, quién pagó, reparto y «Así queda»), y suma
     medios de pago y personas al vuelo (a un crédito le pide el día de cierre, que la base necesita). Tecla N para cargar.
     A confirmar suma «Personalizar», «Cargar movimiento» y el número grande que cuenta al confirmar o descartar. DatePicker y Chip portados.
   - [x] Gasto del mes (19/12/2026): ingresos menos tu gasto da el resto (con cuánto ahorrás), los gastos del mes en Fijos
     (Daily primero, la casa y los recurrentes), Cuotas y Únicos, con filtros; «Cómo viene el mes» proyecta el daily al ritmo
     de hoy y lo compara con el mes anterior, la barra por tipo y el gráfico de los últimos 12 meses. Vista de 5 meses con
     ingresos, gasto, resto y cada concepto mes a mes. Tocar un concepto abre el panel; el Daily lleva a su pantalla.
     Freelance sale de las facturas cobradas en el mes. BarChart portado.
   - [x] Daily (19/12/2026): tu parte del daily del mes como número grande, por medio de pago, las compras en una sola tabla con día,
     hora, medio y reparto (sin títulos por día, 22/12/2026; filtros Todo, Solo tuyas y Con Agos), y cómo viene el mes: proyección al ritmo de hoy contra el mes
     anterior, promedio por día, día más alto y el gráfico por día. «A confirmar» aparece en el encabezado cuando hay pendientes.
   - [x] Recurrentes y fijos + panel de fijos (19/12/2026): lo que se va por mes con el % del sueldo, lo que falta pagar,
     Vivir solo y Recurrentes por grupo con cuándo se pagan y su último aumento (de `fijo_montos`), y cómo vienen en el año.
     El panel carga, cambia el monto solo este mes o de acá en adelante, borra sin tocar lo ya pagado y vuelve a sumar.
     El contrato del alquiler (ajuste por IPC, próximo ajuste estimado, mes N de 24 y vencimiento) sale de la tabla
     `contratos`, con los dos de Facu cargados (20/12/2026). Se carga, edita, renueva y borra desde Vivir solo (23/12/2026): renovar puede cortar
     el que está en curso y dejar el alquiler nuevo desde el mes en que arranca.
   - [x] Cuotas + panel de cuotas (19/12/2026): lo del mes, las que se terminan y lo que liberan, los planes por tarjeta con
     primera y última cuota, reparto y lo que falta, y cómo bajan los próximos 12 meses. El panel carga, edita y borra, con la
     primera cuota según el cierre de la tarjeta.
3. [x] Cuentas compartidas + imagen para WhatsApp. _En main el 20/12/2026, probadas en claro, oscuro y mobile; el pago de prueba se borró._
   Familia (Agustina y Yami): lo que se deben como número grande, el saldo con cada uno y «Saldar», la tabla del mes
   elegido (lo que venía sin saldar, en una fila; por persona en tabs) y lo que se viene el mes que sigue. Agos: el daily no suma, las cuotas
   de cada uno por mes y desde cuándo se equiparan, la tabla y los próximos 5 meses. Panel para saldar (te pasó o le pasaste,
   monto que arranca en lo que se deben, fecha, «Así queda»; también edita y borra un pago). Imagen dibujada en canvas a
   1080 × 1350 con los colores del tema: desde la última vez que quedaron a mano (lo de antes en una fila, así suma el saldo);
   en el celu se comparte con el archivo y en la compu se copia o se descarga. Los gastos se editan en Movimientos.
   Desde el 22/12/2026 no hay Familia: cada persona tiene su pestaña en Compartido, con la pantalla de Agos, y se elige en
   Configuración si se muestra. En el canvas, igual (láminas `Agustina` y `Agos`).
   Falta: el select de «Dónde entró» aparece recién cuando haya medios que sean cuentas (débito, saldo o efectivo).
4. [x] Inversiones, Activo, panel de operaciones y estados. _En main el 20/12/2026, probados en claro, oscuro y mobile; las
   operaciones de prueba se borraron._ Inversiones: lo invertido hoy (Total, Tradicional o Cripto, en pesos o dólares al MEP de
   cada fecha), dónde está, la evolución de 24 h a histórico (cierres diarios de Supabase y el precio en vivo del Worker),
   ganancia histórica, sin realizar, realizada y cobros, tenencias por plataforma con su logo y las últimas operaciones (los
   intereses diarios de Nexo, juntos por mes). Activo (`/inversiones/TICKER`): lo que tenés, cómo te va, el precio contra tu
   costo promedio y las compras que seguís teniendo. Panel: compra con búsqueda en todo el mercado, venta que queda o se retira
   (va a los ingresos del mes), cobro y mover plata; edita y borra. Precios caídos: el último precio, su hora y «Probar de nuevo».
   El costo promedio es uno por activo para todas las plataformas (el libro FIFO no separa por plataforma).
   - [x] Plazo fijo de Nexo (20/12/2026), en main y probado en claro, oscuro y mobile con datos reales; el plazo de
     prueba se borró. Lo que sigue es el diseño validado: detalle de USDT
     (`ActivoUSDT.dc.html`; la fila de USDT de Inversiones lo abre) con libre y en plazo fijo en «Dónde está», el interés
     del plazo hasta hoy, y una tabla de plazos (el vigente con su interés estimado, arriba de los terminados). Panel para
     crear, editar y renovar (`ActivoUSDTPlazoNuevo`, `…Editar`, `…Renovar`). Un plazo de N meses dura N × 30 días
     (`vencimientoDe` y `diasDelPlazo` en `src/domain/plazosFijos.ts`, decisión de Facu).
   - [x] Dashboard (20/12/2026), como en `Main.dc.html`: el patrimonio total (lo invertido más bancos y billeteras, en pesos o
     dólares al MEP de cada día) con lo que cambió en el mes, el mes en tres filas (Ingresos, Gasto, Resto) con «Ver gasto del mes»,
     la evolución con el cierre de cada mes contra el año pasado y dónde está la plata como leyenda, lo que se viene en 30 días
     (fijos con día de pago y el vencimiento de cada tarjeta con lo que suma su resumen) y los últimos movimientos. Estados de
     primer uso y carga; precios caídos con «Probar de nuevo». Probado en claro, oscuro y mobile. _Todos los fijos ya tienen
     su día de pago (24/12/2026)._
   - [x] Cuentas, bancos y billeteras (21/12/2026), como en `Cuentas.dc.html`: lo que hay en total (en pesos o dólares al MEP
     del día) y cuánto es de tu patrimonio, por moneda, y cada cuenta con cuándo la actualizaste y su saldo. Panel para cargar el
     saldo de un día o corregir uno, con «Así queda» y los anteriores, y para sumar o borrar una cuenta. MODO quedó como canal del
     pago (`canal`), no como medio: «Con MODO» en el panel de movimientos y «Santander con MODO» en las tablas. Probado en claro,
     oscuro y mobile con datos de prueba. _Los saldos de las tres cuentas (Santander en pesos y en dólares, Mercado Pago),
     cargados desde el 21/12/2026._
5. Freelance + Configuración.
   - [x] Configuración (20/12/2026), como en `Configuracion.dc.html`: una tab por sección (Medios de pago, Cierres de tarjetas,
     Personas, Integraciones, Acceso) con la acción de la abierta a la derecha, y el tema en el encabezado. Medios con su panel
     (débito o saldo, crédito o transferencia; «Así queda» con el mes al que van las compras), los próximos 5 resúmenes de cada
     tarjeta con la regla del motor y el modal para cargar las fechas del banco, personas con su panel y el botón rápido.
     Integraciones muestra de dónde llega cada cosa y el último import real; conectar los mails y el atajo queda para la Fase 6.
   - [x] Tabs con ícono en todas las pantallas (20/12/2026): `TabItem.icon` es obligatorio; el ícono sale solo en la activa.
   - [x] Freelance (20/12/2026), como en `Freelance.dc.html`: lo facturado en el año (número grande), el monotributo
     (cuota del fijo, últimos 12 meses y tope de la categoría; sin categoría cargada la infiere), las facturas por trimestre
     con filtro por cliente y «Cómo viene el año». Panel de factura para cargar, editar y borrar (C en pesos o E con el dólar
     del cobro, cliente nuevo desde el panel, el número que sigue y aviso si ya existe, «Así queda»).
   - [x] Cargar factura soltando el PDF de ARCA (20/12/2026), como en `LeerFactura.dc.html`: se suelta en cualquier pantalla
     (o se elige), se lee en el navegador con pdf.js y el QR de ARCA, y si todo cierra se guarda sola en una tanda que se
     deshace (cliente nuevo por CUIT con su alias, IIBB, cobro hoy, ingresos del mes del cobro); si no, frena en «Así queda»
     o dice qué falta. Con el panel abierto, el PDF lo completa. Columna nueva `facturas.nota`.
6. Landing + login + PWA.
   - [x] Landing sin sesión (19/12/2026) en `/bienvenida`, como en `Landing.dc.html`: logo, qué es, el mes que se arma solo y «Entrar».
     Sin sesión, todo lo de adentro (y Cerrar sesión) cae en la landing; con sesión, la landing va directo al dashboard. En el
     teléfono, el dibujo arriba a todo el ancho y «Entrar» a todo el ancho. El login suma el pie «Volver a la landing».
   - [x] Passkey para entrar (19/12/2026): Supabase Auth la soporta como login primario sin mail (supabase-js 2.120,
     `signInWithPasskey` y `registerPasskey`). Activada por la Management API con rp id `financitapp.com`
     y solo el origen de producción: Supabase rechaza `http://localhost:5173` con ese rp id (el origen tiene que ser el dominio o
     un subdominio), así que en local la passkey no anda y muestra el aviso «No se completó la passkey». En el login, «Entrar con
     passkey» y el estado de passkey cancelada del canvas.
   - [x] Registrar la passkey estando logueado (20/12/2026): en Configuración, tab Acceso (validada en el canvas): «Crear passkey»,
     la lista con nombre y fecha, y el panel para cambiarle el nombre o borrarla (sin Deshacer). En local falla por el rp id y muestra
     el aviso; se prueba en producción.
   - [x] PWA (19/12/2026) con vite-plugin-pwa: manifest, íconos de iOS y Android exportados del anillo (tinta sobre papel,
     `node scripts/iconos-pwa.mjs`), instalable, color de la barra según el tema. El service worker guarda solo la app
     (HTML, JS, CSS, fuentes, íconos) y se actualiza solo en cada deploy; nada de Supabase ni de `/api`.

### Fase 6 — Automatización

- [x] Ajustes de carga (22/12/2026): «Con MODO» en los fijos, moneda (pesos o dólares) en el panel de movimientos, «Cómo se divide»
  en lugar de «De quién es» en todos los paneles y Netflix cargado por su total, a medias con Agustina.
- [x] ARS y USD muestran lo mismo (22/12/2026): lo que está en dólares se ve y suma en pesos al dólar del día en que se paga (MEP;
  con crédito, el del vencimiento), y en USD se ve el mes entero convertido. El Medio dice cuánto era en dólares.
  _Compartido sigue con una cuenta por moneda._
- [x] Mercado Pago por su API (21/12/2026): los pagos llegan solos a "A confirmar" cada 10 minutos y los de un fijo (luz, gas,
  expensas, Movistar, seguros) le ponen el importe del mes. Cron del Worker en `worker/mercadopago/`.
- [x] Compras con la tarjeta de Mercado Pago al toque (27/12/2026): entran cuando se autorizan, sin esperar a que el comercio cobre (1 a 4 días).
  Si se anulan o cambian de importe antes de que las confirmes, se corrigen solas.
- [x] Reglas de pagos en Configuración (validada y en la app el 23/12/2026): ver, agregar, editar y borrar qué se hace con cada pago que llega
  solo (va a un fijo, solo el nombre o no se anota), sin SQL. Agregar una resuelve también el pago con que se arma, si seguía en A confirmar.
- [x] Fijos que se pagan de a varios (Peaje; validado y en la app el 26/12/2026): con la casilla «Sumar todos los pagos del mes», cada pago que llega se suma al ítem
- [ ] Conectar Mercado Pago de otros usuarios (OAuth), cuando se abra el registro.
- [ ] Mails de Santander → «A confirmar». Cada persona reenvía sus avisos a una dirección propia de la app (decisión de Facu,
  22/12/2026: sirve para más usuarios y no pide acceso a la casilla).
  - [x] Servidor (22/12/2026): `worker/mails/` lee consumos con tarjeta (también Apple Pay), débitos automáticos y transferencias,
    reconoce de quién es por la dirección y no duplica lo que también llega por Mercado Pago. Con tests y un aviso
    real leído, reenviado a mano (22/12/2026). Santander no manda mail por las transferencias ni los pagos con saldo en cuenta (Facu, 24/12/2026):
    esos se cargan a mano; por mail llega lo de las tarjetas.
  - [x] Dominio financitapp.com (22/12/2026) en Cloudflare con Email Routing: catch-all al Worker. La app pasa entera ahí (Auth, passkey y
    atajo) y la dirección de `workers.dev` queda apagada.
  - [x] Diseño en el canvas (22/12/2026): panel de Santander en Integraciones, con tres pasos (tu dirección, confirmar en Gmail y el
    filtro), conectado y un aviso sin leer (`ConfigMail*`). MODO deja de ser una fila: sus pagos llegan por el mail de Santander.
  - [x] Stepper y animación de la conexión en el canvas (22/12/2026): Santander, tu mail y Financitapp unidos por cables que se
    enchufan paso a paso, y el primer pago que viaja hasta la app. Al codearlo, los pasos y la escena van al design system.
  - [x] Conectar pasa a un modal (22/12/2026): primero elegís el banco (hoy solo se lee Santander; los demás, apagados), «Volver»
    en todos los pasos y el email para copiar a todo el ancho. Ya conectado, sigue en el panel lateral.
  - [x] Pasos de Gmail más cortos (22/12/2026), en el canvas y en la app: los clics en orden y el filtro sin nada para copiar (Gmail se abre con la
    búsqueda del remitente).
  - [x] Lee los avisos que reenviás a mano, citados o adjuntos (22/12/2026): `worker/mails/reenviado.ts`.
  - [x] Conectar en tres pasos, con la prueba al final (22/12/2026): conectar tu Gmail, el filtro y reenviar un aviso para ver que se lee.
    Si mandás varios, se listan todos, con lo que ya tenías marcado (`avisos_del_banco`); el panel del banco muestra los últimos 10.
  - [x] Página de dirección no encontrada, con su ilustración (`perdida`, en el DS): dentro de la app, con el menú (validada y en la app el 22/12/2026).
  - [ ] Otro banco: el camino es el mismo, pero cada uno necesita su lector en `worker/mails/` y mails de ejemplo.
  - [x] El modal y el panel en Configuración (22/12/2026): los pasos avanzan solos cuando llega el pedido de Gmail y el primer pago. No
    deja conectar hasta que haya dominio.
  - [x] `Steps`, `Connection` y `CopyField` en el design system publicado (22/12/2026).
  - [ ] Ver un aviso real en cuotas (¿total o cada una?) y uno de la Amex.
- [x] Atajo de iOS para Apple Pay (20/12/2026): `POST /api/atajo` en el Worker con token personal (secreto
  `ATAJO_TOKEN`). Crea el movimiento sin confirmar (origen `apple_pay`) con el medio reconocido por el nombre de la
  tarjeta de Wallet (o sin medio, con el nombre en la nota) y el mes de impacto del motor; el mismo comercio, monto y
  minuto no se duplica. Pasos para armarlo en el iPhone: `docs/atajo-ios.md` (Facu no lo arma
  por ahora, 24/12/2026: lo de Apple Pay tiene que llegar por el mail).
  A confirmar muestra «US$» en un pago en dólares.
- [x] Sync Binance con API key de solo lectura. _Desde el 24/12/2026, cada 5 minutos: órdenes, conversiones, pases desde Nexo y Simple Earn por mes (`worker/binance/`)._
- [x] Devengo diario de Nexo + conciliación por CSV (20/12/2026). Cron del Worker a las 06:05 UTC (`worker/nexo/`):
  registra los intereses del flexible como los paga Nexo, en NEXO: 3 % anual compuesto sobre el NEXO y 9,5 % sobre
  el USDT libre (lo que no está en un plazo fijo) pasado a NEXO al precio del momento; el día que vence un plazo
  fijo, su pago estimado. Un interés por día y activo (`origen_ref` `devengo:…`), completa días que faltan (hasta
  31) y no duplica. Contra el CSV del 1 al 13/12: NEXO sobre NEXO exacto (0,00008 NEXO en 13 días) y el USDT
  0,3 % abajo en total por el precio del día; del CSV al 19/12 da 2.867,982 NEXO contra 2.867,99 reales. Al
  cargar un CSV nuevo, el importador borra los estimados de los días que el CSV trae.

### Fase 7 — Pulido y futuro

- [x] Performance: carga diferida por pantalla, presupuesto en el build (arranque 190 de 210 kB gzip) y precarga por intención (20/12/2026, ver «Performance» en `CLAUDE.md`).
- [x] Accesibilidad: teclado en filas de tablas, datos de los gráficos para lectores, movimiento reducido en todo el DS. Los tres contrastes de marca que faltaban (centavos, atajo del botón primario y grises de placeholders e íconos), ajustados el 22/12/2026 (ver «Accesibilidad» en `CLAUDE.md`).
- [x] Daily: el Concepto sugiere los nombres que ya cargaste mientras escribís (23/12/2026).
- [x] Daily: «Solo mío» al dividir un gasto, lo que se aparta antes de dividir (23/12/2026).
- [x] Mobile a fondo (24/12/2026): barra flotante de vidrio como la de iOS con Dashboard, Confirmaciones, Gasto del mes, Inversiones y Más;
  «A confirmar» pasa a llamarse Confirmaciones; app instalada a pantalla completa, paneles que esquivan el teclado, tablas y encabezados sin
  cortes de 320 px a una tablet, y el teléfono acostado. _Probado en Chrome emulando el teléfono._
- [x] Barra del teléfono igual a la del video de Facu (24/12/2026): la de iOS 26, con la lente que agranda y curva al deslizar el dedo, en blanco
  y negro, con nombres cortos y la hamburguesa en Más. _Validada por Facu el 24/12/2026._
- [x] QA visual contra Claude Design: Facu lo ve bien (24/12/2026) y avisa si aparece algo.
- [x] Botón flotante para cargar desde cualquier pantalla (27/12/2026; láminas en la página «Botón para cargar» del canvas): en el celu va arriba de la barra y en Cuentas dice «Cargar movimiento». La pantalla nueva del grupo tiene que usar este mismo (`useCargar`). En su iPhone el teclado sube solo (27/12/2026).
- [x] Barra de arriba en el celu (volver, título centrado y una sola cosa a la derecha): láminas en el canvas (página «La barra de arriba, en el celu», 27/12/2026). Validada por Facu: el mes va dentro de la barra y los ajustes abren con la tuerca, nunca con tres puntos. Codeada el 27/12/2026: falta probarla en el iPhone.
- [x] En el celu, la barra de arriba sin degradé y los paneles se cierran arrastrándolos para abajo (28/12/2026). _Probado en Chrome con toques; falta el iPhone de Facu._
- [x] En el celu, sin el difuminado que iOS 26 dibuja arriba de la app instalada (2/1/2027). _La causa sale del código de WebKit; falta verlo en el iPhone de Facu._
- [x] La app se pasa sola a cada versión nueva, sin cerrarla (2/1/2027). _Probado en Chrome con dos versiones y el service worker de verdad; falta el iPhone de Facu._
- [x] Sin barra de scroll en el teléfono, en ninguna pantalla ni panel (2/1/2027).
- [ ] Avisos push de lo que comparten: plan en `docs/plan-avisos.md` y láminas en el canvas (página «Avisos»), validadas por Facu el 27/12/2026.
  - [ ] Etapa 1: un aviso de prueba, la pestaña Avisos de Configuración, las bajas y la privacidad. Codeada y probada en Chrome (27/12/2026);
    base y clave en producción. Llegó al iPhone de Facu (28/12/2026). Falta la compu.
  - [x] En la app se llaman Notificaciones y un modal las ofrece al abrirla (pedido de Facu, 27/12/2026).
  - [ ] Etapa 2: los avisos del grupo. Publicada y encendida el 28/12/2026; probada en local entre dos cuentas. Falta ver una real en los iPhones.
  - [x] Etapa 3: elegir qué te avisa y si muestra los montos, la franja para quien fue invitado y los pasos al terminar la cuenta en el iPhone
    (28/12/2026). _Probada en Chrome; falta verla en un iPhone._
  - [x] Etapa 4: verlos en `/admin`, Sistema: la última que anduvo y las fallas (28/12/2026).
- [x] Botones secundarios de vidrio y tabs que se deslizan, con el ícono que se abre al ritmo del dedo: validados por Facu en el canvas y pasados
  a la app (27/12/2026). _Probado por Facu en su iPhone (27/12/2026). Los paneles que se deslizan
  (`swipe`) están en `/ds` y en la pantalla del grupo. Se trababan a la mitad en su iPhone: desde el 28/12/2026 el
  gesto lo maneja la app y no el scroll del navegador, y Facu confirmó ahí que anda bien._
- [x] Botones secundarios en gris suave, sin vidrio; los meses del teléfono en una tira; y los pagos entre dos desde «Cargar movimiento» (Gasto / Pago), sin
  «Saldar» (28/12/2026). Elegido por Facu entre propuestas. _Probado en Chrome; falta verlo en un iPhone._
- [ ] Base para multiusuario: cuenta de Agos y un grupo con un solo saldo, como Splitwise. Plan en `docs/plan-multiusuario.md`.
  - [x] Etapa 1: respaldo que se comprueba solo y pruebas de permisos con dos usuarios (25/12/2026).
  - [x] Etapa 2: ninguna cuenta puede apuntar a datos de otra (25/12/2026).
  - [x] Etapa 3: nada fijo a nombre de Facu y primer uso de una cuenta nueva (26/12/2026).
  - [ ] Etapa 4: invitar y crear la cuenta, codeado (26/12/2026). `/privacidad`, publicada, y la cuenta de Agos, creada (entró con su passkey). El mail para entrar sale en español, activado, probado por Facu y con el sobre animado (27/12/2026). Agos ya confirmó su dirección en Cloudflare. Falta que cargue un gasto.
  - [ ] Etapa 5: grupo, con el daily y lo del mes juntos (decisión de Facu, 27/12/2026). La base del daily y la de lo del mes
    (únicos y cuotas), el saldo y la capa de datos, aplicados en producción (27/12/2026). Las pantallas, publicadas (27/12/2026): lo cargado
    desde diciembre y el historial de Splitwise ya están en el grupo (27/12/2026, `docs/plan-grupo-del-mes.md`). Falta probarlas en el iPhone. Los fijos divididos, después.
    Láminas con «Va a» (Daily o Del mes) y el historial de Splitwise en el canvas, página «Grupo»: validadas por Facu el 27/12/2026.
- [x] El grupo, con una sola cuenta para pesos y dólares (31/12/2026): lo que está en dólares suma al saldo al MEP de su día y dice cuánto era, y al cargar desde el
  grupo se elige la moneda. Antes, en ARS no se veía. _Probado en Chrome con dos cuentas de muestra._
- [ ] Panel de administración en `/admin`: todo el producto, solo para Facu. Plan en `docs/plan-admin.md`.
  - [x] Registro del uso por pantalla y de la última pasada de cada tarea (25/12/2026).
  - [x] Pantallas en el canvas (página «Administración»): validadas por Facu el 26/12/2026, con aceptación optativa.
  - [x] Base (26/12/2026): quién administra, aceptaciones, registro de accesos y las funciones que leen, con pruebas de permisos.
  - [x] `/admin` con Resumen, Usuarios, Uso y Sistema (26/12/2026).
  - [ ] Una persona, con su plata si aceptó.
  - [ ] Aceptación, si algún día hace falta (`/privacidad` ya está publicada, 26/12/2026).

---

## 6. Lo que necesito de vos

1. ~~**Supabase:** switcheá el conector a la cuenta del proyecto.~~ Reemplazado por un token de la Management API en `.env.local` (19/12/2026).
2. **Calendario de cierres** de tus tarjetas de crédito: están los que se conocen; los que vienen se cargan en Configuración cuando el banco los publique
   y mientras tanto vale la regla.
