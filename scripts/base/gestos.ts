/**
 * Las tabs que se deslizan, con el dedo: toques de verdad (los que manda Chrome al hacer de teléfono) sobre lo del grupo, con
 * paneles de alto muy distinto, y sobre las del Catálogo. Cada gesto tiene que terminar en una tab, con el alto de su
 * panel y sin nada corrido por el navegador; mientras el dedo está apoyado no puede cambiar ni la tab ni lo que se alcanza.
 */
import type { PGlite } from "@electric-sql/pglite";
import { mesDe } from "../../src/domain";
import { idDe, OTRA, UNA } from "./sembrar";

const HOY = new Intl.DateTimeFormat("sv", { dateStyle: "short" }).format(new Date());

/** El grupo de Vera y Nico, ya armado: 26 gastos en el Daily y uno del mes. */
export async function sembrarGestos(db: PGlite) {
  await db.exec("begin");
  await db.query("select set_config('request.jwt.claims', $1, true)", [
    JSON.stringify({ sub: UNA }),
  ]);
  await db.exec("set local role authenticated");
  const { rows } = await db.query<{ g: string }>("select public.crear_grupo($1, $2, $3) as g", [
    "Casa",
    idDe(UNA, 1),
    mesDe(HOY),
  ]);
  const g = rows[0]?.g;
  const m = await db.query<{ id: string; usuario_id: string }>(
    "select id, usuario_id from public.miembros where grupo_id = $1",
    [g],
  );
  const de = (u: string) => m.rows.find((x) => x.usuario_id === u)?.id;
  const partes = JSON.stringify(
    [UNA, OTRA].map((u) => ({ miembro: de(u), monto: "5000.00", solo: null })),
  );
  for (let i = 0; i < 27; i++)
    await db.query(
      "select public.guardar_gasto($1,$2,null,$3,$4,null,'10000','ARS',$5,$6,$7,$8::text::jsonb,null,null,null,null,true,1)",
      [
        ...[idDe(UNA, 500 + i), g, i ? `Gasto ${i}` : "Cena", HOY, de(i ? UNA : OTRA)],
        ...[mesDe(HOY), i > 0, partes],
      ],
    );
  await db.exec("commit");
}

interface Herramientas {
  en: (method: string, params?: object) => Promise<{ result?: { value?: unknown } }>;
  dormir: (ms: number) => Promise<unknown>;
  ir: (ruta: string) => Promise<void>;
  foto: (nombre: string) => Promise<void>;
}
interface Estado {
  /** Por dónde va la caja: 0 la primera tab, 1 la segunda. */
  va: number;
  elegida: number;
  /** Los paneles que se alcanzan. */
  alcanza: number[];
  /** Lo que scrolleó el navegador por su cuenta: siempre 0. */
  scroll: number;
  alto: number;
  altoDelPanel: number;
  /** Lo que cambió con el dedo apoyado. */
  mal: string[];
}

/** Lo que mira la prueba, adentro de la página. */
const MIRAR = (id: string) => `(() => {
  const caja = document.getElementById(${JSON.stringify(id)});
  const via = caja.querySelector(":scope > .fa-swipe__via") ?? caja;
  const tabs = [...document.querySelectorAll("[role=tablist]")]
    .filter((t) => t.compareDocumentPosition(caja) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1);
  let hoja;
  let arriba = 0;
  // la fila de tabs a la vista, con el panel abajo
  for (let e = caja.parentElement; e; e = e.parentElement)
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) {
      e.scrollTop += tabs.getBoundingClientRect().y - 220;
      hoja = e;
      arriba = e.scrollTop;
      break;
    }
  const g = (window.__g = { dedos: 0, mal: [] });
  const cual = () => [...tabs.children].filter((x) => x.role === "tab" || x.getAttribute("role") === "tab")
    .findIndex((x) => x.getAttribute("aria-selected") === "true");
  const alcanza = () => [...via.children].flatMap((x, i) => (x.inert ? [] : [i]));
  const donde = () => -new DOMMatrix(getComputedStyle(via).transform).e / via.getBoundingClientRect().width;
  let antes = "";
  const como = () => cual() + " / " + alcanza().join();
  const toque = (e) => {
    const adentro = [...e.touches].filter((t) => via.contains(t.target)).length;
    if (adentro && !g.dedos) antes = como();
    g.dedos = adentro;
  };
  for (const t of ["touchstart", "touchend", "touchcancel"]) document.addEventListener(t, toque, { capture: true, passive: true });
  const cuadro = () => {
    if (g.dedos) {
      const va = donde();
      const a = Number(tabs.querySelector("[role=tab]").style.getPropertyValue("--a"));
      if (Math.abs(a - Math.min(1, Math.max(0, 1 - va))) > 0.05) g.mal.push("el indicador va por " + a + " y el panel por " + va.toFixed(2));
    }
    if (g.dedos && como() !== antes) { g.mal.push("con el dedo apoyado pasó de " + antes + " a " + como()); antes = como(); }
    requestAnimationFrame(cuadro);
  };
  cuadro();
  g.leer = () => ({
    va: donde(),
    elegida: cual(),
    alcanza: alcanza(),
    scroll: via.scrollLeft + caja.scrollLeft,
    alto: caja.getBoundingClientRect().height,
    altoDelPanel: via.children[cual()].getBoundingClientRect().height,
    mal: g.mal.splice(0),
  });
  g.arriba = () => { if (hoja) hoja.scrollTop = arriba; };
  g.donde = () => {
    const r = caja.getBoundingClientRect();
    const f = tabs.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, fila: f.y + f.height / 2 };
  };
  return true;
})()`;

