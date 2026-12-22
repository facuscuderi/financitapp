import type { Currency, Mes } from "../../domain";
import { mes as armarMes, partesDeMes } from "../../domain";
import { MonthPicker, Tabs } from "../ds";

/**
 * Mes del encabezado: las flechas corren uno y el nombre abre los años y los meses. `meses` es cuántos muestra
 * la pantalla desde `mes` (la vista de 5 meses).
 */
export function MesNav({
  mes,
  onChange,
  meses = 1,
}: {
  mes: Mes;
  onChange: (m: Mes) => void;
  meses?: number;
}) {
  const { anio, mes: n } = partesDeMes(mes);
  return (
    <MonthPicker
      value={new Date(anio, n - 1, 1)}
      onChange={(d) => onChange(armarMes(d.getFullYear(), d.getMonth() + 1))}
      span={meses}
    />
  );
}

/** ARS o USD. */
export function MonedaTabs({
  value,
  onChange,
}: {
  value: Currency;
  onChange: (m: Currency) => void;
}) {
  return (
    <Tabs
      items={[
        { value: "ARS", icon: "banknote-2", label: "ARS" },
        { value: "USD", icon: "dollar-minimalistic", label: "USD" },
      ]}
      value={value}
      onChange={(v) => onChange(v as Currency)}
      variant="segmented"
      aria-label="Moneda"
    />
  );
}
