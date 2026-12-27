# Reglas de taste

Base de todo el proyecto. Cada diseño en Claude Design y cada cambio de UI en código se revisa contra esta lista antes de mostrarse. Si algo que pide Facu choca con una regla, se marca y se debate; no se diseña en silencio.

Fuentes: los 129 patrones de [antiwebslop.com/patrones-de-slop](https://antiwebslop.com/patrones-de-slop) (leídos el 13/12/2026) y la guía propia de ilustraciones vectoriales a medida.

---

## 1. Prohibido (patrones de slop)

### Componentes
- Tarjeta redondeada con sombra difusa e ícono arriba.
- Franja de color a un costado o barra gruesa arriba de una tarjeta.
- Borde finito + sombra enorme.
- Inputs en forma de pastilla.
- Glassmorphism (vidrio esmerilado). Excepciones pedidas por Facu: las perillas del toggle de tema y del switch, la barra del teléfono y, desde el 27/12/2026, los botones secundarios y la barra de arriba.
- Todos los botones con estilo primario.
- Gráficos de adorno sin datos reales.
- Un spinner como único contenido mientras carga.
- Punto que late junto a "en vivo".
- Borde con degradado animado.
- Logos inventados, testimonios inventados, carruseles de testimonios, avatares con "+2.000".
- Mockups hechos de barras grises; terminales falsas.
- Componentes de librería (shadcn y similares) tal como vienen.
- Formularios con todo obligatorio o con campos de más.
- Sellos del generador olvidados.
- Estado vacío genérico ("No hay elementos todavía").

### Textos
- Botones que no dicen nada ("Empezar", "Saber más", "Enviar"): el botón dice lo que pasa ("Guardar gasto", "Dividir con Agos").
- Frases de marketing vacías: "Desbloquea el poder de…", "Todo en un solo lugar", "Llevá tu negocio al siguiente nivel", "El futuro de X ya está aquí", "¿Por qué elegirnos?".
- Tríadas de eslogan ("Rápido. Simple. Seguro.", "Sin fricción, sin esfuerzo…").
- Construcciones "No es X. Es Y." y "Sin relleno. Solo resultados.".
- Bajadas que repiten el título.
- Rayas largas (—) por todos lados.
- Beneficios genéricos y cifras redondas sin fuente.
- Emojis en el texto o en los títulos; cohetes y chispas.
- "¡Ups! Algo salió mal": los errores dicen qué pasó y qué hacer.
- Urgencia falsa; marcas de tiempo inventadas.
- Copy que explica cómo usar un botón.
- Voz de sistema en vez de voz de persona.
- Saludo genérico tipo "Buenas tardes, Facu 👋".
- Muletillas de moda ("teatro").

### Tipografía
- Inter, Geist, Space Grotesk, Plus Jakarta Sans, Poppins.
- Serif fina "editorial"; serif con una palabra en cursiva; una palabra destacada en color en el título.
- Pastilla arriba del título ("✦ Nuevo"); etiqueta en mayúsculas sobre cada título o que repite el título; "PALABRA — fragmento".
- Títulos de cinco renglones; interletrado tan negativo que las letras se tocan.
- Monoespaciada como disfraz técnico (`[ SISTEMA_LISTO ]`). Para montos se usan cifras tabulares de la sans, no mono.
- Fuente del sistema como título; falta de escala tipográfica.
- Metadatos separados por puntos medios ("·").
- Mayúscula Inicial En Cada Palabra.

### Estructura
- Tres tarjetas iguales con ícono; la misma plantilla en cada sección.
- Tarjetas dentro de tarjetas.
- Pasos 01, 02, 03.
- Landing con las secciones de siempre (hero, logos, features x3, testimonios, precios, CTA); hero centrado con dos botones; hero a pantalla completa con flecha.
- Todo centrado; columna angosta al centro; zigzag imagen-texto.
- Todo con el mismo peso; el mismo espacio entre todo.
- Grilla bento por defecto.
- Disfraz de periódico; neobrutalismo de plantilla.
- Un modal para todo.
- Menú en pastilla flotante; header "logo + 3 links + botón"; footer con columnas de links.
- Tres planes con el del medio "Más popular"; FAQ en acordeón genérico.
- Dashboard de plantilla con KPIs genéricos ("$45.231", "+20,1%").
- Oscuro con neón "porque es técnico".

### Color
- Degradado violeta → azul; índigo de Tailwind; paleta default de Tailwind como marca.
- Cian/neón sobre negro; negro con un solo acento ácido; crema + serif + terracota.
- Grises fríos sin ningún matiz.
- Blobs difusos, halos detrás del título, botones, textos o franjas con degradado, bordes que brillan.
- Gris tan claro que no se lee.
- Un color distinto para cada estado o insignia.

### Imágenes
- Stock de gente con laptop; isométricas pastel; formas abstractas en lugar de contenido.
- Fondos de aurora, cuadrícula, puntitos, rayas diagonales, grano/ruido.
- Teléfonos inventados con pantallas grises; fotos recortadas en manchas o tapadas con un velo.
- Imágenes rotas o placeholders que nunca cargan.

### Movimiento
- Todo aparece subiendo al hacer scroll.
- Tarjetas que se elevan al hover.
- Rebotes elásticos.
- Cursor que parpadea en el título.
- Carrusel infinito de logos.
- `transition: all`.
- Cifras que cuentan desde 0.
- Cosas que flotan sin motivo.

### Íconos
- Ícono en un cuadrado arriba de cada título.
- Emojis como íconos.
- Lucide tal cual (usamos Solar `linear`, personalizado en tamaño y trazo al DS).
- Chispa ✨ para "IA".
- Flecha → al final de cada link.
- Logo de rayo o chispa en un cuadrado.
- Listas con tildes ✓ como viñetas.

---

## 2. Choques con el doc

Pedidos del proyecto que rozan un patrón. Las filas marcadas **Decidido** las definió Facu el 13/12/2026; el resto son propuestas que se confirman al verlas en Claude Design.

| Pedido | Patrón que roza | Estado | Regla |
|---|---|---|---|
| Contenedor de contenido con radius (el layout base) | Tarjetas dentro de tarjetas | **Decidido** | Se permiten superficies anidadas si los radios están claramente diferenciados y encajan: radio interior = radio exterior − padding (radios concéntricos). Cada nivel con su token de radio; nunca el mismo radio en dos niveles seguidos. |
| Dashboard con números importantes (patrimonio, gasto del mes) | Cifra enorme + etiqueta chica · KPIs de plantilla | **Decidido** | Los números grandes van si están bien jerarquizados: un protagonista claro por pantalla, el resto en escalones menores, siempre con contexto real (variación, período, comparación). Nunca una fila de tiles iguales con el mismo peso. |
| Escala de grises como base | Grises fríos sin matiz | Propuesta | Grises con un matiz propio (definido en branding), en varios pasos, no slate/zinc. |
| Precios en vivo | Punto que late "en vivo" · "Actualizado hace 2 min" | **Decidido** | Indicador animado permitido en **un solo lugar** de la app, para un dato puntual que lo amerite (a definir en diseño). En el resto: hora real de la última cotización, sin animación, y aviso solo si el dato está viejo. |
| Microinteracciones suaves | Rebotes elásticos | Propuesta | Springs sin rebote visible (amortiguación crítica). Duraciones cortas. |
| Montos que se actualizan | Cifras que cuentan desde 0 | Propuesta | Nunca animar al cargar. Al cambiar un valor, transición mínima de dígitos (solo los que cambian). |
| Dashboard con varios bloques | Grilla bento | Propuesta | La grilla sale del contenido de cada pantalla, no de un patrón de tamaños variados. |
| Confirmar borrados | Un modal para todo | Propuesta | Borrado inmediato con "Deshacer" en un toast; modal solo para lo irreversible (borrar un mes, una cuenta). |
| Estados por color (pagado, pendiente, cuota 3/6) | Una insignia de color por estado | Propuesta | Estados en escala de grises + forma/texto. Color solo para verde/rojo de data y error. |
| Tema oscuro | Oscuro con neón | Propuesta | Oscuro con los mismos grises con matiz y el primario de siempre, sin glow. |

---

## 3. Ilustraciones

Adaptado de la guía propia. No se copia la estética del portfolio: se usa el sistema.

- **Piezas reales del producto**: una fila de gasto, una cuota 3/6, una línea de cotización, el split de una compra, la tarjeta de un activo. Nada de personajes, manos, cohetes, chanchitos, monedas 3D ni íconos de librería.
- **Un protagonista y una o dos piezas de apoyo.** Más de tres grupos en escena: sobra uno.
- **Se entiende sin leer.** El texto de adentro es texto real de la app (un monto, "Mitad con Agos"), nunca copy de marketing.
- **Un solo grosor de trazo** (1.5 en unidades del viewBox; 2 solo para el dato activo). Sin relleno salvo superficies con rol. Esquinas rectas salvo piezas que en la app son redondeadas. `linecap`/`linejoin` round. Coordenadas enteras o .5.
- **Sin degradados, sombras, blur, opacidades parciales ni imágenes adentro.**
- **Todo es token.** La paleta de la ilustración se arma por roles (estructura, estructura suave, relleno, superficie elevada, panel, título, texto, apagado, acento, tinta sobre acento, área) con valores para claro y oscuro definidos en branding. Ningún hex en un dibujo.
- **Un acento por ilustración**, que es el primario de la marca. Si aparece en más de 4 o 5 elementos, dejó de ser acento.
- **Lienzos fijos** (a definir en branding con los tamaños reales de la app): empty state, cabecera de sheet/modal, confirmación de éxito, error, landing y login. No se inventan otros.
- **Texto en SVG**: la sans de la marca, 11 a 17 px, semibold solo para lo que en la app es título o botón.
- **Cuándo se animan**: solo empty states, éxito de una acción, error, landing y login. El resto, quietas. Uno o dos gestos que imitan algo que la app haría (una línea que se dibuja, un monto que se tilda, un cursor en un input), con la mayor parte del ciclo en pausa. Solo `transform`, `opacity` y `stroke-dashoffset`. Quietas con `prefers-reduced-motion`. Se pausan fuera de pantalla.
- **En código**: SVG inline dentro de un componente base que fija panel, trazo y tipografía (tipografía por clase, no por atributo). Galería de desarrollo con todo el set, selector de tema y de ancho. Peso objetivo 2 a 5 KB por escena.

### Checklist de entrega de una ilustración
- [ ] Hecha con piezas reales de la app y se entiende sin leer.
- [ ] Usa uno de los lienzos fijos y respeta márgenes.
- [ ] Un solo grosor, esquinas rectas, sin relleno salvo superficies.
- [ ] Todos los colores son tokens; un solo acento en pocas cosas.
- [ ] Texto de 11 px o más.
- [ ] Uno o dos gestos o ninguno; quieta con movimiento reducido.
- [ ] Se ve bien en claro, en oscuro y a 375 px.
- [ ] Al lado de las demás parece de la misma mano.

---

## 4. Checklist antes de mostrar un diseño o mergear UI

- [ ] Ningún patrón de la sección 1.
- [ ] Si roza algo de la sección 2, se usa la propuesta acordada.
- [ ] Jerarquía clara: una cosa protagonista por pantalla.
- [ ] Espaciado con ritmo, no uniforme.
- [ ] Primario usado en pocas cosas; verde/rojo solo para data y estados.
- [ ] Copy en español rioplatense, específico, sin emojis ni frases de marketing.
- [ ] Microinteracciones con propósito; hover solo donde hace algo.
- [ ] Claro, oscuro y mobile revisados.
- [ ] Estados vacíos, carga y error diseñados (sin spinner solo).
