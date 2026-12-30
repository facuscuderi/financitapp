import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { consultas, dolarMep, fuenteDe, preciosVivos, type Segmento } from "../data";
import { type Fecha, sumarDias } from "../domain";
import { escucharBinance, paresDe, type Ticker, vivoDe } from "./envivo";
import { hoy } from "./formato";
import type { Datos, Mercado, PrecioVivo } from "./inversiones";

/** La evolución diaria (hasta 6 meses) lee cierres de días; más atrás, el último de cada mes. */
const DIAS_DE_CIERRES = 200;
/** Desde cuándo se trae el MEP de cada día (la primera operación es de 2024). */
const MEP_DESDE = "2024-01-01";
/** Un segmento del Worker que no se actualizó en este rato se da por caído (el cron corre cada 15 min). */
const CAIDO_MS = 45 * 60_000;

/** Las consultas de Inversiones, con la fecha de hoy: la pantalla, Activo y el panel piden las mismas. */
export function consultasDeInversiones(hoyF: Fecha = hoy()) {
  return [
    consultas.plataformas(),
    consultas.activos(),
    consultas.operaciones(),
    consultas.mepDesde(MEP_DESDE),
    consultas.cierresDesde(sumarDias(hoyF, -DIAS_DE_CIERRES)),
    consultas.cierresMensuales(),
  ] as const;
}

export interface EstadoDePrecios {
  /** Todo al día. */
  ok: boolean;
  /** La hora más vieja de los precios que se usan (ISO), o null si nunca llegaron. */
  hora: string | null;
  /** Las criptos llegan en vivo de Binance. */
  criptoEnVivo: boolean;
  /** La de las criptos, que se actualizan cada minuto; null si no tenés. */
  horaCripto: string | null;
  /** La más vieja de los demás (CEDEARs y acciones, cada 15 minutos); null si no tenés. */
  horaResto: string | null;
  /** Las plataformas con algún precio que no se actualiza. */
  caidas: string[];
}

/**
 * Datos y mercado de Inversiones: plataformas, activos y operaciones; MEP de cada día; cierres guardados y los
 * precios de ahora del Worker. Los precios no frenan la pantalla: sin ellos, el último cierre.
 *
 * `enVivo`: las cripto llegan de Binance cada pocos segundos (`envivo.ts`) y pisan a las del Worker mientras haya
 * conexión. Solo donde se mira el precio: cada cambio recalcula la cartera.
 */
