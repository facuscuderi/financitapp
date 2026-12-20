import type { Currency, Mes } from "../../domain";
import { partesDeMes, sumarMeses } from "../../domain";
import { Button, Tabs } from "../ds";
import { nombreMes } from "../formato";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Diciembre 2026». */
const etiquetaMes = (m: Mes) => `${cap(nombreMes(m))} ${partesDeMes(m).anio}`;

/**
 * Flechas de mes del encabezado. `etiqueta` cambia el texto (la vista de 5 meses dice «Diciembre a abril»);
 * las flechas siempre corren un mes.
 */
export function MesNav({
  mes,
  onChange,
  etiqueta = etiquetaMes,
}: {
  mes: Mes;
  onChange: (m: Mes) => void;
  etiqueta?: (m: Mes) => string;
}) {
  return (
    <div className="mes-nav">
      <Button
        variant="ghost"
        icon="alt-arrow-left"
        iconOnly
        aria-label={etiqueta(sumarMeses(mes, -1))}
        onClick={() => onChange(sumarMeses(mes, -1))}
      />
      <span className="mes-nav__label" aria-live="polite">
        {etiqueta(mes)}
      </span>
      <Button
        variant="ghost"
        icon="alt-arrow-right"
        iconOnly
        aria-label={etiqueta(sumarMeses(mes, 1))}
        onClick={() => onChange(sumarMeses(mes, 1))}
      />
    </div>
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
