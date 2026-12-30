import { useQuery } from "@tanstack/react-query";
import { memo, useMemo, useRef, useState } from "react";
import { buscarEnMercado, consultas, crear, nuevaId } from "../../data";
import { type Currency, DECIMALS, type Fecha, type Money, partesDeFecha } from "../../domain";
import { CRIPTO_DEL_MERCADO } from "../cripto";
import {
  Amount,
  AmountInput,
  Button,
  DatePicker,
  Details,
  formatAmount,
  marca,
  NumberField,
  Section,
  Select,
  type SelectOption,
  Sheet,
  type TabItem,
  Tabs,
  TextField,
} from "../ds";
import { hoy } from "../formato";
import {
  type ActivoF,
  decimalesDe,
  formatoCantidad,
  logoDe,
  type Op,
  tenenciasEn,
} from "../inversiones";
import { marcaDeActivo } from "../inversionesUi";
import { useCambios } from "../useCambios";
import { useInversiones } from "../useInversiones";
import { useCatalogo } from "./catalogo";
import { NuevaPlataforma } from "./NuevaPlataforma";
import {
  type BaseOperacion,
  borrarCambios,
  type Calculo,
  type Contexto,
  calcular,
  cambiosDe,
  claseCripto,
  esCripto,
  type FormOp,
  formDe,
  GRUPOS_DE_CLASE,
  type Linea,
  type Nuevo,
  queEs,
  type TipoCobro,
  type TipoForm,
  type TipoMover,
  tituloDe,
} from "./operacion";
import type { TipoPlataforma } from "./plataforma";
import "./panel.css";

/** Qué abre el panel; `vez` cambia en cada apertura y el formulario arranca de cero. */
export interface AperturaOperacion {
  base: BaseOperacion;
  vez: number;
}

const TIPOS: TabItem[] = [
  { value: "compra", label: "Compra", icon: "add-circle" },
  { value: "venta", label: "Venta", icon: "minus-circle" },
  { value: "cobro", label: "Cobro", icon: "hand-money" },
  { value: "mover", label: "Mover plata", icon: "transfer-horizontal" },
];
const COBROS: TabItem[] = [
  { value: "dividendo", label: "Dividendo", icon: "hand-money" },
  { value: "interes", label: "Interés", icon: "sale" },
  { value: "cupon", label: "Cupón", icon: "ticket" },
];

/** Las cuentas a las que llega o de donde sale la plata: las que no son tarjetas de crédito. */
const CUENTA = new Set(["debito", "saldo", "transferencia", "efectivo"]);

const simDe = (m: Currency) => (m === "ARS" ? "$" : "US$");

/** La fecha del calendario (al mediodía, así ningún huso la corre de día). */
function deFecha(f: Fecha): Date {
  const { anio, mes, dia } = partesDeFecha(f);
  return new Date(anio, mes - 1, dia, 12);
}

/** El valor de una línea de «Así queda». */
function Valor({ l, sim }: { l: Linea; sim: string }) {
  if (typeof l.value === "string") return <>{l.value}</>;
  const v: Money = l.value;
  const cero = v.amount === 0n;
  return (
    <>
      {l.antes}
      <Amount
        money={v}
        currency={v.currency === "ARS" ? "$" : sim}
        size="sm"
        sign={l.signo && !cero ? "always" : "auto"}
        tone={l.signo && !cero ? "auto" : "neutral"}
      />
    </>
  );
}

/** Panel de operaciones de inversión: el mismo para cargar y editar compras, ventas, cobros y movimientos de plata. */
export const PanelOperacion = memo(function PanelOperacion(p: {
  apertura: AperturaOperacion | null;
  onCerrar: () => void;
}) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  const inv = useInversiones();
  if (!ultima || !inv.datos) return null;
  return (
    <Formulario
      key={ultima.vez}
      a={ultima}
      abierto={!!p.apertura}
      onCerrar={p.onCerrar}
      inv={{ ...inv, datos: inv.datos }}
    />
  );
});

type Inv = ReturnType<typeof useInversiones> & {
  datos: NonNullable<ReturnType<typeof useInversiones>["datos"]>;
};

