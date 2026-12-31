/**
 * El grupo en el navegador, sobre la base local y con dos cuentas de muestra: una lo arma, las dos cargan, cambian, borran y
 * deshacen, y después de cada paso se mira que las dos vean el mismo saldo, dado vuelta. También Confirmaciones con un gasto
 * repetido, un pago, la papelera, el historial y las pantallas que muestran una fila del grupo.
 */
import type { PGlite } from "@electric-sql/pglite";
import { mesDe, sumarMeses } from "../../src/domain";
import { CONTROL_DE_GRUPOS } from "./grupo";
import { idDe, OTRA, UNA } from "./sembrar";

const HOY = new Intl.DateTimeFormat("sv", { dateStyle: "short" }).format(new Date());
const MES = mesDe(HOY);
/** El dólar de la prueba, guardado y en vivo. */
export const DOLAR = 1500;

/** Vera administra e invitó a Nico. Nico no tiene tarjetas, como quien recién crea su cuenta. */
export async function sembrarElGrupo(db: PGlite) {
  for (const [u, nombre] of [
    [UNA, "Vera"],
    [OTRA, "Nico"],
  ] as const) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [
      u,
      `${nombre.toLowerCase()}@ejemplo.test`,
    ]);
    await db.query("update public.perfiles set nombre = $2 where id = $1", [u, nombre]);
  }
  const poner = (tabla: string, fila: Record<string, unknown>) => {
    const c = Object.keys(fila);
    return db.query(
      `insert into public.${tabla} (${c.join(", ")}) values (${c.map((_, i) => `$${i + 1}`).join(", ")})`,
      Object.values(fila),
    );
  };
  await poner("personas", { id: idDe(UNA, 1), owner_id: UNA, nombre: "Nico", cuenta: "propia" });
  await poner("invitaciones", {
    owner_id: UNA,
    persona_id: idDe(UNA, 1),
    mail: "nico@ejemplo.test",
    usuario_id: OTRA,
    usada_at: "2026-12-20T00:00:00Z",
    vence_at: "2026-12-27T00:00:00Z",
  });
  const medios = [
    [UNA, 2, "Santander", "debito", "Santander", null, null],
    [UNA, 3, "Visa Santander", "credito", "Santander", 24, 5],
    [UNA, 4, "Efectivo", "efectivo", null, null, null],
    [OTRA, 2, "Mercado Pago", "saldo", "Mercado Pago", null, null],
  ] as const;
  for (const [
    i,
    [owner_id, n, nombre, tipo, banco, dia_cierre, dia_vencimiento],
  ] of medios.entries())
    await poner("medios_de_pago", {
      id: idDe(owner_id, n),
      owner_id,
      nombre,
      tipo,
      banco,
      dia_cierre,
      dia_vencimiento,
      orden: i,
    });
  await poner("cotizaciones", {
    tipo: "mep",
    de: "USD",
    a: "ARS",
    fecha: HOY,
    tasa: DOLAR,
    fuente: "prueba",
  });
}

interface Cuenta {
  nombre: string;
  leer: (js: string) => Promise<unknown>;
  escribir: (texto: string) => Promise<void>;
  tocar: (selector: string, texto: string) => Promise<void>;
  foto: (nombre: string) => Promise<void>;
  ir: (ruta: string) => Promise<void>;
  tecla: (key: string, code: string, n: number) => Promise<void>;
  fallas: string[];
}
interface Herramientas {
  db: PGlite;
  dormir: (ms: number) => Promise<unknown>;
  enTelefono: boolean;
  abrirComo: (usuario: string) => Promise<Omit<Cuenta, "nombre">>;
}