/** Dónde hay paneles que se deslizan: la pantalla, el id de la caja, su nombre y cuántas tabs tiene. */
export const DONDE = [
  ["/compartido/nico", "partes-del-grupo", "Grupo", 2],
  ["/ds", "ds-paneles", "Catálogo", 3],
] as const;

/** Leer la página y tocarla con un dedo. */
async function conElDedo(h: Herramientas) {
  const leer = async <T>(js: string) =>
    (await h.en("Runtime.evaluate", { expression: js, returnByValue: true })).result?.value as T;
  await h.en("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const tocar = (type: string, x?: number, y?: number) =>
    h.en("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x: Math.round(x), y: Math.round(y ?? 0) }],
    });
  /** Baja el dedo en `x, y` y lo lleva por cada tramo: hasta dónde (desde donde bajó), en cuántos ms, y cuánto se queda. */
  async function dedo(
    x: number,
    y: number,
    tramos: [dx: number, dy: number, ms: number, espera?: number][],
    fin: "touchEnd" | "touchCancel" = "touchEnd",
  ) {
    await tocar("touchStart", x, y);
    let [ax, ay] = [0, 0];
    for (const [dx, dy, ms, espera] of tramos) {
      const pasos = Math.max(2, Math.round(ms / 16));
      for (let i = 1; i <= pasos; i++) {
        await tocar(
          "touchMove",
          x + ax + ((dx - ax) * i) / pasos,
          y + ay + ((dy - ay) * i) / pasos,
        );
        await h.dormir(ms / pasos);
      }
      [ax, ay] = [dx, dy];
      if (espera) await h.dormir(espera);
    }
    await tocar(fin);
  }
  return { leer, dedo };
}

