import { cursorEn, esCuenta, formatear, resolver } from "../ds/cuenta";
import { MINUS, NB, parseAmount, splitNumber } from "../ds/format";
import type { Theme } from "../tema";

// Lo que se toca en la landing, sin React: el HTML ya viene escrito (`Marcado.tsx`) y esto lo despierta. Lo usan la
// landing suelta (`main.ts`) y la de adentro de la app (`pages/Landing.tsx`).

export interface Afuera {
  /** Cambia el tema y lo guarda. `desde`: el botón, para abrir el tema nuevo en círculo. */
  tema: (t: Theme, desde: HTMLElement) => void;
  /** Dentro de la app, «Entrar» navega sin recargar. Sin esto es un link común. */
  entrar?: () => void;
}

/** Lo que vale lo escrito en el campo, que también es calculadora. null si no dice un número. */
export function valorDe(texto: string): number | null {
  if (!esCuenta(texto)) return parseAmount(texto);
  const r = resolver(texto, 2);
  return r === null || r.startsWith("-") ? null : Number.parseFloat(r);
}

/** «38.600,00» en sus dos partes: los centavos van más chicos. */
export function partes(v: number): [string, string] {
  const p = splitNumber(v, 2);
  return [(p.neg ? MINUS + NB : "") + p.int, `,${p.dec}`];
}

const centavos = (texto: string) => {
  const s = document.createElement("span");
  s.className = "fa-cents";
  s.textContent = texto;
  return s;
};

export function activarLanding(raiz: HTMLElement, afuera: Afuera): () => void {
  const fin = new AbortController();
  const alPasar = { signal: fin.signal };
  const todos = (que: string) => [...raiz.querySelectorAll<HTMLElement>(`[data-lnd="${que}"]`)];
  const uno = (que: string) => todos(que)[0];

  // ---- el tema: el dibujo lo da el CSS según `data-theme`; acá, lo que se lee y el cambio
  const toggle = raiz.querySelector<HTMLElement>(".fa-theme");
  const html = document.documentElement;
  const oscuro = () => html.getAttribute("data-theme") === "dark";
  const leerTema = () => toggle?.setAttribute("aria-checked", String(oscuro()));
  leerTema();
  const cambios = new MutationObserver(leerTema);
  cambios.observe(html, { attributeFilter: ["data-theme"] });
  toggle?.addEventListener(
    "click",
    () => afuera.tema(oscuro() ? "light" : "dark", toggle),
    alPasar,
  );

  // ---- los seis meses: pasar, tocar o llegar con Tab abre uno
  const meses = todos("mes");
  const cuando = uno("cuando");
  const queda = uno("queda");
  function abrir(mes: HTMLElement) {
    if (mes.classList.contains("is-on")) return;
    for (const m of meses) {
      m.classList.toggle("is-on", m === mes);
      m.setAttribute("aria-pressed", String(m === mes));
    }
    if (cuando) cuando.textContent = mes.dataset.cuando ?? "";
    if (queda) queda.textContent = mes.dataset.queda ?? "";
  }
  for (const m of meses) {
    m.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && abrir(m), alPasar);
    m.addEventListener("focus", () => abrir(m), alPasar);
    // en Safari un botón no toma el foco al tocarlo
    m.addEventListener("click", () => abrir(m), alPasar);
  }

  // ---- lo compartido: el total que escribís y tu mitad
  const caja = uno("total");
  const campo = caja?.querySelector("input");
  const espejo = caja?.querySelector(".fa-amountinput__mirror");
  const parte = uno("parte")?.querySelector(".fa-amount");
  if (campo && espejo && parte) {
    const total = campo;
    const dibujar = () => {
      const v = valorDe(total.value);
      const [entero, dec] = partes((v ?? 0) / 2);
      parte.replaceChildren(`$${NB}${entero}`, centavos(dec));
    };
    /** Al salir queda el número con sus centavos, o el resultado de la cuenta. */
    const cerrar = () => {
      const v = valorDe(total.value);
      const [entero, dec] = v === null ? [total.value, ""] : partes(v);
      total.value = entero + dec;
      espejo.replaceChildren(entero || "0", centavos(dec || (entero ? "" : ",00")));
      dibujar();
    };
    total.addEventListener(
      "input",
      () => {
        const crudo = total.value;
        const cursor = cursorEn(crudo, total.selectionStart ?? crudo.length);
        total.value = formatear(crudo);
        total.setSelectionRange(cursor, cursor);
        dibujar();
      },
      alPasar,
    );
    total.addEventListener("blur", cerrar, alPasar);
    total.addEventListener("keydown", (e) => e.key === "Enter" && total.blur(), alPasar);
    cerrar(); // al volver atrás, el navegador puede traer lo que habías escrito
  }

  // ---- las inversiones, en pesos o en dólares
  const inversiones = uno("inversiones");
  const tabs = [...(inversiones?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
  const montos = [...(inversiones?.querySelectorAll<HTMLElement>("[data-moneda]") ?? [])];
  function elegir(i: number) {
    tabs.forEach((t, j) => {
      t.classList.toggle("is-on", i === j);
      t.setAttribute("aria-selected", String(i === j));
      t.tabIndex = i === j ? 0 : -1;
    });
    montos.forEach((m, j) => {
      m.hidden = i !== j;
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => elegir(i), alPasar);
    t.addEventListener(
      "keydown",
      (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const j = (i + 1) % tabs.length; // son dos: para cualquier lado es la otra
        elegir(j);
        tabs[j]?.focus();
      },
      alPasar,
    );
  });

  // ---- los links
  const { entrar } = afuera;
  if (entrar)
    for (const a of todos("entrar"))
      a.addEventListener(
        "click",
        (e) => {
          // con Ctrl, Cmd o la rueda se abre en otra pestaña, como cualquier link
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          entrar();
        },
        alPasar,
      );
  uno("arriba")?.addEventListener(
    "click",
    (e) => {
      e.preventDefault();
      raiz.scrollIntoView();
    },
    alPasar,
  );

  return () => {
    fin.abort();
    cambios.disconnect();
  };
}