export async function circuitoDeGrupo(h: Herramientas): Promise<string[]> {
  const mal: string[] = [];
  const { db, dormir } = h;
  const vera: Cuenta = { nombre: "Vera", ...(await h.abrirComo(UNA)) };
  const nico: Cuenta = { nombre: "Nico", ...(await h.abrirComo(OTRA)) };
  const CON = { Vera: "/compartido/nico", Nico: "/compartido/vera" } as Record<string, string>;

  const decir = (bien: boolean, que: string) => {
    console.log(`${bien ? "✓" : "✗"} ${que}`);
    if (!bien) mal.push(que);
  };
  const ver = async (t: Cuenta, texto: string, esta = true) => {
    let hay = false;
    for (let i = 0; i < 12 && hay !== esta; i++) {
      if (i) await dormir(150);
      hay = !!(await t.leer(`document.body.innerText.includes(${JSON.stringify(texto)})`));
      if (!esta && !hay) break;
    }
    decir(hay === esta, `${t.nombre} ${esta ? "ve" : "no ve"} «${texto}»`);
  };
  /** El foco en un campo del panel o el modal por su etiqueta, con lo escrito marcado. */
  const campo = async (t: Cuenta, label: string, texto: string) => {
    const hay = await t.leer(`(() => {
      const l = [...document.querySelectorAll(".fa-sheet label, .fa-modal label")]
        .filter((x) => x.innerText.trim().startsWith(${JSON.stringify(label)})).at(-1);
      const c = l?.control ?? l?.parentElement?.querySelector("input");
      if (!c) return false;
      c.focus(); c.select?.();
      return true;
    })()`);
    if (!hay) throw new Error(`${t.nombre}: no está el campo «${label}»`);
    await t.escribir(texto);
  };
  /** Abre la lista de un `Select` por su etiqueta y elige una opción. */
  const elegir = async (t: Cuenta, label: string, opcion: string) => {
    await t.leer(`(() => {
      const f = [...document.querySelectorAll(".fa-sheet .fa-field, .fa-modal .fa-field, .fa-sheet .fa-fieldpair > *")]
        .filter((x) => x.innerText.trim().startsWith(${JSON.stringify(label)})).at(-1);
      document.querySelectorAll("[data-elegir]").forEach((x) => x.removeAttribute("data-elegir"));
      f?.querySelector(".fa-select__trigger")?.setAttribute("data-elegir", "");
    })()`);
    await t.tocar("[data-elegir]", "");
    await t.tocar("[role=option]", opcion);
  };
  const saldo = async (t: Cuenta) => {
    await t.ir(CON[t.nombre] ?? "/");
    return String(await t.leer(`document.querySelector(".grupo-saldo")?.innerText ?? ""`))
      .split("\n")
      .slice(0, 2)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  };
  /** Los dos ven el mismo número, uno a favor y el otro en contra, y la base cierra. */
  const cuadra = async (cuando: string, monto: string, debe: "Vera" | "Nico" | null) => {
    const [v, n] = await Promise.all([saldo(vera), saldo(nico)]);
    const plata = (s: string) => s.replace(/^.*?\$/, "").replace(/\s/g, "");
    const lado = (s: string) =>
      /te debe/i.test(s) ? "favor" : /deb[ée]s/i.test(s) ? "contra" : "a mano";
    const bien =
      plata(v) === plata(n) &&
      plata(v).startsWith(monto) &&
      lado(v) === (debe === "Nico" ? "favor" : debe === "Vera" ? "contra" : "a mano") &&
      lado(n) === (debe === "Vera" ? "favor" : debe === "Nico" ? "contra" : "a mano");
    const { rows } = await db.query(CONTROL_DE_GRUPOS);
    decir(
      bien && !rows.length,
      `${cuando}: Vera «${v}», Nico «${n}»${rows.length ? ", la base no cierra" : ""}`,
    );
  };
  /** Hasta que el panel esté y deje de moverse: en el teléfono sube desde abajo. */
  const quieto = async (t: Cuenta) => {
    let antes = "";
    for (let i = 0; i < 30; i++) {
      await dormir(90);
      const donde = String(
        await t.leer(`(() => {
          const r = [...document.querySelectorAll(".fa-sheet")].at(-1)?.getBoundingClientRect();
          return r ? r.x + " " + r.y + " " + r.height : "";
        })()`),
      );
      if (donde && donde === antes) return;
      antes = donde;
    }
  };
  const cargar = async (t: Cuenta) => {
    await t.tecla("n", "KeyN", 78);
    await quieto(t);
  };
  const guardar = async (t: Cuenta) => {
    await t.tocar(".fa-sheet button", "Guardar");
    await dormir(450);
  };
  const FILA = h.enTelefono ? ".grupo-item" : "tbody tr";
  const abrir = async (t: Cuenta, nombre: string) => {
    const hay = await t.leer(`(() => {
      const f = [...document.querySelectorAll(${JSON.stringify(FILA)})].find((x) => x.innerText.includes(${JSON.stringify(nombre)}));
      f?.scrollIntoView({ block: "center", inline: "center" });
      f?.click();
      return !!f;
    })()`);
    if (!hay) throw new Error(`${t.nombre}: no está la fila «${nombre}»`);
    await quieto(t);
  };
  const deshacer = async (t: Cuenta) => {
    await t.tocar("button", "Deshacer");
    await dormir(450);
  };

  // ---- armar el grupo ----
  await vera.ir("/compartido/nico");
  await ver(vera, "Nico ya tiene su cuenta");
  await vera.foto("01_ofrecer");
  // sin grupo todavía, la cuenta la lleva sola: también ahí se carga un pago
  await vera.tocar(".fa-fab", "Cargar movimiento");
  await quieto(vera);
  await vera.tocar(".fa-sheet [role=tab]", "Pago");
  await quieto(vera);
  await vera.foto("01b_pago_sin_grupo");
  await ver(vera, "Nico te pagó");
  await vera.tocar(".fa-sheet button", "Cancelar");
  await quieto(vera);
  await vera.tocar("button", "Armar el grupo");
  await vera.foto("02_armar");
  await vera.tocar(".fa-modal button", "Armar el grupo");
  await dormir(700);
  await ver(vera, "El grupo con Nico está en cero");
  await vera.foto("03_vacio");
  await nico.ir("/compartido/vera");
  await ver(nico, "El grupo con Vera está en cero");
  await nico.foto("04_vacio_del_otro");
  await nico.leer(`localStorage.setItem("fa-theme", "light")`); // uno en cada tema

  // ---- cargar, cambiar, borrar y deshacer ----
  await vera.tocar("button", "Cargar movimiento");
  await dormir(450);
  await vera.foto("05_cargar");
  await campo(vera, "Concepto", "Fábrica de pastas");
  await campo(vera, "Monto total", "100000");
  await vera.foto("06_cargar_lleno");
  await guardar(vera);
  await vera.foto("07_guardado");
  await cuadra("Vera carga $ 100.000", "50.000", "Nico");

  await cargar(nico);
  await campo(nico, "Concepto", "Verdulería");
  await campo(nico, "Monto total", "30000");
  await campo(nico, "Solo mío", "4000");
  await nico.foto("08_carga_nico");
  await guardar(nico);
  await cuadra("Nico carga $ 30.000 con $ 4.000 suyos", "37.000", "Nico");
  await vera.foto("09_grupo");
  await nico.foto("10_grupo_nico");

  await abrir(nico, "Fábrica de pastas");
  await nico.foto("11_editar_ajeno");
  await campo(nico, "Monto total", "120000");
  await guardar(nico);
  await cuadra("Nico sube el de Vera a $ 120.000", "47.000", "Nico");
  await abrir(nico, "Fábrica de pastas");
  await campo(nico, "Monto total", "110000");
  await guardar(nico);
  await deshacer(nico);
  await cuadra("Nico lo cambia y deshace", "47.000", "Nico");

  // los dos a la vez: Vera le cambia el nombre mientras Nico, que lo abrió después, le cambia el total
  await abrir(vera, "Fábrica de pastas");
  await campo(vera, "Concepto", "Pastas frescas");
  await abrir(nico, "Fábrica de pastas");
  await campo(nico, "Monto total", "110000");
  await guardar(nico);
  await guardar(vera);
  await ver(vera, "Nico lo cambió mientras lo editabas");
  // el rechazo de la base es lo que se esperaba, no una falla
  vera.fallas.splice(0, vera.fallas.length, ...vera.fallas.filter((f) => !/PT409/.test(f)));
  await vera.foto("11_los_dos_a_la_vez");
  await guardar(vera);
  await cuadra("Se juntan los dos cambios", "42.000", "Nico");
  await ver(nico, "Pastas frescas");
  await abrir(vera, "Pastas frescas");
  await campo(vera, "Monto total", "120000");
  await guardar(vera);

  await abrir(vera, "Verdulería");
  await vera.foto("12_editar_vera");
  await vera.tocar(".fa-sheet button", "Borrar");
  await dormir(450);
  await cuadra("Vera borra el de Nico", "60.000", "Nico");
  await vera.ir("/compartido/nico#actividad");
  await vera.foto("13_actividad");
  await vera.tocar(".grupo-acto button", "Recuperar");
  await dormir(450);
  await cuadra("Vera lo recupera desde Actividad", "47.000", "Nico");
  await abrir(vera, "Verdulería");
  await vera.tocar(".fa-sheet button", "Borrar");
  await dormir(500);
  await deshacer(vera);
  await cuadra("Vera lo borra y deshace", "47.000", "Nico");

  // ---- cuando paga la otra persona se pregunta a dónde va ----
  await cargar(vera);
  await campo(vera, "Concepto", "Cena de aniversario");
  await campo(vera, "Monto total", "80000");
  await elegir(vera, "Quién pagó", "Nico");
  await vera.foto("14_pago_nico");
  await vera.tocar(".fa-sheet [role=tab], .fa-sheet [role=radio]", "Del mes");
  await vera.foto("15_del_mes");
  await elegir(vera, "Mes", nombreDe(MES));
  await guardar(vera);
  await cuadra("Pagó Nico $ 80.000, único de este mes", "7.000", "Nico");

  // ---- cuotas ----
  await cargar(vera);
  await campo(vera, "Concepto", "Heladera");
  await campo(vera, "Monto total", "600000");
  await elegir(vera, "Cuotas", "6");
  await vera.foto("16_cuotas");
  await guardar(vera);
  await cuadra("Vera compra en 6 cuotas que arrancan después", "7.000", "Nico");
  const enCache = await db.query<{ n: number }>(
    "select count(*)::int as n from public.planes_de_cuotas where gasto_id is not null",
  );
  decir(enCache.rows[0]?.n === 2, "la compra en cuotas está en las dos cuentas");
  await vera.leer(siguiente(1));
  await dormir(400);
  await vera.foto("17_mes_que_viene");

  // ---- Confirmaciones: lo que llega solo y ya estaba ----
  await db.query(
    `insert into public.movimientos (id, owner_id, tipo, descripcion, monto, moneda, fecha, hora, mes_impacto, medio_id, estado, origen, es_daily)
     values ($1, $2, 'gasto', 'FABRICA PASTAS SRL', 120000, 'ARS', $3, '20:10', $4, $5, 'a_confirmar', 'mercado_pago', true)`,
    [idDe(UNA, 90), UNA, HOY, MES, idDe(UNA, 2)],
  );
  await vera.ir("/movimientos");
  await dormir(200);
  await vera.leer(
    `indexedDB.databases().then((x) => x.forEach((d) => indexedDB.deleteDatabase(d.name)))`,
  );
  await vera.ir("/confirmaciones");
  await vera.foto("18_confirmaciones");
  await vera.tocar("button", "Personalizar");
  await dormir(600);
  await vera.foto("19_confirmar_panel");
  await elegir(vera, "Cómo se divide", "Con Nico");
  await vera.tecla("Escape", "Escape", 27);
  await dormir(300);
  await vera.foto("20_confirmar_dividido");
  await vera.tocar(".fa-sheet button", "Confirmar");
  await dormir(600);
  await ver(vera, "¿Es el mismo gasto?");
  await vera.foto("21_repetido");
  await vera.tocar(".fa-modal button", "Es el mismo");
  await dormir(1100);
  await vera.foto("22_ligado");
  await dormir(1500); // lo que tarda en guardarse la copia del navegador
  const quedan = await db.query<{ n: number }>(
    "select count(*)::int as n from public.movimientos where owner_id = $1 and (estado = 'a_confirmar' or descripcion like 'FABRICA%')",
    [UNA],
  );
  decir(quedan.rows[0]?.n === 0, "es el mismo: el que llegó no queda suelto");
  await cuadra("Lo que llegó solo era el mismo", "7.000", "Nico");

  // ---- un pago entre los dos: desde Cargar movimiento ----
  await nico.tocar(".fa-fab", "Cargar movimiento");
  await quieto(nico);
  await nico.foto("23_gasto_o_pago");
  await nico.tocar(".fa-sheet [role=tab]", "Pago");
  await quieto(nico);
  await nico.foto("23b_pago");
  await guardar(nico);
  await cuadra("Nico paga lo que debe", "0", null);
  await vera.foto("24_a_mano");
  await vera.ir("/movimientos");
  await vera.foto("25_movimientos");
  await ver(vera, "Nico te pagó");
  await abrir(nico, h.enTelefono ? "Le pagaste" : "Le pagaste");
  await nico.foto("26_pago_abierto");
  await nico.tocar(".fa-sheet button", "Borrar");
  await dormir(600);
  await cuadra("Nico borra el pago", "7.000", "Nico");
  await nico.ir("/configuracion#papelera");
  await ver(nico, "Le pagaste");
  await nico.foto("27_papelera");

  // ---- sacar del grupo ----
  await nico.ir("/compartido/vera");
  await vera.ir("/compartido/nico");
  await abrir(vera, "Verdulería");
  await vera.tocar(".fa-sheet button", "Sacar del grupo");
  await dormir(450);
  await vera.foto("28_afuera");
  await cuadra("Vera saca del grupo el de Nico", "20.000", "Nico");

  // ---- en dólares: entra a la misma cuenta, convertido ----
  await nico.ir("/compartido/vera");
  await cargar(nico);
  await campo(nico, "Concepto", "Almuerzo del hotel");
  await elegir(nico, "Moneda", "Dólares");
  await campo(nico, "Monto total", "52");
  await nico.foto("28b_en_dolares");
  await guardar(nico);
  // debía $ 20.000 y ahora Vera le debe US$ 26 a $ 1.500
  await cuadra("Nico carga US$ 52", "19.000", "Vera");
  await ver(vera, "US$\u00a052"); // con el espacio duro de los montos
  await vera.foto("28c_con_dolares");
  if (!h.enTelefono) {
    await vera.tocar("[role=tab], [role=radio]", "USD");
    await dormir(300);
    await ver(vera, "12,67"); // 19.000 / 1.500
    await vera.foto("28d_vista_en_dolares");
  }
  await vera.ir("/compartido/nico");
  await cargar(vera);
  await vera.tocar(".fa-sheet [role=tab]", "Pago");
  await quieto(vera);
  await vera.foto("28e_pago_en_pesos");
  await guardar(vera);
  await cuadra("Vera le paga en pesos", "0", null);
  await abrir(vera, "Le pagaste");
  await vera.tocar(".fa-sheet button", "Borrar");
  await dormir(600);
  await vera.ir("/compartido/nico");
  await abrir(vera, "Almuerzo del hotel");
  await vera.foto("28f_abierto");
  await vera.tocar(".fa-sheet button", "Borrar");
  await dormir(600);
  await cuadra("Se borran el pago y el de dólares", "20.000", "Nico");

  // ---- las demás pantallas ----
  for (const [ruta, foto] of [
    ["/", "inicio"],
    ["/daily", "daily"],
    ["/gasto-del-mes", "gasto"],
    ["/cuotas", "cuotas"],
    ["/movimientos", "movimientos"],
    ["/configuracion#personas", "personas"],
  ] as const)
    for (const t of [vera, nico]) {
      await t.ir(ruta);
      await t.foto(`30_${foto}_${t.nombre.toLowerCase()}`);
    }
  // la compra en cuotas, desde Cuotas: en su primer mes ya aparece
  await vera.ir("/cuotas");
  for (const n of [1, 2]) {
    await vera.leer(siguiente(n));
    await dormir(200);
  }
  await vera.leer(
    `[...document.querySelectorAll("tbody tr")].find((x) => x.innerText.includes("Heladera"))?.click()`,
  );
  await quieto(vera);
  await vera.foto("31_cuota_abierta");
  await ver(vera, "Lo ven los dos");

  // y se carga desde ahí, dividida
  await vera.ir("/cuotas");
  await cargar(vera);
  await campo(vera, "Concepto", "Colchón");
  await campo(vera, "Monto total", "150000");
  await elegir(vera, "Cuotas", "3");
  await elegir(vera, "Cómo se divide", "Con Nico");
  await vera.tecla("Escape", "Escape", 27);
  await quieto(vera);
  await vera.foto("32_cuota_nueva");
  await guardar(vera);
  const colchon = await db.query<{ n: number }>(
    "select count(*)::int as n from public.planes_de_cuotas where descripcion = 'Colchón' and mi_parte is not null",
  );
  decir(colchon.rows[0]?.n === 2, "la compra cargada desde Cuotas está en las dos cuentas");

  // ---- el historial de antes ----
  const antes = sumarMeses(MES, -1);
  const anterior = sumarMeses(MES, -13);
  for (const [i, [fecha, desc, total, deuda, dePago, deVera]] of (
    [
      [`${anterior}-10`, "Mudanza", 200000, 100000, false, true],
      [`${antes}-05`, "Supermercado", 90000, 45000, false, false],
      [`${antes}-20`, "Pago", 30000, 30000, true, false],
    ] as const
  ).entries())
    await db.query(
      `insert into public.historial_de_grupo (grupo_id, fuente, ref, orden, es_pago, fecha, descripcion, total, moneda, pagado_por, debe, deuda)
       select a.grupo_id, 'splitwise', $1, $2, $3, $4, $5, $6, 'ARS', a.id, b.id, $7
       from public.miembros a join public.miembros b on b.grupo_id = a.grupo_id and b.id <> a.id where a.usuario_id = $8`,
      [`m${i}`, i, dePago, fecha, desc, total, deuda, deVera ? UNA : OTRA],
    );
  for (const t of [vera, nico]) {
    await t.leer(
      `indexedDB.databases().then((x) => x.forEach((d) => indexedDB.deleteDatabase(d.name)))`,
    );
    await t.ir("/daily");
    await t.ir(`${CON[t.nombre]}#historial`);
    await t.foto(`40_historial_${t.nombre.toLowerCase()}`);
  }
  // 100.000 a favor de Vera, 45.000 y el pago de 30.000 a favor de Nico
  await cuadra("Con lo que venían de antes", "45.000", "Nico");
  await vera.ir(`${CON.Vera}#historial`);
  await vera.leer(
    `[...document.querySelectorAll(${JSON.stringify(h.enTelefono ? ".grupo-item" : "tbody tr")})].find((x) => /${nombreDe(antes).split(" ")[0]}/i.test(x.innerText))?.click()`,
  );
  await dormir(600);
  await vera.foto("41_mes_viejo");
  await abrir(vera, "Supermercado");
  await vera.foto("42_gasto_viejo");
  await ver(vera, "Viene de Splitwise");

  for (const t of [vera, nico])
    mal.push(...t.fallas.map((f) => `${t.nombre}, error: ${f.split("\n")[0]}`));
  return mal;
}

/** Pasa del mes `n - 1` al `n` contando desde hoy, con la flecha o con la tira de meses. */
const siguiente = (n: number) =>
  `[...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label")?.startsWith("${nombreDe(sumarMeses(MES, n))}"))?.click()`;
const MESES =
  "Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(
    " ",
  );
const nombreDe = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