export async function probarGestos(
  h: Herramientas,
  [ruta, id, donde, nTabs]: (typeof DONDE)[number],
): Promise<string[]> {
  const mal: string[] = [];
  const { leer, dedo } = await conElDedo(h);

  await h.ir(ruta);
  for (let i = 0; i < 60; i++) {
    if (await leer(`!!document.getElementById(${JSON.stringify(id)})`)) break;
    await h.dormir(100);
  }
  await h.dormir(300);
  await leer(MIRAR(id));
  await h.dormir(200);
  const p = await leer<{ x: number; y: number; w: number; fila: number }>("__g.donde()");
  const y = p.y + 40;
  const der = p.x + p.w - 30;
  const izq = p.x + 30;
  const w = p.w;

  /** Hasta que no se mueva más, y ahí se mira. `en`: en qué tab tiene que quedar. */
  async function termina(que: string, en?: number) {
    let e = await leer<Estado>("__g.leer()");
    const conDedo = [...e.mal];
    for (let i = 0, igual = 0; i < 30 && igual < 5; i++) {
      await h.dormir(80);
      const otro = await leer<Estado>("__g.leer()");
      conDedo.push(...otro.mal);
      igual =
        JSON.stringify({ ...otro, mal: 0 }) === JSON.stringify({ ...e, mal: 0 }) ? igual + 1 : 0;
      e = otro;
    }
    const fallas = [
      Math.abs(e.va - e.elegida) > 0.01 && `quedó en ${e.va.toFixed(2)} con la tab ${e.elegida}`,
      e.alcanza.join() !== String(e.elegida) && `se alcanza ${e.alcanza.join()}`,
      e.scroll !== 0 && `el navegador lo corrió ${e.scroll} px`,
      Math.abs(e.alto - e.altoDelPanel) > 1 && `mide ${e.alto} y el panel ${e.altoDelPanel}`,
      en !== undefined && e.elegida !== en && `quedó en la tab ${e.elegida} y era la ${en}`,
      ...conDedo,
    ].filter(Boolean);
    console.log(
      `${fallas.length ? "✗" : "✓"} ${donde}: ${que}${fallas.length ? `: ${fallas.join("; ")}` : ""}`,
    );
    mal.push(...fallas.map((f) => `${donde}, ${que}: ${f}`));
    if (fallas.length) await h.foto(`${donde}_${que}`.replace(/[^a-zA-Zá-ú]+/g, "_"));
  }
  /** La primera tab, tocándola. */
  async function volver() {
    await leer("__g.arriba()");
    await dedo(p.x + w / nTabs / 2, p.fila, []);
    for (let i = 0; i < 20; i++) {
      await h.dormir(60);
      const e = await leer<Estado>("__g.leer()");
      if (e.elegida === 0 && e.va < 0.01) break;
    }
    await h.dormir(120);
  }
  const tab = (i: number) => p.x + (w / nTabs) * (i + 0.5);

  await dedo(der, y, [[-w * 0.6, 0, 120]]);
  await termina("tirón rápido", 1);
  await dedo(izq, y, [[w * 0.6, 0, 120]]);
  await termina("tirón de vuelta", 0);
  await dedo(der, y, [[-w * 0.8, 0, 900]]);
  await termina("lento", 1);
  await volver();
  await dedo(der, y, [[-w * 0.65, 0, 300, 500]]);
  await termina("pasada la mitad y quieto con el dedo apoyado", 1);
  await volver();
  await dedo(der, y, [[-w * 0.3, 0, 300, 500]]);
  await termina("antes de la mitad y quieto con el dedo apoyado", 0);
  await dedo(der, y, [
    [-w * 0.7, 0, 250, 300],
    [-w * 0.2, 0, 250, 300],
    [-w * 0.75, 0, 250, 300],
  ]);
  await termina("yendo y viniendo, con pausas", 1);
  await volver();
  await dedo(der, y, [
    [-w * 0.7, 0, 250, 300],
    [-8, 0, 300, 300],
  ]);
  await termina("va y se arrepiente", 0);
  await dedo(der, y, [
    [-w * 0.45, 0, 200, 60],
    [-w * 0.45, -160, 250],
  ]);
  await termina("de costado y después para arriba");
  await volver();
  await dedo(der, y, [[-w * 0.55, 0, 200, 150]], "touchCancel");
  await termina("el sistema corta el toque");
  await volver();
  await dedo(der, y, [[-w * 0.5, 0, 90]]);
  await h.dormir(70);
  await dedo(izq, y, [[w * 0.5, 0, 90]]);
  await termina("dos seguidos, ida y vuelta");
  await volver();
  await dedo(der, y, [[-w * 0.5, 0, 90]]);
  await h.dormir(70);
  await dedo(tab(0), p.fila, []);
  await termina("toca la primera mientras se mueve", 0);
  await dedo(tab(1), p.fila, []);
  await h.dormir(120);
  await dedo(izq, y, [[w * 0.3, 0, 120, 250]]);
  await termina("toca una tab y agarra el panel en el camino");
  await volver();
  await dedo(tab(1), p.fila, []);
  await h.dormir(100);
  await dedo(tab(0), p.fila, []);
  await termina("toca una y enseguida la otra", 0);
  await dedo(der, p.fila, [[-w * 0.6, 0, 200, 200]]);
  await termina("arrastra desde las tabs", 1);
  await dedo(izq, p.fila, [[w * 0.3, 0, 60]]);
  await termina("tirón desde las tabs", 0);
  await dedo(der, p.fila, [[-w * 0.5, 0, 120]]);
  await h.dormir(60);
  await dedo(der, y, [[-w * 0.1, 0, 60, 300]]);
  await termina("arrastra desde las tabs y agarra el panel en el camino");
  await volver();
  await dedo(der, p.fila, [[-w * 0.45, 0, 150, 60]], "touchCancel");
  await termina("el sistema corta el arrastre de las tabs");
  await volver();

  /** Sin el fin del toque: la página no se entera de que se levantó el dedo, y el que sigue lo resuelve. */
  await leer(
    `(() => { const no = (e) => e.stopImmediatePropagation(); for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, no, { capture: true });
      __g.oir = () => { for (const t of ["pointerup", "pointercancel"]) window.removeEventListener(t, no, { capture: true }); }; })()`,
  );
  await dedo(der, y, [[-w * 0.4, 0, 200, 100]]);
  await leer("__g.oir()");
  await dedo(p.x + w / 2, y, [[0, 0, 40]]);
  await termina("se perdió el fin de un toque", 0);
  await volver();
  await dedo(der, y, [[-w * 0.5, -w * 0.3, 150]]);
  await termina("en diagonal, más de costado", 1);
  await volver();
  await dedo(der, y + 60, [[-w * 0.2, -w * 0.4, 150]]);
  await termina("en diagonal, más para arriba", 0);
  await volver();

  /** Lo mismo con el mouse. */
  async function mouse(x: number, dx: number, ms: number, espera = 0) {
    const en = (type: string, a: number) =>
      h.en("Input.dispatchMouseEvent", {
        type,
        x: a,
        y,
        button: "left",
        buttons: 1,
        clickCount: 1,
      });
    await en("mousePressed", x);
    const pasos = Math.max(2, Math.round(ms / 16));
    for (let i = 1; i <= pasos; i++) {
      await en("mouseMoved", x + (dx * i) / pasos);
      await h.dormir(ms / pasos);
    }
    await h.dormir(espera);
    await en("mouseReleased", x + dx);
  }
  await mouse(der, -w * 0.7, 200, 150);
  await termina("con el mouse", 1);
  await mouse(izq, w * 0.3, 80);
  await termina("tirón con el mouse", 0);
  await mouse(der, -w * 0.3, 200, 200);
  await termina("con el mouse, sin llegar a la mitad", 0);

  return mal;
}

