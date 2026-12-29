"""Builds the Financitapp design system files under ds/project (+ a local QA copy under ds/qa)."""
import base64
import json
import math
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
PROJ = os.path.join(HERE, "project")
QA = os.path.join(HERE, "qa")
ICON_DIR = os.path.join(HERE, "vendor", "icons")
FONT_DIR = os.path.join(HERE, "vendor", "fonts")


def write(rel, text, root=PROJ):
    path = os.path.join(root, rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


for d in (PROJ, QA):
    if os.path.isdir(d):
        shutil.rmtree(d)

# ---------------------------------------------------------------- tokens
GL = ["#FFFFFF", "#F6F5F2", "#EEEDE8", "#E2E0DA", "#CFCCC4", "#8B877E", "#6E6A63", "#66625B", "#57534C", "#2E2C28", "#1C1B18"]
GD = ["#121110", "#1A1917", "#23221F", "#2F2D29", "#3E3B36", "#7A756C", "#9A958B", "#ADA89E", "#C2BDB3", "#DAD6CD", "#F2F0EB"]
STEPS = ["0", "50", "100", "200", "300", "400", "500", "600", "700", "800", "900"]
GRAY_USE = {
    "0": "Superficie en claro; fondo de la app en oscuro.",
    "50": "Fondo de la app en claro; superficie en oscuro.",
    "100": "Superficie hundida, filas en hover, grilla de gráficos.",
    "200": "Bordes y divisores.",
    "300": "Bordes fuertes, barras de gráfico sin destacar, texto deshabilitado.",
    "400": "Íconos de campos, opciones y menú, línea de comparación, barra de gráfico en hover y cuarto tono del anillo: 3:1 o más sobre todas las superficies. No es para texto.",
    "500": "Texto terciario e íconos en reposo. En claro se oscureció de #75716A a #6E6A63 para llegar a 4,5:1 sobre gray-100.",
    "600": "Paso intermedio; tono del heatmap.",
    "700": "Texto secundario, segundo tono del anillo.",
    "800": "Paso intermedio; tono del heatmap.",
    "900": "Tinta: texto principal, logo, línea de los gráficos.",
}
colors = []
for i, s in enumerate(STEPS):
    colors.append({"name": f"gray-{s}", "value": {"light": GL[i], "dark": GD[i]}, "usage": GRAY_USE[s]})
COBALT = [("50", "#EEF1FF"), ("100", "#DCE2FF"), ("200", "#B5C2FF"), ("300", "#8A9EFF"), ("400", "#5B7BFF"), ("500", "#2346E8"), ("600", "#1A36B8"), ("700", "#142A8C")]
for s, v in COBALT:
    colors.append({"name": f"cobalt-{s}", "value": v, "usage": "Escala del cobalto, el único color de la interfaz. Usá los tokens semánticos accent-*; la escala es para casos puntuales."})
UP = [("50", "#E6F4EC"), ("200", "#B7DFC6"), ("400", "#6BBF8E"), ("600", "#187A42"), ("800", "#136135")]
DOWN = [("50", "#FBEAE8"), ("200", "#F4BDB7"), ("400", "#E8786C"), ("600", "#C4352A"), ("800", "#9C2318")]
for s, v in UP:
    colors.append({"name": f"green-{s}", "value": v, "usage": "Escala de suba. Solo datos: suba o a favor." + (" Se oscureció de #1F8A4C a #187A42 para texto 4,5:1." if s == "600" else "")})
for s, v in DOWN:
    colors.append({"name": f"red-{s}", "value": v, "usage": "Escala de baja. Solo datos: baja o en contra." + (" Se oscureció de #D33A2C a #C4352A para texto 4,5:1." if s == "600" else "")})


def tk(name, light, dark, usage):
    colors.append({"name": name, "value": {"light": light, "dark": dark}, "usage": usage})


tk("bg", "{gray-50}", "{gray-0}", "Fondo de la app, detrás del sidebar y del contenedor de contenido.")
tk("surface", "{gray-0}", "{gray-50}", "Contenedor de contenido, paneles, inputs, tablas.")
tk("surface-raised", "{gray-0}", "{gray-100}", "Menús, tooltips, modales, sheets, knob del tema: lo que flota.")
tk("sunken", "{gray-100}", "{gray-100}", "Hover de filas y opciones, pista de tabs segmentados, kbd. En oscuro, dentro de lo que flota (menús, modales, sheets) sube a gray-200 para despegarse de surface-raised.")
tk("line", "{gray-200}", "{gray-200}", "Bordes de paneles y divisores de 1 px.")
tk("line-strong", "{gray-300}", "{gray-300}", "Borde de botones secundarios y chips.")
tk("line-control", "#D3CFC7", "#3A3733", "Borde de inputs, selects y date picker en reposo: un gris suave. El label y el fondo identifican el campo.")
tk("line-control-focus", "{gray-500}", "{gray-500}", "Borde de inputs y selects con el foco puesto por mouse (sin anillo).")
tk("ink", "{gray-900}", "{gray-900}", "Texto principal sobre bg, surface, surface-raised y sunken (más de 14:1).")
tk("ink-2", "{gray-700}", "{gray-700}", "Texto secundario y labels de campos sobre bg, surface y sunken (6,5:1 o más).")
tk("ink-3", "{gray-500}", "{gray-500}", "Texto terciario, hints, ejes, placeholders sobre bg, surface y sunken (4,5:1 o más en los dos temas).")
tk("ink-disabled", "{gray-300}", "#5C5850", "Texto deshabilitado. No lleva información que haga falta leer.")
tk("icon", "{gray-500}", "{gray-500}", "Íconos en reposo (3:1 o más sobre todas las superficies).")
tk("accent", "{cobalt-500}", "#6A87FF", "Texto y marcas cobalto: selección, link, check, borde en foco. 4,9:1 o más sobre bg, surface y sunken. En oscuro se aclaró de #5B7BFF a #6A87FF.")
tk("accent-fill", "{cobalt-500}", "#3D5EF5", "Fondo del botón principal y del switch encendido. Una acción principal por pantalla.")
tk("accent-fill-hover", "{cobalt-600}", "{cobalt-500}", "Hover del botón principal.")
tk("accent-fill-press", "{cobalt-700}", "{cobalt-600}", "Botón principal mientras se aprieta.")
tk("press", "{gray-200}", "{gray-200}", "Fondo de botones secundarios y ghost mientras se aprietan.")
tk("on-accent", "#FFFFFF", "#FFFFFF", "Texto sobre accent-fill (5,1:1 en oscuro, 6,8:1 en claro).")
tk("accent-soft", "{cobalt-50}", "#1E2547", "Fondo de selección suave; accent encima llega a 4,5:1.")
tk("accent-inverse", "{cobalt-300}", "{cobalt-500}", "Acción dentro de un toast, que usa los colores invertidos (ink de fondo).")
tk("focus", "{accent}", "{accent}", "Anillo de foco: 2 px sólido, separado 2 px. 3:1 o más sobre todas las superficies.")
tk("up", "{green-600}", "#3DD68C", "Suba, a favor, ingreso. Texto sobre bg, surface y sunken (4,5:1 o más). Siempre con signo + o palabra, nunca solo el color.")
tk("up-soft", "{green-50}", "#15301F", "Fondo suave de un dato a favor; up encima llega a 4,7:1.")
tk("down", "{red-600}", "#FF6B5E", "Baja, en contra, gasto destacado, error. Texto sobre bg, surface y sunken (4,5:1 o más). Siempre con signo − o palabra.")
tk("down-soft", "{red-50}", "#3A1A17", "Fondo suave de error o dato en contra; hover del botón danger.")
tk("data-base", "{gray-900}", "{gray-900}", "Línea principal de un gráfico.")
tk("data-highlight", "{accent}", "{accent}", "El dato destacado: el último punto, el mes actual. Uno por gráfico.")
tk("data-muted", "{gray-300}", "{gray-300}", "Barras y series que no son el foco.")
tk("data-grid", "{gray-100}", "{gray-200}", "Grilla horizontal de 1 px. Sin ejes cerrados.")
tk("knob", "#FFFFFF", "{gray-900}", "Perilla del switch.")
tk("track", "{gray-200}", "{gray-200}", "Pista del switch apagado.")
tk("nav-hover", "rgba(28, 27, 24, 0.04)", "rgba(242, 240, 235, 0.05)", "Hover de ítems del sidebar.")
tk("nav-active", "rgba(28, 27, 24, 0.065)", "rgba(242, 240, 235, 0.085)", "Ítem activo del sidebar: una pastilla que se desliza.")
tk("glass-fill", "rgba(255, 255, 255, 0.58)", "rgba(255, 255, 255, 0.10)", "Perillas de vidrio: toggle de tema y switch. Solo ahí.")
tk("glass-knob", "rgba(255, 255, 255, 0.82)", "rgba(242, 240, 235, 0.88)", "Perilla de vidrio del switch: casi blanca, deja pasar un poco del cobalto.")
tk("glass-lens", "rgba(255, 255, 255, 0.42)", "rgba(242, 240, 235, 0.30)", "La perilla del switch mientras la apretás: una lente que deja ver el riel.")
tk("glass-edge", "rgba(255, 255, 255, 0.90)", "rgba(255, 255, 255, 0.22)", "Borde y brillo superior de la perilla de vidrio.")
tk("scroll-thumb", "rgba(28, 27, 24, 0.32)", "rgba(242, 240, 235, 0.30)", "Barra de scroll flotante en reposo.")
tk("scroll-thumb-hover", "rgba(28, 27, 24, 0.50)", "rgba(242, 240, 235, 0.50)", "Barra de scroll cuando la agarrás o pasás por encima.")
tk("scrim", "rgba(28, 27, 24, 0.32)", "rgba(0, 0, 0, 0.56)", "Velo detrás de modales, sheets y el buscador.")

fonts = [
    {"family": "Schibsted Grotesk", "file": "fonts/SchibstedGrotesk-latin.woff2", "weight": "400 900", "style": "normal",
     "unicodeRange": "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"},
    {"family": "Schibsted Grotesk", "file": "fonts/SchibstedGrotesk-latin-ext.woff2", "weight": "400 900", "style": "normal",
     "unicodeRange": "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF"},
]
tokens = {
    "name": "Financitapp", "version": 1,
    "color": {"themes": [{"id": "light", "name": "Claro"}, {"id": "dark", "name": "Oscuro"}], "tokens": colors},
    "type": {
        "fonts": fonts,
        "families": {"sans": "\"Schibsted Grotesk\", system-ui, sans-serif"},
        "groups": [
            {"name": "Cifras y títulos", "family": "sans", "styles": [
                {"name": "figure-xl", "fontSize": "48px", "lineHeight": "52px", "fontWeight": 600, "letterSpacing": "-0.03em", "sample": "$ 1.210.777,32", "usage": "La cifra protagonista de una pantalla. Una sola."},
                {"name": "title", "fontSize": "32px", "lineHeight": "38px", "fontWeight": 600, "letterSpacing": "-0.02em", "sample": "Resumen de diciembre", "usage": "Título de pantalla y cifras de tarjetas (Stat)."},
                {"name": "section", "fontSize": "22px", "lineHeight": "28px", "fontWeight": 600, "letterSpacing": "-0.01em", "sample": "Cuotas que vienen", "usage": "Título de sección; cifra mediana."},
            ]},
            {"name": "Texto", "family": "sans", "styles": [
                {"name": "body", "fontSize": "15px", "lineHeight": "23px", "fontWeight": 400, "sample": "Agos te debe $ 8.984,87 de la cena del sábado.", "usage": "Texto corrido, ítems de navegación, valores de inputs."},
                {"name": "body-strong", "fontSize": "15px", "lineHeight": "23px", "fontWeight": 600, "sample": "Cuenta compartida con Agos", "usage": "Título de panel, énfasis puntual."},
                {"name": "small", "fontSize": "13px", "lineHeight": "18px", "fontWeight": 400, "sample": "Vence el 15 de enero, cuota 4 de 6.", "usage": "Tablas, hints, descripciones, toasts."},
                {"name": "control", "fontSize": "13px", "lineHeight": "18px", "fontWeight": 500, "sample": "Cargar gasto", "usage": "Botones, tabs, chips, labels de campos."},
                {"name": "label", "fontSize": "12px", "lineHeight": "16px", "fontWeight": 500, "sample": "Disponible hoy", "usage": "Encabezados de tabla, etiquetas de ejes y de grupos. Sin mayúsculas forzadas en la interfaz."},
            ]},
        ],
    },
    "spacing": {"tokens": [
        {"name": "space-1", "value": "4px", "usage": "Separación mínima: label y su cifra."},
        {"name": "space-2", "value": "8px", "usage": "Ícono y texto, botones entre sí, margen del contenedor de contenido."},
        {"name": "space-3", "value": "12px", "usage": "Padding horizontal de inputs y celdas."},
        {"name": "space-4", "value": "16px", "usage": "Padding de botones medianos; separación entre campos."},
        {"name": "space-5", "value": "20px", "usage": "Padding de paneles."},
        {"name": "space-6", "value": "24px", "usage": "Separación entre paneles; padding de modales."},
        {"name": "space-8", "value": "32px", "usage": "Separación entre grupos de una pantalla."},
        {"name": "space-10", "value": "40px", "usage": "Padding horizontal del contenido en escritorio."},
        {"name": "space-12", "value": "48px", "usage": "Aire grande: estados vacíos."},
        {"name": "space-16", "value": "64px", "usage": "Aire de landing y login."},
    ]},
    "radius": {"tokens": [
        {"name": "radius-xs", "value": "4px", "usage": "Kbd, opciones de lista, tabs segmentados."},
        {"name": "radius-sm", "value": "6px", "usage": "Botones, inputs, selects, ítems del sidebar, tooltips."},
        {"name": "radius-md", "value": "8px", "usage": "Menús, toasts, el campo de importe."},
        {"name": "radius-lg", "value": "12px", "usage": "Paneles, modales, sheets, buscador."},
        {"name": "radius-xl", "value": "16px", "usage": "El contenedor de contenido de la app (la hoja sobre el fondo)."},
        {"name": "radius-full", "value": "999px", "usage": "Pista de switches y del toggle de tema, badges numéricos. Nunca en botones, inputs ni chips."},
    ]},
    "shadow": {"tokens": [
        {"name": "shadow-sm", "value": {"light": "0 1px 2px rgba(28, 27, 24, 0.06), 0 4px 12px rgba(28, 27, 24, 0.06)", "dark": "0 1px 2px rgba(0, 0, 0, 0.4), 0 4px 12px rgba(0, 0, 0, 0.32)"}, "usage": "Menús, tooltips, knob del tema, ítem que se arrastra."},
        {"name": "shadow-lg", "value": {"light": "0 2px 6px rgba(28, 27, 24, 0.06), 0 16px 40px rgba(28, 27, 24, 0.12)", "dark": "0 2px 6px rgba(0, 0, 0, 0.4), 0 16px 40px rgba(0, 0, 0, 0.48)"}, "usage": "Modales, sheets, buscador, toasts."},
        {"name": "shadow-glass", "value": {"light": "inset 0 1px 0 rgba(255, 255, 255, 0.9), inset 0 -1px 1px rgba(28, 27, 24, 0.06), 0 1px 2px rgba(28, 27, 24, 0.10), 0 3px 10px rgba(28, 27, 24, 0.10)", "dark": "inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 -1px 1px rgba(0, 0, 0, 0.3), 0 1px 2px rgba(0, 0, 0, 0.5), 0 3px 10px rgba(0, 0, 0, 0.4)"}, "usage": "Perilla de vidrio del toggle de tema: brillo arriba, sombra corta abajo."},
    ]},
    "size": {"tokens": [
        {"name": "control-sm", "value": "28px", "usage": "Alto de botones chicos y chips."},
        {"name": "control-md", "value": "36px", "usage": "Alto de botones, inputs, selects e ítems del sidebar."},
        {"name": "control-lg", "value": "44px", "usage": "Alto de botones grandes y del importe mediano."},
        {"name": "sidebar-width", "value": "240px", "usage": "Ancho del sidebar en escritorio."},
    ]},
    "duration": {"tokens": [
        {"name": "dur-fast", "value": "120ms", "usage": "Hover, toggles, foco."},
        {"name": "dur-base", "value": "180ms", "usage": "Menús, tooltips, indicador de tabs, snap del toggle de tema."},
        {"name": "dur-slow", "value": "280ms", "usage": "Modales, sheets, cambios de vista."},
        {"name": "dur-reveal", "value": "560ms", "usage": "Cambio de tema: el tema nuevo se abre en círculo desde el toggle."},
        {"name": "dur-ring", "value": "90ms", "usage": "Cada tramo del anillo en la animación del logo."},
    ]},
    "easing": {"tokens": [
        {"name": "ease-out", "value": "cubic-bezier(0.2, 0, 0, 1)", "usage": "La curva de casi todo: salida rápida, llegada suave, sin rebote. Animá opacidad y posición."},
        {"name": "ease-press", "value": "cubic-bezier(0.3, 0, 0.2, 1)", "usage": "Apretar y soltar botones y la perilla del tema: firme al hundirse, suave al volver. Sin rebote."},
        {"name": "ease-in", "value": "cubic-bezier(0.4, 0, 1, 1)", "usage": "Salidas: lo que se cierra o se va acelera al irse. Más corto que la entrada."},
        {"name": "ease-sheet", "value": "cubic-bezier(0.32, 0.72, 0, 1)", "usage": "Paneles que entran desde el borde: arranque decidido y una llegada larga y suave. Sin rebote."},
    ]},
}
write("tokens.json", json.dumps(tokens, ensure_ascii=False, indent=1) + "\n")

# fonts
for src, dst in (("latin.woff2", "SchibstedGrotesk-latin.woff2"), ("latin-ext.woff2", "SchibstedGrotesk-latin-ext.woff2")):
    os.makedirs(os.path.join(PROJ, "fonts"), exist_ok=True)
    shutil.copy(os.path.join(FONT_DIR, src), os.path.join(PROJ, "fonts", dst))

# ---------------------------------------------------------------- local tokens.css (QA only)
cmap = {t["name"]: t["value"] for t in colors}


def resolve(v, theme):
    if isinstance(v, dict):
        v = v.get(theme, v["light"])
    m = re.fullmatch(r"\{(.+)\}", v)
    return f"var(--{m.group(1)})" if m else v


css = ["/* QA local: compilado como lo hace la página */"]
for f in fonts:
    css.append(f"@font-face{{font-family:'{f['family']}';src:url('../project/{f['file']}') format('woff2');font-weight:{f['weight']};font-style:normal;font-display:swap;unicode-range:{f['unicodeRange']}}}")
for theme, sel in (("light", ':root,[data-theme="light"]'), ("dark", '[data-theme="dark"]')):
    decl = [f"--{t['name']}:{resolve(t['value'], theme)}" for t in colors]
    decl += [f"--{t['name']}:{t['value'][theme]}" for t in tokens["shadow"]["tokens"]]
    css.append(sel + "{" + ";".join(decl) + "}")
other = []
for fam in ("spacing", "radius", "size", "duration", "easing"):
    other += [f"--{t['name']}:{t['value']}" for t in tokens[fam]["tokens"]]
other.append("--font-sans:" + tokens["type"]["families"]["sans"])
css.append(":root{" + ";".join(other) + "}")
write("tokens.css", "\n".join(css) + "\n", QA)

# ---------------------------------------------------------------- icons + bundle
icons = {}
for fn in sorted(os.listdir(ICON_DIR)):
    s = open(os.path.join(ICON_DIR, fn), encoding="utf-8").read()
    inner = re.search(r"<svg[^>]*>(.*)</svg>", s, re.S).group(1).strip()
    icons[fn[:-4]] = inner

COMPONENTS = ["Logo", "Icon", "Brand", "Amount", "Stat", "Button", "TextField", "AmountInput", "Select", "FieldPair", "DatePicker", "MonthPicker", "MonthStrip", "Toggle", "CheckTile", "CopyField", "ThemeToggle",
              "Chip", "Steps", "Connection", "Tabs", "Sidebar", "CommandMenu", "Table", "LineChart", "BarChart", "RingChart",
              "Modal", "Sheet", "Toast", "Skeleton", "EmptyState", "Notice", "Illustration", "Panel", "ScrollArea", "AppShell"]
src = open(os.path.join(HERE, "src", "bundle.src.js"), encoding="utf-8").read()
src = src.replace("/*ICONS*/{}", json.dumps(icons, ensure_ascii=False))
# logos de bancos, billeteras, tarjetas e inversiones: vendor/marcas (webp de 96 px, fuentes en marcas.json)
BRAND_DIR = os.path.join(HERE, "vendor", "marcas")
brands = {}
for m in json.load(open(os.path.join(BRAND_DIR, "marcas.json"), encoding="utf-8")):
    b64 = base64.b64encode(open(os.path.join(BRAND_DIR, m["id"] + ".webp"), "rb").read()).decode()
    brands[m["id"]] = {"n": m["nombre"], "g": m["grupo"], "src": "data:image/webp;base64," + b64}
src = src.replace("/*BRANDS*/{}", json.dumps(brands, ensure_ascii=False))
header = "/* @ds-bundle: " + json.dumps({"format": 4, "namespace": "Financitapp", "components": [{"name": c} for c in COMPONENTS]}) + " */\n"
bundle = header + src
assert "</script" not in bundle.lower() and "<!--" not in bundle, "bundle has forbidden sequence"
write("components/bundle.js", bundle)
write("components/bundle.css", open(os.path.join(HERE, "src", "bundle.css"), encoding="utf-8").read())
write("components/index.d.ts", open(os.path.join(HERE, "src", "index.d.ts"), encoding="utf-8").read())

# ---------------------------------------------------------------- previews + readmes
from previews import PREVIEWS  # noqa: E402
from readmes import READMES  # noqa: E402

QA_HEAD = """<link rel="stylesheet" href="./tokens.css"><link rel="stylesheet" href="../project/components/bundle.css">
<script src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js"></script>
<script src="../project/components/bundle.js"></script>
<script>document.documentElement.setAttribute('data-theme', new URLSearchParams(location.search).get('theme') || 'light');</script>
"""
for name, pv in PREVIEWS.items():
    attrs = f'group="{pv["group"]}" ' if pv.get("group") else ""
    attrs += f'height={pv["height"]}'
    if pv.get("width"):
        attrs += f' width={pv["width"]}'
    if pv.get("subtitle"):
        attrs += f' subtitle="{pv["subtitle"]}"'
    doc = (f"<!-- @dsCard {attrs} -->\n<!doctype html>\n<html lang=\"es\">\n<head>\n<meta charset=\"utf-8\">\n<title>{name}</title>\n"
           + (f"<style>\n{pv['style'].strip()}\n</style>\n" if pv.get("style") else "")
           + "</head>\n<body>\n" + pv["body"].strip() + "\n</body>\n</html>\n")
    write(f"components/{name}/preview.html", doc)
    qa = doc.replace("<head>\n<meta charset=\"utf-8\">", "<head>\n<meta charset=\"utf-8\">\n" + QA_HEAD, 1)
    write(f"{name}.html", qa, QA)
for name, text in READMES.items():
    if name == "Cover":
        continue
    write(f"components/{name}/README.md", text.strip() + "\n")
missing = [c for c in COMPONENTS if c not in PREVIEWS or c not in READMES]
assert not missing, missing

# ---------------------------------------------------------------- README (brand book)
write("README.md", open(os.path.join(HERE, "src", "README.md"), encoding="utf-8").read())

# ---------------------------------------------------------------- assets
ASSETS = os.path.join(HERE, "assets")
if os.path.isdir(ASSETS):
    shutil.rmtree(ASSETS)


def ring_svg(ink, small=False, size=48):
    sw, hg = (6, 10) if small else (5, 7)
    segs = []
    for i in range(6):
        a0 = math.radians(-90 + i * 60 + hg)
        a1 = math.radians(-90 + (i + 1) * 60 - hg)
        op = "" if i < 4 else ' stroke-opacity="0.22"'
        segs.append(f'<path d="M{24 + 15 * math.cos(a0):.2f} {24 + 15 * math.sin(a0):.2f}A15 15 0 0 1 {24 + 15 * math.cos(a1):.2f} {24 + 15 * math.sin(a1):.2f}"{op}/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 48 48" fill="none" stroke="{ink}" stroke-width="{sw}">'
            f'<title>Financitapp</title>{"".join(segs)}</svg>\n')


os.makedirs(os.path.join(ASSETS, "Logos"), exist_ok=True)
for fn, svg in (("anillo-tinta.svg", ring_svg("#1C1B18", size=96)), ("anillo-papel.svg", ring_svg("#F2F0EB", size=96)),
                ("anillo-chico-tinta.svg", ring_svg("#1C1B18", True, 32)), ("anillo-chico-papel.svg", ring_svg("#F2F0EB", True, 32))):
    write(os.path.join("Logos", fn), svg, ASSETS)
os.makedirs(os.path.join(ASSETS, "Icons"), exist_ok=True)
for fn in sorted(os.listdir(ICON_DIR)):
    s = open(os.path.join(ICON_DIR, fn), encoding="utf-8").read().replace('width="1em" height="1em"', 'width="24" height="24"')
    s = s.replace('stroke="currentColor"', 'stroke="#57534C"')
    write(os.path.join("Icons", fn), s.strip() + "\n", ASSETS)
write("assets/Logos/README.md", open(os.path.join(HERE, "src", "logos.md"), encoding="utf-8").read())
write("assets/Icons/README.md", open(os.path.join(HERE, "src", "icons.md"), encoding="utf-8").read())

# cover
from cover import COVER  # noqa: E402
write("components/Cover/preview.html", COVER)
write("Cover.html", COVER.replace("<head>\n<meta charset=\"utf-8\">", "<head>\n<meta charset=\"utf-8\">\n" + QA_HEAD, 1), QA)

# QA index
links = "".join(f'<li><a href="{n}.html">{n}</a> · <a href="{n}.html?theme=dark">oscuro</a></li>' for n in list(PREVIEWS) + ["Cover"])
write("index.html", f"<!doctype html><meta charset=utf-8><ul>{links}</ul>", QA)
print("ok", len(PREVIEWS), "previews,", len(icons), "icons")
