"""Live previews, one per component. Each body mounts a small React demo with window.Financitapp."""

HEAD = "var F = window.Financitapp, h = React.createElement, useState = React.useState;\n"


# Cada preview se ve dos veces, en claro y en oscuro: lado a lado si entran, si no una debajo de la otra.
def body(script, root_class="fa-demo"):
    return (f'<div id="root" class="fa-demo-themes"></div>\n<script>\n{HEAD}{script.strip()}\n'
            "ReactDOM.createRoot(document.getElementById('root')).render(h(React.Fragment, null, ['light', 'dark'].map(function (t) {\n"
            "  return h('div', { key: t, 'data-theme': t, className: 'fa-demo-theme' },\n"
            "    h('span', { className: 'fa-demo-theme__name' }, t === 'dark' ? 'Oscuro' : 'Claro'),\n"
            f"    h('div', {{ className: '{root_class}' }}, h(Demo, {{ theme: t }})));\n"
            "})));\n</script>")


NAV = """var SECTIONS = [
  { id: 'general', label: null, items: [
    { id: 'dashboard', label: 'Dashboard', icon: 'widget-5' },
    { id: 'movimientos', label: 'Movimientos', icon: 'bill-list' },
    { id: 'reportes', label: 'Reportes', icon: 'pie-chart-2' }] },
  { id: 'gastos', label: 'Gastos', items: [
    { id: 'tarjetas', label: 'Tarjetas', icon: 'card' },
    { id: 'cuotas', label: 'Cuotas', icon: 'calendar' },
    { id: 'compartidos', label: 'Compartidos', icon: 'users-group-rounded', badge: 2 }] },
  { id: 'patrimonio', label: 'Patrimonio', items: [
    { id: 'cuentas', label: 'Cuentas', icon: 'wallet-2' },
    { id: 'inversiones', label: 'Inversiones', icon: 'graph-up' }] }
];
var NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'widget-5' },
  { id: 'movimientos', label: 'Movimientos', icon: 'bill-list' },
  { id: 'cuentas', label: 'Cuentas', icon: 'wallet-2' },
  { id: 'tarjetas', label: 'Tarjetas', icon: 'card' },
  { id: 'compartidos', label: 'Compartidos', icon: 'users-group-rounded', badge: 2 },
  { id: 'cuotas', label: 'Cuotas', icon: 'calendar' },
  { id: 'inversiones', label: 'Inversiones', icon: 'graph-up' },
  { id: 'reportes', label: 'Reportes', icon: 'pie-chart-2' }
];
"""

MONTHS = "['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']"