/**
 * Un panel se cierra arrastrándolo para abajo: abre el de cargar en el grupo y prueba qué lo cierra y qué no. Al cerrarse
 * tiene que irse del todo, y al volver no puede quedar corrido.
 */
export async function probarPanel(h: Herramientas): Promise<string[]> {
  const mal: string[] = [];
  const { leer, dedo } = await conElDedo(h);
  await h.ir("/compartido/nico");
  const CAJA = `(() => { const p = document.querySelector(".fa-sheet"); if (!p) return null; const r = p.getBoundingClientRect();
    return { y: r.y, w: r.width, alto: r.height, velo: getComputedStyle(p.parentElement.querySelector(".fa-scrim")).opacity,
      scroll: p.querySelector(".fa-sheet__body").scrollTop }; })()`;
  type Caja = { y: number; w: number; alto: number; velo: string; scroll: number } | null;
  async function abrir(): Promise<NonNullable<Caja>> {
    for (let i = 0; i < 40; i++) {
      if (!(await leer<Caja>(CAJA))) await leer('document.querySelector(".fa-fab")?.click()');
      await h.dormir(i ? 100 : 700);
      const c = await leer<Caja>(CAJA);
      if (c) {
        // hasta que termina de subir: con la compu ocupada tarda más
        let era = c.y;
        for (let quieto = 0, n = 0; quieto < 3 && n < 30; n++) {
          await h.dormir(200);
          const y = (await leer<Caja>(CAJA))?.y ?? era;
          quieto = y === era ? quieto + 1 : 0;
          era = y;
        }
        // sin el foco en un campo: el dedo que arranca donde se escribe no arrastra
        await leer("document.activeElement?.blur()");
        return (await leer<Caja>(CAJA)) ?? c;
      }
    }
    throw new Error("no abrió el panel");
  }
  async function prueba(
    que: string,
    seVa: boolean,
    gesto: (c: NonNullable<Caja>) => Promise<unknown>,
  ) {
    const antes = await abrir();
    await gesto(antes);
    await h.dormir(700);
    const c = await leer<Caja>(CAJA);
    const falla = seVa
      ? c && "quedó abierto"
      : !c
        ? "se cerró"
        : (Math.abs(c.y - antes.y) > 0.5 || c.velo !== "1") && `quedó en ${c.y}, velo ${c.velo}`;
    console.log(`${falla ? "✗" : "✓"} Panel: ${que}${falla ? `: ${falla}` : ""}`);
    if (falla) {
      mal.push(`Panel, ${que}: ${falla}`);
      await h.foto(`Panel_${que}`.replace(/[^a-zA-Zá-ú]+/g, "_"));
    }
  }
  // con el panel abierto, la pantalla ya cargó
  await abrir();
  // con máscara en la hoja, iOS no ve la barra de arriba y le dibuja encima su difuminado (shell.css, .borde-ios)
  const mascara = await leer<string | null>(`(() => {
    for (let e = document.querySelector(".tope"); e; e = e.parentElement)
      if (getComputedStyle(e).maskImage !== "none") return e.className;
    return document.querySelector(".tope") ? null : "no está";
  })()`);
  console.log(
    `${mascara ? "✗" : "✓"} Barra de arriba: sin máscara${mascara ? `: ${mascara}` : ""}`,
  );
  if (mascara) mal.push(`Barra de arriba, con máscara: ${mascara}`);

  // en el teléfono no hay barra de scroll, tampoco adentro del panel
  const scroll = await leer<string>(`[...document.querySelectorAll("*")].filter((e) => {
    const s = getComputedStyle(e);
    return e.matches(".fa-scroll__bar") ? s.display !== "none" : s.scrollbarWidth !== "none";
  }).map((e) => e.className || e.tagName).slice(0, 3).join(", ")`);
  console.log(`${scroll ? "✗" : "✓"} Sin barra de scroll${scroll ? `: ${scroll}` : ""}`);
  if (scroll) mal.push(`Con barra de scroll: ${scroll}`);

  const barra = (c: NonNullable<Caja>) => [c.w / 2, c.y + 20] as const;
  // debajo de las tabs (Gasto / Pago): esas sí se deslizan de costado
  const cuerpo = (c: NonNullable<Caja>) => [c.w / 2, c.y + 115] as const;

  await prueba("poco y despacio vuelve", false, (c) => dedo(...barra(c), [[0, 90, 300, 200]]));
  await prueba("va y se arrepiente", false, (c) =>
    dedo(...barra(c), [
      [0, c.alto * 0.6, 300, 100],
      [0, 20, 200],
    ]),
  );
  await prueba("de costado no lo mueve", false, (c) => dedo(...cuerpo(c), [[-120, 30, 150]]));
  await prueba("el sistema corta el toque", false, (c) =>
    dedo(...barra(c), [[0, c.alto * 0.6, 300]], "touchCancel"),
  );
  await prueba("con el contenido scrolleado, scrollea", false, async (c) => {
    await leer('document.querySelector(".fa-sheet__body").scrollTop = 150');
    await dedo(...cuerpo(c), [[0, 120, 150]]);
  });
  await leer('document.querySelector(".fa-sheet__body").scrollTop = 0');
  const c = await abrir();
  const medio = dedo(...barra(c), [[0, 180, 200, 500]]);
  await h.dormir(450);
  await h.foto("Panel_a_mitad_de_camino");
  await medio;
  await prueba("pasado un tercio se cierra", true, (x) =>
    dedo(...barra(x), [[0, x.alto * 0.5, 400, 200]]),
  );
  await prueba("con un tirón se cierra", true, (x) => dedo(...barra(x), [[0, 200, 90]]));
  await prueba("desde el contenido, también", true, (x) => dedo(...cuerpo(x), [[0, 220, 90]]));
  await prueba("después de cerrarlo abre bien y la cruz lo cierra", true, () =>
    leer('document.querySelector(".fa-sheet__bar button").click()'),
  );
  // la barra de arriba con la lista por debajo, para mirarla
  await leer('document.querySelector(".hoja > .fa-scroll__vp").scrollTop = 190');
  await h.dormir(300);
  await h.foto("Barra_de_arriba_scrolleada");
  return mal;
}
