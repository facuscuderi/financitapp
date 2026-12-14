import math


def ring(cx, cy, r, sw, half_gap, filled, on_cls, off_cls):
    out = []
    for i in range(6):
        a0 = math.radians(-90 + i * 60 + half_gap)
        a1 = math.radians(-90 + (i + 1) * 60 - half_gap)
        cls = on_cls if i < filled else off_cls
        out.append(f'<path class="{cls}" stroke-width="{sw}" d="M{cx + r * math.cos(a0):.1f} {cy + r * math.sin(a0):.1f}'
                   f'A{r} {r} 0 0 1 {cx + r * math.cos(a1):.1f} {cy + r * math.sin(a1):.1f}"/>')
    return "\n".join(out)


ART = "\n".join([
    '<rect class="deep xl" x="200" y="-16" width="296" height="208" rx="16"/>',
    '<rect class="brand lg" x="48" y="72" width="136" height="192" rx="12"/>',
    '<rect class="tint lg" x="200" y="208" width="176" height="56" rx="12"/>',
    '<rect class="up lg" x="392" y="208" width="56" height="56" rx="12"/>',
    ring(340, 88, 60, 20, 7, 4, "cut", "cut faint"),
    ring(236, 236, 12, 4, 10, 2, "mini", "mini faint"),
    ring(288, 236, 12, 4, 10, 4, "mini", "mini faint"),
    ring(340, 236, 12, 4, 10, 6, "mini", "mini faint"),
])

COVER = """<!-- @dsCard height=288 -->
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Financitapp</title>
<style>
  html, body { margin: 0; height: 100%; }
  body { background: var(--bg); color: var(--ink); font-family: var(--font-sans); overflow: hidden; }
  .cover { position: relative; height: 288px; overflow: hidden; }
  .art { position: absolute; top: 0; left: 480px; width: 480px; height: 288px; overflow: hidden; }
  .art svg { display: block; }
  .deep { fill: var(--ink); }
  .brand { fill: var(--accent-fill); }
  .tint { fill: var(--line-strong); }
  .up { fill: var(--up); }
  .xl { rx: var(--radius-xl); }
  .lg { rx: var(--radius-lg); }
  .cut { fill: none; stroke: var(--bg); }
  .mini { fill: none; stroke: var(--ink); }
  .faint { stroke-opacity: .22; }
  .words { position: absolute; left: var(--space-10); bottom: var(--space-10); max-width: 440px; }
  .name { margin: 0; font-size: 64px; line-height: .95; font-weight: 600; letter-spacing: -0.03em; color: var(--ink); }
  .tag { margin: var(--space-3) 0 0 2px; font-size: 13px; line-height: 18px; color: var(--ink-3); }
</style>
</head>
<body>
<div class="cover">
<div class="art" aria-hidden="true">
<svg viewBox="0 0 480 288" width="480" height="288">
<!--
  blocks      ink 296x208 sangrando arriba y a la derecha (la tinta del logo, el bloque mayor) · accent-fill 136x192 (el único color) · line-strong 176x56 (alivio) · up 56x56 una vez (solo significa suba) · 34 % de 960x288
  arrangement losa de tinta con satélites, bases alineadas a space-6 del borde, canaletas de space-4
  pattern     el motivo literal de la marca: el anillo de cuotas, grande y calado en la losa (cortes de 14°, trazo r/3), y tres anillos chicos en progreso 2/6, 4/6 y 6/6 sobre el alivio, porque la marca habla de cuotas que se van pagando
  scales      lados en múltiplos de space-2, canaletas space-4, esquinas radius-xl en la losa y radius-lg en el resto, tramos pendientes al 22 %
-->
""" + ART + """
</svg>
</div>
<div class="words">
<h1 class="name">Financitapp</h1>
<p class="tag">Papel, tinta y un solo color para la plata de todos los días.</p>
</div>
</div>
</body>
</html>
"""
