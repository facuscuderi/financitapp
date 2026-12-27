(function () {
  'use strict';
  var React = window.React;
  var h = React.createElement, Fragment = React.Fragment;
  var useState = React.useState, useRef = React.useRef, useEffect = React.useEffect,
    useLayoutEffect = React.useLayoutEffect, useMemo = React.useMemo, useId = React.useId;

  var ICONS = /*ICONS*/{};
  var BRANDS = /*BRANDS*/{};

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(' ');
  }
  function omit(obj, keys) {
    var o = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) o[k] = obj[k];
    return o;
  }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // ---------- foco solo con teclado ----------
  // El anillo de foco aparece cuando navegás con teclado (Tab, flechas) y se va al tocar con el mouse.
  if (typeof document !== 'undefined' && !window.__faModality) {
    window.__faModality = true;
    var NAV_KEYS = { Tab: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Home: 1, End: 1, PageUp: 1, PageDown: 1 };
    document.addEventListener('keydown', function (e) {
      if (!NAV_KEYS[e.key]) return;
      var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (e.key !== 'Tab' && typing) return;
      document.documentElement.setAttribute('data-fa-kbd', '');
    }, true);
    document.addEventListener('pointerdown', function () { document.documentElement.removeAttribute('data-fa-kbd'); }, true);
  }

  // ---------- vidrio que responde al dedo ----------
  // Como los botones de iOS 26, con las medidas del video de Facu: al apoyar crece unos 16 px y se enciende en 0,14 s, se estira
  // hacia donde va el dedo y la luz lo sigue; al soltar baja hasta un 90 % y vuelve. Vale para los botones `secondary` y `danger`, también los que son links, y para todo `.fa-vidrio`.
  // El CSS lee --p (0 quieto, 1 encendido), --o (el ícono se atenúa al primer toque) y --mx/--my (dónde está el dedo).
  if (typeof document !== 'undefined' && !window.__faVidrio) {
    window.__faVidrio = true;
    document.addEventListener('pointerdown', function (e) {
      var n = e.target && e.target.closest && e.target.closest('.fa-vidrio, .fa-btn--secondary, .fa-btn--danger');
      if (!n || e.button > 0 || n.disabled || n.getAttribute('aria-disabled') === 'true') return;
      apoyar(n, e);
    });
  }
  function apoyar(n, e) {
    var v = n.__vidrio || (n.__vidrio = { s: 1, vs: 0, x: 0, y: 0, vx: 0, vy: 0, p: 0, raf: 0 });
    var w = n.offsetWidth, a = n.offsetHeight, caja = n.getBoundingClientRect(), quieto = reduced(), id = e.pointerId;
    var cx0 = caja.left + caja.width / 2, cy0 = caja.top + caja.height / 2;
    // con el mouse crece poco: los vecinos están cerca y no hay un dedo que lo tape
    var crece = e.pointerType === 'mouse' ? 6 : w < a * 1.5 ? 16 : 12;
    v.on = true; v.t0 = performance.now(); v.ult = v.t0; v.S = 1 + crece / Math.max(w, a); v.tx = 0; v.ty = 0;
    function luz(ev) {
      n.style.setProperty('--mx', (50 + (ev.clientX - cx0) / w * 100).toFixed(1) + '%');
      n.style.setProperty('--my', (50 + (ev.clientY - cy0) / a * 100).toFixed(1) + '%');
    }
    // el dedo tira con resistencia: 60 px de dedo mueven unos 6
    function tira(d) { return (d < 0 ? -1 : 1) * 9 * (1 - 1 / (1 + Math.abs(d) / 60)); }
    function mueve(ev) { if (ev.pointerId !== id) return; luz(ev); v.tx = tira(ev.clientX - e.clientX); v.ty = tira(ev.clientY - e.clientY); }
    function suelta(ev) {
      if (ev.pointerId !== id) return;
      v.on = false; v.tx = v.ty = 0;
      window.removeEventListener('pointermove', mueve); window.removeEventListener('pointerup', suelta); window.removeEventListener('pointercancel', suelta);
    }
    luz(e);
    window.addEventListener('pointermove', mueve); window.addEventListener('pointerup', suelta); window.addEventListener('pointercancel', suelta);
    n.classList.add('is-apretado');
    cancelAnimationFrame(v.raf); v.raf = requestAnimationFrame(cuadro);
    function resorte(x, vel, meta, om, z, dt) { var ac = om * om * (meta - x) - 2 * z * om * vel; vel += ac * dt; return [x + vel * dt, vel]; }
    function cuadro(ahora) {
      var dt = Math.min(0.032, Math.max(0.001, (ahora - v.ult) / 1000)), meta = v.on ? v.S : 1, i, r;
      v.ult = ahora;
      // un toque corto igual llega a encenderse: lo suelta recién a los 90 ms
      var on = v.on || ahora - v.t0 < 90;
      if (on) meta = v.S;
      for (i = 0; i < 4; i++) {
        r = resorte(v.s, v.vs, meta, on ? 26 : 17, on ? 0.75 : 0.37, dt / 4); v.s = r[0]; v.vs = r[1];
        r = resorte(v.x, v.vx, v.tx, 24, 0.7, dt / 4); v.x = r[0]; v.vx = r[1];
        r = resorte(v.y, v.vy, v.ty, 24, 0.7, dt / 4); v.y = r[0]; v.vy = r[1];
      }
      v.p += ((on ? 1 : 0) - v.p) * (1 - Math.exp(-dt / (on ? 0.035 : 0.09)));
      var pasa = ahora - v.t0, o = pasa < 40 ? 0.5 : Math.min(1, 0.5 + (pasa - 40) / 200);
      n.style.setProperty('--p', v.p.toFixed(3)); n.style.setProperty('--o', o.toFixed(3));
      if (!quieto) {
        var ex = Math.abs(v.x) / 9 * 0.09, ey = Math.abs(v.y) / 9 * 0.09;
        n.style.transform = 'translate(' + v.x.toFixed(2) + 'px,' + v.y.toFixed(2) + 'px) scale(' + (v.s * (1 + ex - ey * 0.8)).toFixed(4) + ',' + (v.s * (1 + ey - ex * 0.8)).toFixed(4) + ')';
      }
      if (on || v.p > 0.004 || Math.abs(v.s - 1) > 0.001 || Math.abs(v.vs) > 0.01 || Math.abs(v.x) + Math.abs(v.y) > 0.05) { v.raf = requestAnimationFrame(cuadro); return; }
      v.s = 1; v.vs = v.x = v.y = v.vx = v.vy = v.p = 0;
      ['--p', '--o', '--mx', '--my', 'transform'].forEach(function (k) { n.style.removeProperty(k); });
      n.classList.remove('is-apretado');
    }
  }

  // ---------- numbers (formato argentino) ----------
  var MINUS = '−', NB = ' ';
  function groupInt(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function splitNumber(value, decimals) {
    var fixed = Math.abs(value).toFixed(decimals);
    var parts = fixed.split('.');
    return { neg: value < 0 && Number(fixed) !== 0, int: groupInt(parts[0]), dec: parts[1] || '' };
  }
  function formatAmount(value, o) {
    o = o || {};
    var d = o.decimals == null ? 2 : o.decimals;
    var p = splitNumber(value, d);
    var sign = p.neg ? MINUS + NB : (o.sign === 'always' && value > 0 ? '+' + NB : '');
    var cur = o.currency === null || o.currency === '' ? '' : (o.currency || '$') + NB;
    return sign + cur + p.int + (d ? ',' + p.dec : '') + (o.unit ? NB + o.unit : '');
  }
  function formatCompact(value, currency) {
    var v = Math.abs(value), s;
    if (v >= 1e6) s = (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',').replace(/,0$/, '') + NB + 'M';
    else if (v >= 1e3) s = groupInt(String(Math.round(v / 1e3))) + NB + 'mil';
    else s = String(Math.round(v));
    return (value < 0 ? MINUS + NB : '') + (currency === null ? '' : (currency || '$') + NB) + s;
  }
  function Sep(p) { return h('span', { className: 'fa-sep' }, p.c); }
  function withSeps(str) {
    var out = [];
    String(str).split('.').forEach(function (chunk, i) {
      if (i) out.push(h(Sep, { key: 's' + i, c: '.' }));
      out.push(h(Fragment, { key: 'c' + i }, chunk));
    });
    return out;
  }

  // ---------- Icon ----------
  function Icon(p) {
    var size = p.size || 20;
    return h('svg', {
      className: cx('fa-icon', p.className), width: size, height: size, viewBox: '0 0 24 24',
      'aria-hidden': p.label ? undefined : true, role: p.label ? 'img' : undefined, 'aria-label': p.label,
      style: p.style, focusable: 'false', dangerouslySetInnerHTML: { __html: ICONS[p.name] || '' }
    });
  }

  // ---------- Brand ----------
  // Logo de un banco, billetera, tarjeta o inversión: el ícono de su app, con las esquinas de un ícono de app.
  // Sin logo, la inicial sobre gris. `src` sirve para lo que llega de afuera (cripto, acciones).
  function Brand(p) {
    var size = p.size || 24, b = BRANDS[p.id] || null;
    var src = p.src || (b && b.src), name = p.name || (b && b.n) || '';
    var st = Object.assign({ width: size, height: size, fontSize: Math.round(size * 0.46) }, p.style);
    return h('span', {
      className: cx('fa-brand', !src && 'fa-brand--inicial', p.className), style: st,
      role: p.decorative ? undefined : 'img', 'aria-hidden': p.decorative ? true : undefined,
      'aria-label': p.decorative ? undefined : name
    }, src ? h('img', { src: src, alt: '', width: size, height: size, draggable: false }) : (name.trim().charAt(0) || '?').toUpperCase());
  }

  // marca como id ('santander') o como objeto ({ id, name, src }), para Table y Select
  function brandOf(b, size) {
    if (!b) return null;
    var o = typeof b === 'string' ? { id: b } : b;
    return h(Brand, { id: o.id, name: o.name, src: o.src, size: size, decorative: true });
  }

  // ---------- Logo ----------
  function ringSegs(r, sw, halfGap, filled, animate) {
    var out = [], c = 24, segs = 6;
    for (var i = 0; i < segs; i++) {
      var a0 = (-90 + i * 360 / segs + halfGap) * Math.PI / 180;
      var a1 = (-90 + (i + 1) * 360 / segs - halfGap) * Math.PI / 180;
      var d = 'M' + (c + r * Math.cos(a0)).toFixed(2) + ' ' + (c + r * Math.sin(a0)).toFixed(2) +
        'A' + r + ' ' + r + ' 0 0 1 ' + (c + r * Math.cos(a1)).toFixed(2) + ' ' + (c + r * Math.sin(a1)).toFixed(2);
      out.push(h('path', {
        key: i, d: d, strokeWidth: sw, className: cx('fa-ring__seg', i < filled && 'is-on'),
        style: animate && i < filled ? { animationDelay: (i * 90) + 'ms' } : undefined
      }));
    }
    return out;
  }
  function Mark(p) {
    var size = p.size || 32, small = size <= 20;
    return h('svg', {
      className: cx('fa-ring', p.animate && 'is-anim', p.className), width: size, height: size, viewBox: '0 0 48 48',
      role: p.decorative ? undefined : 'img', 'aria-hidden': p.decorative ? true : undefined,
      'aria-label': p.decorative ? undefined : (p.label || 'Financitapp')
    }, ringSegs(15, small ? 6 : 5, small ? 10 : 7, p.filled == null ? 4 : p.filled, p.animate));
  }
  function Logo(p) {
    if (p.variant === 'mark') return h(Mark, p);
    var s = p.size || 20;
    return h('span', {
      className: cx('fa-logo', p.className), role: 'img', 'aria-label': 'Financitapp',
      style: { gap: Math.round(s * 0.4) + 'px', fontSize: s + 'px' }
    }, h(Mark, { size: Math.round(s * 1.5), animate: p.animate, decorative: true }),
      h('span', { className: 'fa-logo__word', 'aria-hidden': true }, 'financitapp'));
  }

  // ---------- Amount ----------
  function Amount(p) {
    var d = p.decimals == null ? 2 : p.decimals;
    var parts = splitNumber(p.value, d);
    var tone = p.tone || 'neutral';
    if (tone === 'auto') tone = p.value > 0 ? 'up' : p.value < 0 ? 'down' : 'neutral';
    if (tone === 'gain') tone = p.value > 0 ? 'up' : 'neutral';
    var sign = parts.neg ? MINUS + NB : (p.sign === 'always' && p.value > 0 ? '+' + NB : '');
    var cur = p.currency === null || p.currency === '' ? null : (p.currency || '$');
    var fade = p.fadeCents != null ? p.fadeCents : !p.unit;
    var dec = d ? [h(Sep, { key: 'sep', c: ',' }), parts.dec] : null;
    return h('span', {
      className: cx('fa-amount', 'fa-amount--' + (p.size || 'md'), 'fa-tone--' + tone, p.tabular && 'is-tabular', p.className)
    }, sign, cur ? cur + NB : null, withSeps(parts.int),
      dec ? (fade ? h('span', { className: 'fa-cents' }, dec) : dec) : null,
      p.unit ? NB + p.unit : null);
  }

  function Stat(p) {
    return h('div', { className: cx('fa-stat', p.className) },
      h('div', { className: 'fa-stat__label' }, p.icon && h(Icon, { name: p.icon, size: 16 }), p.label),
      h(Amount, { value: p.value, currency: p.currency, decimals: p.decimals, unit: p.unit, size: p.size || 'lg', tone: p.tone }),
      (p.delta != null || p.hint) && h('div', { className: 'fa-stat__foot' },
        p.delta != null && h(Amount, {
          value: p.delta, currency: null, unit: '%', decimals: 1, sign: 'always', size: 'sm',
          tone: p.invertDelta ? (p.delta > 0 ? 'down' : p.delta < 0 ? 'up' : 'neutral') : 'auto'
        }),
        p.hint && h('span', { className: 'fa-stat__hint' }, p.hint)));
  }

  // ---------- Button ----------
  function Button(p) {
    var variant = p.variant || 'secondary', size = p.size || 'md';
    var rest = omit(p, ['variant', 'size', 'icon', 'iconOnly', 'kbd', 'className', 'children', 'iconRight', 'destructive']);
    var isz = size === 'lg' ? 20 : size === 'sm' ? 16 : 18;
    return h('button', Object.assign({ type: 'button' }, rest, {
      className: cx('fa-btn', 'fa-btn--' + variant, 'fa-btn--' + size, p.iconOnly && 'fa-btn--icon', p.iconRight && 'has-icon-r', p.destructive && 'is-destructive', p.className)
    }), p.icon && h(Icon, { name: p.icon, size: isz }),
      p.iconOnly ? null : p.children,
      p.iconRight && h(Icon, { name: p.iconRight, size: isz }),
      p.kbd && h('kbd', { className: 'fa-kbd' }, p.kbd));
  }

  // ---------- Fields ----------
  function Field(p) {
    return h('div', { className: cx('fa-field', p.error && 'is-error', p.className), style: p.style },
      p.label && h('label', { className: 'fa-field__label', htmlFor: p.id }, p.label),
      p.children,
      (p.error || p.hint) && h('div', { className: 'fa-field__hint', id: p.id + '-hint' }, p.error || p.hint));
  }
  function describedBy(p, id) { return (p.error || p.hint) ? id + '-hint' : undefined; }

  function TextField(p) {
    var autoId = useId(), id = p.id || autoId;
    var rest = omit(p, ['label', 'hint', 'error', 'icon', 'suffix', 'className', 'size', 'style', 'id']);
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', { className: cx('fa-input', 'fa-input--' + (p.size || 'md')) },
        p.icon && h(Icon, { name: p.icon, size: 18, className: 'fa-input__icon' }),
        h('input', Object.assign({
          id: id, className: 'fa-input__el', 'aria-invalid': p.error ? true : undefined, 'aria-describedby': describedBy(p, id)
        }, rest)),
        p.suffix && h('span', { className: 'fa-input__suffix' }, p.suffix)));
  }

  function parseAR(str) {
    var s = String(str).replace(/\./g, '').replace(',', '.').replace(MINUS, '-');
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }
  function formatTyping(raw, allowNeg) {
    var neg = !!allowNeg && /^\s*[-−]/.test(raw);
    var s = raw.replace(/[^0-9,]/g, '');
    var ci = s.indexOf(',');
    var intPart = ci >= 0 ? s.slice(0, ci) : s;
    var decPart = ci >= 0 ? s.slice(ci + 1).replace(/,/g, '').slice(0, 2) : null;
    intPart = intPart.replace(/^0+(?=\d)/, '');
    if (intPart === '' && decPart !== null) intPart = '0';
    return (neg ? MINUS : '') + groupInt(intPart) + (decPart !== null ? ',' + decPart : '');
  }
  function textFor(value) {
    if (value == null || value === '') return '';
    var p = splitNumber(Number(value), 2);
    return (p.neg ? MINUS : '') + p.int + ',' + p.dec;
  }
  function AmountInput(p) {
    var autoId = useId(), id = p.id || autoId;
    var st = useState(function () { return textFor(p.defaultValue); }), text = st[0], setText = st[1];
    var ref = useRef(null), caret = useRef(null);
    // Los centavos van más chicos, como en Amount: el texto del input es invisible y el espejo dibuja
    // los números, el cursor y la selección donde corresponden.
    var sf = useState(false), focused = sf[0], setFocused = sf[1];
    var ss = useState([0, 0]), sel = ss[0], setSel = ss[1];
    function readSel() {
      var el = ref.current;
      if (!el || el.selectionStart == null) return;
      if (el.selectionStart !== sel[0] || el.selectionEnd !== sel[1]) setSel([el.selectionStart, el.selectionEnd]);
    }
    useLayoutEffect(function () {
      if (caret.current != null && ref.current && document.activeElement === ref.current) {
        ref.current.setSelectionRange(caret.current, caret.current);
        setSel([caret.current, caret.current]);
        caret.current = null;
      }
    });
    useEffect(function () {
      if (!focused) return undefined;
      document.addEventListener('selectionchange', readSel);
      return function () { document.removeEventListener('selectionchange', readSel); };
    });
    function emit(t) { if (p.onChange) p.onChange(t === '' || t === MINUS ? null : parseAR(t)); }
    function onChange(e) {
      var raw = e.target.value, pos = e.target.selectionStart == null ? raw.length : e.target.selectionStart;
      var sig = raw.slice(0, pos).replace(/[^0-9,]/g, '').length;
      var t = formatTyping(raw, p.allowNegative);
      var i = t.charAt(0) === MINUS ? 1 : 0, seen = 0;
      while (i < t.length && seen < sig) { if (/[0-9,]/.test(t.charAt(i))) seen++; i++; }
      caret.current = i;
      setText(t);
      emit(t);
    }
    function onBlur() {
      if (!text || text === MINUS) return;
      var n = parseAR(text);
      if (n != null) setText(textFor(n));
    }
    var ci = text.indexOf(','), a = Math.min(sel[0], sel[1]), b = Math.max(sel[0], sel[1]);
    var caretEl = focused && a === b ? h('span', { key: 'caret-' + text + a, className: 'fa-amountinput__caret' }) : null;
    var mirror = [];
    if (text === '') mirror.push(caretEl, h('span', { key: 'ph', className: 'fa-amountinput__ph' }, p.placeholder || '0,00'));
    else {
      for (var k = 0; k <= text.length; k++) {
        if (k === a && caretEl) mirror.push(caretEl);
        if (k === text.length) break;
        var ch = text.charAt(k);
        mirror.push(h('span', { key: k, className: cx(ci >= 0 && k >= ci && 'fa-cents', ch === '.' && 'fa-sep', focused && k >= a && k < b && 'is-sel') || undefined }, ch));
      }
    }
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', {
        className: cx('fa-amountinput', 'fa-amountinput--' + (p.size || 'lg')),
        onPointerDown: function (e) { if (e.target !== ref.current) { e.preventDefault(); ref.current && ref.current.focus(); } }
      },
        h('span', { className: 'fa-amountinput__cur' }, p.currency || '$'),
        h('span', { className: 'fa-amountinput__box' },
          h('span', { className: 'fa-amountinput__mirror', 'aria-hidden': true }, mirror),
          h('input', {
            id: id, ref: ref, className: 'fa-amountinput__el', inputMode: 'decimal', autoComplete: 'off',
            value: text, onChange: onChange, name: p.name, onSelect: readSel, onKeyUp: readSel,
            onFocus: function () { setFocused(true); setTimeout(readSel, 0); },
            onBlur: function () { setFocused(false); onBlur(); },
            'aria-invalid': p.error ? true : undefined, 'aria-describedby': describedBy(p, id)
          }))));
  }

  function useOutside(ref, onOut, active, ref2) {
    useEffect(function () {
      if (!active) return undefined;
      function f(e) {
        var t = e.target;
        if (ref.current && ref.current.contains(t)) return;
        if (ref2 && ref2.current && ref2.current.contains(t)) return;
        onOut();
      }
      document.addEventListener('pointerdown', f);
      return function () { document.removeEventListener('pointerdown', f); };
    }, [active]);
  }

  // Capa flotante para listas y calendarios: va en un portal al tema más cercano y se ubica con position fixed,
  // así ningún contenedor con scroll (un Sheet, una tabla) la recorta. Si abajo no entra, abre para arriba.
  function Floating(p) {
    var el = useRef(null);
    var a = p.anchor.current;
    var host = (a && a.closest && a.closest('[data-theme]')) || (typeof document !== 'undefined' ? document.body : null);
    useLayoutEffect(function () {
      var node = el.current, anc = p.anchor.current;
      if (!node || !anc) return undefined;
      function place() {
        var r = anc.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, gap = 6;
        // la mitad de un par es angosta: la lista toma lo que necesita
        if (p.match) node.style.width = (anc.closest('.fa-pair') ? Math.max(r.width, 208) : r.width) + 'px';
        var w = node.offsetWidth, hh = node.offsetHeight;
        var left = p.align === 'right' ? r.right - w : r.left;
        left = Math.max(8, Math.min(left, vw - w - 8));
        var up = hh > vh - r.bottom - gap - 8 && r.top > vh - r.bottom;
        node.style.left = Math.round(left) + 'px';
        node.style.top = Math.round(up ? Math.max(8, r.top - gap - hh) : Math.max(8, Math.min(r.bottom + gap, vh - hh - 8))) + 'px';
        node.classList.toggle('is-up', up);
      }
      place();
      window.addEventListener('scroll', place, true);
      window.addEventListener('resize', place);
      var ro = window.ResizeObserver ? new window.ResizeObserver(place) : null;
      // también lo que la contiene: si la página se acomoda (carga la fuente, cambia el ancho), la lista sigue al campo
      if (ro) { ro.observe(node); if (host) ro.observe(host); }
      return function () { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); if (ro) ro.disconnect(); };
    }, []);
    function setRef(n) { el.current = n; if (p.popRef) p.popRef.current = n; }
    var node = h('div', { ref: setRef, className: cx('fa-float', p.align === 'right' && 'is-right') }, p.children);
    var RD = window.ReactDOM;
    return RD && RD.createPortal && host ? RD.createPortal(node, host) : node;
  }

  // Normaliza para buscar: sin mayúsculas ni tildes.
  function plain(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function Select(p) {
    var autoId = useId(), id = p.id || autoId, all = p.options || [];
    var sv = useState(p.defaultValue != null ? p.defaultValue : null), inner = sv[0], setInner = sv[1];
    var value = p.value !== undefined ? p.value : inner;
    var so = useState(false), open = so[0], setOpen = so[1];
    // abre después de montar: la lista necesita el campo para saber en qué tema va
    useEffect(function () { if (p.defaultOpen) setOpen(true); }, []);
    var sq = useState(''), q = sq[0], setQ = sq[1];
    // Con `search`, un campo arriba de la lista filtra por nombre, hint (el ticker) y `keywords`.
    var qq = plain(q).trim();
    var opts = p.search && qq ? all.filter(function (o) { return plain(o.label + ' ' + (o.hint || '') + ' ' + (o.keywords || '')).indexOf(qq) >= 0; }) : all;
    var sa = useState(function () { var i = all.map(function (o) { return o.value; }).indexOf(p.value !== undefined ? p.value : p.defaultValue); return i < 0 ? 0 : i; }), act = sa[0], setAct = sa[1];
    var root = useRef(null), btn = useRef(null), pop = useRef(null), inp = useRef(null);
    useOutside(root, function () { setOpen(false); }, open, pop);
    useEffect(function () { if (open && p.search && inp.current) inp.current.focus({ preventScroll: true }); }, [open]);
    // Con `values` hay varias elegidas: onChange avisa cuál se tocó y la lista queda abierta.
    function picked(o) { return p.values ? p.values.indexOf(o.value) >= 0 : o.value === value; }
    var sel = all.filter(picked)[0];
    function choose(o) {
      if (!o || o.locked) return;
      if (p.values) { if (p.onChange) p.onChange(o.value); return; }
      setInner(o.value); if (p.onChange) p.onChange(o.value); setOpen(false); if (btn.current) btn.current.focus();
    }
    function doAction() { setOpen(false); p.action.onClick(); }
    function openList() { var i = all.indexOf(sel); setQ(''); setAct(i < 0 ? 0 : i); setOpen(true); }
    function onKey(e) {
      if (!open) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openList(); }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); setAct(Math.min(opts.length - (p.action ? 0 : 1), act + 1)); } // la acción es la última fila
      else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(Math.max(0, act - 1)); }
      else if (e.key === 'Enter' || (e.key === ' ' && !p.search)) { e.preventDefault(); if (p.action && act === opts.length) doAction(); else choose(opts[act]); }
      else if (e.key === 'Escape') { e.preventDefault(); setOpen(false); if (btn.current) btn.current.focus(); }
      else if (e.key === 'Tab') setOpen(false);
    }
    var lastGroup = null, items = [];
    opts.forEach(function (o, i) {
      if (o.group && o.group !== lastGroup) items.push(h('li', { key: '__g' + o.group, role: 'presentation', className: 'fa-option-group' }, o.group));
      lastGroup = o.group;
      items.push(h('li', {
        key: o.value, id: id + '-o' + i, role: 'option', 'aria-selected': picked(o), 'aria-disabled': o.locked || undefined,
        className: cx('fa-option', i === act && 'is-active', picked(o) && 'is-sel', o.locked && 'is-locked'),
        onPointerEnter: function () { setAct(i); }, onClick: function () { choose(o); }
      }, o.brand ? brandOf(o.brand, 18) : o.icon && h(Icon, { name: o.icon, size: 18 }),
        h('span', { className: 'fa-option__label' }, o.label),
        o.hint && h('span', { className: 'fa-option__hint' }, o.hint),
        h('span', { className: 'fa-option__check' }, picked(o) && h(Icon, { name: 'check', size: 16 }))));
    });
    if (p.search && !opts.length) items.push(h('li', { key: '__empty', role: 'presentation', className: 'fa-option-empty' }, 'Sin resultados para «' + q.trim() + '»'));
    if (p.action) items.push(h('li', {
      key: '__action', id: id + '-o' + opts.length, role: 'option', 'aria-selected': false, className: cx('fa-option fa-option--action', act === opts.length && 'is-active'),
      onPointerEnter: function () { setAct(opts.length); }, onClick: doAction
    }, h(Icon, { name: p.action.icon || 'add-circle', size: 18 }), h('span', { className: 'fa-option__label' }, p.action.label)));
    var list = h(ScrollArea, { className: p.search ? 'fa-select__scroll' : 'fa-pop fa-select__list', viewportAs: 'ul', viewportClassName: 'fa-select__ul', viewportProps: { id: id + '-list', role: 'listbox', 'aria-multiselectable': p.values ? true : undefined } }, items);
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', { className: 'fa-select', ref: root },
        h('button', {
          id: id, ref: btn, type: 'button', disabled: p.disabled, className: cx('fa-select__trigger', open && 'is-open'),
          'aria-haspopup': 'listbox', 'aria-expanded': open, 'aria-controls': id + '-list',
          'aria-activedescendant': open ? id + '-o' + act : undefined, 'aria-describedby': describedBy(p, id),
          onClick: function () { if (open) setOpen(false); else openList(); }, onKeyDown: onKey
        },
          sel && sel.brand ? brandOf(sel.brand, 18) : sel && sel.icon && h(Icon, { name: sel.icon, size: 18 }),
          h('span', { className: cx('fa-select__value', !sel && 'is-placeholder') }, p.text != null ? p.text : sel ? sel.label : (p.placeholder || 'Elegí una opción')),
          sel && sel.hint && p.showHint && h('span', { className: 'fa-select__hint' }, sel.hint),
          h(Icon, { name: 'alt-arrow-down', size: 16, className: 'fa-select__chev' })),
        open && h(Floating, { anchor: btn, popRef: pop, match: true, align: p.values ? 'right' : undefined },
          p.search ? h('div', { className: 'fa-pop fa-select__pop' },
            h('div', { className: 'fa-select__search' },
              h(Icon, { name: 'magnifer', size: 16 }),
              h('input', {
                ref: inp, className: 'fa-select__q', value: q, placeholder: typeof p.search === 'string' ? p.search : 'Buscar',
                'aria-label': typeof p.search === 'string' ? p.search : 'Buscar', 'aria-controls': id + '-list', autoComplete: 'off', spellCheck: false,
                'aria-activedescendant': opts.length ? id + '-o' + act : undefined,
                onChange: function (e) { setQ(e.target.value); setAct(0); }, onKeyDown: onKey
              })),
            list) : list)));
  }

  // Dos campos que se leen juntos, unidos con una línea al medio (Quién pagó / De quién es).
  function FieldPair(p) { return h('div', { className: cx('fa-pair', p.className) }, p.children); }

  // ---------- DatePicker (calendario y hora a medida) ----------
  var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var MES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var DIA_C = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do'];
  var DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  function day0(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function sameDay(a, b) { return !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()); }
  function addMonths(d, n) {
    var last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
    return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fmtShort(d, time) {
    if (!d) return '';
    var s = d.getDate() + ' ' + MES_C[d.getMonth()] + ' ' + d.getFullYear();
    return time ? s + ', ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : s;
  }
  function fmtLong(d, time) {
    if (!d) return '';
    var s = cap(DIA[d.getDay()]) + ' ' + d.getDate() + ' de ' + MES[d.getMonth()];
    return time ? s + ', ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : s;
  }
  function monthDays(y, m) {
    var off = (new Date(y, m, 1).getDay() + 6) % 7, out = [];
    for (var i = 0; i < 42; i++) out.push(new Date(y, m, 1 - off + i));
    return out;
  }

  function nroDeMes(d) { return d.getFullYear() * 12 + d.getMonth(); }

  // Años a la izquierda y los doce meses a la derecha: lo comparten DatePicker y MonthPicker.
  // `span`: cuántos meses abarca lo elegido; los que siguen van con fondo suave.
  function YearMonths(p) {
    var years = useRef(null), months = useRef(null), mounted = useRef(false), move = useRef(!!p.autoFocus);
    var today = new Date(), year = p.year, off = p.disabled || function () { return false; };
    var sf = useState((p.value || today).getMonth()), foco = sf[0], setFoco = sf[1];
    // al abrir, el año elegido queda centrado; después, solo se corre si quedó afuera
    useLayoutEffect(function () {
      var list = years.current, el = list && list.querySelector('.is-sel');
      if (!el) return;
      var up = el.offsetTop - 24, down = el.offsetTop + el.offsetHeight + 24 - list.clientHeight;
      if (!mounted.current) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
      else if (list.scrollTop > up) list.scrollTop = up;
      else if (list.scrollTop < down) list.scrollTop = down;
      mounted.current = true;
    }, [year]);
    // el foco se mueve recién cuando el mes ya está dibujado (con flechas se puede cambiar de año)
    useLayoutEffect(function () {
      if (!move.current) return;
      move.current = false;
      var el = months.current && months.current.querySelector('[tabindex="0"]');
      if (el) el.focus({ preventScroll: true });
    }, [year, foco]);
    function onYearsKey(e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      p.onYear(Math.max(p.yearMin, Math.min(p.yearMax, year + (e.key === 'ArrowDown' ? -1 : 1))));
      requestAnimationFrame(function () { var el = years.current && years.current.querySelector('.is-sel'); if (el) el.focus({ preventScroll: true }); });
    }
    function onMonthsKey(e) {
      var step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3, PageDown: 12, PageUp: -12, Home: -foco, End: 11 - foco }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      var n = year * 12 + foco + step, y = Math.floor(n / 12), mo = n - y * 12;
      if (y < p.yearMin || y > p.yearMax || off(y, mo) || step === 0) return;
      move.current = true; setFoco(mo); p.onYear(y);
    }
    var list = [];
    for (var yy = p.yearMax; yy >= p.yearMin; yy--) list.push(yy);
    var from = p.value ? nroDeMes(p.value) : null, tab = foco;
    if (off(year, foco)) { tab = -1; for (var i = 0; i < 12 && tab < 0; i++) if (!off(year, i)) tab = i; }
    return h('div', { className: 'fa-cal__picker' },
      h('div', { className: 'fa-cal__years', ref: years, role: 'listbox', tabIndex: -1, 'aria-label': 'Año', onKeyDown: onYearsKey },
        list.map(function (yr) {
          return h('button', {
            key: yr, type: 'button', role: 'option', 'aria-selected': yr === year, tabIndex: yr === year ? 0 : -1,
            className: cx('fa-cal__year', yr === year && 'is-sel', yr === today.getFullYear() && 'is-now'),
            onClick: function () { p.onYear(yr); }
          }, yr);
        })),
      h('div', { className: 'fa-cal__months', ref: months, role: 'group', 'aria-label': 'Mes de ' + year, onKeyDown: onMonthsKey },
        MES_C.map(function (lbl, mo) {
          var far = from === null ? -1 : year * 12 + mo - from;
          var now = today.getFullYear() === year && today.getMonth() === mo;
          return h('button', {
            key: mo, type: 'button', disabled: off(year, mo), tabIndex: mo === tab ? 0 : -1,
            'aria-label': cap(MES[mo]) + ' ' + year, 'aria-current': now ? 'date' : undefined, 'aria-pressed': far === 0,
            className: cx('fa-cal__mon', far === 0 && 'is-sel', far > 0 && far < (p.span || 1) && 'is-in', now && 'is-now'),
            onFocus: function () { setFoco(mo); }, onClick: function () { p.onPick(year, mo); }
          }, cap(lbl));
        })));
  }

  // Rueda de hora: snap al centro, se arrastra, se toca o va con flechas.
  var WH = 32;
  function Wheel(p) {
    var ref = useRef(null), timer = useRef(0), busy = useRef(false), mounted = useRef(false);
    var idx = Math.max(0, p.values.indexOf(p.value));
    var sl = useState(idx), live = sl[0], setLive = sl[1];
    useLayoutEffect(function () {
      var el = ref.current;
      if (!el || busy.current) return;
      if (!mounted.current || reduced()) el.scrollTop = idx * WH; else el.scrollTo({ top: idx * WH, behavior: 'smooth' });
      mounted.current = true;
      setLive(idx);
    }, [idx]);
    useEffect(function () { return function () { clearTimeout(timer.current); }; }, []);
    function onScroll() {
      var el = ref.current;
      var i = Math.max(0, Math.min(p.values.length - 1, Math.round(el.scrollTop / WH)));
      setLive(i);
      busy.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(function () {
        busy.current = false;
        if (p.values[i] !== p.value) p.onChange(p.values[i]);
      }, 110);
    }
    function onKey(e) {
      var j = e.key === 'ArrowDown' ? idx + 1 : e.key === 'ArrowUp' ? idx - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? p.values.length - 1 : null;
      if (j == null) return;
      e.preventDefault();
      j = Math.max(0, Math.min(p.values.length - 1, j));
      if (p.values[j] !== p.value) p.onChange(p.values[j]);
    }
    return h('div', { className: 'fa-wheel' },
      h('div', { className: 'fa-wheel__band', 'aria-hidden': true }),
      h('ul', {
        ref: ref, className: 'fa-wheel__list', role: 'listbox', tabIndex: 0, 'aria-label': p.label,
        'aria-activedescendant': p.id + '-' + idx, onScroll: onScroll, onKeyDown: onKey
      }, p.values.map(function (v, i) {
        var d = Math.abs(i - live);
        return h('li', {
          key: v, id: p.id + '-' + i, role: 'option', 'aria-selected': i === idx,
          className: cx('fa-wheel__item', d === 0 && 'is-on', d === 1 && 'is-near'),
          onClick: function () { ref.current.scrollTo({ top: i * WH, behavior: reduced() ? 'auto' : 'smooth' }); }
        }, pad2(v));
      })));
  }

  function DatePicker(p) {
    var autoId = useId(), id = p.id || autoId, time = !!p.time, step = p.minuteStep || 5;
    var sv = useState(p.defaultValue || null), inner = sv[0], setInner = sv[1];
    var value = p.value !== undefined ? p.value : inner;
    var so = useState(false), open = so[0], setOpen = so[1];
    // abre después de montar: la lista necesita el campo para saber en qué tema va
    useEffect(function () { if (p.defaultOpen) setOpen(true); }, []);
    var today = day0(new Date());
    var sf = useState(function () { return day0(value || today); }), focus = sf[0], setFocus = sf[1];
    var sm = useState(function () { var b = value || today; return new Date(b.getFullYear(), b.getMonth(), 1); }), view = sm[0], setView = sm[1];
    var sd = useState(0), dir = sd[0], setDir = sd[1];
    var smode = useState('days'), mode = smode[0], setMode = smode[1];
    var root = useRef(null), btn = useRef(null), grid = useRef(null), kbd = useRef(false), pop = useRef(null);
    useOutside(root, function () { setOpen(false); }, open, pop);
    function emit(d) { setInner(d); if (p.onChange) p.onChange(d); }
    function blocked(d) { return (p.min && day0(d) < day0(p.min)) || (p.max && day0(d) > day0(p.max)); }
    function show(d) {
      var m = new Date(d.getFullYear(), d.getMonth(), 1);
      if (m.getTime() !== view.getTime()) { setDir(m > view ? 1 : -1); setView(m); }
    }
    function pick(d, close) {
      if (blocked(d)) return;
      var base = value || new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0);
      var next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), time ? base.getHours() : 0, time ? base.getMinutes() : 0);
      emit(next); setFocus(day0(next)); show(next);
      if (close && !time) { setOpen(false); if (btn.current) btn.current.focus(); }
    }
    function setTime(hh, mm) {
      var b = value || today;
      emit(new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mm));
    }
    function toggle() {
      if (open) { setOpen(false); return; }
      var b = day0(value || today);
      setFocus(b); setDir(0); setMode('days'); setView(new Date(b.getFullYear(), b.getMonth(), 1)); setOpen(true);
    }
    useEffect(function () {
      if (!open) return undefined;
      function f(e) { if (e.key !== 'Escape') return; if (mode === 'months') { setMode('days'); return; } setOpen(false); if (btn.current) btn.current.focus(); }
      document.addEventListener('keydown', f);
      return function () { document.removeEventListener('keydown', f); };
    }, [open, mode]);
    useLayoutEffect(function () {
      if (!open || !grid.current) return;
      if (kbd.current || !grid.current.contains(document.activeElement)) {
        var el = grid.current.querySelector('[tabindex="0"]');
        if (el && (kbd.current || document.activeElement === btn.current || document.activeElement === document.body)) el.focus({ preventScroll: true });
      }
      kbd.current = false;
    }, [open, focus, view]);
    function onGridKey(e) {
      var k = e.key, n = null;
      if (k === 'ArrowRight') n = addDays(focus, 1); else if (k === 'ArrowLeft') n = addDays(focus, -1);
      else if (k === 'ArrowDown') n = addDays(focus, 7); else if (k === 'ArrowUp') n = addDays(focus, -7);
      else if (k === 'PageDown') n = addMonths(focus, 1); else if (k === 'PageUp') n = addMonths(focus, -1);
      else if (k === 'Home') n = addDays(focus, -((focus.getDay() + 6) % 7)); else if (k === 'End') n = addDays(focus, 6 - (focus.getDay() + 6) % 7);
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(focus, true); return; }
      if (!n) return;
      e.preventDefault(); kbd.current = true; setFocus(n); show(n);
    }
    var y = view.getFullYear(), m = view.getMonth(), days = monthDays(y, m);
    var yMin = p.min ? p.min.getFullYear() : today.getFullYear() - 60, yMax = p.max ? p.max.getFullYear() : today.getFullYear() + 10;
    function monthOff(yr, mo) {
      return (p.min && new Date(yr, mo + 1, 0) < day0(p.min)) || (p.max && new Date(yr, mo, 1) > day0(p.max));
    }
    function goMonth(yr, mo) {
      var d = new Date(yr, mo, Math.min(focus.getDate(), new Date(yr, mo + 1, 0).getDate()));
      setDir(0); setView(new Date(yr, mo, 1)); setFocus(d); setMode('days'); kbd.current = true;
    }
    function stepYear(n) { var ny = Math.max(yMin, Math.min(yMax, y + n)); setView(new Date(ny, m, 1)); }
    var hh = value ? value.getHours() : 12, mm = value ? Math.round(value.getMinutes() / step) * step % 60 : 0;
    var HOURS = [], MINS = [];
    for (var i = 0; i < 24; i++) HOURS.push(i);
    for (var j = 0; j < 60; j += step) MINS.push(j);
    var quick = (p.shortcuts || [
      { label: 'Hoy', date: today }, { label: 'Ayer', date: addDays(today, -1) },
      { label: 'Hace una semana', date: addDays(today, -7) }, { label: 'Principio de mes', date: new Date(today.getFullYear(), today.getMonth(), 1) }
    ]);
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', { className: 'fa-select fa-datepicker', ref: root },
        h('button', {
          id: id, ref: btn, type: 'button', className: cx('fa-select__trigger', open && 'is-open'),
          'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-describedby': describedBy(p, id), onClick: toggle,
          onKeyDown: function (e) { if (!open && e.key === 'ArrowDown') { e.preventDefault(); kbd.current = true; toggle(); } }
        },
          h(Icon, { name: time ? 'clock-circle' : 'calendar', size: 18 }),
          h('span', { className: cx('fa-select__value', !value && 'is-placeholder') }, value ? fmtShort(value, time) : (p.placeholder || 'Elegí una fecha')),
          h(Icon, { name: 'alt-arrow-down', size: 16, className: 'fa-select__chev' })),
        open && h(Floating, { anchor: btn, popRef: pop, align: p.align },
        h('div', { className: cx('fa-pop', 'fa-cal', time && 'has-time', p.align === 'right' && 'is-right'), role: 'dialog', 'aria-label': p.label || 'Elegir fecha' },
          h('div', { className: 'fa-cal__main' },
            p.shortcuts !== false && h('div', { className: 'fa-cal__rail' }, quick.map(function (q) {
              return h('button', {
                key: q.label, type: 'button', disabled: blocked(q.date),
                className: cx('fa-cal__quick', sameDay(q.date, value) && 'is-on'), onClick: function () { pick(q.date, true); }
              }, h('span', null, q.label), h('span', { className: 'fa-cal__quickdate' }, pad2(q.date.getDate()) + '/' + pad2(q.date.getMonth() + 1)));
            })),
            h('div', { className: 'fa-cal__month' },
              h('div', { className: 'fa-cal__head' },
                h('button', {
                  type: 'button', className: cx('fa-cal__title', mode === 'months' && 'is-open'), 'aria-live': 'polite', 'aria-expanded': mode === 'months',
                  'aria-label': (mode === 'months' ? 'Volver a los días de ' : 'Elegir mes y año, ahora ') + MES[m] + ' ' + y,
                  onClick: function () { setMode(mode === 'months' ? 'days' : 'months'); }
                }, mode === 'months' ? String(y) : cap(MES[m]), mode === 'days' && h('span', null, String(y)), h(Icon, { name: 'alt-arrow-down', size: 14 })),
                mode === 'days' ? h('div', { className: 'fa-cal__nav' },
                  h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'alt-arrow-left', 'aria-label': 'Mes anterior', onClick: function () { var d = addMonths(focus, -1); setFocus(d); show(d); } }),
                  h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'alt-arrow-right', 'aria-label': 'Mes siguiente', onClick: function () { var d = addMonths(focus, 1); setFocus(d); show(d); } }))
                : h('div', { className: 'fa-cal__nav' },
                  h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'alt-arrow-left', 'aria-label': 'Año anterior', disabled: y <= yMin, onClick: function () { stepYear(-1); } }),
                  h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'alt-arrow-right', 'aria-label': 'Año siguiente', disabled: y >= yMax, onClick: function () { stepYear(1); } }))),
              mode === 'months' && h(YearMonths, {
                year: y, onYear: function (yr) { setView(new Date(yr, m, 1)); }, yearMin: yMin, yearMax: yMax, value: value, disabled: monthOff, onPick: goMonth
              }),
              mode === 'days' && h('div', { className: 'fa-cal__dow', 'aria-hidden': true }, DIA_C.map(function (d) { return h('span', { key: d }, d); })),
              mode === 'days' && h('div', { key: y + '-' + m, ref: grid, role: 'grid', 'aria-label': cap(MES[m]) + ' ' + y, onKeyDown: onGridKey,
                className: cx('fa-cal__grid', dir > 0 && 'is-next', dir < 0 && 'is-prev') },
                days.map(function (d) {
                  var out = d.getMonth() !== m, sel = sameDay(d, value), now = sameDay(d, today), f = sameDay(d, focus), off = blocked(d);
                  return h('button', {
                    key: d.getTime(), type: 'button', role: 'gridcell', tabIndex: f ? 0 : -1, disabled: off,
                    'aria-selected': sel, 'aria-current': now ? 'date' : undefined, 'aria-label': fmtLong(d) + ' de ' + d.getFullYear(),
                    className: cx('fa-cal__day', out && 'is-out', sel && 'is-sel', now && 'is-today'),
                    onClick: function () { setFocus(d); pick(d, true); }
                  }, d.getDate());
                }))),
            time && h('div', { className: 'fa-cal__time' },
              h('div', { className: 'fa-cal__timehead' }, 'Hora'),
              h('div', { className: 'fa-cal__wheels' },
                h(Wheel, { id: id + '-h', label: 'Hora', values: HOURS, value: hh, onChange: function (v) { setTime(v, mm); } }),
                h('span', { className: 'fa-cal__colon', 'aria-hidden': true }, ':'),
                h(Wheel, { id: id + '-m', label: 'Minutos', values: MINS, value: mm, onChange: function (v) { setTime(hh, v); } })))),
          time && h('div', { className: 'fa-cal__foot' },
            h('span', { className: 'fa-cal__summary' }, value ? fmtLong(value, true) : 'Elegí un día'),
            h(Button, { variant: 'primary', size: 'sm', onClick: function () { setOpen(false); if (btn.current) btn.current.focus(); } }, 'Listo'))))));
  }

  // Mes de una pantalla: una sola pieza con las flechas a los costados y el mes al medio, que abre los años y los meses.
  function firstOf(d, n) { return new Date(d.getFullYear(), d.getMonth() + (n || 0), 1); }
  function monthOf(v) {
    if (!v) return null;
    if (typeof v.getMonth === 'function') return firstOf(v);
    var t = String(v).split('-');
    return new Date(+t[0], +t[1] - 1, 1);
  }
  function monthText(d, span) {
    if (span <= 1) return cap(MES[d.getMonth()]) + ' ' + d.getFullYear();
    var end = firstOf(d, span - 1);
    return cap(MES_C[d.getMonth()]) + (end.getFullYear() === d.getFullYear() ? '' : ' ' + d.getFullYear()) + ' a ' + MES_C[end.getMonth()] + ' ' + end.getFullYear();
  }
  function MonthPicker(p) {
    var today = new Date(), span = p.span || 1;
    var sv = useState(function () { return monthOf(p.defaultValue) || firstOf(today); }), inner = sv[0], setInner = sv[1];
    var value = p.value !== undefined ? monthOf(p.value) || firstOf(today) : inner;
    var so = useState(false), open = so[0], setOpen = so[1];
    var sy = useState(value.getFullYear()), year = sy[0], setYear = sy[1];
    var root = useRef(null), btn = useRef(null), pop = useRef(null);
    // abre después de montar: el popover necesita el ancla
    useEffect(function () { if (p.defaultOpen) setOpen(true); }, []);
    useOutside(root, function () { setOpen(false); }, open, pop);
    // con las flechas se llega a cualquier año: la lista siempre lo incluye
    var back = p.yearsBack === undefined ? 10 : p.yearsBack, ahead = p.yearsAhead === undefined ? 5 : p.yearsAhead;
    var yMin = Math.min(today.getFullYear() - back, value.getFullYear()), yMax = Math.max(today.getFullYear() + ahead, value.getFullYear());
    function emit(d) { setInner(d); if (p.onChange) p.onChange(d); }
    function close() { setOpen(false); if (btn.current) btn.current.focus(); }
    function pick(d) { emit(firstOf(d)); close(); }
    useEffect(function () {
      if (!open) return undefined;
      function f(e) { if (e.key === 'Escape') close(); }
      document.addEventListener('keydown', f);
      return function () { document.removeEventListener('keydown', f); };
    }, [open]);
    function step(n) {
      var d = firstOf(value, n), t = monthText(d, span);
      return h('button', { type: 'button', className: 'fa-monthpick__step', 'aria-label': t, title: t, onClick: function () { setOpen(false); emit(d); } },
        h(Icon, { name: n < 0 ? 'alt-arrow-left' : 'alt-arrow-right', size: 16 }));
    }
    return h('div', { className: cx('fa-monthpick', span > 1 && 'is-wide', open && 'is-open', p.className), style: p.style, ref: root, role: 'group', 'aria-label': p['aria-label'] || 'Mes' },
      step(-1),
      h('button', {
        ref: btn, type: 'button', className: 'fa-monthpick__btn', 'aria-haspopup': 'dialog', 'aria-expanded': open,
        onClick: function () { setYear(value.getFullYear()); setOpen(!open); }
      },
        h(Icon, { name: 'calendar', size: 16 }),
        h('span', { className: 'fa-monthpick__label', 'aria-live': 'polite' }, monthText(value, span)),
        h(Icon, { name: 'alt-arrow-down', size: 14, className: 'fa-monthpick__chev' })),
      step(1),
      open && h(Floating, { anchor: root, popRef: pop },
        h('div', { className: 'fa-pop fa-cal', role: 'dialog', 'aria-label': 'Elegir mes' },
          h('div', { className: 'fa-cal__month' },
            h('div', { className: 'fa-cal__head' },
              h('span', { className: 'fa-cal__year-now', 'aria-live': 'polite' }, year),
              h('div', { className: 'fa-cal__nav' },
                h(Button, { variant: 'ghost', size: 'sm', disabled: nroDeMes(value) === nroDeMes(today) && year === today.getFullYear(), onClick: function () { pick(today); } }, 'Este mes'),
                h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'alt-arrow-left', 'aria-label': 'Año anterior', disabled: year <= yMin, onClick: function () { setYear(year - 1); } }),
                h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'alt-arrow-right', 'aria-label': 'Año siguiente', disabled: year >= yMax, onClick: function () { setYear(year + 1); } }))),
            h(YearMonths, {
              year: year, onYear: setYear, yearMin: yMin, yearMax: yMax, value: value, span: span, autoFocus: true,
              onPick: function (y, mo) { pick(new Date(y, mo, 1)); }
            })))));
  }

  // Como el de iOS: al apretar la perilla crece como una lente; se puede arrastrar y al soltar va al lado más cercano.
  var SW_TRAVEL = 20;
  function Toggle(p) {
    var sc = useState(!!p.defaultChecked), inner = sc[0], setInner = sc[1];
    var on = p.checked !== undefined ? p.checked : inner;
    var sp = useState(false), press = sp[0], setPress = sp[1];
    var sx = useState(null), dragX = sx[0], setDragX = sx[1];
    var drag = useRef(null), skipClick = useRef(false);
    var autoId = useId();
    function set(v) { if (p.disabled || v === on) return; setInner(v); if (p.onChange) p.onChange(v); }
    function end(e, commit) {
      var d = drag.current;
      drag.current = null; setPress(false); setDragX(null);
      if (!d) return;
      if (d.moved) { skipClick.current = true; if (commit) set(d.x > 0.5); }
    }
    var sw = h('button', {
      type: 'button', role: 'switch', id: autoId, 'aria-checked': on, disabled: p.disabled,
      'aria-label': p.label ? undefined : p['aria-label'],
      className: cx('fa-switch', on && 'is-on', press && 'is-pressed', dragX != null && 'is-drag'),
      style: dragX != null ? { '--x': dragX } : undefined,
      onClick: function () { if (skipClick.current) { skipClick.current = false; return; } set(!on); },
      onPointerDown: function (e) {
        if (e.button !== 0 || p.disabled) return;
        drag.current = { sx: e.clientX, base: on ? 1 : 0, x: on ? 1 : 0, moved: false };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
        setPress(true);
      },
      onPointerMove: function (e) {
        var d = drag.current;
        if (!d) return;
        var dx = e.clientX - d.sx;
        if (!d.moved && Math.abs(dx) < 3) return;
        d.moved = true; d.x = Math.max(0, Math.min(1, d.base + dx / SW_TRAVEL));
        setDragX(d.x);
      },
      onPointerUp: function (e) { end(e, true); },
      onPointerCancel: function (e) { end(e, false); },
      onLostPointerCapture: function (e) { if (drag.current) end(e, true); }
    }, h('span', { className: 'fa-switch__track', 'aria-hidden': true }, h('span', { className: 'fa-switch__fill' })),
      h('span', { className: 'fa-switch__knob', 'aria-hidden': true }));
    if (!p.label) return sw;
    return h('div', { className: cx('fa-switchrow', p.disabled && 'is-disabled', p.className) },
      h('label', { htmlFor: autoId, className: 'fa-switchrow__text' },
        h('span', { className: 'fa-switchrow__label' }, p.label),
        p.hint && h('span', { className: 'fa-switchrow__hint' }, p.hint)),
      sw);
  }

  // ---------- ThemeToggle (arrastrable, perilla de vidrio) ----------
  function docTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  // El tema nuevo se abre en círculo desde el toggle (View Transitions). Sin soporte o con movimiento reducido, cambia directo.
  function setDocTheme(next, from) {
    var root = document.documentElement;
    if (!from || !document.startViewTransition || reduced()) { root.setAttribute('data-theme', next); return; }
    var r = from.getBoundingClientRect(), cx0 = r.left + r.width / 2, cy0 = r.top + r.height / 2;
    var rad = Math.hypot(Math.max(cx0, window.innerWidth - cx0), Math.max(cy0, window.innerHeight - cy0));
    root.classList.add('fa-vt');
    var vt = document.startViewTransition(function () { root.setAttribute('data-theme', next); });
    vt.ready.then(function () {
      root.animate({ clipPath: ['circle(0px at ' + cx0 + 'px ' + cy0 + 'px)', 'circle(' + rad + 'px at ' + cx0 + 'px ' + cy0 + 'px)'] },
        { duration: 560, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () {});
    vt.finished.then(function () { root.classList.remove('fa-vt'); }, function () { root.classList.remove('fa-vt'); });
  }
  var TT_INNER = 62, TT_KNOB = 28, TT_PRESS = 36;
  function ThemeToggle(p) {
    var stt = useState(function () { return p.defaultTheme || docTheme(); }), inner = stt[0], setInner = stt[1];
    var cur = p.theme || inner;
    var sd = useState(null), drag = sd[0], setDrag = sd[1];
    var self = useRef(null);
    function apply(next) {
      setInner(next);
      if (p.applyToDocument !== false) setDocTheme(next, self.current);
      if (p.onChange) p.onChange(next);
    }
    var pressed = !!drag;
    var kw = pressed ? TT_PRESS : TT_KNOB;
    var max = TT_INNER - 2 - kw;
    var t = cur === 'dark' ? 1 : 0;
    if (drag && drag.moved) t = Math.max(0, Math.min(1, t + drag.dx / (TT_INNER - 2 - TT_PRESS)));
    var x = t * max;
    function down(e) { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ x0: e.clientX, dx: 0, moved: false }); }
    function move(e) { if (!drag) return; var dx = e.clientX - drag.x0; setDrag({ x0: drag.x0, dx: dx, moved: drag.moved || Math.abs(dx) > 3 }); }
    function up() {
      if (!drag) return;
      var next = drag.moved ? (t > 0.5 ? 'dark' : 'light') : (cur === 'dark' ? 'light' : 'dark');
      setDrag(null);
      if (next !== cur) apply(next);
    }
    return h('button', {
      ref: self, type: 'button', role: 'switch', 'aria-checked': cur === 'dark', 'aria-label': p['aria-label'] || 'Tema oscuro',
      className: cx('fa-theme', pressed && 'is-pressed', drag && drag.moved && 'is-dragging', cur === 'dark' && 'is-dark', p.className),
      style: { '--t': t },
      onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: function () { setDrag(null); },
      onKeyDown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apply(cur === 'dark' ? 'light' : 'dark'); } }
    },
      h(Icon, { name: 'sun-2', size: 16, className: 'fa-theme__end fa-theme__sun' }),
      h(Icon, { name: 'moon', size: 16, className: 'fa-theme__end fa-theme__moon' }),
      h('span', { className: 'fa-theme__knob', style: { width: kw + 'px', transform: 'translateX(' + x + 'px)' } },
        h(Icon, { name: 'sun-2', size: 16, className: 'fa-theme__glyph fa-theme__glyph--sun' }),
        h(Icon, { name: 'moon', size: 16, className: 'fa-theme__glyph fa-theme__glyph--moon' })));
  }

  // ---------- Tabs ----------
  // La tab activa suma su ícono a la izquierda y el indicador se desliza al ancho nuevo.
  // La activa lleva su ícono, y el paso de una a otra es continuo: cada tab tiene su parte (--a, de 0 a 1), que abre el ícono y
  // aclara el texto, y el indicador va donde dicen esas partes. Tocar una lo recorre solo; arrastrar lo lleva con el dedo.
  // Con `swipe` (el id de un `.fa-swipe`) maneja sus paneles: deslizar el contenido mueve las tabs al mismo tiempo.
  function Tabs(p) {
    var items = p.items || [], n = items.length;
    var sv = useState(p.defaultValue != null ? p.defaultValue : (items[0] && items[0].value)), inner = sv[0], setInner = sv[1];
    var value = p.value !== undefined ? p.value : inner, linea = (p.variant || 'line') === 'line';
    var idx = Math.max(0, items.findIndex(function (it) { return it.value === value; }));
    var fila = useRef(null), refs = useRef({}), indRef = useRef(null), raf = useRef(0), partes = useRef(null), vivo = useRef({}), arrastre = useRef(null), tapa = useRef(false);
    vivo.current = { items: items, value: value, idx: idx, n: n, choose: choose };

    function vector(prog) { return vivo.current.items.map(function (_, i) { return Math.max(0, 1 - Math.abs(prog - i)); }); }
    function pintar(a) {
      partes.current = a;
      var ind = indRef.current, x = 0, w = 0, els = vivo.current.items.map(function (it) { return refs.current[it.value]; });
      els.forEach(function (el, i) { if (el) el.style.setProperty('--a', (a[i] || 0).toFixed(3)); });
      els.forEach(function (el, i) { if (el && a[i]) { x += a[i] * el.offsetLeft; w += a[i] * el.offsetWidth; } });
      if (ind) { ind.style.width = w + 'px'; ind.style.transform = 'translateX(' + x + 'px)'; }
    }
    function ir(meta, ms) {
      cancelAnimationFrame(raf.current);
      var de = partes.current, a = vector(meta), t0 = performance.now();
      if (!de || de.length !== a.length || reduced()) { pintar(a); return; }
      (function paso(ahora) {
        var k = Math.min(1, Math.max(0, (ahora - t0) / ms)), e = 1 - Math.pow(1 - k, 3);
        pintar(a.map(function (y, i) { return de[i] + (y - de[i]) * e; }));
        if (k < 1) raf.current = requestAnimationFrame(paso);
      })(t0);
    }
    function caja() { return p.swipe ? document.getElementById(p.swipe) : null; }
    // los paneles miden distinto: la caja toma el alto que toca mientras pasa de uno a otro
    function alto(c) {
      var q = c.scrollLeft / (c.clientWidth || 1), i = Math.max(0, Math.floor(q)), k = q - i, h = function (x) { return x ? x.offsetHeight : 0; };
      c.style.height = h(c.children[i]) + (h(c.children[i + 1] || c.children[i]) - h(c.children[i])) * k + 'px';
    }
    function deslizar(c, meta, ms) {
      cancelAnimationFrame(raf.current);
      var de = c.scrollLeft, a = meta * c.clientWidth, t0 = performance.now(), D = reduced() ? 0 : ms;
      c.style.scrollSnapType = 'none';
      (function paso(ahora) {
        var k = D ? Math.min(1, Math.max(0, (ahora - t0) / D)) : 1;
        c.scrollLeft = de + (a - de) * (1 - Math.pow(1 - k, 3));
        if (k < 1) raf.current = requestAnimationFrame(paso); else c.style.scrollSnapType = '';
      })(t0);
    }

    useLayoutEffect(function () {
      var c = caja();
      if (!c) { ir(idx, 300); return; }
      if (!partes.current) { c.scrollLeft = idx * c.clientWidth; pintar(vector(idx)); }
      else if (Math.abs(c.scrollLeft - idx * c.clientWidth) > 1) deslizar(c, idx, 320);
      else pintar(vector(idx));
      Array.prototype.forEach.call(c.children, function (x, i) { x.inert = i !== idx; });
      alto(c);
    }, [value, n]);

    // el indicador se acomoda si una tab cambia de ancho (el ícono que se abre, la fuente que llega, un contador)
    useEffect(function () {
      if (!window.ResizeObserver) return;
      var o = new ResizeObserver(function () { if (partes.current) pintar(partes.current); });
      items.forEach(function (it) { if (refs.current[it.value]) o.observe(refs.current[it.value]); });
      return function () { o.disconnect(); };
    }, [n]);
    useEffect(function () {
      var c = caja(), reloj = 0, obs = null;
      function acomodar() { var c2 = caja(); if (c2) { c2.scrollLeft = vivo.current.idx * c2.clientWidth; alto(c2); } pintar(vector(vivo.current.idx)); }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(acomodar);
      window.addEventListener('resize', acomodar);
      if (!c) return function () { window.removeEventListener('resize', acomodar); cancelAnimationFrame(raf.current); };
      function quieto() {
        var i = Math.max(0, Math.min(vivo.current.n - 1, Math.round(c.scrollLeft / (c.clientWidth || 1)))), it = vivo.current.items[i];
        if (!arrastre.current && it && it.value !== vivo.current.value) vivo.current.choose(it.value);
      }
      function mueve() {
        pintar(vector(Math.max(0, Math.min(vivo.current.n - 1, c.scrollLeft / (c.clientWidth || 1))))); alto(c);
        clearTimeout(reloj); reloj = setTimeout(quieto, 90);
      }
      function baja(e) { if (e.pointerType === 'mouse') empezar(e, -1, c.clientWidth); }
      function clic(e) { if (tapa.current) { e.preventDefault(); e.stopPropagation(); } }
      c.addEventListener('scroll', mueve, { passive: true }); c.addEventListener('pointerdown', baja); c.addEventListener('click', clic, true);
      if (window.ResizeObserver) { obs = new ResizeObserver(function () { alto(c); }); Array.prototype.forEach.call(c.children, function (x) { obs.observe(x); }); }
      return function () {
        window.removeEventListener('resize', acomodar); cancelAnimationFrame(raf.current); clearTimeout(reloj); if (obs) obs.disconnect();
        c.removeEventListener('scroll', mueve); c.removeEventListener('pointerdown', baja); c.removeEventListener('click', clic, true);
      };
    }, [p.swipe]);

    // arrastrar: sobre las tabs, con dedo o mouse, y sobre el contenido con el mouse (con el dedo ya desliza solo).
    // En la segmentada la pastilla sigue al dedo; en la de línea se desliza como el contenido, al revés
    function empezar(e, sentido, paso) {
      if (e.button > 0 || arrastre.current) return;
      var x0 = e.clientX, y0 = e.clientY, id = e.pointerId, c = caja(), base = c ? c.scrollLeft / (c.clientWidth || 1) : vivo.current.idx, prog = base, ux = x0, ut = e.timeStamp, vel = 0, va = false;
      function mueve(ev) {
        if (ev.pointerId !== id) return;
        var dx = ev.clientX - x0;
        if (!va) {
          if (Math.abs(ev.clientY - y0) > 8 && Math.abs(dx) < 8) { fin(); return; }
          if (Math.abs(dx) < 6) return;
          va = true; arrastre.current = true; cancelAnimationFrame(raf.current); if (c) c.style.scrollSnapType = 'none';
        }
        if (ev.cancelable) ev.preventDefault();
        if (ev.timeStamp > ut) vel = (ev.clientX - ux) / (ev.timeStamp - ut); ux = ev.clientX; ut = ev.timeStamp;
        prog = Math.max(0, Math.min(vivo.current.n - 1, base + sentido * dx / paso));
        if (c) c.scrollLeft = prog * c.clientWidth; else pintar(vector(prog));
      }
      function fin(ev) {
        if (ev && ev.pointerId !== id) return;
        window.removeEventListener('pointermove', mueve); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin);
        arrastre.current = null;
        if (!va) return;
        tapa.current = true; setTimeout(function () { tapa.current = false; }, 0);
        // un tirón corto alcanza: con velocidad va a la de al lado, sin ella a la más cerca
        var q = ev && ev.timeStamp - ut < 60 ? sentido * vel : 0, meta = Math.abs(q) > 0.3 ? (q > 0 ? Math.floor(base + 1.001) : Math.ceil(base - 1.001)) : Math.round(prog);
        meta = Math.max(0, Math.min(vivo.current.n - 1, meta));
        if (c) deslizar(c, meta, 260); else ir(meta, 220);
        var it = vivo.current.items[meta];
        if (it && it.value !== vivo.current.value) vivo.current.choose(it.value);
      }
      window.addEventListener('pointermove', mueve, { passive: false }); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', fin);
    }
    // las que son links van a otra pantalla, y una fila que no entra ya se desliza: ninguna de las dos se arrastra
    var seArrastra = n > 1 && !items.some(function (it) { return it.href; });
    function bajaFila(e) {
      var f = fila.current;
      if (!seArrastra || !f || f.scrollWidth > f.clientWidth + 1) return;
      if (linea) empezar(e, -1, p.swipe ? caja().clientWidth : f.clientWidth);
      else { var a = refs.current[items[0].value], z = refs.current[items[n - 1].value]; empezar(e, 1, (z.offsetLeft + z.offsetWidth / 2 - a.offsetLeft - a.offsetWidth / 2) / (n - 1)); }
    }
    function choose(v) { setInner(v); if (p.onChange) p.onChange(v); }
    function onKey(e, i) {
      var j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : -1;
      if (j < 0) return;
      e.preventDefault(); choose(items[j].value); refs.current[items[j].value].focus();
    }
    return h('div', { role: 'tablist', ref: fila, 'aria-label': p['aria-label'], onPointerDown: bajaFila,
      className: cx('fa-tabs', 'fa-tabs--' + (p.variant || 'line'), p.full && 'fa-tabs--full', seArrastra && 'se-arrastra', p.className) },
      h('span', { className: 'fa-tabs__ind', 'aria-hidden': true, ref: indRef }),
      items.map(function (it, i) {
        var on = it.value === value;
        return h(it.href ? 'a' : 'button', {
          key: it.value, ref: function (el) { refs.current[it.value] = el; }, role: 'tab',
          type: it.href ? undefined : 'button', href: it.href, 'data-dc-link': it.href ? '' : undefined,
          'aria-selected': on, tabIndex: on ? 0 : -1, className: cx('fa-tab', on && 'is-on', it.icon && 'has-icon'),
          onClick: function (e) { if (tapa.current) { e.preventDefault(); return; } choose(it.value); }, onKeyDown: function (e) { onKey(e, i); }
        }, it.icon && h('span', { className: 'fa-tab__icon', 'aria-hidden': true }, h(Icon, { name: it.icon, size: 16 })),
          h('span', { className: 'fa-tab__label', 'data-label': it.label }, it.label),
          it.count != null && h('span', { className: 'fa-tab__count' }, it.count));
      }));
  }

  // ---------- CheckTile ----------
  // Casilla del alto de un campo, para un sí o no de un formulario. Se toca entera.
  function CheckTile(p) {
    var ss = useState(!!p.defaultChecked), inner = ss[0], setInner = ss[1];
    var on = p.checked !== undefined ? !!p.checked : inner;
    return h('button', {
      type: 'button', role: 'checkbox', 'aria-checked': on, disabled: p.disabled, className: cx('fa-checktile', on && 'is-on', p.className),
      onClick: function () { setInner(!on); if (p.onChange) p.onChange(!on); }
    }, p.brand ? brandOf(p.brand, 18) : p.icon && h(Icon, { name: p.icon, size: 18 }),
      h('span', { className: 'fa-checktile__label' }, p.label),
      h('span', { className: 'fa-checktile__box', 'aria-hidden': true }, h(Icon, { name: 'check', size: 12 })));
  }

  // ---------- CopyField ----------
  // Copiar al portapapeles; `copied` es lo último copiado, por un momento, para confirmarlo en el mismo botón.
  function useCopy() {
    var ss = useState(null), copied = ss[0], setCopied = ss[1], timer = useRef(0);
    useEffect(function () { return function () { clearTimeout(timer.current); }; }, []);
    function copy(text) {
      return Promise.resolve().then(function () { return navigator.clipboard.writeText(text); }).then(function () {
        clearTimeout(timer.current);
        setCopied(text);
        timer.current = setTimeout(function () { setCopied(null); }, 1600);
        return true;
      }, function () { return false; });
    }
    return { copied: copied, copy: copy };
  }
  // Un dato para copiar (un email, un código): se lee entero, y si no entra baja de renglón en la arroba.
  function CopyField(p) {
    var at = p.value.indexOf('@') + 1;
    return h('div', { className: 'fa-field' },
      h('span', { className: 'fa-field__label' }, p.label),
      h('div', { className: 'fa-copy' },
        h('span', { className: 'fa-copy__text' }, at > 0 ? h(Fragment, null, p.value.slice(0, at), h('wbr'), p.value.slice(at)) : p.value),
        h(Button, {
          variant: 'ghost', size: 'sm', iconOnly: true, icon: p.copied ? 'check' : 'copy', className: cx(p.copied && 'is-copied'),
          'aria-label': p.copyLabel, onClick: p.onCopy
        })));
  }

  // ---------- Steps ----------
  // Un trámite de varios pasos: el activo se abre, el hecho se tilda y se pliega, y la línea baja hasta el que sigue.
  function Steps(p) {
    return h('ol', { className: cx('fa-steps', p.className) }, p.items.map(function (it, i) {
      var done = i < p.current, active = i === p.current;
      return h('li', {
        key: it.id, className: cx('fa-step', done && 'is-done', active && 'is-active', active && p.waiting && 'is-waiting'),
        'aria-current': active ? 'step' : undefined
      }, h('svg', { className: 'fa-step__mark', viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': true },
        h('circle', { className: 'fa-step__ring', cx: 10, cy: 10, r: 9 }),
        h('circle', { className: 'fa-step__arc', cx: 10, cy: 10, r: 9 }),
        h('circle', { className: 'fa-step__dot', cx: 10, cy: 10, r: 4 }),
        h('path', { className: 'fa-step__tick', d: 'M6.25 10.25L9 13L13.75 7.5' })),
        h('div', { className: 'fa-step__col' },
          h('h3', { className: 'fa-step__title' }, done ? (it.doneTitle != null ? it.doneTitle : it.title) : it.title,
            done && h('span', { className: 'fa-sr' }, ' (listo)')),
          h('div', { className: 'fa-step__fold' }, h('div', { className: 'fa-step__clip' }, it.children && h('div', { className: 'fa-step__body' }, it.children)))));
    }));
  }

  // ---------- Connection ----------
  // Conectar algo de afuera: tres puntas unidas por dos cables que se enchufan. Nada se mueve si no pasa algo.
  function Cable(p) {
    var c = p.c;
    // las coordenadas salen del centro de la ficha: el cable se corta solo donde empieza cada punta
    return h('svg', { className: 'fa-conn__cable fa-conn__cable--' + p.side, 'aria-hidden': true },
      h('svg', { x: '50%', y: 26, overflow: 'visible' },
        h('g', { className: cx('fa-cable', 'is-' + c.state, c.active && 'is-active', c.waiting && 'is-waiting', c.clicks && 'is-clicking') },
          h('g', { className: 'fa-cable__a' },
            h('path', { d: 'M-120 0H-13' }),
            h('path', { className: 'fa-cable__signal', d: 'M-62 0H-13' }),
            h('path', { d: 'M0 -3h6M0 3h6' }),
            h('path', { className: 'fa-cable__plug', d: 'M0 -7H-6A7 7 0 0 0 -6 7H0Z' })),
          h('g', { className: 'fa-cable__b' },
            h('path', { d: 'M13 0H120' }),
            h('path', { className: 'fa-cable__plug', d: 'M0 -7H6A7 7 0 0 1 6 7H0Z' })),
          h('path', { className: 'fa-cable__click', d: 'M0 -13V-19M-9 -12L-13 -16.5M9 -12L13 -16.5M0 13V19M-9 12L-13 16.5M9 12L13 16.5' }))));
  }
  function Connection(p) {
    return h('div', { className: cx('fa-conn', p.travel && 'fa-conn--' + p.travel.path, p.className), role: 'img', 'aria-label': p.label },
      h(Cable, { c: p.cables[0], side: 'a' }),
      h(Cable, { c: p.cables[1], side: 'b' }),
      p.travel && h('div', { className: 'fa-conn__lane', 'aria-hidden': true }, h('div', { className: 'fa-conn__travel' },
        h('span', { className: cx(p.travel.path === 'second' && 'is-icon') }, p.travel.content))),
      p.nodes.map(function (n) {
        return h('div', { key: n.label, className: 'fa-conn__node', 'aria-hidden': true },
          n.brand ? brandOf(n.brand, 52)
            : h('span', { className: 'fa-conn__piece' }, n.icon ? h(Icon, { name: n.icon, size: 24 }) : h(Mark, { size: 34, decorative: true })),
          n.label);
      }));
  }

  // ---------- Chip ----------
  function Chip(p) {
    var ss = useState(!!p.defaultSelected), inner = ss[0], setInner = ss[1];
    var on = p.selected !== undefined ? p.selected : inner;
    return h('span', { className: cx('fa-chip', on && 'is-on', p.onRemove && 'has-x', p.className) },
      h('button', {
        type: 'button', className: 'fa-chip__main', 'aria-pressed': p.onRemove ? undefined : on,
        onClick: function () { if (p.onRemove) return; setInner(!on); if (p.onToggle) p.onToggle(!on); }
      }, p.icon && h(Icon, { name: p.icon, size: 16 }), p.label,
        p.count != null && h('span', { className: 'fa-chip__count' }, p.count)),
      p.onRemove && h('button', { type: 'button', className: 'fa-chip__x', 'aria-label': 'Quitar ' + p.label, onClick: p.onRemove },
        h(Icon, { name: 'close', size: 14 })));
  }

  // ---------- ScrollArea (barra flotante tipo macOS) ----------
  // Esconde la barra nativa y dibuja una fina encima del contenido: aparece al scrollear, se agranda al pasar por encima
  // y se va sola. Se puede agarrar y tocar la pista para saltar.
  function setRef(r, el) { if (typeof r === 'function') r(el); else if (r) r.current = el; }
  function ScrollArea(p) {
    var axis = p.axis || 'y';
    var root = useRef(null), vp = useRef(null), ty = useRef(null), tx = useRef(null), timer = useRef(0), drag = useRef(null), ro = useRef(null);
    function bar(c, sz, pos, thumb, dir) {
      if (!thumb) return;
      var track = c - 8;
      if (sz <= c + 1 || track <= 0) { thumb.parentNode.style.display = 'none'; return; }
      thumb.parentNode.style.display = '';
      var size = Math.max(28, track * c / sz), off = (pos / (sz - c)) * (track - size);
      thumb.style[dir === 'Y' ? 'height' : 'width'] = size + 'px';
      thumb.style.transform = 'translate' + dir + '(' + off + 'px)';
    }
    var fade = p.fade === undefined ? true : p.fade;
    function edge(name, on) { var r = root.current; if (r) r.classList.toggle(name, !!on); }
    function measure() {
      var el = vp.current;
      if (!el) return;
      if (axis !== 'x') bar(el.clientHeight, el.scrollHeight, el.scrollTop, ty.current, 'Y');
      if (axis !== 'y') bar(el.clientWidth, el.scrollWidth, el.scrollLeft, tx.current, 'X');
      if (!fade) return;
      if (axis === 'x') {
        edge('has-left', el.scrollLeft > 1);
        edge('has-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
      } else {
        edge('has-top', fade !== 'bottom' && el.scrollTop > 1);
        edge('has-bottom', el.scrollTop + el.clientHeight < el.scrollHeight - 1);
      }
    }
    function wake() {
      var r = root.current;
      if (!r) return;
      r.classList.add('is-scrolling');
      clearTimeout(timer.current);
      timer.current = setTimeout(function () { r.classList.remove('is-scrolling'); }, 900);
    }
    useLayoutEffect(function () {
      measure();
      if (!window.ResizeObserver || !vp.current) return;
      if (!ro.current) { ro.current = new ResizeObserver(function () { measure(); }); ro.current.observe(vp.current); }
      Array.prototype.forEach.call(vp.current.children, function (c) { ro.current.observe(c); });
    });
    useEffect(function () { return function () { if (ro.current) ro.current.disconnect(); clearTimeout(timer.current); }; }, []);
    function down(e, dir) {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      var el = vp.current, hz = dir === 'x', thumb = (hz ? tx : ty).current;
      var c = hz ? el.clientWidth : el.clientHeight, sz = hz ? el.scrollWidth : el.scrollHeight;
      var size = hz ? thumb.offsetWidth : thumb.offsetHeight, track = c - 8;
      if (e.target !== thumb) {
        var rect = e.currentTarget.getBoundingClientRect(), at = (hz ? e.clientX - rect.left : e.clientY - rect.top) - size / 2;
        var to = Math.max(0, Math.min(1, at / Math.max(1, track - size))) * (sz - c);
        if (hz) el.scrollLeft = to; else el.scrollTop = to;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { hz: hz, start: hz ? e.clientX : e.clientY, from: hz ? el.scrollLeft : el.scrollTop, k: (sz - c) / Math.max(1, track - size) };
      root.current.classList.add('is-grabbing');
    }
    function move(e) {
      var d = drag.current;
      if (!d) return;
      var delta = (d.hz ? e.clientX : e.clientY) - d.start;
      if (d.hz) vp.current.scrollLeft = d.from + delta * d.k; else vp.current.scrollTop = d.from + delta * d.k;
    }
    function up() { drag.current = null; if (root.current) root.current.classList.remove('is-grabbing'); wake(); }
    function barEl(dir, ref) {
      return h('div', {
        className: 'fa-scroll__bar fa-scroll__bar--' + dir, 'aria-hidden': true,
        onPointerDown: function (e) { down(e, dir); }, onPointerMove: move, onPointerUp: up, onPointerCancel: up
      }, h('div', { className: 'fa-scroll__thumb', ref: ref }));
    }
    var vprops = Object.assign({}, p.viewportProps, {
      ref: function (el) { vp.current = el; setRef(p.viewportRef, el); },
      className: cx('fa-scroll__vp', 'is-' + axis, p.viewportClassName),
      style: p.viewportStyle,
      onScroll: function (e) { measure(); wake(); if (p.onScroll) p.onScroll(e); }
    });
    return h(p.as || 'div', {
      ref: root, className: cx('fa-scroll', fade && 'is-fade', p.className),
      style: p.maxHeight ? Object.assign({}, p.style, { maxHeight: p.maxHeight }) : p.style
    }, h(p.viewportAs || 'div', vprops, p.children),
      axis !== 'x' && barEl('y', ty), axis !== 'y' && barEl('x', tx));
  }

  // ---------- Table ----------
  function Table(p) {
    var cols = p.columns || [];
    var ss = useState(p.defaultSort || null), sort = ss[0], setSort = ss[1];
    // etiquetas de una misma columna, todas del ancho de la más larga: sin escalonado
    var tbl = useRef(null);
    // animateRows: cuando entra una fila, las demás se corren con suavidad (FLIP) y la nueva aparece; nada salta
    var posRef = useRef(null);
    useLayoutEffect(function () {
      var el = tbl.current;
      if (!p.animateRows || !el) { posRef.current = null; return; }
      var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var prev = posRef.current, now = {};
      Array.prototype.forEach.call(el.querySelectorAll('tr[data-key]'), function (tr) {
        var k = tr.getAttribute('data-key');
        now[k] = tr.offsetTop;
        if (!prev || quieto || !tr.animate) return;
        if (prev[k] == null) {
          tr.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 140, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' });
        } else if (prev[k] !== now[k]) {
          tr.animate([{ transform: 'translateY(' + (prev[k] - now[k]) + 'px)' }, { transform: 'none' }],
            { duration: 480, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
        }
      });
      posRef.current = now;
    });
    useLayoutEffect(function () {
      var el = tbl.current;
      if (!el) return undefined;
      function fit() {
        cols.forEach(function (c) {
          if (!c.tag) return;
          var tags = el.querySelectorAll('td[data-tag="' + c.key + '"] > .fa-tag'), max = 0, i;
          for (i = 0; i < tags.length; i++) tags[i].style.width = '';
          for (i = 0; i < tags.length; i++) max = Math.max(max, Math.ceil(tags[i].getBoundingClientRect().width));
          for (i = 0; i < tags.length; i++) tags[i].style.width = max + 'px';
        });
      }
      fit();
      var live = true;
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (live) fit(); });
      return function () { live = false; };
    });
    var rows = useMemo(function () {
      var r = (p.rows || []).slice();
      if (sort) r.sort(function (a, b) {
        var x = a[sort.key], y = b[sort.key];
        var c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
        return sort.dir === 'asc' ? c : -c;
      });
      return r;
    }, [p.rows, sort]);
    var groups = useMemo(function () {
      if (!p.groupBy) return [{ key: '_', rows: rows }];
      var out = [], at = {};
      rows.forEach(function (r) {
        var k = p.groupBy(r);
        if (at[k] == null) { at[k] = out.length; out.push({ key: k, rows: [] }); }
        out[at[k]].rows.push(r);
      });
      return out;
    }, [rows, p.groupBy]);
    var totalKeys = p.groupTotal == null ? [] : [].concat(p.groupTotal);
    function colCls(c) { return cx(c.highlight && 'is-hl', c.sticky && 'is-sticky'); }
    function align(c) { return c.align || (c.amount ? 'right' : 'left'); }
    function toggle(c) {
      setSort(sort && sort.key === c.key ? { key: c.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.amount ? 'desc' : 'asc' });
    }
    function cell(c, r) {
      var v = r[c.key];
      if (c.render) return c.render(v, r);
      if (c.amount && typeof v === 'number') return h(Amount, { value: v, currency: c.currency, tone: r.tone || c.tone || 'neutral', sign: c.sign, size: 'sm', tabular: true });
      if (c.tag) return v == null || v === '' ? null : h('span', { className: 'fa-tag' }, v);
      if (c.lead) {
        var sub = c.lead.sub ? c.lead.sub(r) : null, pre = c.lead.pre ? c.lead.pre(r) : null;
        var br = c.lead.brand ? c.lead.brand(r) : null, ic = !br && c.lead.icon ? c.lead.icon(r) : null;
        return h('div', { className: 'fa-cell-lead' },
          br && brandOf(br, 18),
          ic && h(Icon, { name: ic, size: 18, className: 'fa-cell-lead__icon' }),
          h('div', { className: 'fa-cell-lead__text' },
            h('div', { className: 'fa-cell-lead__name' }, pre && h('span', { className: 'fa-tag fa-cell-lead__pre' }, pre), v),
            sub && h('div', { className: 'fa-cell-lead__sub' }, sub)));
      }
      if (c.brand) {
        var cb = c.brand(r);
        if (cb) return h('span', { className: 'fa-cell-brand' }, brandOf(cb, 18), h('span', { className: 'fa-cell-brand__text' }, v));
      }
      return v;
    }
    var n = cols.length;
    return h(ScrollArea, {
      className: cx('fa-table-wrap', p.maxHeight && 'is-sticky', p.className), axis: p.maxHeight ? 'both' : 'x',
      maxHeight: p.maxHeight, fade: p.maxHeight ? 'bottom' : true
    },
      h('table', { ref: tbl, className: cx('fa-table', p.groupBy && 'is-grouped', p.dense && 'is-dense') },
        p.caption && h('caption', { className: 'fa-sr' }, p.caption),
        h('thead', null, h('tr', null, cols.map(function (c) {
          var on = sort && sort.key === c.key;
          return h('th', {
            key: c.key, scope: 'col', className: colCls(c), style: { width: c.width, textAlign: align(c) },
            'aria-sort': on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
          }, c.sortable ? h('button', { type: 'button', className: cx('fa-th-sort', on && 'is-on', on && sort.dir === 'asc' && 'is-asc'), onClick: function () { toggle(c); } },
            c.label, h(Icon, { name: 'alt-arrow-down', size: 14 })) : c.label);
        }))),
        groups.map(function (g) {
          var head = p.groupBy && g.key != null && g.key !== '';
          return h('tbody', { key: g.key == null ? '_' : g.key },
            head && h('tr', { className: 'fa-table__group' }, cols.map(function (c, ci) {
              if (ci === 0) {
                var gb = p.groupBrand ? p.groupBrand(g.key) : null;
                return h('th', { key: c.key, scope: 'rowgroup', className: colCls(c) },
                  gb ? h('span', { className: 'fa-cell-brand' }, brandOf(gb, 20), h('span', { className: 'fa-cell-brand__text' }, g.key)) : g.key);
              }
              var tot = totalKeys.indexOf(c.key) >= 0, sum = 0;
              if (tot) g.rows.forEach(function (r) { sum += r[c.key] || 0; });
              return h('td', { key: c.key, style: { textAlign: align(c) }, className: colCls(c) },
                tot ? h(Amount, { value: sum, currency: c.currency, sign: c.sign, tone: p.groupTone ? p.groupTone(g.key) : (c.tone === 'gain' || c.tone === 'auto' ? c.tone : 'neutral'), size: 'sm', tabular: true }) : null);
            })),
            g.rows.map(function (r, i) {
              var clic = p.onRowClick && (!p.rowClickable || p.rowClickable(r));
              return h('tr', {
                key: r.id != null ? r.id : i, 'data-key': p.animateRows && r.id != null ? String(r.id) : undefined, className: cx('fa-table__row', r.strong && 'is-strong', clic && 'is-click'),
                onClick: clic ? function () { p.onRowClick(r); } : undefined
              }, cols.map(function (c) {
                return h('td', { key: c.key, 'data-tag': c.tag ? c.key : undefined, style: { textAlign: align(c) }, className: cx(c.muted && 'is-muted', c.lead && 'is-lead', colCls(c)) }, cell(c, r));
              }));
            }));
        }),
        p.footer && h('tfoot', null, h('tr', null, cols.map(function (c) {
          var v = p.footer[c.key];
          return h('td', { key: c.key, style: { textAlign: align(c) }, className: colCls(c) },
            v == null ? null : (c.amount && typeof v === 'number' ? h(Amount, { value: v, currency: c.currency, sign: c.sign, tone: c.tone === 'gain' || c.tone === 'auto' ? c.tone : 'neutral', size: 'sm', tabular: true }) : v));
        })))));
  }

  // ---------- Charts ----------
  function useWidth(ref, fallback) {
    var sw = useState(fallback), w = sw[0], setW = sw[1];
    useLayoutEffect(function () {
      var el = ref.current;
      if (!el) return undefined;
      setW(el.clientWidth || fallback);
      if (!window.ResizeObserver) return undefined;
      var ro = new ResizeObserver(function (es) { setW(Math.round(es[0].contentRect.width) || fallback); });
      ro.observe(el);
      return function () { ro.disconnect(); };
    }, []);
    return w;
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function Tip(p) {
    var side = p.side || 'top';
    if (side === 'auto') side = p.x + 210 > p.W ? 'left' : 'right';
    var style = side === 'top'
      ? { left: Math.min(Math.max(p.x, 90), p.W - 90) + 'px', top: p.y + 'px' }
      : { left: p.x + 'px', top: Math.min(Math.max(p.y, 48), (p.H || 9999) - 48) + 'px' };
    return h('div', { className: cx('fa-tip', 'fa-tip--' + side), style: style },
      h('div', { className: 'fa-tip__title' }, p.title), p.children);
  }
  function niceStep(v) {
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  // entero: conteos (personas, veces); las marcas del eje caen siempre en números enteros
  function scaleY(data, T, ih, zero, entero) {
    var vals = data.map(function (d) { return d.value; });
    var min, max;
    if (zero) {
      max = niceMax(Math.max.apply(null, vals.concat([0])));
      var minv = Math.min.apply(null, vals.concat([0]));
      min = minv < 0 ? -niceMax(-minv) : 0;
      if (entero && !min) max = 4 * Math.max(1, Math.ceil(niceStep(Math.max(1, Math.max.apply(null, vals)) / 4)));
    } else {
      var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
      var step = niceStep(((hi - lo) || Math.abs(hi) || 1) / 4);
      min = Math.floor(lo / step) * step; max = Math.ceil(hi / step) * step;
      if (max - min < step * 4) max = min + step * 4;
    }
    return { min: min, max: max, y: function (v) { return T + ih - (v - min) / (max - min) * ih; } };
  }

  function fx(v) { return v.toFixed(1); }
  // Curva monótona (Fritsch–Carlson): suave sin inventar picos entre meses.
  function monotone(pts) {
    var n = pts.length, i;
    if (!n) return '';
    if (n === 1) return 'M' + fx(pts[0][0]) + ' ' + fx(pts[0][1]);
    var dx = [], m = [], t = [];
    for (i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : 3 * (dx[i - 1] + dx[i]) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
    var d = 'M' + fx(pts[0][0]) + ' ' + fx(pts[0][1]);
    for (i = 0; i < n - 1; i++) {
      var a = pts[i], b = pts[i + 1], k = dx[i] / 3;
      d += 'C' + fx(a[0] + k) + ' ' + fx(a[1] + t[i] * k) + ' ' + fx(b[0] - k) + ' ' + fx(b[1] - t[i + 1] * k) + ' ' + fx(b[0]) + ' ' + fx(b[1]);
    }
    return d;
  }
  function LineChart(p) {
    var data = p.data || [], cmp = p.compare || null, H = p.height || 220, ref = useRef(null), W = useWidth(ref, 560);
    var uid = 'fa' + useId().replace(/[^a-zA-Z0-9]/g, '');
    var L = 56, R = 12, T = 14, B = 28, iw = Math.max(10, W - L - R), ih = H - T - B, base = T + ih;
    var all = data.concat(cmp ? cmp.filter(function (v) { return v != null; }).map(function (v) { return { value: v }; }) : []);
    var sc = scaleY(all, T, ih, !!p.zero, p.decimals === 0), y = sc.y;
    var step = iw / Math.max(1, data.length - 1);
    function x(i) { return data.length < 2 ? L + iw / 2 : L + i * step; }
    var hi = p.highlight == null ? data.length - 1 : p.highlight;
    var shv = useState(null), hov = shv[0], setHov = shv[1];
    function onMove(e) {
      var r = ref.current.getBoundingClientRect();
      setHov(Math.max(0, Math.min(data.length - 1, Math.round((e.clientX - r.left - L) / step))));
    }
    var line = monotone(data.map(function (d, i) { return [x(i), y(d.value)]; }));
    var area = data.length ? line + 'L' + fx(x(data.length - 1)) + ' ' + base + 'L' + fx(x(0)) + ' ' + base + 'Z' : '';
    // Los null del comparativo cortan la línea (no valen 0): cada tramo con datos se dibuja por separado.
    var cmpLine = null;
    if (cmp) {
      var runs = [[]];
      cmp.forEach(function (v, i) {
        if (v == null) { if (runs[runs.length - 1].length) runs.push([]); }
        else runs[runs.length - 1].push([x(i), y(v)]);
      });
      cmpLine = runs.filter(function (r) { return r.length > 1; }).map(monotone).join('') || null;
    }
    var ticks = [0, 1, 2, 3, 4].map(function (k) { return sc.min + (sc.max - sc.min) * k / 4; });
    var show = hov, cut = show != null ? x(show) : null;
    var prev = show != null && show > 0 ? data[show - 1] : null;
    var pct = prev && prev.value ? (data[show].value - prev.value) / Math.abs(prev.value) * 100 : null;
    return h('div', { className: cx('fa-chart', 'fa-linechart', p.className) },
      cmp && h('div', { className: 'fa-chart__legend' },
        h('span', { className: 'fa-chart__key' }, p.seriesLabel || 'Este año'),
        h('span', { className: 'fa-chart__key is-cmp' }, p.compareLabel || 'Año anterior')),
      h('div', { className: 'fa-chart__plot', ref: ref, onPointerMove: onMove, onPointerLeave: function () { setHov(null); } },
        h('svg', { width: W, height: H, role: 'img', 'aria-label': p.label || 'Gráfico de línea' },
          h('defs', null,
            h('linearGradient', { id: uid + 'g', x1: 0, y1: 0, x2: 0, y2: 1 },
              h('stop', { offset: '0%', className: 'fa-chart__stop-a' }), h('stop', { offset: '100%', className: 'fa-chart__stop-b' })),
            h('clipPath', { id: uid + 'c' }, h('rect', { x: 0, y: 0, width: cut != null ? cut : W, height: H }))),
          ticks.map(function (t, k) {
            return h('g', { key: k },
              h('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), className: cx('fa-chart__grid', k === 0 && 'is-base') }),
              h('text', { x: L - 12, y: y(t) + 4, textAnchor: 'end', className: 'fa-chart__ylab' }, formatCompact(t, p.currency)));
          }),
          data.map(function (d, i) {
            return h('text', { key: 'x' + i, x: x(i), y: H - 8, textAnchor: 'middle', className: cx('fa-chart__xlab', i === hi && 'is-hi', i === show && 'is-hov') }, d.label);
          }),
          cmpLine && h('path', { d: cmpLine, className: 'fa-chart__cmp' }),
          h('path', { d: area, fill: 'url(#' + uid + 'g)', className: 'fa-chart__area', clipPath: 'url(#' + uid + 'c)' }),
          cut != null && h('path', { d: line, className: 'fa-chart__line is-after' }),
          h('path', { d: line, className: 'fa-chart__line', clipPath: 'url(#' + uid + 'c)' }),
          show != null && h('line', { x1: x(show), x2: x(show), y1: T, y2: base, className: 'fa-chart__guide' }),
          data[hi] && show !== hi && h('g', { className: show != null ? 'is-dim' : undefined },
            h('circle', { cx: x(hi), cy: y(data[hi].value), r: 9, className: 'fa-chart__halo' }),
            h('circle', { cx: x(hi), cy: y(data[hi].value), r: 4.5, className: 'fa-chart__dot is-hi' })),
          show != null && h('g', null,
            h('circle', { cx: x(show), cy: y(data[show].value), r: 10, className: cx('fa-chart__halo', show !== hi && 'is-hov') }),
            h('circle', { cx: x(show), cy: y(data[show].value), r: 4.5, className: cx('fa-chart__dot', show === hi && 'is-hi') }))),
        show != null && h(Tip, { x: x(show), y: y(data[show].value), W: W, H: H, side: 'auto', title: data[show].title || data[show].label },
          h('div', { className: 'fa-tip__value' }, h(Amount, { value: data[show].value, currency: p.currency, decimals: p.decimals, size: 'sm' })),
          (pct != null || (cmp && cmp[show] != null)) && h('div', { className: 'fa-tip__rows' },
            pct != null && h('div', { className: 'fa-tip__row' },
              h('span', null, 'vs. ' + String(prev.title || prev.label).toLowerCase().split(' ')[0]),
              h(Amount, { value: pct, currency: null, unit: '%', decimals: 1, sign: 'always', tone: 'auto', size: 'sm' })),
            cmp && cmp[show] != null && h('div', { className: 'fa-tip__row' },
              h('span', null, p.compareLabel || 'Año anterior'),
              h('span', { className: 'fa-tip__num' }, formatCompact(cmp[show], p.currency)))))));
  }

  function barPath(x, y, w, base, r) {
    var hgt = base - y;
    if (hgt <= 0) return '';
    r = Math.min(r, w / 2, hgt);
    return 'M' + x + ' ' + base + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) +
      'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + base + 'Z';
  }
  function BarChart(p) {
    var data = p.data || [], H = p.height || 220, ref = useRef(null), W = useWidth(ref, 560);
    var L = 64, R = 8, T = 12, B = 28, iw = Math.max(10, W - L - R), ih = H - T - B;
    var sc = scaleY(data, T, ih, true, p.decimals === 0), y = sc.y, base = y(0);
    var n = Math.max(1, data.length), slot = iw / n, bw = Math.min(p.barWidth || 28, slot * 0.62);
    var hi = p.highlight == null ? data.length - 1 : p.highlight;
    var shv = useState(null), hov = shv[0], setHov = shv[1];
    function onMove(e) {
      var r = ref.current.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - L) / slot);
      setHov(i >= 0 && i < data.length ? i : null);
    }
    var ticks = [0, 1, 2, 3, 4].map(function (k) { return sc.min + (sc.max - sc.min) * k / 4; });
    function bx(i) { return L + i * slot + (slot - bw) / 2; }
    return h('div', { className: cx('fa-chart', p.className), ref: ref, onPointerMove: onMove, onPointerLeave: function () { setHov(null); } },
      h('svg', { width: W, height: H, role: 'img', 'aria-label': p.label || 'Gráfico de barras' },
        ticks.map(function (t, k) {
          return h('g', { key: k },
            h('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), className: 'fa-chart__grid' }),
            h('text', { x: L - 10, y: y(t) + 4, textAnchor: 'end', className: 'fa-chart__ylab' }, formatCompact(t, p.currency)));
        }),
        data.map(function (d, i) {
          return h('g', { key: i },
            h('path', { d: barPath(bx(i), y(Math.max(0, d.value)), bw, base, 3), className: cx('fa-chart__bar', i === hi && 'is-hi', i === hov && 'is-hov') }),
            h('text', { x: bx(i) + bw / 2, y: H - 8, textAnchor: 'middle', className: cx('fa-chart__xlab', i === hi && 'is-hi') }, d.label));
        })),
      hov != null && h(Tip, { x: bx(hov) + bw / 2, y: y(Math.max(0, data[hov].value)) - 10, W: W, title: data[hov].title || data[hov].label },
        h(Amount, { value: data[hov].value, currency: p.currency, decimals: p.decimals, size: 'sm' })));
  }

  var RING_SHADES = ['var(--gray-900)', 'var(--gray-700)', 'var(--gray-500)', 'var(--gray-400)', 'var(--gray-300)', 'var(--gray-200)'];
  function arcPath(c, r, a0, a1) {
    var p0 = [c + r * Math.cos(a0 * Math.PI / 180), c + r * Math.sin(a0 * Math.PI / 180)];
    var p1 = [c + r * Math.cos(a1 * Math.PI / 180), c + r * Math.sin(a1 * Math.PI / 180)];
    return 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2);
  }
  function RingChart(p) {
    var data = p.data || [], size = p.size || 196, sw = p.thickness || 22, r = (size - sw) / 2, c = size / 2;
    var total = data.reduce(function (s, d) { return s + d.value; }, 0) || 1;
    var gap = p.gap == null ? 1.6 : p.gap;
    var shv = useState(null), hov = shv[0], setHov = shv[1];
    var order = data.map(function (d, i) { return i; }).sort(function (a, b) { return data[b].value - data[a].value; });
    var rank = {};
    order.forEach(function (idx, k) { rank[idx] = k; });
    var a = -90, segs = data.map(function (d, i) {
      var sweep = d.value / total * 360, a0 = a + gap, a1 = Math.max(a0 + 0.5, a + sweep - gap);
      a += sweep;
      return h('path', {
        key: i, d: arcPath(c, r, a0, a1), strokeWidth: sw, className: cx('fa-ringchart__seg', hov != null && hov !== i && 'is-dim'),
        style: { stroke: RING_SHADES[Math.min(rank[i], RING_SHADES.length - 1)] },
        onPointerEnter: function () { setHov(i); }, onPointerLeave: function () { setHov(null); }
      });
    });
    var focus = hov != null ? data[hov] : null;
    var compact = p.legend === 'compact';
    return h('div', { className: cx('fa-ringchart', compact && 'is-compact', p.className) },
      h('div', { className: 'fa-ringchart__ring', style: { width: size + 'px', height: size + 'px' } },
        h('svg', { width: size, height: size, role: 'img', 'aria-label': p.label || 'Distribución' }, segs),
        h('div', { className: 'fa-ringchart__center' },
          h('div', { className: 'fa-ringchart__clabel' }, focus ? focus.label : (p.totalLabel || 'Total')),
          h(Amount, { value: focus ? focus.value : total, currency: p.currency, size: 'md', decimals: p.decimals == null ? 0 : p.decimals }))),
      p.legend !== false && h('ul', { className: 'fa-ringchart__legend' }, data.map(function (d, i) {
        return h('li', {
          key: i, className: cx('fa-legend', hov != null && hov !== i && 'is-dim'),
          onPointerEnter: function () { setHov(i); }, onPointerLeave: function () { setHov(null); }
        },
          h('span', { className: 'fa-legend__sw', style: { background: RING_SHADES[Math.min(rank[i], RING_SHADES.length - 1)] } }),
          h('span', { className: 'fa-legend__label' }, d.label),
          h('span', { className: 'fa-legend__pct' }, h(Amount, { value: d.value / total * 100, currency: null, unit: '%', decimals: 0, size: 'sm', tabular: true })),
          !compact && h('span', { className: 'fa-legend__val' }, h(Amount, { value: d.value, currency: p.currency, size: 'sm', tabular: true, decimals: p.decimals == null ? 0 : p.decimals })));
      })));
  }

  // ---------- Overlays ----------
  // Mantiene montado un panel mientras corre su animación de salida.
  function usePresence(open, ms) {
    var sm = useState(open), mounted = sm[0], setMounted = sm[1];
    useEffect(function () {
      if (open) { setMounted(true); return undefined; }
      if (!mounted) return undefined;
      if (reduced()) { setMounted(false); return undefined; }
      var t = setTimeout(function () { setMounted(false); }, ms);
      return function () { clearTimeout(t); };
    }, [open]);
    return { show: open || mounted, closing: !open && mounted };
  }
  function useEsc(open, onClose) {
    useEffect(function () {
      if (!open) return undefined;
      // con una lista o un calendario abiertos, Esc cierra eso primero
      // si Escape ya cerró una lista de adentro, el panel queda abierto
      function f(e) { if (e.key === 'Escape' && onClose && !e.defaultPrevented && !document.querySelector('.fa-float')) onClose(); }
      document.addEventListener('keydown', f);
      return function () { document.removeEventListener('keydown', f); };
    }, [open, onClose]);
  }
  function useAutoFocus(open, ref, enabled) {
    useEffect(function () {
      if (!open || !enabled || !ref.current) return;
      var el = ref.current.querySelector('[data-autofocus], input, select, textarea, button');
      if (el) el.focus({ preventScroll: true });
    }, [open]);
  }
  function Overlay(p) {
    return h('div', { className: cx('fa-overlay', p.place && 'fa-overlay--' + p.place, p.contained && 'is-contained', p.closing && 'is-closing') },
      h('div', { className: 'fa-scrim', onClick: p.onClose }), p.children);
  }
  function Modal(p) {
    var id = useId(), panel = useRef(null);
    useEsc(p.open, p.onClose);
    useAutoFocus(p.open, panel, p.autoFocus);
    var pr = usePresence(p.open, 180);
    if (!pr.show) return null;
    return h(Overlay, { contained: p.contained, onClose: p.onClose, closing: pr.closing },
      h('div', { className: cx('fa-modal', 'fa-modal--' + (p.size || 'md')), role: 'dialog', 'aria-modal': true, 'aria-labelledby': id, ref: panel },
        h('div', { className: 'fa-modal__head' },
          h('div', null,
            h('h2', { className: 'fa-modal__title', id: id }, p.title),
            p.description && h('p', { className: 'fa-modal__desc' }, p.description)),
          h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'close', 'aria-label': 'Cerrar', onClick: p.onClose })),
        h(ScrollArea, { className: 'fa-modal__scroll', viewportClassName: 'fa-modal__body' }, p.children),
        p.footer && h('div', { className: 'fa-modal__foot' }, p.footer)));
  }
  function Sheet(p) {
    var id = useId(), panel = useRef(null);
    useEsc(p.open, p.onClose);
    useAutoFocus(p.open, panel, p.autoFocus);
    var pr = usePresence(p.open, 280);
    if (!pr.show) return null;
    return h(Overlay, { contained: p.contained, onClose: p.onClose, place: 'right', closing: pr.closing },
      h('div', { className: 'fa-sheet', role: 'dialog', 'aria-modal': true, 'aria-labelledby': id, ref: panel, style: p.width ? { width: p.width + 'px' } : undefined },
        h('div', { className: 'fa-sheet__bar' },
          h('h2', { className: 'fa-sheet__title', id: id }, p.title),
          h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'close', 'aria-label': 'Cerrar', onClick: p.onClose })),
        p.description && h('p', { className: 'fa-sheet__desc' }, p.description),
        h(ScrollArea, { className: 'fa-sheet__scroll', viewportClassName: 'fa-sheet__body' }, p.children),
        (p.footer || p.footerStart) && h('div', { className: cx('fa-sheet__foot', p.footerStart && 'has-start') },
          p.footerStart && h('div', { className: 'fa-sheet__footstart' }, p.footerStart),
          h('div', { className: 'fa-sheet__footend' }, p.footer))));
  }
  // Bloque con título chico dentro de un Sheet o un Modal.
  function Section(p) {
    return h('section', { className: cx('fa-section', p.className) },
      (p.title || p.action) && h('header', { className: 'fa-section__head' },
        h('h3', { className: 'fa-section__title' }, p.title), p.action),
      p.children);
  }
  // Lista de datos: etiqueta a la izquierda, valor a la derecha.
  function Details(p) {
    return h('dl', { className: cx('fa-details', p.className) }, (p.items || []).map(function (it, i) {
      return h('div', { key: it.label || i, className: 'fa-details__row' },
        h('dt', null, it.icon && h(Icon, { name: it.icon, size: 16 }), it.label),
        h('dd', null, it.value));
    }));
  }
  function Toast(p) {
    return h('div', { className: cx('fa-toast', p.className), role: 'status' },
      p.icon && h(Icon, { name: p.icon, size: 18, className: 'fa-toast__icon' }),
      h('span', { className: 'fa-toast__msg' }, p.children || p.message),
      p.action && h('button', { type: 'button', className: 'fa-toast__action', onClick: p.action.onClick }, p.action.label),
      p.onClose && h('button', { type: 'button', className: 'fa-toast__x', 'aria-label': 'Cerrar aviso', onClick: p.onClose },
        h(Icon, { name: 'close', size: 16 })));
  }
  function Toaster(p) {
    return h('div', { className: cx('fa-toaster', p.contained && 'is-contained'), 'aria-live': 'polite' },
      (p.toasts || []).map(function (t) { return h(Toast, Object.assign({ key: t.id }, t)); }));
  }

  function CommandMenu(p) {
    var id = useId();
    var sq = useState(''), q = sq[0], setQ = sq[1];
    var sa = useState(0), act = sa[0], setAct = sa[1];
    useEsc(p.open, p.onClose);
    var flat = [];
    var groups = (p.groups || []).map(function (g) {
      var items = g.items.filter(function (it) {
        return !q || norm(it.label + ' ' + (it.keywords || '') + ' ' + (it.hint || '')).indexOf(norm(q)) >= 0;
      });
      items.forEach(function (it) { flat.push(it); });
      return { label: g.label, items: items };
    }).filter(function (g) { return g.items.length; });
    useEffect(function () { setAct(0); }, [q]);
    if (!p.open) return null;
    function onKey(e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setAct(Math.min(flat.length - 1, act + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(Math.max(0, act - 1)); }
      else if (e.key === 'Enter' && flat[act]) { e.preventDefault(); if (p.onSelect) p.onSelect(flat[act]); }
    }
    var idx = -1;
    return h(Overlay, { contained: p.contained, onClose: p.onClose, place: 'top' },
      h('div', { className: 'fa-cmd', role: 'dialog', 'aria-label': p['aria-label'] || 'Buscar' },
        h('div', { className: 'fa-cmd__search' },
          h(Icon, { name: 'magnifer', size: 18 }),
          h('input', {
            className: 'fa-cmd__input', placeholder: p.placeholder || 'Buscá movimientos, cuentas o acciones', value: q,
            onChange: function (e) { setQ(e.target.value); }, onKeyDown: onKey, autoFocus: p.autoFocus,
            role: 'combobox', 'aria-expanded': true, 'aria-controls': id + '-l', 'aria-activedescendant': flat.length ? id + '-i' + act : undefined
          }),
          h('kbd', { className: 'fa-kbd' }, 'Esc')),
        h(ScrollArea, { className: 'fa-cmd__scroll', viewportClassName: 'fa-cmd__list', viewportProps: { role: 'listbox', id: id + '-l' } },
          groups.length ? groups.map(function (g) {
            return h('div', { key: g.label, className: 'fa-cmd__group', role: 'group', 'aria-label': g.label },
              h('div', { className: 'fa-cmd__glabel', 'aria-hidden': true }, g.label),
              g.items.map(function (it) {
                idx++;
                var i = idx;
                return h('div', {
                  key: it.id, id: id + '-i' + i, role: 'option', 'aria-selected': i === act,
                  className: cx('fa-cmd__item', i === act && 'is-active'),
                  onPointerEnter: function () { setAct(i); }, onClick: function () { if (p.onSelect) p.onSelect(it); }
                }, it.icon && h(Icon, { name: it.icon, size: 18 }),
                  h('span', { className: 'fa-cmd__label' }, it.label),
                  it.hint && h('span', { className: 'fa-cmd__hint' }, it.hint),
                  it.kbd && h('kbd', { className: 'fa-kbd' }, it.kbd));
              }));
          }) : h('div', { className: 'fa-cmd__empty' }, 'Nada con “' + q + '”. Probá con otra palabra.')),
        h('div', { className: 'fa-cmd__foot' },
          h('span', null, h('kbd', { className: 'fa-kbd' }, '↑'), h('kbd', { className: 'fa-kbd' }, '↓'), ' para moverte'),
          h('span', null, h('kbd', { className: 'fa-kbd' }, '↵'), ' para abrir'))));
  }

  // ---------- Sidebar (reordenable) ----------
  var ROW = 36, ROW_GAP = 2, STEP = ROW + ROW_GAP;
  // Un grupo del sidebar: título opcional y lista reordenable dentro del grupo.
  function NavGroup(p) {
    var si = useState(p.items || []), items = si[0], setItems = si[1];
    var sd = useState(null), drag = sd[0], setDrag = sd[1];
    var ss = useState(null), settle = ss[0], setSettle = ss[1];
    var suppress = useRef(false);
    useEffect(function () {
      if (!settle) return undefined;
      var r1 = requestAnimationFrame(function () { r2 = requestAnimationFrame(function () { setSettle(null); }); }), r2;
      return function () { cancelAnimationFrame(r1); if (r2) cancelAnimationFrame(r2); };
    }, [settle]);
    useEffect(function () { p.onDragging(!!(drag && drag.on)); }, [drag && drag.on]);
    useLayoutEffect(function () { if (!drag && !settle) p.onLayout(); }, [items, drag, settle]);
    function commit(list) { setItems(list); if (p.onReorder) p.onReorder(list); }
    function target(d) { return Math.max(0, Math.min(items.length - 1, d.i + Math.round(d.dy / STEP))); }
    function moveItem(from, to) { var l = items.slice(), m = l.splice(from, 1)[0]; l.splice(to, 0, m); return l; }
    function down(e, i) { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ i: i, y0: e.clientY, dy: 0, on: false }); }
    function move(e) {
      if (!drag) return;
      var dy = e.clientY - drag.y0, on = drag.on || Math.abs(dy) > 4;
      setDrag({ i: drag.i, y0: drag.y0, dy: on ? dy : 0, on: on });
    }
    function up() {
      if (!drag) return;
      if (drag.on) {
        suppress.current = true;
        var to = target(drag);
        if (to !== drag.i) {
          setSettle({ id: items[drag.i].id, rem: drag.dy - (to - drag.i) * STEP });
          commit(moveItem(drag.i, to));
        } else setSettle({ id: items[drag.i].id, rem: drag.dy });
      }
      setDrag(null);
    }
    function shift(i) {
      if (!drag || !drag.on) return 0;
      var to = target(drag);
      if (i === drag.i) return drag.dy;
      if (drag.i < to && i > drag.i && i <= to) return -STEP;
      if (drag.i > to && i >= to && i < drag.i) return STEP;
      return 0;
    }
    function onKey(e, i) {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      var to = e.key === 'ArrowUp' ? i - 1 : i + 1;
      if (to < 0 || to >= items.length) return;
      commit(moveItem(i, to));
      var el = e.currentTarget;
      requestAnimationFrame(function () { el.focus(); });
    }
    return h('div', { className: 'fa-navgroup' },
      p.label && h('div', { className: 'fa-sidebar__label' }, p.label),
      h('ul', { className: cx('fa-sidebar__list', drag && drag.on && 'is-dragging', settle && 'is-settling') },
        items.map(function (it, i) {
          var lifted = drag && drag.on && drag.i === i, settling = settle && settle.id === it.id;
          var ty = settling ? settle.rem : shift(i);
          return h('li', {
            key: it.id, className: cx('fa-navitem-wrap', lifted && 'is-lifted', settling && 'is-landing'),
            style: ty ? { transform: 'translateY(' + ty + 'px)' } : undefined
          }, h(it.href ? 'a' : 'button', {
            // con href es un link (en el canvas, data-dc-link lo hace navegar a otra lámina)
            type: it.href ? undefined : 'button', href: it.href, draggable: it.href ? false : undefined, 'data-dc-link': it.href ? '' : undefined,
            ref: function (el) { p.btnRef(it.id, el); }, className: cx('fa-navitem', it.id === p.active && 'is-on'),
            'aria-current': it.id === p.active ? 'page' : undefined,
            'aria-describedby': p.hint ? 'fa-sb-hint' : undefined,
            onPointerDown: function (e) { down(e, i); }, onPointerMove: move, onPointerUp: up,
            onPointerCancel: function () { setDrag(null); },
            onClick: function (e) { if (suppress.current) { suppress.current = false; e.preventDefault(); return; } p.onSelect(it.id); },
            onKeyDown: function (e) { onKey(e, i); }
          }, it.icon && h(Icon, { name: it.icon, size: 18 }),
            h('span', { className: 'fa-navitem__label' }, it.label),
            it.badge != null && h('span', { className: 'fa-navitem__badge' }, it.badge)));
        })));
  }
  function Sidebar(p) {
    var groups = p.sections || [{ id: 'main', label: p.sectionLabel === undefined ? 'Tu espacio' : p.sectionLabel, items: p.items || [] }];
    var firstId = groups[0] && groups[0].items[0] && groups[0].items[0].id;
    var sa = useState(p.defaultActive || firstId), inner = sa[0], setInner = sa[1];
    var active = p.active !== undefined ? p.active : inner;
    var sg = useState(false), dragging = sg[0], setDragging = sg[1];
    var btns = useRef({}), wrap = useRef(null), pill = useRef(null), placed = useRef(false);
    function place() {
      var n = pill.current, w = wrap.current, b = btns.current[active];
      if (!n || !w) return;
      if (!b) { n.style.opacity = '0'; return; }
      var y = b.getBoundingClientRect().top - w.getBoundingClientRect().top;
      if (!placed.current) n.style.transition = 'none';
      n.style.transform = 'translateY(' + y + 'px)';
      n.style.height = b.offsetHeight + 'px';
      n.style.opacity = '1';
      if (!placed.current) { void n.offsetHeight; n.style.transition = ''; placed.current = true; }
    }
    useLayoutEffect(place, [active]);
    useEffect(function () {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    }, []);
    function select(id) { setInner(id); if (p.onSelect) p.onSelect(id); }
    var hint = p.reorderHint !== false;
    return h('nav', { className: cx('fa-sidebar', dragging && 'is-dragging', p.className), 'aria-label': p['aria-label'] || 'Principal' },
      h('div', { className: 'fa-sidebar__brand' }, p.brand || h(Logo, { size: 17 })),
      p.onSearch && h('button', { type: 'button', className: 'fa-sidebar__search', onClick: p.onSearch },
        h(Icon, { name: 'magnifer', size: 16 }), h('span', null, 'Buscar'), h('kbd', { className: 'fa-kbd' }, 'Ctrl K')),
      h(ScrollArea, { className: 'fa-sidebar__scroll', viewportClassName: 'fa-sidebar__vp' },
        h('div', { className: 'fa-sidebar__groups', ref: wrap },
          h('span', { className: 'fa-sidebar__pill', ref: pill, 'aria-hidden': true }),
          groups.map(function (g) {
            return h(NavGroup, {
              key: g.id || g.label, label: g.label, items: g.items, active: active, onSelect: select, hint: hint,
              btnRef: function (id, el) { if (el) btns.current[id] = el; else delete btns.current[id]; },
              onReorder: p.onReorder ? function (list) { p.onReorder(list, g.id); } : null,
              onDragging: setDragging, onLayout: place
            });
          }))),
      hint && h('span', { id: 'fa-sb-hint', className: 'fa-sr' }, 'Arrastrá para ordenar, o usá Alt y las flechas.'),
      p.footer && h('div', { className: 'fa-sidebar__foot' }, p.footer));
  }

  // ---------- Estados: carga, vacío, error ----------
  // Bloque gris con la forma de lo que viene. El grupo aparece si la carga tarda más de 300 ms y late lento (solo opacidad).
  var SKEL_W = [62, 44, 71, 38, 56, 67, 49, 41];
  function Skeleton(p) {
    var kind = p.kind || 'block';
    var st = Object.assign({}, p.width != null ? { width: p.width } : null, p.height != null ? { height: p.height } : null,
      p.radius != null ? { borderRadius: p.radius } : null, p.style);
    if (kind === 'table') {
      var cols = p.columns || ['1fr', 180];
      var tpl = cols.map(function (c) { return typeof c === 'number' ? c + 'px' : c; }).join(' ');
      var rows = [];
      for (var i = 0; i < (p.rows || 5); i++) {
        rows.push(h('div', { key: i, className: 'fa-skel-row', style: { gridTemplateColumns: tpl } }, cols.map(function (c, j) {
          var last = j === cols.length - 1, w = last ? 30 + ((i * 7) % 4) * 10 : SKEL_W[(i + j * 3) % SKEL_W.length];
          return h('span', { key: j, className: cx('fa-skel-cell', last && 'is-end') },
            h('span', { className: 'fa-skel', style: { width: w + '%' } }));
        })));
      }
      return h('div', { className: cx('fa-skel-table', p.className), style: st, 'aria-hidden': true },
        p.head !== false && h('div', { className: 'fa-skel-row is-head', style: { gridTemplateColumns: tpl } }, cols.map(function (c, j) {
          return h('span', { key: j, className: cx('fa-skel-cell', j === cols.length - 1 && 'is-end') }, h('span', { className: 'fa-skel', style: { width: 48 } }));
        })), rows);
    }
    if (kind === 'chart') {
      return h('div', { className: cx('fa-skel-chart', p.className), style: Object.assign({ height: p.height || 240 }, p.style), 'aria-hidden': true },
        h('div', { className: 'fa-skel-chart__plot' }, [0, 1, 2, 3].map(function (i) { return h('span', { key: i, className: 'fa-skel-chart__grid' }); }),
          h('svg', { className: 'fa-skel fa-skel-chart__area', viewBox: '0 0 100 100', preserveAspectRatio: 'none' },
            h('path', { d: 'M0 78C8 74 12 80 20 70S34 60 42 64 56 50 64 52 78 36 86 40 96 30 100 28V100H0Z' }))),
        h('div', { className: 'fa-skel-chart__axis' }, Array.apply(null, Array(p.labels || 12)).map(function (x, i) {
          return h('span', { key: i, className: 'fa-skel' });
        })));
    }
    if (kind === 'text') {
      var n = p.lines || 1, out = [];
      for (var k = 0; k < n; k++) out.push(h('span', { key: k, className: 'fa-skel fa-skel--text', style: { width: k === n - 1 && n > 1 ? '60%' : (p.width || '100%') } }));
      return h('span', { className: cx('fa-skel-text', p.className), style: p.style, 'aria-hidden': true }, out);
    }
    return h('span', { className: cx('fa-skel', kind !== 'block' && 'fa-skel--' + kind, p.className), style: st, 'aria-hidden': true });
  }
  // Envuelve una zona que está cargando: la anuncia una vez y la muestra recién a los 300 ms.
  function Loading(p) {
    return h('div', { className: cx('fa-loading', p.className), style: p.style, role: 'status', 'aria-busy': true },
      h('span', { className: 'fa-sr' }, p.label || 'Cargando'), p.children);
  }

  // Ilustraciones: piezas reales de la app, trazo 1,5 (2 el dato activo), un solo acento. Las piezas entran escalonadas,
  // se dibujan o flotan en un ciclo de 6,4 s; se pausan fuera de pantalla y quedan quietas con movimiento reducido.
  function dl(ms) { return { animationDelay: ms + 'ms' }; }
  function illSeg(c0, c1, r, n, i, gap) {
    var a0 = (-90 + i * 360 / n + gap) * Math.PI / 180, a1 = (-90 + (i + 1) * 360 / n - gap) * Math.PI / 180;
    return 'M' + (c0 + r * Math.cos(a0)).toFixed(2) + ' ' + (c1 + r * Math.sin(a0)).toFixed(2) + 'A' + r + ' ' + r + ' 0 0 1 ' +
      (c0 + r * Math.cos(a1)).toFixed(2) + ' ' + (c1 + r * Math.sin(a1)).toFixed(2);
  }
  // el anillo de la marca: 6 segmentos, los primeros `on` en tinta; con `delay`, entran de a uno
  function illRing(key, c0, c1, r, sw, on, delay, step) {
    var out = [];
    for (var i = 0; i < 6; i++) out.push(h('path', { key: key + i, d: illSeg(c0, c1, r, 6, i, 7), strokeWidth: sw,
      className: i < on ? cx('fa-ill__ink', delay != null && 'fa-ill__in') : 'fa-ill__track',
      style: i < on && delay != null ? dl(delay + i * (step || 0)) : undefined }));
    return out;
  }
  function illRow(key, y, label, value, delay) {
    return h('g', { key: key, className: 'fa-ill__in', style: dl(delay) },
      h('circle', { className: 'fa-ill__s', cx: 34.5, cy: y - 4.5, r: 6 }),
      h('text', { className: 'fa-ill__t', x: 48, y: y }, label),
      h('text', { className: 'fa-ill__t', x: 212, y: y, textAnchor: 'end' }, formatAmount(value, { decimals: 0, sign: 'always' })));
  }
  function illBars(key, ys, left, right) {
    return ys.map(function (y, i) {
      return h('g', { key: key + y },
        h('path', { className: 'fa-ill__bar', d: 'M31.5 ' + y + 'h' + left[i] }),
        h('path', { className: 'fa-ill__bar', d: 'M' + (208.5 - right[i]) + ' ' + y + 'h' + right[i] }));
    });
  }
  // una cuenta de Bancos y billeteras: su logo, el nombre y el saldo de hoy
  function illCuenta(key, y, label, value, delay) {
    return h('g', { key: key, className: 'fa-ill__in', style: dl(delay) },
      h('circle', { className: 'fa-ill__s', cx: 34.5, cy: y, r: 6 }),
      h('text', { className: 'fa-ill__t', x: 48, y: y + 4 }, label),
      value != null && h('text', { className: 'fa-ill__t', x: 212, y: y + 4, textAnchor: 'end' }, formatAmount(value, { decimals: 0 })));
  }
  var ILL = {
    // primer uso del Dashboard: el patrimonio, el mes y los movimientos que van entrando
    bienvenida: function () {
      return [
        h('text', { key: 'l', className: 'fa-ill__tm fa-ill__in', x: 28, y: 30 }, 'Patrimonio'),
        h('text', { key: 'v', className: 'fa-ill__big fa-ill__in', style: dl(150), x: 28, y: 51 }, formatAmount(2480000, { decimals: 0 })),
        illRing('r', 196, 34, 14, 4, 3, 500, 220),
        h('path', { key: 'g', className: 'fa-ill__soft', d: 'M28.5 72.5h184M28.5 100.5h184' }),
        h('path', { key: 's', className: 'fa-ill__s fa-ill__draw', style: dl(300), pathLength: 100,
          d: 'M28.5 100.5L51.5 94.5L74.5 97.5L97.5 86.5L120.5 89.5L143.5 78.5L166.5 80.5L189.5 70.5' }),
        h('path', { key: 'a', className: 'fa-ill__a fa-ill__draw', style: dl(1250), pathLength: 100, d: 'M189.5 70.5L212.5 60.5' }),
        h('circle', { key: 'd', className: 'fa-ill__dot fa-ill__pop', style: dl(1700), cx: 212.5, cy: 60.5, r: 3.5 }),
        illRow('r1', 124, 'Sueldo', 1200000, 2000),
        illRow('r2', 148, 'Coto', -48210, 2400)];
    },
    // sin movimientos: el panel de carga con el monto recién escrito
    movimiento: function () {
      return [
        h('rect', { key: 'p', className: 'fa-ill__panel', x: 24.5, y: 14.5, width: 191, height: 131, rx: 10 }),
        h('text', { key: 'l1', className: 'fa-ill__tm', x: 44, y: 40 }, 'Monto'),
        h('rect', { key: 'f1', className: 'fa-ill__field fa-ill__a', x: 44, y: 48, width: 152, height: 36, rx: 6 }),
        h('text', { key: 'm', className: 'fa-ill__big fa-ill__in', style: dl(200), x: 56, y: 71.5 }, formatAmount(9800, { decimals: 0 })),
        h('path', { key: 'c', className: 'fa-ill__a fa-ill__caret', d: 'M121 58v16' }),
        h('text', { key: 'l2', className: 'fa-ill__tm', x: 44, y: 104 }, 'Qué es'),
        h('rect', { key: 'f2', className: 'fa-ill__field', x: 44, y: 111, width: 152, height: 22, rx: 5 }),
        h('text', { key: 't', className: 'fa-ill__t fa-ill__in', style: dl(900), x: 54, y: 126 }, 'Fiambrería La Nonna')];
    },
    // búsqueda sin resultados: la lupa recorre la lista y no encuentra nada
    busqueda: function () {
      return [
        h('rect', { key: 'f', className: 'fa-ill__field', x: 28.5, y: 16.5, width: 183, height: 28, rx: 6 }),
        h('text', { key: 'q', className: 'fa-ill__t', x: 40, y: 35 }, 'fiambre'),
        h('path', { key: 'c', className: 'fa-ill__a fa-ill__caret', d: 'M85.5 24v13' }),
        illBars('b', [64.5, 86.5, 108.5, 130.5], [92, 66, 104, 78], [34, 46, 30, 42]),
        h('g', { key: 'm', className: 'fa-ill__scan' },
          h('circle', { className: 'fa-ill__panel', cx: 84.5, cy: 97.5, r: 20 }),
          h('path', { className: 'fa-ill__a', d: 'M99 112l12 12' }))];
    },
    // sin inversiones: una cotización que se dibuja hasta el precio de hoy
    cotizacion: function () {
      return [
        h('text', { key: 'n', className: 'fa-ill__tm', x: 28, y: 30 }, 'META'),
        h('text', { key: 'v', className: 'fa-ill__big fa-ill__in', x: 28, y: 50 }, formatAmount(41250, { decimals: 0 })),
        h('path', { key: 'g', className: 'fa-ill__soft', d: 'M28.5 74.5h184M28.5 102.5h184M28.5 130.5h184' }),
        h('path', { key: 'l', className: 'fa-ill__s fa-ill__draw', style: dl(200), pathLength: 100, d: 'M28.5 124.5l26-8 22 6 26-22 22 8 26-24 22 4' }),
        h('path', { key: 'a', className: 'fa-ill__a fa-ill__draw', style: dl(1150), pathLength: 100, d: 'M172.5 88.5l26-20' }),
        h('circle', { key: 'd', className: 'fa-ill__dot fa-ill__pop', style: dl(1600), cx: 198.5, cy: 68.5, r: 4 })];
    },
    // un mes sin cuotas: lo que pagabas por mes en cuotas baja hasta cero
    cuotas: function () {
      var meses = [['oct', 64], ['nov', 46], ['dic', 26], ['ene', 0], ['feb', 0]];
      return [
        h('text', { key: 'l', className: 'fa-ill__tm', x: 28, y: 30 }, 'Cuotas por mes'),
        h('path', { key: 'b', className: 'fa-ill__s', d: 'M28.5 128.5h184' }),
        meses.map(function (m, i) {
          var x = 35 + i * 37, cur = i === 3;
          return h('g', { key: m[0] },
            m[1] > 0 && h('rect', { className: 'fa-ill__col fa-ill__grow', style: dl(150 + i * 150), x: x, y: 127 - m[1], width: 22, height: m[1], rx: 3 }),
            m[1] === 0 && h('path', { className: cur ? 'fa-ill__a fa-ill__draw' : 'fa-ill__dash', style: cur ? dl(700) : undefined, pathLength: 100, d: 'M' + (x + 0.5) + ' 128.5h21' }),
            h('text', { className: cur ? 'fa-ill__t' : 'fa-ill__tm', x: x + 11, y: 147, textAnchor: 'middle' }, m[0]));
        }),
        h('text', { key: 'v', className: 'fa-ill__strong fa-ill__pop', style: dl(950), x: 157, y: 116, textAnchor: 'middle' }, formatAmount(0, { decimals: 0 }))];
    },
    // nada para confirmar: lo que llegó de cada medio, confirmado de a uno
    'al-dia': function () {
      return [[40, '12/12', 'Mercado Pago'], [80, '13/12', 'MODO'], [120, '14/12', 'Santander']].map(function (r, i) {
        var c = r[0];
        return h('g', { key: c },
          i > 0 && h('path', { className: 'fa-ill__soft', d: 'M28.5 ' + (c - 19.5) + 'h184' }),
          h('rect', { className: 'fa-ill__s', x: 28.5, y: c - 10.5, width: 44, height: 20, rx: 4 }),
          h('text', { className: 'fa-ill__tm', x: 50.5, y: c + 3.5, textAnchor: 'middle' }, r[1]),
          h('text', { className: 'fa-ill__t', x: 86, y: c + 4.5 }, r[2]),
          h('circle', { className: 'fa-ill__s fa-ill__pop', style: dl(300 + i * 450), cx: 202.5, cy: c, r: 9 }),
          h('path', { className: 'fa-ill__a fa-ill__draw', style: dl(500 + i * 450), pathLength: 100, d: 'M198 ' + c + 'l3 3 6-6.5' }));
      });
    },
    // sin facturas: la factura que se escribe sola
    factura: function () {
      return [
        h('rect', { key: 'p', className: 'fa-ill__panel', x: 56.5, y: 12.5, width: 127, height: 136, rx: 8 }),
        h('text', { key: 'h', className: 'fa-ill__tm', x: 70, y: 36 }, 'Factura C'),
        h('path', { key: 'l1', className: 'fa-ill__bar fa-ill__draw', style: dl(150), pathLength: 100, d: 'M73.5 58.5h80' }),
        h('path', { key: 'l2', className: 'fa-ill__bar fa-ill__draw', style: dl(400), pathLength: 100, d: 'M73.5 74.5h58' }),
        h('path', { key: 'l3', className: 'fa-ill__bar fa-ill__draw', style: dl(650), pathLength: 100, d: 'M73.5 90.5h70' }),
        h('path', { key: 'd', className: 'fa-ill__s', d: 'M70.5 112.5h100' }),
        h('text', { key: 't', className: 'fa-ill__tm', x: 70, y: 134 }, 'Total'),
        h('text', { key: 'v', className: 'fa-ill__strong fa-ill__in', style: dl(950), x: 170, y: 134, textAnchor: 'end' }, formatAmount(850000, { decimals: 0 })),
        h('path', { key: 'u', className: 'fa-ill__a fa-ill__draw', style: dl(1300), pathLength: 100, d: 'M110.5 141.5h60' })];
    },
    // a mano: lo que te pasó cubre lo compartido y el saldo queda en cero
    'a-mano': function () {
      return [
        h('g', { key: 'r1', className: 'fa-ill__in' },
          h('text', { className: 'fa-ill__t', x: 28, y: 42 }, 'Agos te pasó'),
          h('text', { className: 'fa-ill__t', x: 212, y: 42, textAnchor: 'end' }, formatAmount(59200, { decimals: 0, sign: 'always' }))),
        h('path', { key: 'd1', className: 'fa-ill__soft', d: 'M28.5 56.5h184' }),
        h('g', { key: 'r2', className: 'fa-ill__in', style: dl(300) },
          h('text', { className: 'fa-ill__t', x: 28, y: 78 }, 'Compartido'),
          h('text', { className: 'fa-ill__t', x: 212, y: 78, textAnchor: 'end' }, formatAmount(-59200, { decimals: 0 }))),
        h('path', { key: 'd2', className: 'fa-ill__s', d: 'M28.5 94.5h184' }),
        h('g', { key: 'r3', className: 'fa-ill__in', style: dl(700) },
          h('text', { className: 'fa-ill__strong', x: 28, y: 120 }, 'Saldo'),
          h('text', { className: 'fa-ill__strong', x: 182, y: 120, textAnchor: 'end' }, formatAmount(0, { decimals: 0 }))),
        h('circle', { key: 'o', className: 'fa-ill__s fa-ill__pop', style: dl(950), cx: 201, cy: 115.5, r: 9 }),
        h('path', { key: 'k', className: 'fa-ill__a fa-ill__draw', style: dl(1150), pathLength: 100, d: 'M196.5 115.5l3 3 6-6.5' })];
    },
    // sin cuentas conectadas: la app y tus medios, con los datos viajando por la conexión
    conectar: function () {
      var nodos = [40.5, 80.5, 120.5];
      return [
        illRing('r', 60, 80.5, 16, 4, 4),
        h('path', { key: 'c', className: 'fa-ill__dash', d: 'M84.5 80.5H165.5M84.5 76.5C122.5 76.5 126.5 40.5 165.5 40.5M84.5 84.5C122.5 84.5 126.5 120.5 165.5 120.5' }),
        nodos.map(function (y, i) {
          return h('g', { key: 'n' + y, className: 'fa-ill__in', style: dl(i * 200) },
            h('circle', { className: 'fa-ill__panel', cx: 180.5, cy: y, r: 13 }),
            h('rect', { className: 'fa-ill__s', x: 174.5, y: y - 4, width: 12, height: 8, rx: 2 }));
        }),
        h('circle', { key: 'd1', className: 'fa-ill__dot fa-ill__travel', style: { '--ill-x': '-76px' }, cx: 163.5, cy: 80.5, r: 3 }),
        h('circle', { key: 'd2', className: 'fa-ill__dot fa-ill__travel', style: { '--ill-x': '-76px', animationDelay: '1600ms' }, cx: 163.5, cy: 80.5, r: 3 })];
    },
    // daily sin gastos: los días del mes y hoy todavía en cero
    daily: function () {
      var hs = [38, 52, 30, 61, 44, 26, 49, 57, 35, 42, 64, 31, 47];
      return [
        h('text', { key: 'l', className: 'fa-ill__tm', x: 28, y: 46 }, 'Daily'),
        h('text', { key: 'v', className: 'fa-ill__tm', x: 212, y: 46, textAnchor: 'end' }, formatAmount(25000, { decimals: 0 })),
        h('path', { key: 'p', className: 'fa-ill__dash', d: 'M28.5 56.5h184' }),
        hs.map(function (v, i) {
          var x = 34.5 + i * 13;
          return h('path', { key: 'b' + i, className: 'fa-ill__bar fa-ill__grow', style: dl(i * 70), d: 'M' + x + ' 126.5V' + (126.5 - v) });
        }),
        h('path', { key: 'b', className: 'fa-ill__s', d: 'M28.5 132.5h184' }),
        h('circle', { key: 'd', className: 'fa-ill__dot fa-ill__pop', style: dl(1100), cx: 203.5, cy: 126.5, r: 3.5 }),
        h('text', { key: 'h', className: 'fa-ill__tm', x: 203.5, y: 150, textAnchor: 'middle' }, 'Hoy')];
    },
    // no cargó: la lista sin datos y el enchufe suelto, que se acerca sin llegar a conectar
    error: function () {
      return [
        h('text', { key: 'h', className: 'fa-ill__tm', x: 28, y: 26 }, 'Diciembre'),
        illBars('b', [44.5, 62.5], [96, 72], [40, 52]),
        h('g', { key: 'e', className: 'fa-ill__float' },
          h('path', { className: 'fa-ill__s', d: 'M24.5 140.5C56.5 140.5 52.5 106.5 84.5 106.5' }),
          h('rect', { className: 'fa-ill__panel', x: 84.5, y: 94.5, width: 20, height: 24, rx: 4 }),
          h('path', { className: 'fa-ill__s', d: 'M104.5 100.5h8M104.5 112.5h8' })),
        h('g', { key: 'z', className: 'fa-ill__float', style: { '--ill-x': '-5px' } },
          h('rect', { className: 'fa-ill__panel', x: 129.5, y: 94.5, width: 20, height: 24, rx: 4 }),
          h('path', { className: 'fa-ill__s', d: 'M133.5 100.5h3M133.5 112.5h3M149.5 106.5C181.5 106.5 183.5 140.5 215.5 140.5' }))];
    },
    // una dirección que no existe: la dirección mal escrita, subrayada, y el anillo de la marca con una pieza suelta
    perdida: function () {
      return [
        h('rect', { key: 'f', className: 'fa-ill__field', x: 28.5, y: 16.5, width: 183, height: 28, rx: 6 }),
        h('text', { key: 'u', className: 'fa-ill__t', x: 138, y: 35, textAnchor: 'end' }, 'financitapp.com/'),
        h('text', { key: 'p', className: 'fa-ill__t', x: 138, y: 35 }, 'gsatos'),
        h('path', { key: 's', className: 'fa-ill__a fa-ill__draw', style: dl(200), pathLength: 100, d: 'M138.5 39.5h36' }),
        h('path', { key: 'h', className: 'fa-ill__track', strokeWidth: 8, d: illSeg(112, 106, 30, 6, 0, 7) }),
        [1, 2, 3, 4, 5].map(function (i) { return h('path', { key: i, className: 'fa-ill__ink fa-ill__in', style: dl(360 + i * 140), strokeWidth: 8, d: illSeg(112, 106, 30, 6, i, 7) }); }),
        h('g', { key: 'e', className: 'fa-ill__float' },
          h('path', { className: 'fa-ill__a', style: { strokeWidth: 8, strokeLinecap: 'butt' }, transform: 'rotate(24 160 82)', d: illSeg(142, 100, 30, 6, 0, 7) }))];
    },
    // login, inicio: el mail que se escribe y el link que viaja hasta la app, que se arma en el anillo de la marca
    ingresar: function () {
      return [
        h('text', { key: 'l', className: 'fa-ill__tm', x: 24.5, y: 56 }, 'Mail'),
        h('rect', { key: 'f', className: 'fa-ill__field', x: 24.5, y: 62.5, width: 116, height: 36, rx: 6 }),
        h('text', { key: 't', className: 'fa-ill__t fa-ill__in', style: dl(300), x: 36, y: 84.5 }, 'tu@mail.com'),
        h('path', { key: 'c', className: 'fa-ill__a fa-ill__caret', d: 'M112.5 71v18' }),
        h('path', { key: 'd', className: 'fa-ill__dash', d: 'M146.5 80.5h12' }),
        h('circle', { key: 'o', className: 'fa-ill__dot fa-ill__travel', style: { '--ill-x': '14px' }, cx: 146.5, cy: 80.5, r: 2.5 }),
        illRing('r', 186, 80.5, 22, 4, 6, 800, 160)];
    },
    // login, revisá tu mail: el sobre con el visto, y las líneas de lo que salió
    enviado: function () {
      return [
        h('path', { key: 'm', className: 'fa-ill__soft fa-ill__in', style: dl(150), d: 'M24.5 62.5h20M32.5 80.5h20M24.5 98.5h20' }),
        h('rect', { key: 'p', className: 'fa-ill__panel', x: 60.5, y: 44.5, width: 128, height: 88, rx: 8 }),
        h('path', { key: 'v', className: 'fa-ill__s fa-ill__draw', style: dl(250), pathLength: 100, d: 'M64.5 50.5L124.5 100L184.5 50.5' }),
        h('circle', { key: 'o', className: 'fa-ill__panel fa-ill__pop', style: dl(900), cx: 188.5, cy: 44.5, r: 11 }),
        h('path', { key: 'k', className: 'fa-ill__a fa-ill__draw', style: dl(1100), pathLength: 100, d: 'M183.5 44.5l3.5 3.5 6-6.5' })];
    },
    // sin cuentas: los bancos y billeteras entran a la lista y el saldo de la última se está cargando
    cuentas: function () {
      return [
        h('text', { key: 'l', className: 'fa-ill__tm fa-ill__in', x: 28, y: 30 }, 'En bancos y billeteras'),
        h('text', { key: 'v', className: 'fa-ill__big fa-ill__in', style: dl(150), x: 28, y: 51 }, formatAmount(1702480, { decimals: 0 })),
        h('path', { key: 'g', className: 'fa-ill__soft', d: 'M28.5 66.5h184M28.5 94.5h184M28.5 122.5h184' }),
        illCuenta('c1', 80.5, 'Santander', 942310, 400),
        illCuenta('c2', 108.5, 'Mercado Pago', 611870, 700),
        illCuenta('c3', 136.5, 'Ualá', null, 1000),
        h('rect', { key: 'f', className: 'fa-ill__field fa-ill__a fa-ill__pop', style: dl(1300), x: 128.5, y: 126.5, width: 84, height: 20, rx: 5 }),
        h('text', { key: 'm', className: 'fa-ill__t fa-ill__in', style: dl(1500), x: 202, y: 140.5, textAnchor: 'end' }, formatAmount(148300, { decimals: 0 })),
        h('path', { key: 'k', className: 'fa-ill__a fa-ill__caret', d: 'M205.5 131v11' })];
    },
    // passkey: la llave entra en el marco de Face ID y el link viaja hasta la app, que se arma en el anillo de la marca
    passkey: function () {
      return [
        h('path', { key: 'm', className: 'fa-ill__s fa-ill__in', d: 'M44.5 58.5v-8a6 6 0 0 1 6-6h8M102.5 44.5h8a6 6 0 0 1 6 6v8M116.5 102.5v8a6 6 0 0 1-6 6h-8M58.5 116.5h-8a6 6 0 0 1-6-6v-8' }),
        h('path', { key: 'k', className: 'fa-ill__s fa-ill__draw', style: dl(250), pathLength: 100, d: 'M77.5 80.5a11 11 0 1 1-22 0a11 11 0 1 1 22 0H106.5M98.5 80.5v8M104.5 80.5v6' }),
        h('circle', { key: 'o', className: 'fa-ill__a fa-ill__pop', style: dl(900), cx: 66.5, cy: 80.5, r: 3.5 }),
        h('path', { key: 'd', className: 'fa-ill__dash', d: 'M128.5 80.5h12' }),
        h('circle', { key: 'v', className: 'fa-ill__dot fa-ill__travel', style: { '--ill-x': '14px' }, cx: 128.5, cy: 80.5, r: 2.5 }),
        illRing('r', 172, 80.5, 22, 4, 6, 1100, 160)];
    },
    // invitacion: quien invita, el link que viaja y tu nombre que se escribe en la cuenta nueva
    invitacion: function () {
      return [
        h('circle', { key: 'q', className: 'fa-ill__panel', cx: 42.5, cy: 80.5, r: 18 }),
        h('circle', { key: 'c', className: 'fa-ill__s', cx: 42.5, cy: 75.5, r: 4.5 }),
        h('path', { key: 'h', className: 'fa-ill__s', d: 'M33.5 90a9 6.5 0 0 1 18 0' }),
        h('path', { key: 'd', className: 'fa-ill__dash', d: 'M68.5 80.5h20' }),
        h('circle', { key: 'v', className: 'fa-ill__dot fa-ill__travel', style: { '--ill-x': '20px' }, cx: 68.5, cy: 80.5, r: 2.5 }),
        h('rect', { key: 'p', className: 'fa-ill__panel', x: 96.5, y: 38.5, width: 120, height: 84, rx: 8 }),
        h('text', { key: 't', className: 'fa-ill__tm', x: 110, y: 61 }, 'Tu nombre'),
        h('rect', { key: 'f', className: 'fa-ill__field', x: 110.5, y: 69.5, width: 92, height: 32, rx: 6 }),
        h('text', { key: 'n', className: 'fa-ill__t fa-ill__in', style: dl(700), x: 121, y: 89.5 }, 'Sofía'),
        h('path', { key: 'k', className: 'fa-ill__a fa-ill__caret', d: 'M151.5 78v15' })];
    },
    // medios: con qué pagás, y el visto que se dibuja en cada uno
    medios: function () {
      var fila = function (y, ms, texto, detalle) {
        return h('g', { key: 'm' + y, className: 'fa-ill__in', style: dl(ms) },
          h('rect', { className: 'fa-ill__s', x: 28.5, y: y - 8.5, width: 26, height: 17, rx: 3 }), detalle,
          h('text', { className: 'fa-ill__t', x: 66, y: y + 4 }, texto));
      };
      return [
        h('path', { key: 's', className: 'fa-ill__soft', d: 'M28.5 57.5h184M28.5 101.5h184' }),
        fila(36, 150, 'Efectivo', h('circle', { className: 'fa-ill__s', cx: 41.5, cy: 36, r: 3.5 })),
        fila(80, 350, 'Billetera', h('path', { className: 'fa-ill__s', d: 'M46.5 80h8' })),
        fila(124, 550, 'Tarjeta de crédito', h('path', { className: 'fa-ill__s', d: 'M28.5 121.5h26' }))
      ].concat([36, 80, 124].map(function (y, i) {
        return h('g', { key: 'c' + y }, h('circle', { className: 'fa-ill__s', cx: 203.5, cy: y, r: 8.5 }),
          h('path', { className: 'fa-ill__a fa-ill__draw', style: dl(900 + i * 400), pathLength: 100, d: 'M199.5 ' + (y + 0.5) + 'l3 3 5-6' }));
      }));
    },
    // cortado: la escena de la invitación, con el link cortado y la cuenta sin armar
    cortado: function () {
      return [
        h('circle', { key: 'q', className: 'fa-ill__panel', cx: 38.5, cy: 80.5, r: 18 }),
        h('circle', { key: 'c', className: 'fa-ill__s', cx: 38.5, cy: 75.5, r: 4.5 }),
        h('path', { key: 'h', className: 'fa-ill__s', d: 'M29.5 90a9 6.5 0 0 1 18 0' }),
        h('path', { key: 'd', className: 'fa-ill__dash', d: 'M62.5 80.5h9M95.5 80.5h9' }),
        h('path', { key: 'x', className: 'fa-ill__a fa-ill__pop', style: dl(500), d: 'M79 76l9 9M88 76l-9 9' }),
        h('rect', { key: 'p', className: 'fa-ill__soft', x: 112.5, y: 38.5, width: 104, height: 84, rx: 8, strokeDasharray: '4 6' }),
        h('path', { key: 'b', className: 'fa-ill__bar', d: 'M129 59.5h38' }),
        h('rect', { key: 'f', className: 'fa-ill__soft', x: 126.5, y: 73.5, width: 76, height: 30, rx: 6 })];
    },
    // landing (lienzo propio, 400 × 240, no se usa dentro de la app): el mes armándose solo. Un gasto entra y queda confirmado
    landing: function () {
      return [
        h('rect', { key: 'p', className: 'fa-ill__panel', x: 20.5, y: 20.5, width: 359, height: 199, rx: 12 }),
        h('text', { key: 'm', className: 'fa-ill__tm fa-ill__in', x: 44, y: 50 }, 'Diciembre'),
        h('text', { key: 'v', className: 'fa-ill__big fa-ill__in', style: dl(150), x: 44, y: 80 }, formatAmount(1218430, { decimals: 0 })),
        illRing('r', 326, 68, 22, 4, 4, 400, 120),
        h('path', { key: 's', className: 'fa-ill__soft', d: 'M44.5 100.5h311' }),
        h('path', { key: 'd1', className: 'fa-ill__soft', d: 'M44.5 138.5h311M44.5 162.5h311M44.5 186.5h311' }),
        illFila('f1', 126, 'Coto', -48210, 600),
        illFila('f2', 150, 'Vuelo a Bariloche', -82733, 900, '3/6'),
        illFila('f3', 174, 'Fiambrería La Nonna', -9800, 1200),
        illFila('f4', 198, 'Café Tostado', -4600, 1500),
        h('circle', { key: 'ok', className: 'fa-ill__s fa-ill__pop', style: dl(1700), cx: 356, cy: 194, r: 7 }),
        h('path', { key: 'k', className: 'fa-ill__a fa-ill__draw', style: dl(1850), pathLength: 100, d: 'M352.5 194l2.5 2.5 4.5-5' })];
    }
  };
  // lienzos de cada dibujo; los que no están, son de la app (240 × 160)
  var ILL_LIENZO = { landing: [400, 240] };
  // una fila del panel del mes (lienzo de landing): cuota opcional como etiqueta antes del nombre
  function illFila(key, y, label, value, delay, cuota) {
    return h('g', { key: key, className: 'fa-ill__in', style: dl(delay) },
      cuota && h('rect', { className: 'fa-ill__s', x: 44.5, y: y - 9.5, width: 30, height: 18, rx: 4 }),
      cuota && h('text', { className: 'fa-ill__tm', x: 59.5, y: y + 3.5, textAnchor: 'middle' }, cuota),
      h('text', { className: 'fa-ill__t', x: cuota ? 84 : 44, y: y + 4 }, label),
      h('text', { className: 'fa-ill__t', x: 330, y: y + 4, textAnchor: 'end' }, formatAmount(value, { decimals: 0, sign: 'always' })));
  }
  function Illustration(p) {
    var ref = useRef(null);
    var so = useState(false), on = so[0], setOn = so[1];
    useEffect(function () {
      var el = ref.current;
      if (!el || !window.IntersectionObserver) { setOn(true); return; }
      var io = new IntersectionObserver(function (es) { setOn(es[0].isIntersecting); });
      io.observe(el);
      return function () { io.disconnect(); };
    }, []);
    var draw = ILL[p.name];
    if (!draw) return null;
    var lz = ILL_LIENZO[p.name] || [240, 160];
    return h('svg', { ref: ref, className: cx('fa-ill', 'fa-ill--' + p.name, on && p.animate !== false && 'is-on', p.className),
      viewBox: '0 0 ' + lz[0] + ' ' + lz[1], width: p.width || lz[0], height: p.height || lz[1], role: p.label ? 'img' : undefined,
      'aria-label': p.label, 'aria-hidden': p.label ? undefined : true, fill: 'none' }, draw());
  }
  Illustration.names = Object.keys(ILL);

  // Acciones de un vacío: elementos ya armados o datos ({ label, icon, variant, size, onClick, href }).
  function emptyAction(a, i, page) {
    if (!a || React.isValidElement(a)) return a;
    var variant = a.variant || 'secondary', size = a.size || (page ? 'md' : 'sm');
    if (a.href) return h('a', { key: i, href: a.href, className: cx('fa-btn', 'fa-btn--' + variant, 'fa-btn--' + size) },
      a.icon && h(Icon, { name: a.icon, size: size === 'sm' ? 16 : 18 }), a.label);
    return h(Button, { key: i, variant: variant, size: size, icon: a.icon, onClick: a.onClick }, a.label);
  }
  // Vacío o error. En una sección: una línea con su acción, sin dibujo. En una pantalla entera: dibujo, título, bajada y acciones.
  function EmptyState(p) {
    var page = p.size === 'page', err = p.tone === 'error';
    var icon = p.icon || (err && !page ? 'close-circle' : null);
    return h('div', { className: cx('fa-empty', page ? 'fa-empty--page' : 'fa-empty--section', err && 'is-error', !page && icon && 'has-icon', p.className), style: p.style,
      role: err ? 'alert' : undefined },
      page && p.illustration && h(Illustration, { name: p.illustration }),
      page
        ? h(Fragment, null,
          p.title && h('h2', { className: 'fa-empty__title' }, p.title),
          p.children && h('p', { className: 'fa-empty__text' }, p.children))
        : h('p', { className: 'fa-empty__text' },
          icon && h(Icon, { name: icon, size: 18, className: 'fa-empty__icon' }),
          h('span', null, p.title && h('span', { className: 'fa-empty__lead' }, p.title), p.title && p.children ? ' ' : null, p.children)),
      p.actions && h('div', { className: 'fa-empty__actions' }, [].concat(p.actions).map(function (a, i) { return emptyAction(a, i, page); })));
  }
  // Aviso de una línea junto a un dato: precios viejos, una integración que no responde.
  function Notice(p) {
    return h('p', { className: cx('fa-notice', p.tone === 'error' && 'is-error', p.className), style: p.style, role: p.tone === 'error' ? 'alert' : 'status' },
      h(Icon, { name: p.icon || (p.tone === 'error' ? 'close-circle' : 'clock-circle'), size: 16, className: 'fa-notice__icon' }),
      h('span', { className: 'fa-notice__msg' }, p.children || p.message),
      p.action && h('button', { type: 'button', className: 'fa-notice__action', onClick: p.action.onClick }, p.action.label));
  }

  // ---------- Layout ----------
  function Panel(p) {
    return h('section', { className: cx('fa-panel', p.flush && 'is-flush', p.className), style: p.style },
      (p.title || p.action) && h('header', { className: 'fa-panel__head' },
        h('div', null,
          h('h3', { className: 'fa-panel__title' }, p.title),
          p.subtitle && h('p', { className: 'fa-panel__sub' }, p.subtitle)),
        p.action),
      h('div', { className: 'fa-panel__body' }, p.children));
  }
  function AppShell(p) {
    return h('div', { className: cx('fa-shell', p.className), style: p.height ? { height: p.height + 'px' } : undefined },
      p.sidebar,
      h(ScrollArea, { as: 'main', className: 'fa-shell__main', viewportClassName: 'fa-shell__vp', fade: 'bottom' },
        (p.title || p.actions) && h('header', { className: 'fa-shell__head' },
          h('div', null,
            p.eyebrow && h('div', { className: 'fa-shell__eyebrow' }, p.eyebrow),
            h('h1', { className: 'fa-shell__title' }, p.title)),
          h('div', { className: 'fa-shell__actions' }, p.actions)),
        h('div', { className: 'fa-shell__body' }, p.children)));
  }

  var api = {
    Logo: Logo, Mark: Mark, Icon: Icon, Brand: Brand, Amount: Amount, Stat: Stat, Button: Button,
    TextField: TextField, AmountInput: AmountInput, Select: Select, FieldPair: FieldPair, DatePicker: DatePicker, MonthPicker: MonthPicker, Toggle: Toggle, CheckTile: CheckTile, CopyField: CopyField, useCopy: useCopy, ThemeToggle: ThemeToggle,
    Steps: Steps, Connection: Connection,
    Chip: Chip, Tabs: Tabs, Sidebar: Sidebar, CommandMenu: CommandMenu,
    Table: Table, LineChart: LineChart, BarChart: BarChart, RingChart: RingChart,
    Modal: Modal, Sheet: Sheet, Section: Section, Details: Details, Toast: Toast, Toaster: Toaster, Skeleton: Skeleton, Loading: Loading, EmptyState: EmptyState, Notice: Notice, Illustration: Illustration, Panel: Panel, ScrollArea: ScrollArea, AppShell: AppShell,
    formatAmount: formatAmount, formatCompact: formatCompact, parseAmount: parseAR,
    icons: Object.keys(ICONS),
    brands: Object.keys(BRANDS).map(function (k) { return { id: k, name: BRANDS[k].n, group: BRANDS[k].g }; })
  };
  window.Financitapp = Object.assign(window.Financitapp || {}, api);
})();
