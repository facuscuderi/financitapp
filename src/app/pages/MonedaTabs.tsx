import type { Currency } from "../../domain";
import { Tabs } from "../ds";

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