export function useInversiones({ enVivo = false }: { enVivo?: boolean } = {}) {
  const hoyF = hoy();
  const [qPlat, qAct, qOps, qMep, qCierres, qMensuales] = consultasDeInversiones(hoyF);
  const plataformas = useQuery(qPlat);
  const activos = useQuery(qAct);
  const operaciones = useQuery(qOps);
  const mep = useQuery(qMep);
  const cierres = useQuery(qCierres);
  const mensuales = useQuery(qMensuales);

  // solo los activos que alguna vez tuviste: el catálogo también tiene los que se buscaron
  const usados = useMemo(() => {
    const ids = new Set((operaciones.data ?? []).map((o) => o.activo_id));
    return (activos.data ?? []).filter((a) => ids.has(a.id));
  }, [activos.data, operaciones.data]);
  const vivos = useQuery(preciosVivos(usados));
  const dolar = useQuery(dolarMep());

  const pares = useMemo(
    () => (enVivo ? paresDe(usados) : new Map<string, string>()),
    [enVivo, usados],
  );
  const [deBinance, setDeBinance] = useState<ReadonlyMap<string, Ticker> | null>(null);
  useEffect(() => {
    if (!pares.size) return;
    const cortar = escucharBinance([...pares.keys()], setDeBinance);
    return () => {
      cortar();
      setDeBinance(null);
    };
  }, [pares]);

  const datos = useMemo<Datos | null>(
    () =>
      plataformas.data && activos.data && operaciones.data
        ? { plataformas: plataformas.data, activos: activos.data, operaciones: operaciones.data }
        : null,
    [plataformas.data, activos.data, operaciones.data],
  );

  // cada parte por su lado: con cripto en vivo `mercado` cambia cada 3 segundos, pero los cierres y el dólar son los mismos
  const todosLosCierres = useMemo<Mercado["cierres"]>(() => {
    // los cierres de cada día pisan al del mes (es el mismo, o uno más nuevo)
    const porClave = new Map<string, Mercado["cierres"][number]>();
    for (const c of mensuales.data ?? []) porClave.set(`${c.activo_id}|${c.fecha}`, c);
    for (const c of cierres.data ?? []) porClave.set(`${c.activo_id}|${c.fecha}`, c);
    return [...porClave.values()];
  }, [mensuales.data, cierres.data]);
  const mepDeCadaDia = useMemo<Mercado["mep"]>(
    () => (mep.data ?? []).map((c) => ({ fecha: c.fecha, tasa: c.tasa })),
    [mep.data],
  );
  const mepHoy = dolar.data?.venta ?? null;
  const mercado = useMemo<Mercado>(() => {
    const v = new Map<string, PrecioVivo>(Object.entries(vivos.data?.porActivo ?? {}));
    if (deBinance) {
      const usdt = usados.find((a) => a.ticker === "USDT" && a.clase === "stable")?.id;
      const valeUnUsdt = (usdt && v.get(usdt)?.precio) || "1";
      for (const [par, id] of pares) {
        const t = deBinance.get(par);
        if (t) v.set(id, vivoDe(t, valeUnUsdt));
      }
    }
    return { cierres: todosLosCierres, vivos: v, mep: mepDeCadaDia, mepHoy };
  }, [todosLosCierres, mepDeCadaDia, mepHoy, vivos.data, deBinance, pares, usados]);

  // un Worker caído devuelve siempre la misma respuesta (y la cache, la misma referencia): sin este reloj, el
  // estado no se recalcularía y la caída no se vería nunca. También hace avanzar «hace 5 minutos».
  const [minuto, setMinuto] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const t = setInterval(() => setMinuto(Math.floor(Date.now() / 60_000)), 15_000);
    return () => clearInterval(t);
  }, []);

  const conVivo = deBinance !== null;
  const estado = useMemo<EstadoDePrecios>(() => {
    void minuto;
    const caidas = new Set<string>();
    const segmentos = new Map<Segmento, Set<string>>();
    const plats = new Map((plataformas.data ?? []).map((p) => [p.id, p.nombre]));
    const fuente = new Map(usados.map((a) => [a.id, fuenteDe(a)]));
    for (const o of operaciones.data ?? []) {
      const f = o.activo_id ? fuente.get(o.activo_id) : null;
      // los fondos se publican una vez por día: no cuentan para la hora
      if (!f || f.segmento === "fci") continue;
      const s = segmentos.get(f.segmento) ?? new Set();
      s.add(plats.get(o.plataforma_id) ?? "");
      segmentos.set(f.segmento, s);
    }
    let hora: string | null = null;
    let horaCripto: string | null = null;
    let horaResto: string | null = null;
    const ahora = Date.now();
    for (const [seg, nombres] of segmentos) {
      const h = vivos.data?.actualizado[seg] ?? null;
      if (!h || vivos.isError || ahora - Date.parse(h) > CAIDO_MS)
        for (const n of nombres) caidas.add(n);
      if (h && (hora === null || h < hora)) hora = h;
      if (seg === "cripto") horaCripto = h;
      else if (h && (horaResto === null || h < horaResto)) horaResto = h;
    }
    return {
      ok: caidas.size === 0,
      hora,
      criptoEnVivo: conVivo,
      horaCripto,
      horaResto,
      caidas: [...caidas].filter(Boolean),
    };
  }, [plataformas.data, operaciones.data, usados, vivos.data, vivos.isError, minuto, conVivo]);

  const listas = [plataformas, activos, operaciones, mep, cierres, mensuales];
  return {
    hoyF,
    datos,
    mercado,
    estado,
    cargando: listas.some((l) => !l.data && l.isPending),
    error: listas.some((l) => !l.data && l.isError),
    reintentar: () => {
      for (const l of listas) if (l.isError) void l.refetch();
    },
    reintentarPrecios: () => {
      void vivos.refetch();
      void dolar.refetch();
    },
  };
}