function Formulario({
  a,
  abierto,
  onCerrar,
  inv,
}: {
  a: AperturaOperacion;
  abierto: boolean;
  onCerrar: () => void;
  inv: Inv;
}) {
  const { base } = a;
  const { datos, mercado, hoyF } = inv;
  const guardar = useCambios();
  const cat = useCatalogo();
  const ingresos = useQuery(consultas.ingresosDeInversiones());

  // ids para lo que se crea: fijos mientras el panel está abierto
  const [pool] = useState(() => Array.from({ length: 6 }, nuevaId));
  const [creada] = useState(() => new Date().toISOString());
  const principal = base.kind === "op" ? base.op.id : (pool[0] as string);
  const ids = useMemo(() => {
    let i = 1;
    return { principal, creada, nueva: () => pool[i++ % pool.length] as string };
  }, [principal, creada, pool]);
  // `nueva` reparte del principio en cada cálculo
  const idsFrescos = () => {
    let i = 1;
    return { ...ids, nueva: () => pool[i++ % pool.length] as string };
  };

  const original: Op[] = useMemo(
    () =>
      base.kind === "op"
        ? datos.operaciones.filter((o) => o.id === base.op.id || o.parte_de === base.op.id)
        : [],
    [base, datos.operaciones],
  );
  const cuentas = useMemo(
    () =>
      cat.medios
        .filter((m) => !m.borrado_at && CUENTA.has(m.tipo))
        .map((m) => ({ id: m.id, nombre: m.nombre })),
    [cat.medios],
  );

  // búsqueda en todo el mercado (solo al comprar)
  const [q, setQ] = useState("");
  const [elegido, setElegido] = useState<Nuevo | null>(null);
  const busqueda = useQuery(buscarEnMercado(q));

  const ctxBase: Omit<Contexto, "nuevos"> = {
    datos,
    mercado,
    hoyF,
    original,
    ingresos: (ingresos.data ?? []).filter((m) => original.some((o) => o.id === m.operacion_id)),
    cuentas,
  };
  const [f, setF] = useState<FormOp>(() => formDe(base, { ...ctxBase, nuevos: new Map() }));
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormOp>) => setF((s) => ({ ...s, ...x }));

  const plats = datos.plataformas.filter((x) => !x.borrada_at);
  const plat = plats.find((x) => x.id === f.plataforma);
  const cripto = esCripto(plat);
  // sin ninguna plataforma, la primera operación arranca por sumarla
  const [nuevaPlat, setNuevaPlat] = useState<"plataforma" | "hacia" | null>(() =>
    base.kind === "nuevo" && !plats.length ? "plataforma" : null,
  );
  const sumada = useRef<Promise<boolean> | null>(null);
  const enCatalogo = new Set(datos.activos.map((x) => x.ticker));

  // lo del mercado que no está en el catálogo: se crea al guardar
  const nuevos = new Map<string, Nuevo>();
  if (f.tipo === "compra") {
    if (cripto) {
      for (const n of CRIPTO_DEL_MERCADO)
        if (!enCatalogo.has(n.ticker)) nuevos.set(`nuevo:${n.ticker}`, n);
    } else
      for (const r of busqueda.data ?? [])
        if (!enCatalogo.has(r.ticker))
          nuevos.set(`nuevo:${r.ticker}`, {
            ticker: r.ticker,
            nombre: r.ticker,
            clase: r.clase,
            precio: r.precio,
          });
  }
  if (elegido) nuevos.set(`nuevo:${elegido.ticker}`, elegido);

  const ctx: Contexto = { ...ctxBase, nuevos };
  const x: Calculo = calcular(f, ctx, idsFrescos());
  const err = intentado ? x.errores : {};
  const V = x.moneda;
  const sim = simDe(V);
  const editando = base.kind === "op" ? base.op : null;

  // ---- opciones de activo ----
  const opcion = (act: ActivoF, group?: string): SelectOption => {
    const logo = marcaDeActivo({ ticker: act.ticker, nombre: act.nombre, logo: logoDe(act) });
    return {
      value: act.id,
      label: act.nombre,
      hint: act.ticker,
      brand: logo ?? undefined,
      icon: logo ? undefined : "graph-up",
      group,
      keywords: act.ticker,
    };
  };
  // lo que tenés hoy en esta plataforma, sin la operación que editás
  const tieneAhora = useMemo(() => {
    const fuera = new Set(original.map((o) => o.id));
    const ops = datos.operaciones.filter((o) => !fuera.has(o.id));
    return (
      tenenciasEn(ops, datos.plataformas, [hoyF])[0]?.get(f.plataforma)?.activos ??
      new Map<string, bigint>()
    );
  }, [datos.operaciones, datos.plataformas, original, f.plataforma, hoyF]);
  const usdtId = datos.activos.find((y) => y.ticker === "USDT")?.id;
  const deLaPlataforma = (act: ActivoF) => claseCripto(act.clase) === cripto;
  const tuyos = datos.activos.filter((y) => (tieneAhora.get(y.id) ?? 0n) > 0n && deLaPlataforma(y));
  const busca = (y: { ticker: string; nombre: string }) => {
    const t = q.trim().toLowerCase();
    return !t || y.ticker.toLowerCase().startsWith(t) || y.nombre.toLowerCase().includes(t);
  };
  let opciones: SelectOption[];
  if (!plat) opciones = [];
  else if (f.tipo === "compra") {
    const sinUsdt = (y: ActivoF) => y.id !== usdtId;
    opciones = [
      ...tuyos
        .filter(sinUsdt)
        .filter(busca)
        .map((y) => opcion(y, "Lo que tenés")),
      ...datos.activos
        .filter((y) => deLaPlataforma(y) && sinUsdt(y) && !tuyos.includes(y) && busca(y))
        .sort((m, n) =>
          (GRUPOS_DE_CLASE[m.clase] ?? "").localeCompare(GRUPOS_DE_CLASE[n.clase] ?? ""),
        )
        .map((y) => opcion(y, GRUPOS_DE_CLASE[y.clase] ?? y.clase)),
      ...[...nuevos]
        .filter(([, n]) => busca(n))
        .sort(([, m], [, n]) =>
          (GRUPOS_DE_CLASE[m.clase] ?? "").localeCompare(GRUPOS_DE_CLASE[n.clase] ?? ""),
        )
        .map(
          ([k, n]): SelectOption => ({
            value: k,
            label: n.nombre,
            // del mercado llega solo el ticker: sin nombre, no se repite al costado
            hint: n.nombre === n.ticker ? undefined : n.ticker,
            group: GRUPOS_DE_CLASE[n.clase] ?? n.clase,
            keywords: n.ticker,
            brand:
              marcaDeActivo({
                ticker: n.ticker,
                nombre: n.nombre,
                logo: n.coingecko
                  ? `https://assets.parqet.com/logos/crypto/${n.ticker}?format=png`
                  : `https://assets.parqet.com/logos/symbol/${n.ticker}?format=png`,
              }) ?? undefined,
          }),
        ),
    ];
  } else {
    opciones = tuyos.filter((y) => f.tipo === "cobro" || y.id !== usdtId).map((y) => opcion(y));
  }
  // la elegida siempre está en la lista (si no, el Select la pierde al buscar)
  if (f.activo && !opciones.some((o) => o.value === f.activo)) {
    const act = datos.activos.find((y) => y.id === f.activo);
    const n = nuevos.get(f.activo);
    if (act) opciones.unshift(opcion(act));
    else if (n) opciones.unshift({ value: f.activo, label: n.nombre, hint: n.ticker });
  }

  // ---- cambios del formulario ----
  function setTipo(t: TipoForm) {
    setF((s) => {
      const sigue = !s.activo || t === "compra" || (tieneAhora.get(s.activo) ?? 0n) > 0n;
      return {
        ...s,
        tipo: t,
        activo: sigue ? s.activo : null,
        cobro: t === "cobro" ? (cripto ? "interes" : "dividendo") : s.cobro,
      };
    });
  }
  function setPlataforma(id: string, tipo = plats.find((y) => y.id === id)?.tipo) {
    const hacia = plats.find((y) => y.id !== id && y.tipo === tipo)?.id ?? null;
    setF((s) => ({
      ...s,
      plataforma: id,
      activo: null,
      precio: null,
      cobro: tipo === "cripto" ? "interes" : "dividendo",
      hacia,
      // sin otra del mismo tipo no hay a dónde pasarla
      mover: s.mover === "pasar" && !hacia ? "depositar" : s.mover,
    }));
    setQ("");
  }
  function alSumar(id: string, tipo: TipoPlataforma, guardada: Promise<boolean>) {
    if (nuevaPlat === "hacia") set({ hacia: id });
    else setPlataforma(id, tipo);
    sumada.current = guardada;
    setNuevaPlat(null);
  }
  function setActivo(v: string) {
    if (v.startsWith("nuevo:")) setElegido(nuevos.get(v) ?? null);
    set({ activo: v, precio: null });
  }

  async function guardarTodo() {
    if (Object.keys(x.errores).length || !x.grupo) {
      setIntentado(true);
      return;
    }
    const g = x.grupo;
    const que = queEs(g.principal, x.activo);
    // la operación apunta a la plataforma: si todavía viaja, espera, y si la base no la aceptó, no se pierde lo escrito
    if (sumada.current) {
      const ok = await sumada.current;
      sumada.current = null;
      if (!ok) return;
    }
    onCerrar();
    // el activo nuevo entra al catálogo antes que sus operaciones (no se deshace: es de todos)
    if (g.activoNuevo && !(await guardar([crear("activos", g.activoNuevo)]))) return;
    guardar(cambiosDe(g, ctx), { aviso: `${editando ? "Guardaste" : "Cargaste"} ${que}` });
  }
  function borrarTodo() {
    if (!editando) return;
    const act = datos.activos.find((y) => y.id === editando.activo_id) ?? null;
    guardar(borrarCambios(ctx), { aviso: `Borraste ${queEs(editando, act)}` });
    onCerrar();
  }

  const compraVenta = f.tipo === "compra" || f.tipo === "venta";
  const tick = x.activo?.ticker ?? "";
  const dec = x.activo ? decimalesDe(x.activo.clase) : 2;
  const hacias = plats.filter((y) => y.id !== f.plataforma && y.tipo === plat?.tipo);
  const movidas: TabItem[] = [
    { value: "depositar", label: "Depositar", icon: "arrow-left-down" },
    { value: "retirar", label: "Retirar", icon: "arrow-right-up" },
    ...(hacias.length
      ? [
          {
            value: "pasar",
            label: "Pasar a otra plataforma",
            icon: "transfer-horizontal",
          } as TabItem,
        ]
      : []),
  ];
  const precioTxt = x.precio
    ? formatAmount(Number(x.precio.amount) / 10 ** DECIMALS[x.precio.currency], { currency: sim })
    : null;
  const editAct = editando
    ? (datos.activos.find((y) => y.id === editando.activo_id) ?? null)
    : null;
  const origen =
    editando && editando.origen !== "manual"
      ? `Importada de ${editando.origen.charAt(0).toUpperCase()}${editando.origen.slice(1)}`
      : "Cargada a mano";

  return (
    <>
      <Sheet
        open={abierto}
        onClose={onCerrar}
        title={editando ? tituloDe(editando, editAct) : "Nueva operación"}
        description={editando ? origen : undefined}
        width={480}
        footer={
          <>
            <Button variant="ghost" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void guardarTodo()}>
              Guardar
            </Button>
          </>
        }
        footerStart={
          editando ? (
            <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
              Borrar
            </Button>
          ) : undefined
        }
      >
        {!editando && (
          <Tabs
            items={TIPOS}
            value={f.tipo}
            onChange={(v) => setTipo(v as TipoForm)}
            aria-label="Qué operación"
          />
        )}
        <div className="panel-form">
          {f.tipo === "cobro" && (
            <div className="panel-campo">
              <span className="fa-field__label">Qué cobraste</span>
              <div>
                <Tabs
                  items={COBROS}
                  value={f.cobro}
                  onChange={(v) => set({ cobro: v as TipoCobro })}
                  variant="segmented"
                  aria-label="Qué cobraste"
                />
              </div>
            </div>
          )}
          {f.tipo === "mover" && (
            <div className="panel-campo">
              <span className="fa-field__label">Qué hacés</span>
              <div>
                <Tabs
                  items={movidas}
                  value={f.mover}
                  onChange={(v) => set({ mover: v as TipoMover })}
                  variant="segmented"
                  aria-label="Qué hacés con la plata"
                />
              </div>
            </div>
          )}
          <div className="panel-f2">
            <Select
              label="Plataforma"
              options={plats.map((y) => ({
                value: y.id,
                label: y.nombre,
                brand: marca(y.nombre) ?? undefined,
              }))}
              value={f.plataforma || undefined}
              onChange={(v) => setPlataforma(v)}
              placeholder="Elegí una plataforma"
              error={err.plataforma}
              action={{ label: "Agregar plataforma", onClick: () => setNuevaPlat("plataforma") }}
            />
            <DatePicker
              label="Fecha"
              defaultValue={deFecha(f.fecha)}
              onChange={(d) => set({ fecha: hoy(d) })}
              max={deFecha(hoyF)}
            />
          </div>
          {(compraVenta || f.tipo === "cobro") && (
            <Select
              label="Activo"
              options={opciones}
              value={f.activo ?? undefined}
              onChange={setActivo}
              placeholder={
                !plat
                  ? "Primero, la plataforma"
                  : opciones.length || f.tipo === "compra"
                    ? "Elegí un activo"
                    : "No tenés nada en esta plataforma"
              }
              hint={
                x.activo
                  ? x.tenes > 0n
                    ? `Tenés ${formatoCantidad(x.tenes, dec)} ${tick} en ${plat?.nombre ?? ""}`
                    : "Todavía no tenés"
                  : undefined
              }
              error={err.activo}
              search="Buscá por ticker o nombre"
              onSearch={f.tipo === "compra" ? setQ : undefined}
              showHint
            />
          )}
          {compraVenta && (
            <>
              <div className="panel-f2">
                <NumberField
                  label="Cantidad"
                  value={f.cantidad}
                  onChange={(v) => set({ cantidad: v })}
                  placeholder="0"
                  suffix={tick || undefined}
                  error={err.cantidad}
                />
                <AmountInput
                  key={`precio-${f.activo ?? ""}`}
                  label="Precio de cada uno"
                  size="md"
                  currency={sim}
                  defaultValue={f.precio ?? undefined}
                  onChange={(v) => set({ precio: v })}
                  placeholder={
                    x.precio
                      ? formatAmount(Number(x.precio.amount) / 10 ** DECIMALS[x.precio.currency], {
                          currency: null,
                        })
                      : "0"
                  }
                  hint={precioTxt ? `Hoy cotiza a ${precioTxt}` : undefined}
                  error={err.precio}
                />
              </div>
              <AmountInput
                label="Comisión y derechos"
                size="md"
                currency={sim}
                defaultValue={f.comision ?? undefined}
                onChange={(v) => set({ comision: v })}
                placeholder="0"
              />
            </>
          )}
          {!compraVenta && (
            <AmountInput
              label={f.tipo === "cobro" ? "Lo que cobraste" : "Monto"}
              size="md"
              currency={sim}
              defaultValue={f.monto ?? undefined}
              onChange={(v) => set({ monto: v })}
              placeholder="0"
              hint={
                f.tipo === "cobro" && f.cobro === "dividendo" ? "Ya sin retenciones" : undefined
              }
              error={err.monto}
            />
          )}
          {f.tipo === "mover" && f.mover !== "pasar" && cuentas.length > 0 && (
            <Select
              label={f.mover === "depositar" ? "Desde" : "A dónde"}
              options={cuentas.map((c) => ({
                value: c.id,
                label: c.nombre,
                brand: marca(c.nombre) ?? undefined,
              }))}
              value={f.cuenta ?? undefined}
              onChange={(v) => set({ cuenta: v })}
            />
          )}
          {f.tipo === "mover" && f.mover === "pasar" && (
            <Select
              label="A qué plataforma"
              options={hacias.map((y) => ({
                value: y.id,
                label: y.nombre,
                brand: marca(y.nombre) ?? undefined,
              }))}
              value={f.hacia ?? undefined}
              onChange={(v) => set({ hacia: v })}
              placeholder="Elegí una plataforma"
              action={{ label: "Agregar plataforma", onClick: () => setNuevaPlat("hacia") }}
              error={err.hacia}
            />
          )}
        </div>
        {f.tipo === "venta" && (
          <Section title="Qué hacés con la plata">
            <div>
              <Tabs
                items={[
                  {
                    value: "queda",
                    label: plat ? `Queda en ${plat.nombre}` : "Queda ahí",
                    icon: "wallet-2",
                  },
                  { value: "retiro", label: "La retirás", icon: "arrow-right-up" },
                ]}
                value={f.plata}
                onChange={(v) => set({ plata: v as FormOp["plata"] })}
                variant="segmented"
                aria-label="Qué hacés con la plata"
              />
            </div>
            {f.plata === "retiro" && cuentas.length > 0 && (
              <Select
                label="A dónde"
                options={cuentas.map((c) => ({
                  value: c.id,
                  label: c.nombre,
                  brand: marca(c.nombre) ?? undefined,
                }))}
                value={f.cuenta ?? undefined}
                onChange={(v) => set({ cuenta: v })}
              />
            )}
          </Section>
        )}
        <Section title="Así queda">
          <Details
            items={x.resumen.map((l) => ({ label: l.label, value: <Valor l={l} sim={sim} /> }))}
          />
        </Section>
        <TextField
          label="Nota"
          defaultValue={f.nota}
          onChange={(e) => set({ nota: e.target.value })}
          placeholder="Opcional"
        />
      </Sheet>
      <NuevaPlataforma
        abierto={abierto && nuevaPlat !== null}
        plats={datos.plataformas}
        tipo={nuevaPlat === "hacia" ? (plat?.tipo as TipoPlataforma | undefined) : undefined}
        onCerrar={() => setNuevaPlat(null)}
        onAgregada={alSumar}
      />
    </>
  );
}
