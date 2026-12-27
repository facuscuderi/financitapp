import type { Currency, Mes } from "../../domain";
import { mes as armarMes, partesDeMes } from "../../domain";
import { Button, Icon, MonthPicker, Tabs } from "../ds";
import { MenuDeOpciones } from "../shell/MenuDeOpciones";
import { useTelefono } from "../useTelefono";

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

/** El año de Freelance: flechas en la compu; en la barra de arriba del teléfono, el número abre los que hay (`anios`). */
export function AnioNav({
  anio,
  anios,
  onChange,
}: {
  anio: number;
  anios: readonly number[];
  onChange: (anio: number) => void;
}) {
  const telefono = useTelefono();
  if (telefono)
    return (
      <MenuDeOpciones
        etiqueta="Elegir año"
        opciones={anios.map((a) => ({
          label: String(a),
          elegida: a === anio,
          onClick: () => onChange(a),
        }))}
        boton={(b) => (
          <button type="button" className="tope__anio" {...b}>
            {anio}
            <Icon name="alt-arrow-down" size={14} />
          </button>
        )}
      />
    );
  const flecha = (a: number, icon: "alt-arrow-left" | "alt-arrow-right") => (
    <Button
      variant="ghost"
      icon={icon}
      iconOnly
      aria-label={String(a)}
      onClick={() => onChange(a)}
    />
  );
  return (
    <div className="mes-nav">
      {flecha(anio - 1, "alt-arrow-left")}
      <span className="mes-nav__label" aria-live="polite">
        {anio}
      </span>
      {flecha(anio + 1, "alt-arrow-right")}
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