PREVIEWS = {
    "Logo": {"group": "Marca", "height": 210, "subtitle": "Anillo de cuotas y logotipo", "body": body("""
function Demo() {
  var s = useState(0), k = s[0], setK = s[1];
  return h(React.Fragment, null,
    h('div', { className: 'fa-demo', style: { padding: 0, gap: 28 } },
      [16, 24, 32, 48].map(function (z) { return h(F.Logo, { key: z, variant: 'mark', size: z }); }),
      h(F.Logo, { key: 'a' + k, variant: 'mark', size: 96, animate: true })),
    h('div', { className: 'fa-demo', style: { padding: 0, gap: 40, width: '100%' } },
      h(F.Logo, { size: 15 }), h(F.Logo, { size: 20 }), h(F.Logo, { key: 'l' + k, size: 28, animate: true }),
      h(F.Button, { variant: 'ghost', size: 'sm', icon: 'refresh', onClick: function () { setK(k + 1); } }, 'Repetir animación')));
}
""", "fa-demo fa-demo--col")},

    "Icon": {"group": "Marca", "height": 384, "subtitle": "Solar lineal, trazo 1,5", "style": """
.grid { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; width: 100%; }
.cell { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 12px 4px; border-radius: var(--radius-sm); color: var(--icon); }
.cell:hover { background: var(--sunken); color: var(--ink); }
.cell span { font-size: 12px; line-height: 16px; color: var(--ink-3); text-align: center; word-break: break-all; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'grid' }, F.icons.map(function (n) {
    return h('div', { key: n, className: 'cell' }, h(F.Icon, { name: n, size: 24 }), h('span', null, n));
  }));
}
""")},

    "Brand": {"group": "Bancos y billeteras", "height": 900, "subtitle": "Bancos, billeteras, tarjetas e inversiones", "style": """
.wrap { display: flex; flex-direction: column; gap: 20px; width: 100%; }
.grupo { display: flex; flex-direction: column; gap: 8px; }
.grid { display: grid; grid-template-columns: repeat(9, 1fr); gap: 4px 8px; }
.cell { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 2px; }
.cell span { font-size: 12px; line-height: 16px; color: var(--ink-2); text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.tam { display: flex; align-items: center; gap: 20px; }
.fila { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--ink); }
""", "body": body("""
function Demo() {
  var grupos = [];
  F.brands.forEach(function (b) { var g = grupos[grupos.length - 1]; if (!g || g.n !== b.group) grupos.push(g = { n: b.group, l: [] }); g.l.push(b); });
  return h('div', { className: 'wrap' },
    h('div', { className: 'grupo' }, h('span', { className: 'fa-demo__label' }, 'Tamaños: 18 en tablas y selects, 20, 24, 32 y 40. Sin logo, la inicial'),
      h('div', { className: 'tam' },
        [18, 20, 24, 32, 40].map(function (z) { return h(F.Brand, { key: z, id: 'mercadopago', size: z }); }),
        h('span', { className: 'fila' }, h(F.Brand, { id: 'galicia', size: 20, decorative: true }), 'Visa Galicia'),
        h('span', { className: 'fila' }, h(F.Brand, { name: 'Banco del Sol', size: 20, decorative: true }), 'Banco del Sol'),
        h('span', { className: 'fila' }, h(F.Brand, { name: 'Efectivo', size: 20, decorative: true }), 'Efectivo'))),
    grupos.map(function (g) {
      return h('div', { key: g.n, className: 'grupo' }, h('span', { className: 'fa-demo__label' }, g.n),
        h('div', { className: 'grid' }, g.l.map(function (b) {
          return h('div', { key: b.id, className: 'cell', title: b.id }, h(F.Brand, { id: b.id, size: 32, decorative: true }), h('span', null, b.name));
        })));
    }));
}
""")},

    "Amount": {"group": "Cifras", "height": 432, "subtitle": "Formato argentino, centavos más chicos y suaves", "style": """
.row { display: flex; align-items: baseline; gap: 16px; }
.row .fa-demo__label { width: 120px; }
.tab { display: grid; grid-template-columns: auto; justify-items: end; margin-top: 8px; font-size: 13px; line-height: 22px; }
""", "body": body("""
function Row(label, el) { return h('div', { className: 'row' }, h('span', { className: 'fa-demo__label' }, label), el); }
function Demo() {
  return h(React.Fragment, null,
    Row('figura xl', h(F.Amount, { value: 1210777.32, size: 'xl' })),
    Row('lg, dólares', h(F.Amount, { value: 7812.4, currency: 'US$', size: 'lg' })),
    Row('md, a favor', h(F.Amount, { value: 4212910.5, sign: 'always', tone: 'auto', size: 'md' })),
    Row('md, en contra', h(F.Amount, { value: -82733, tone: 'auto', size: 'md' })),
    Row('cripto', h(F.Amount, { value: 0.10277, currency: null, unit: 'BTC', decimals: 5, size: 'md' })),
    Row('porcentaje', h(F.Amount, { value: 2.4, currency: null, unit: '%', decimals: 1, sign: 'always', tone: 'auto', size: 'md' })),
    Row('tabular', h('div', { className: 'tab' },
      h(F.Amount, { value: 1210777.32, tabular: true, size: 'sm' }),
      h(F.Amount, { value: 48210, tabular: true, size: 'sm' }),
      h(F.Amount, { value: -9.5, tabular: true, size: 'sm', tone: 'auto' }))));
}
""", "fa-demo fa-demo--col")},

    "Stat": {"group": "Cifras", "height": 170, "subtitle": "Tarjeta de cifra con variación", "style": """
.row { display: flex; align-items: flex-end; gap: 56px; width: 100%; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'row' },
    h(F.Stat, { label: 'Disponible hoy', value: 1210777.32, size: 'xl', delta: 2.4, hint: 'vs. noviembre' }),
    h(F.Stat, { label: 'Gastado en diciembre', value: 842310.15, size: 'md', delta: 12.1, invertDelta: true, hint: 'vs. noviembre' }),
    h(F.Stat, { label: 'Agos te debe', value: 8984.87, size: 'md', hint: '3 movimientos sin saldar' }));
}
""")},

    "Button": {"group": "Acciones", "height": 190, "subtitle": "Apretalos: se hunden y vuelven", "style": """
.row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
""", "body": body("""
function Demo() {
  return h(React.Fragment, null,
    h('div', { className: 'row' },
      h(F.Button, { variant: 'primary', icon: 'add-circle', kbd: 'G' }, 'Cargar gasto'),
      h(F.Button, { icon: 'download-minimalistic' }, 'Exportar'),
      h(F.Button, { variant: 'ghost' }, 'Cancelar'),
      h(F.Button, { variant: 'danger', icon: 'trash-bin-minimalistic' }, 'Borrar movimiento')),
    h('div', { className: 'row' },
      h(F.Button, { variant: 'primary', size: 'sm' }, 'Chico'),
      h(F.Button, { variant: 'primary' }, 'Mediano'),
      h(F.Button, { variant: 'primary', size: 'lg' }, 'Grande'),
      h(F.Button, { iconOnly: true, icon: 'filter', 'aria-label': 'Filtrar' }),
      h(F.Button, { iconOnly: true, variant: 'ghost', icon: 'menu-dots', 'aria-label': 'Más opciones' }),
      h(F.Button, { disabled: true }, 'Deshabilitado')));
}
""", "fa-demo fa-demo--col")},

    "TextField": {"group": "Formularios", "height": 130, "style": """
.row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; width: 100%; align-items: start; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'row' },
    h(F.TextField, { label: 'Descripción', placeholder: 'Ej.: Supermercado Coto', hint: 'Así lo vas a ver en la lista.' }),
    h(F.TextField, { label: 'Buscar', icon: 'magnifer', placeholder: 'Netflix, Coto, Agos…' }),
    h(F.TextField, { label: 'Alias', defaultValue: 'facu.mp.', error: 'Los alias no terminan en punto.', suffix: 'CBU o alias' }));
}
""")},

    "AmountInput": {"group": "Formularios", "height": 160, "subtitle": "Escribís y se formatea solo", "style": """
.row { display: grid; grid-template-columns: 1.3fr 1fr; gap: 24px; width: 100%; align-items: start; }
""", "body": body("""
function Demo() {
  var s = useState(128450.5), v = s[0], setV = s[1];
  return h('div', { className: 'row' },
    h(F.AmountInput, { label: 'Importe', defaultValue: 128450.5, onChange: setV, hint: v == null ? 'Usá coma para los centavos.' : 'Se guarda como ' + F.formatAmount(v) + '.' }),
    h(F.AmountInput, { label: 'En dólares', currency: 'US$', size: 'md', hint: 'Cotización MEP del día.' }));
}
""")},

    "Select": {"group": "Formularios", "height": 330, "subtitle": "Abrilo: también va con teclado", "style": """
.row { display: grid; grid-template-columns: repeat(2, 280px); gap: 24px; align-items: start; min-height: 250px; }
""", "body": body("""
var CUENTAS = [
  { value: 'mp', label: 'Mercado Pago', icon: 'wallet-2', hint: '$ 312.400' },
  { value: 'galicia', label: 'Visa Galicia', icon: 'card', hint: '$ 88.120' },
  { value: 'efectivo', label: 'Efectivo', icon: 'wallet-2', hint: '$ 42.000' },
  { value: 'balanz', label: 'Balanz', icon: 'graph-up', hint: 'US$ 7.812' }
];
var ACTIVOS = [['META', 'Meta Platforms', 'Lo que tenés'], ['GOOGL', 'Alphabet', 'Lo que tenés'], ['TSLA', 'Tesla', 'CEDEARs'], ['NFLX', 'Netflix', 'CEDEARs'], ['YPFD', 'YPF', 'Acciones'], ['GGAL', 'Grupo Galicia', 'Acciones']]
  .map(function (a) { return { value: a[0], label: a[1], hint: a[0], group: a[2] }; });
function Demo() {
  return h('div', { className: 'row' },
    h(F.Select, { label: 'Cuenta', options: CUENTAS, defaultValue: 'mp', defaultOpen: true }),
    h(F.Select, { label: 'Activo', options: ACTIVOS, defaultValue: 'META', search: 'Buscá por ticker o nombre', showHint: true }));
}
""", "fa-demo fa-demo--col")},

    "FieldPair": {"group": "Formularios", "height": 330, "subtitle": "En el segundo se marcan una o más personas", "style": """
.row { width: 432px; min-height: 270px; }
""", "body": body("""
var GENTE = [['yo', 'Yo', 'Mío'], ['agos', 'Agos', 'De Agos'], ['agustina', 'Agustina', 'De Agustina'], ['yami', 'Yami', 'De Yami']];
function nombre(id) { return GENTE.filter(function (g) { return g[0] === id; })[0]; }
function Demo() {
  var a = useState('yo'), quien = a[0], setQuien = a[1];
  var b = useState(['yo', 'agos']), de = b[0], setDe = b[1];
  function tocar(id) { var x = de.indexOf(id) >= 0 ? de.filter(function (y) { return y !== id; }) : de.concat([id]); if (x.length) setDe(x); }
  var otros = de.filter(function (x) { return x !== 'yo'; });
  var text = de.length > 2 ? 'Entre ' + de.length : de.length === 1 ? (otros.length ? nombre(de[0])[2] : 'Todo mío') : otros.length === 1 ? 'Mitad con ' + nombre(otros[0])[1] : 'Entre 2';
  var parte = de.length === 1 ? 'Todo' : de.length === 2 ? 'Mitad' : '1/' + de.length;
  var action = { label: 'Agregar persona', onClick: function () {} };
  return h('div', { className: 'row' }, h(F.FieldPair, null,
    h(F.Select, { label: 'Quién pagó', value: quien, onChange: setQuien, action: action, options: GENTE.map(function (g) { return { value: g[0], label: g[1] }; }) }),
    h(F.Select, { label: 'Cómo se divide', values: de, text: text, onChange: tocar, action: action, defaultOpen: true,
      options: GENTE.map(function (g) { return { value: g[0], label: g[0] !== 'yo' && de.indexOf('yo') >= 0 ? 'Con ' + g[1] : g[2], hint: de.indexOf(g[0]) >= 0 ? parte : undefined }; }) })));
}
""", "fa-demo fa-demo--col")},

    "DatePicker": {"group": "Formularios", "height": 470, "subtitle": "Atajos, calendario y rueda de hora", "style": """
.row { display: grid; grid-template-columns: repeat(2, 280px); gap: 24px; align-items: start; min-height: 520px; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'row' },
    h(F.DatePicker, { label: 'Fecha del gasto', time: true, defaultValue: new Date(2026, 11, 12, 21, 30), defaultOpen: true }),
    h(F.DatePicker, { label: 'Vence', placeholder: 'Elegí el vencimiento', hint: 'Sin hora: se cierra al elegir.' }));
}
""", "fa-demo fa-demo--col")},

    "MonthPicker": {"group": "Formularios", "height": 440, "subtitle": "Flechas para un mes, el nombre para saltar lejos", "style": """
.row { display: flex; flex-wrap: wrap; gap: 24px 80px; align-items: flex-start; min-height: 400px; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'row' },
    h(F.MonthPicker, { defaultValue: '2026-12', defaultOpen: true }),
    h(F.MonthPicker, { defaultValue: '2026-12', span: 5 }));
}
""", "fa-demo fa-demo--col")},

    "MonthStrip": {"group": "Formularios", "height": 160, "subtitle": "Los meses en el teléfono: deslizá o tocá", "style": """
.row { display: flex; flex-wrap: wrap; gap: 24px 48px; }
.tel { width: 390px; max-width: 100%; overflow: hidden; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'row' },
    h('div', { className: 'tel' }, h(F.MonthStrip, { defaultValue: '2026-12' })),
    h('div', { className: 'tel' }, h(F.MonthStrip, { defaultValue: '2026-12', span: 5 })));
}
""", "fa-demo fa-demo--col")},

    "Toggle": {"group": "Formularios", "height": 220, "subtitle": "Apretalo: la perilla se estira y el color la sigue", "style": """
.list { display: flex; flex-direction: column; gap: 20px; width: 440px; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'list' },
    h(F.Toggle, { label: 'Avisarme cuando vence una cuota', hint: 'Te llega el día anterior, a las 9.', defaultChecked: true }),
    h(F.Toggle, { label: 'Redondear centavos en los gráficos' }),
    h(F.Toggle, { label: 'Sincronizar Binance', hint: 'Disponible cuando conectes la cuenta.', disabled: true }));
}
""")},

    "CheckTile": {"group": "Formularios", "height": 210, "subtitle": "Se toca entera", "style": """
.list { display: flex; flex-direction: column; gap: 12px; width: 360px; }
""", "body": body("""
function Demo() {
  return h('div', { className: 'list' },
    h(F.CheckTile, { label: 'Recurrente', icon: 'refresh' }),
    h(F.CheckTile, { label: 'Con MODO', brand: 'modo', defaultChecked: true }),
    h(F.CheckTile, { label: 'Con MODO', brand: 'modo', disabled: true }));
}
""")},

    "CopyField": {"group": "Formularios", "height": 230, "subtitle": "Se lee entero y se copia de un toque", "style": """
.list { display: flex; flex-direction: column; gap: 16px; width: 360px; max-width: 100%; }
""", "body": body("""
function Demo() {
  var c = F.useCopy(), s = useState(null), last = s[0], setLast = s[1];
  function campo(label, value, copyLabel) {
    // en la preview el navegador puede no dejar copiar: la confirmación se muestra igual
    return h(F.CopyField, { label: label, value: value, copyLabel: copyLabel, copied: (c.copied || last) === value,
      onCopy: function () { c.copy(value); setLast(value); setTimeout(function () { setLast(null); }, 1600); } });
  }
  return h('div', { className: 'list' },
    campo('Tu email de Financitapp', '9f3ac27be401@mails.example.com', 'Copiar tu email de Financitapp'),
    campo('Código', '482913067', 'Copiar el código'));
}
""")},

    "Steps": {"group": "Conectar", "height": 400, "subtitle": "Avanzá y volvé: el hecho se tilda y se pliega", "style": """
.hoja { width: 100%; max-width: 400px; min-height: 310px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; gap: 20px; padding: 20px; border: 1px solid var(--line); border-radius: var(--radius-lg); background: var(--surface-raised); }
.hoja p { margin: 0; font-size: 14px; line-height: 20px; color: var(--ink-2); }
.pie { display: flex; gap: 8px; }
""", "body": body("""
function Demo() {
  var s = useState(1), n = s[0], setN = s[1];
  return h('div', { className: 'hoja' },
    h(F.Steps, { current: n, waiting: n === 1, items: [
      { id: 'banco', title: 'Elegí tu banco', doneTitle: 'Santander', children: h('p', null, 'Por ahora leemos solo los avisos de Santander.') },
      { id: 'sumar', title: 'Sumá tu email de Financitapp en Gmail', doneTitle: 'Email sumado', children: h('p', null, 'Esperando el pedido de Gmail. Suele tardar un minuto.') },
      { id: 'confirmar', title: 'Confirmá el reenvío', doneTitle: 'Reenvío confirmado', children: h('p', null, 'Se abre una página de Google y después volvés acá.') }] }),
    h('div', { className: 'pie' },
      h(F.Button, { icon: 'alt-arrow-left', disabled: n === 0, onClick: function () { setN(n - 1); } }, 'Volver'),
      h(F.Button, { variant: 'primary', disabled: n === 3, onClick: function () { setN(n + 1); } }, 'Continuar')));
}
""")},

    "Connection": {"group": "Conectar", "height": 420, "subtitle": "Tocá Conectar: llega el pedido y se enchufa", "style": """
.hoja { width: 100%; max-width: 400px; box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: 28px; padding: 24px 20px 20px; border: 1px solid var(--line); border-radius: var(--radius-lg); background: var(--surface-raised); }
""", "body": body("""
var NODOS = [{ label: 'Santander', brand: 'santander' }, { label: 'Tu email', icon: 'letter' }, { label: 'Financitapp' }];
var LEJOS = { state: 'far' }, UNIDO = { state: 'joined' };
var ESCENAS = [
  { label: 'Santander, tu email y Financitapp, sin conectar', cables: [LEJOS, LEJOS] },
  { label: 'Esperando a tu email', cables: [LEJOS, { state: 'far', active: true, waiting: true }] },
  { label: 'Llega el pedido', cables: [LEJOS, { state: 'far', active: true }], travel: { path: 'second', content: h(F.Icon, { name: 'letter', size: 16 }) } },
  { label: 'Falta confirmar', cables: [LEJOS, { state: 'near', active: true }] },
  { label: 'Tu email conectado con Financitapp', cables: [LEJOS, { state: 'joined', clicks: true }] },
  { label: 'Los tres conectados', cables: [{ state: 'joined', clicks: true }, UNIDO], travel: { path: 'through', content: h(F.Amount, { value: -14800, size: 'sm' }) } }
];
var DURA = [0, 1800, 800, 900, 1000, 0];
function Demo() {
  var s = useState(0), n = s[0], setN = s[1];
  React.useEffect(function () {
    if (!DURA[n]) return;
    var t = setTimeout(function () { setN(n + 1); }, DURA[n]);
    return function () { clearTimeout(t); };
  }, [n]);
  return h('div', { className: 'hoja' },
    h(F.Connection, Object.assign({ nodes: NODOS }, ESCENAS[n])),
    h(F.Connection, { nodes: NODOS, label: 'Conectado', cables: [UNIDO, UNIDO] }),
    h(F.Button, { disabled: !!DURA[n], onClick: function () { setN(1); } }, n === 5 ? 'Conectar de nuevo' : 'Conectar'));
}
""")},

    "ThemeToggle": {"group": "Formularios", "height": 120, "subtitle": "Perilla de vidrio: arrastrala o tocala", "body": body("""
function Demo(props) {
  var s = useState(props.theme), t = s[0], setT = s[1];
  return h(React.Fragment, null,
    h(F.ThemeToggle, { defaultTheme: props.theme, applyToDocument: false, onChange: setT }),
    h('span', { className: 'fa-demo__label' }, t === 'dark' ? 'Tema oscuro' : 'Tema claro'));
}
""")},

    "Chip": {"group": "Formularios", "height": 130, "style": """
.row { display: flex; gap: 8px; flex-wrap: wrap; }
""", "body": body("""
function Demo() {
  var s = useState(['Supermercado', 'Diciembre 2026']), tags = s[0], setTags = s[1];
  return h(React.Fragment, null,
    h('div', { className: 'row' },
      h(F.Chip, { label: 'Todos', defaultSelected: true }),
      h(F.Chip, { label: 'Gastos', count: 128 }),
      h(F.Chip, { label: 'Ingresos', count: 14 }),
      h(F.Chip, { label: 'Compartidos', icon: 'users-group-rounded', count: 22 }),
      h(F.Chip, { label: 'Cuotas', count: 9 })),
    h('div', { className: 'row' }, tags.map(function (t) {
      return h(F.Chip, { key: t, label: t, onRemove: function () { setTags(tags.filter(function (x) { return x !== t; })); } });
    })));
}
""", "fa-demo fa-demo--col")},

    "Tabs": {"group": "Navegación", "height": 150, "subtitle": "La activa suma su ícono", "body": body("""
function Demo() {
  return h(React.Fragment, null,
    h('div', { style: { width: '100%' } }, h(F.Tabs, { 'aria-label': 'Secciones', items: [
      { value: 'resumen', label: 'Resumen', icon: 'chart-2' }, { value: 'mov', label: 'Movimientos', icon: 'bill-list', count: 128 },
      { value: 'cuotas', label: 'Cuotas', icon: 'calendar', count: 9 }, { value: 'inv', label: 'Inversiones', icon: 'graph-up' }] })),
    h(F.Tabs, { variant: 'segmented', 'aria-label': 'Período', defaultValue: 'mes', items: [
      { value: 'mes', label: 'Mes' }, { value: 'tri', label: 'Trimestre' }, { value: 'anio', label: 'Año' }] }));
}
""", "fa-demo fa-demo--col")},

    "Sidebar": {"group": "Navegación", "height": 680, "subtitle": "Secciones, y la pastilla activa se desliza", "style": """
.frame { height: 632px; width: 242px; background: var(--bg); border-radius: var(--radius-lg); border: 1px solid var(--line); overflow: hidden; }
.user { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink-2); }
.user .fa-icon { color: var(--icon); }
""", "body": body(NAV + """
function Demo() {
  return h('div', { className: 'frame' }, h(F.Sidebar, {
    sections: SECTIONS, defaultActive: 'dashboard', onSearch: function () {},
    footer: h(React.Fragment, null, h('span', { className: 'user' }, h(F.Icon, { name: 'user-circle', size: 20 }), 'Facu'), h(F.ThemeToggle, null))
  }));
}
""")},

    "CommandMenu": {"group": "Navegación", "height": 570, "subtitle": "Ctrl K desde cualquier pantalla", "style": """
.fa-demo__stage { width: 100%; height: 520px; background: var(--bg); }
""", "body": body("""
var GROUPS = [
  { label: 'Acciones', items: [
    { id: 'g', label: 'Cargar gasto', icon: 'add-circle', kbd: 'G' },
    { id: 'i', label: 'Cargar ingreso', icon: 'add-circle', kbd: 'I' },
    { id: 'd', label: 'Dividir un gasto con Agos', icon: 'users-group-rounded', keywords: 'compartido' }] },
  { label: 'Movimientos', items: [
    { id: 'm1', label: 'Coto', icon: 'bill-list', hint: '$ 48.210,00 el 12/12' },
    { id: 'm2', label: 'Netflix', icon: 'bill-list', hint: '$ 8.999,00 el 10/12' }] },
  { label: 'Ir a', items: [
    { id: 'c', label: 'Cuotas', icon: 'calendar' }, { id: 'r', label: 'Inversiones', icon: 'graph-up' }] }
];
function Demo() {
  return h('div', { className: 'fa-demo__stage' }, h(F.CommandMenu, { open: true, contained: true, groups: GROUPS, onClose: function () {} }));
}
""")},

    "Table": {"group": "Datos", "height": 520, "subtitle": "Agrupada por día, con total y encabezado fijo", "style": """
.card { width: 100%; padding: 12px 12px 8px; border: 1px solid var(--line); border-radius: var(--radius-lg); background: var(--surface); }
""", "body": body("""
var ROWS = [
  { id: 1, dia: 'Sábado 12', desc: 'Coto', sub: '18:42 · Mercado Pago', cat: 'Supermercado', icon: 'cart-large-minimalistic', medio: 'Débito', importe: -48210 },
  { id: 2, dia: 'Sábado 12', desc: 'Sueldo', sub: '09:00 · Galicia', cat: 'Ingresos', icon: 'hand-money', medio: 'Transferencia', importe: 2350000 },
  { id: 3, dia: 'Jueves 10', desc: 'Netflix', sub: '03:12 · Visa Galicia', cat: 'Servicios', icon: 'tv', medio: 'Crédito', importe: -8999 },
  { id: 4, dia: 'Jueves 10', desc: 'Cena con Agos', sub: '22:30 · Mercado Pago · la mitad', cat: 'Salidas', icon: 'wineglass', medio: 'Débito', importe: -17969.74 },
  { id: 5, dia: 'Martes 8', desc: 'Nafta', sub: '19:05 · Efectivo', cat: 'Auto', icon: 'gas-station', medio: 'Efectivo', importe: -62400 },
  { id: 6, dia: 'Martes 8', desc: 'Farmacia', sub: '12:20 · Visa Galicia', cat: 'Salud', icon: 'pills', medio: 'Crédito 1/3', importe: -15340 },
  { id: 7, dia: 'Sábado 5', desc: 'Landing freelance', sub: '15:00 · Mercado Pago', cat: 'Ingresos', icon: 'hand-money', medio: 'Transferencia', importe: 480000 },
  { id: 8, dia: 'Jueves 3', desc: 'Expensas', sub: '10:10 · Galicia', cat: 'Casa', icon: 'home-smile', medio: 'Débito automático', importe: -98700 },
  { id: 9, dia: 'Miércoles 2', desc: 'Spotify', sub: '03:00 · Visa Galicia', cat: 'Servicios', icon: 'music-note-2', medio: 'Crédito', importe: -3499 }
];
var COLS = [
  { key: 'desc', label: 'Movimiento', lead: { sub: function (r) { return r.sub; } } },
  { key: 'cat', label: 'Categoría', tag: true, width: 150 },
  { key: 'medio', label: 'Medio', muted: true, width: 160 },
  { key: 'importe', label: 'Importe', amount: true, tone: 'gain', sign: 'always', sortable: true, width: 150 }
];
function Demo() {
  return h('div', { className: 'card' }, h(F.Table, {
    caption: 'Movimientos de diciembre', columns: COLS, rows: ROWS, maxHeight: 440,
    groupBy: function (r) { return r.dia; }, groupTotal: 'importe'
  }));
}
""")},
    "LineChart": {"group": "Datos", "height": 400, "subtitle": "Pasá el mouse: recorre los meses", "style": """
.wrap { width: 100%; }
.head { display: flex; align-items: baseline; gap: 10px; margin: -4px 0 12px; font-size: 13px; line-height: 18px; color: var(--ink-3); }
.head .fa-amount--md { color: var(--ink); }
""", "body": body("""
var V = [8.21, 8.35, 8.3, 8.72, 9.05, 9.0, 9.48, 9.9, 10.12, 10.4, 10.86, 11.32];
var P = [6.1, 6.25, 6.4, 6.38, 6.7, 6.95, 7.1, 7.32, 7.4, 7.71, 7.95, 8.12];
var DATA = """ + MONTHS + """.map(function (m, i) { return { label: m, title: m + ' 2026', value: V[i] * 1e6 }; });
function Demo() {
  return h('div', { className: 'wrap' }, h(F.Panel, { title: 'Patrimonio', subtitle: 'Cierre de cada mes, en pesos' },
    h('div', { className: 'head' },
      h(F.Amount, { value: 11320000, size: 'md', decimals: 0 }),
      h(F.Amount, { value: 37.9, currency: null, unit: '%', decimals: 1, sign: 'always', tone: 'up', size: 'sm' }), 'en el año'),
    h(F.LineChart, { data: DATA, compare: P.map(function (v) { return v * 1e6; }), seriesLabel: '2026', compareLabel: '2025', height: 220, label: 'Patrimonio por mes' })));
}
""")},

    "BarChart": {"group": "Datos", "height": 352, "style": """
.wrap { width: 100%; }
""", "body": body("""
var V = [612, 580, 655, 701, 640, 690, 720, 705, 760, 748, 790, 842];
var DATA = """ + MONTHS + """.map(function (m, i) { return { label: m, title: 'Gastos de ' + m.toLowerCase(), value: V[i] * 1000 + 310.15 }; });
function Demo() {
  return h('div', { className: 'wrap' }, h(F.Panel, { title: 'Gastos por mes', subtitle: 'El mes en curso, en cobalto' },
    h(F.BarChart, { data: DATA, height: 200, label: 'Gastos por mes' })));
}
""")},

    "RingChart": {"group": "Datos", "height": 330, "subtitle": "El anillo de la marca, en grises", "style": """
.wrap { width: 100%; }
""", "body": body("""
var DATA = [
  { label: 'Casa', value: 312000 }, { label: 'Supermercado', value: 184500 }, { label: 'Auto', value: 96000 },
  { label: 'Salidas', value: 72300 }, { label: 'Servicios', value: 58400 }, { label: 'Otros', value: 31200 }
];
function Demo() {
  return h('div', { className: 'wrap' }, h(F.Panel, { title: 'En qué se fue diciembre' },
    h(F.RingChart, { data: DATA, totalLabel: 'Gastado', label: 'Gastos de diciembre por categoría' })));
}
""")},

    "Modal": {"group": "Superposiciones", "height": 490, "style": """
.fa-demo__stage { width: 100%; height: 440px; background: var(--bg); }
""", "body": body("""
function Demo() {
  var s = useState(true), open = s[0], setOpen = s[1];
  return h('div', { className: 'fa-demo__stage' },
    !open && h('div', { className: 'fa-demo' }, h(F.Button, { onClick: function () { setOpen(true); } }, 'Abrir de nuevo')),
    h(F.Modal, {
      open: open, contained: true, onClose: function () { setOpen(false); }, title: 'Dividir gasto',
      description: 'La cena del sábado salió $ 35.939,48.',
      footer: h(React.Fragment, null,
        h(F.Button, { variant: 'ghost', onClick: function () { setOpen(false); } }, 'Cancelar'),
        h(F.Button, { variant: 'primary', onClick: function () { setOpen(false); } }, 'Dividir'))
    },
      h(F.Select, { label: 'Con quién', defaultValue: 'agos', options: [{ value: 'agos', label: 'Agos', icon: 'user-circle' }, { value: 'yami', label: 'Yami', icon: 'user-circle' }, { value: 'agustina', label: 'Agustina', icon: 'user-circle' }] }),
      h(F.AmountInput, { label: 'Le toca pagar', defaultValue: 17969.74, size: 'md', hint: 'La mitad. Podés cambiarlo.' })));
}
""")},

    "Sheet": {"group": "Superposiciones", "height": 830, "style": """
.fa-demo__stage { width: 100%; height: 780px; background: var(--bg); }
.form { display: flex; flex-direction: column; gap: 16px; }
.form > .fa-checktile { margin-top: -4px; }
""", "body": body("""
var CUOTAS = ['1', '2', '3', '6', '9', '12', '18', '24'].map(function (n) { return { value: n, label: n, hint: n === '1' ? 'Una vez' : undefined }; });
function Demo() {
  var s = useState(true), open = s[0], setOpen = s[1];
  return h('div', { className: 'fa-demo__stage' },
    !open && h('div', { className: 'fa-demo' }, h(F.Button, { onClick: function () { setOpen(true); } }, 'Abrir de nuevo')),
    h(F.Sheet, {
      open: open, contained: true, onClose: function () { setOpen(false); }, title: 'Editar movimiento',
      footerStart: h(F.Button, { variant: 'ghost', destructive: true, icon: 'trash-bin-minimalistic' }, 'Borrar'),
      footer: h(React.Fragment, null,
        h(F.Button, { variant: 'ghost', onClick: function () { setOpen(false); } }, 'Cancelar'),
        h(F.Button, { variant: 'primary' }, 'Guardar'))
    },
      h(F.Tabs, { 'aria-label': 'Qué cargás', items: [{ value: 'gasto', label: 'Gasto', icon: 'arrow-right-up' }, { value: 'ingreso', label: 'Ingreso', icon: 'arrow-left-down' }] }),
      h('div', { className: 'form' },
        h(F.TextField, { label: 'Concepto', defaultValue: 'Coto' }),
        h(F.AmountInput, { label: 'Monto', size: 'md', defaultValue: 48210 }),
        h(F.Select, { label: 'Cuotas', options: CUOTAS, defaultValue: '1', showHint: true }),
        h(F.CheckTile, { label: 'Recurrente', icon: 'refresh' }),
        h(F.Select, { label: 'Con qué pagaste', defaultValue: 'santander', options: [{ value: 'santander', label: 'Santander', brand: 'santander' }, { value: 'mp', label: 'Mercado Pago', brand: 'mercadopago' }] }),
        h(F.CheckTile, { label: 'Con MODO', brand: 'modo', defaultChecked: true }),
        h(F.FieldPair, null,
          h(F.Select, { label: 'Quién pagó', defaultValue: 'yo', options: [{ value: 'yo', label: 'Yo' }, { value: 'agos', label: 'Agos' }] }),
          h(F.Select, { label: 'Cómo se divide', values: ['yo', 'agos'], text: 'Mitad con Agos', options: [{ value: 'yo', label: 'Mío', hint: 'Mitad' }, { value: 'agos', label: 'Con Agos', hint: 'Mitad' }] }))),
      h(F.Section, { title: 'Así queda' }, h(F.Details, { items: [
        { label: 'Tu parte', value: h(F.Amount, { value: -24105, size: 'sm' }) },
        { label: 'Va a', value: 'Daily de diciembre' }] }))));
}
""")},
    "Toast": {"group": "Superposiciones", "height": 220, "body": body("""
function Demo() {
  return h(React.Fragment, null,
    h(F.Toast, { message: 'Movimiento borrado.', action: { label: 'Deshacer', onClick: function () {} } }),
    h(F.Toast, { icon: 'check-circle' }, 'Agos te pagó ', h(F.Amount, { value: 8984.87, size: 'sm' }), '. Quedaron a mano.'),
    h(F.Toast, { icon: 'refresh', onClose: function () {} }, 'No pudimos sincronizar Balanz. Reintentamos en 5 minutos.'));
}
""", "fa-demo fa-demo--col")},

    "Skeleton": {"group": "Estados", "height": 640, "subtitle": "Carga con la forma de lo que viene", "style": """
.wrap { width: 640px; display: flex; flex-direction: column; gap: 32px; }
.top { display: flex; flex-direction: column; gap: 6px; }
""", "body": body("""
function Demo() {
  return h(F.Loading, { label: 'Cargando el dashboard', className: 'wrap' },
    h('div', { className: 'top' }, h(F.Skeleton, { kind: 'label' }), h(F.Skeleton, { kind: 'amount-xl' }), h(F.Skeleton, { kind: 'text', width: 220 })),
    h(F.Skeleton, { kind: 'chart', height: 160 }),
    h(F.Skeleton, { kind: 'table', rows: 4, columns: ['1fr', 160, 180] }));
}
""")},
    "EmptyState": {"group": "Estados", "height": 560, "subtitle": "Vacío y error, en una sección o en la pantalla", "style": """
.wrap { width: 640px; display: flex; flex-direction: column; gap: 28px; }
.page { border-top: 1px solid var(--line); }
""", "body": body("""
function Demo() {
  return h('div', { className: 'wrap' },
    h(F.EmptyState, { actions: h(F.Button, { variant: 'secondary', size: 'sm', icon: 'add-circle' }, 'Cargar cuota') }, 'No tenés cuotas en enero.'),
    h(F.EmptyState, { tone: 'error', actions: h(F.Button, { variant: 'secondary', size: 'sm', icon: 'refresh' }, 'Probar de nuevo') },
      'No se pudieron traer los movimientos de diciembre.'),
    h('div', { className: 'page' }, h(F.EmptyState, { size: 'page', illustration: 'movimiento', title: 'Acá vas a ver tu patrimonio y el mes',
      actions: [h(F.Button, { key: 'a', variant: 'primary', icon: 'add-circle' }, 'Cargar movimiento'), h(F.Button, { key: 'b', variant: 'secondary' }, 'Conectar cuentas')] },
      'Cargá un gasto o conectá Mercado Pago, MODO y Santander para que entren solos.')));
}
""")},
    "Notice": {"group": "Estados", "height": 160, "body": body("""
function Demo() {
  return h(React.Fragment, null,
    h(F.Notice, { action: { label: 'Probar de nuevo', onClick: function () {} } }, 'Precios de las 14:20. Balanz no responde.'),
    h(F.Notice, { tone: 'error', action: { label: 'Reconectar', onClick: function () {} } }, 'Mercado Pago no responde desde el sábado.'));
}
""", "fa-demo fa-demo--col")},
    "Illustration": {"group": "Estados", "height": 2550, "subtitle": "Todas, en claro y en oscuro: piezas reales de la app, trazo 1,5, un acento", "style": """
.grid { display: grid; grid-template-columns: repeat(2, 240px); gap: 32px 40px; }
.cell { display: flex; flex-direction: column; gap: 10px; }
.cell b { font-size: 13px; line-height: 18px; font-weight: 600; color: var(--ink); }
.cell span { display: block; font-size: 12px; line-height: 16px; color: var(--ink-3); }
""", "body": body("""
var DONDE = {
  bienvenida: ['bienvenida', 'Dashboard, la primera vez'],
  movimiento: ['movimiento', 'Movimientos, un mes sin nada'],
  busqueda: ['busqueda', 'Una búsqueda sin resultados'],
  cotizacion: ['cotizacion', 'Inversiones, sin inversiones'],
  cuotas: ['cuotas', 'Cuotas, un mes sin cuotas'],
  'al-dia': ['al-dia', 'A confirmar, nada pendiente'],
  factura: ['factura', 'Freelance, un mes sin facturas'],
  'a-mano': ['a-mano', 'Agos, quedaron a mano'],
  conectar: ['conectar', 'Sin bancos ni billeteras conectados'],
  daily: ['daily', 'Daily, todavía sin gastos'],
  error: ['error', 'Una pantalla que no cargó'],
  perdida: ['perdida', 'Una dirección que no existe'],
  ingresar: ['ingresar', 'Login, el mail y el link que viaja a la app'],
  enviado: ['enviado', 'Login, revisá tu mail'],
  passkey: ['passkey', 'Configuración, sin passkeys'],
  cuentas: ['cuentas', 'Cuentas, sin bancos ni billeteras'],
  invitacion: ['invitacion', 'Crear la cuenta con una invitación'],
  medios: ['medios', 'Cuenta nueva, con qué pagás'],
  cortado: ['cortado', 'Una invitación que ya no sirve'],
  landing: ['landing', 'Landing, el mes armándose']
};
function Demo() {
  return h('div', { className: 'grid' }, F.Illustration.names.map(function (n) {
    var d = DONDE[n] || [n, ''];
    return h('div', { key: n, className: 'cell' }, h(F.Illustration, { name: n }),
      h('div', null, h('b', null, d[0]), h('span', null, d[1])));
  }));
}
""")},

    "Panel": {"group": "Estructura", "height": 330, "style": """
.wrap { width: 460px; }
.item { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; min-height: 48px; padding: 6px 0;
  border-bottom: 1px solid var(--line); font-size: 15px; line-height: 20px; }
.item .fa-icon { color: var(--icon); }
.what { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.n { flex-shrink: 0; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--ink-3); font-feature-settings: "tnum" 1; }
.total { display: flex; justify-content: space-between; align-items: baseline; padding-top: 12px; font-size: 13px; line-height: 18px; color: var(--ink-3); }
.total .fa-amount { color: var(--ink); font-weight: 600; font-size: 15px; line-height: 20px; }
""", "body": body("""
var ITEMS = [
  ['Heladera Samsung', '4/12', 58320.5],
  ['Pasajes a Bariloche', '2/6', 71450],
  ['Notebook', '11/12', 94100]
];
function Demo() {
  var total = ITEMS.reduce(function (s, it) { return s + it[2]; }, 0);
  return h('div', { className: 'wrap' }, h(F.Panel, {
    title: 'Cuotas del próximo resumen', subtitle: 'Visa Galicia, cierra el 26/12',
    action: h(F.Button, { variant: 'ghost', size: 'sm', iconRight: 'alt-arrow-right' }, 'Ver todas')
  }, ITEMS.map(function (it) {
    return h('div', { key: it[0], className: 'item' }, h(F.Icon, { name: 'card' }),
      h('span', { className: 'what' }, h('span', { className: 'name' }, it[0]), h('span', { className: 'n' }, it[1])),
      h(F.Amount, { value: it[2], size: 'sm', tabular: true }));
  }), h('div', { className: 'total' }, 'Total en cuotas', h(F.Amount, { value: total, size: 'sm', tabular: true }))));
}
""")},

    "ScrollArea": {"group": "Estructura", "height": 400, "subtitle": "Bordes que se desvanecen y barra flotante", "style": """
.wrap { display: flex; gap: 24px; align-items: flex-start; width: 100%; }
.card { width: 340px; border: 1px solid var(--line); border-radius: var(--radius-lg); background: var(--surface); overflow: hidden; }
.card__head { display: flex; justify-content: space-between; align-items: baseline; padding: 14px 16px 10px; }
.card__title { font-size: 14px; line-height: 20px; font-weight: 600; }
.card__count { font-size: 12px; color: var(--ink-3); }
.list { height: 280px; }
.row { display: flex; align-items: center; gap: 12px; height: 48px; padding: 0 16px; font-size: 13px; line-height: 18px; }
.row + .row { box-shadow: inset 0 1px 0 var(--line); }
.row .ic { width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-sm); background: var(--sunken); color: var(--ink-2); }
.row .nm { flex: 1; color: var(--ink); font-weight: 500; }
.side { display: flex; flex-direction: column; gap: 12px; width: 340px; }
.chips { border: 1px solid var(--line); border-radius: var(--radius-lg); background: var(--surface); padding: 12px 0; }
.chips__in { display: flex; gap: 8px; padding: 0 16px 6px; width: max-content; }
.acc { width: 132px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--sunken); }
.acc__n { font-size: 12px; color: var(--ink-3); margin-bottom: 4px; }
.acc .fa-amount { font-size: 15px; font-weight: 600; }
.note { font-size: 13px; line-height: 18px; color: var(--ink-3); margin: 0; }
""", "body": body("""
var M = [['Coto','cart-large-minimalistic',48210],['Netflix','tv',8999],['Expensas','home-smile',98700],['Nafta','gas-station',62400],['Farmacia','pills',15340],['Spotify','music-note-2',3499],['Verdulería','cart-large-minimalistic',11200],['Cena con Agos','wineglass',17969.74],['Luz','home-smile',24500],['Gas','home-smile',18300],['Internet','home-smile',21999],['Gimnasio','users-group-rounded',32000]];
var ACC = [['Mercado Pago', 312400], ['Galicia', 1240000], ['Efectivo', 42000], ['Balanz', 7812], ['Brubank', 96500]];
function Demo() {
  return h('div', { className: 'wrap' },
    h('div', { className: 'card' },
      h('div', { className: 'card__head' }, h('span', { className: 'card__title' }, 'Gastos de diciembre'), h('span', { className: 'card__count' }, M.length + ' movimientos')),
      h(F.ScrollArea, { className: 'list' }, M.map(function (m) {
        return h('div', { key: m[0], className: 'row' },
          h('span', { className: 'ic' }, h(F.Icon, { name: m[1], size: 16 })),
          h('span', { className: 'nm' }, m[0]), h(F.Amount, { value: -m[2], size: 'sm', tabular: true }));
      }))),
    h('div', { className: 'side' },
      h('div', { className: 'chips' }, h(F.ScrollArea, { axis: 'x' }, h('div', { className: 'chips__in' }, ACC.map(function (a) {
        return h('div', { key: a[0], className: 'acc' }, h('div', { className: 'acc__n' }, a[0]), h(F.Amount, { value: a[1], decimals: 0, size: 'sm' }));
      })))),
      h('p', { className: 'note' }, 'El borde se desvanece del lado donde queda contenido, así se nota que hay más. La barra aparece apenas al pasar el mouse, se marca al scrollear y se puede agarrar.')));
}
""")},
    "AppShell": {"group": "Estructura", "height": 800, "width": 1280, "subtitle": "Sidebar + hoja de contenido con radio", "style": """
.stats { display: flex; align-items: flex-end; gap: 56px; padding-bottom: 8px; }
.grid { display: grid; grid-template-columns: 1.6fr 1fr; gap: 24px; }
.grid > .fa-panel { display: flex; flex-direction: column; }
.grid > .fa-panel > .fa-panel__body { flex: 1; display: flex; align-items: center; }
.grid .fa-ringchart { width: 100%; }
.grid .fa-ringchart__center .fa-amount--md { font-size: 17px; line-height: 22px; }
.user { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink-2); }
.user .fa-icon { color: var(--icon); }
""", "body": body(NAV + """
var V = [8.21, 8.35, 8.3, 8.72, 9.05, 9.0, 9.48, 9.9, 10.12, 10.4, 10.86, 11.32];
var P = [6.1, 6.25, 6.4, 6.38, 6.7, 6.95, 7.1, 7.32, 7.4, 7.71, 7.95, 8.12].map(function (v) { return v * 1e6; });
var LINE = """ + MONTHS + """.map(function (m, i) { return { label: m, title: m + ' 2026', value: V[i] * 1e6 }; });
var RING = [{ label: 'Casa', value: 312000 }, { label: 'Supermercado', value: 184500 }, { label: 'Auto', value: 96000 }, { label: 'Salidas', value: 72300 }, { label: 'Otros', value: 89600 }];
var ROWS = [
  { id: 1, desc: 'Coto', sub: 'Hoy, 18:42 · Mercado Pago', cat: 'Supermercado', icon: 'cart-large-minimalistic', importe: -48210 },
  { id: 2, desc: 'Sueldo', sub: 'Ayer · Galicia', cat: 'Ingresos', icon: 'hand-money', importe: 2350000 },
  { id: 3, desc: 'Netflix', sub: '10/12 · Visa Galicia', cat: 'Servicios', icon: 'tv', importe: -8999 },
  { id: 4, desc: 'Cena con Agos', sub: '09/12 · la mitad', cat: 'Salidas', icon: 'wineglass', importe: -17969.74 }
];
var COLS = [
  { key: 'desc', label: 'Movimiento', lead: { sub: function (r) { return r.sub; } } },
  { key: 'cat', label: 'Categoría', tag: true, width: 180 },
  { key: 'importe', label: 'Importe', amount: true, tone: 'gain', sign: 'always', width: 160 }
];
function Demo() {
  return h(F.AppShell, {
    height: 800, eyebrow: 'Diciembre 2026', title: 'Dashboard',
    actions: h(React.Fragment, null,
      h(F.Tabs, { variant: 'segmented', 'aria-label': 'Período', items: [{ value: 'mes', label: 'Mes' }, { value: 'anio', label: 'Año' }] }),
      h(F.Button, { icon: 'download-minimalistic' }, 'Exportar'),
      h(F.Button, { variant: 'primary', icon: 'add-circle' }, 'Cargar gasto')),
    sidebar: h(F.Sidebar, {
      sections: SECTIONS, defaultActive: 'dashboard', onSearch: function () {},
      footer: h(React.Fragment, null, h('span', { className: 'user' }, h(F.Icon, { name: 'user-circle', size: 20 }), 'Facu'), h(F.ThemeToggle, null))
    })
  },
    h('div', { className: 'stats' },
      h(F.Stat, { label: 'Disponible hoy', value: 1210777.32, size: 'xl', delta: 2.4, hint: 'vs. noviembre' }),
      h(F.Stat, { label: 'Gastado en diciembre', value: 842310.15, size: 'md', delta: 12.1, invertDelta: true, hint: 'vs. noviembre' }),
      h(F.Stat, { label: 'Agos te debe', value: 8984.87, size: 'md', hint: '3 movimientos sin saldar' })),
    h('div', { className: 'grid' },
      h(F.Panel, { title: 'Patrimonio', subtitle: 'Cierre de cada mes' }, h(F.LineChart, { data: LINE, compare: P, seriesLabel: '2026', compareLabel: '2025', height: 186 })),
      h(F.Panel, { title: 'En qué se fue diciembre', subtitle: '5 categorías' }, h(F.RingChart, { data: RING, size: 128, thickness: 16, legend: 'compact', totalLabel: 'Gastado' }))),
    h(F.Panel, { title: 'Últimos movimientos', action: h(F.Button, { variant: 'ghost', size: 'sm', iconRight: 'alt-arrow-right' }, 'Ver todos') },
      h(F.Table, { columns: COLS, rows: ROWS })));
}
""", "fa-root")},
}
