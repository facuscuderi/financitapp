import { useState } from "react";
import {
  Amount,
  AmountInput,
  Button,
  DatePicker,
  Details,
  Section,
  Sheet,
  Tabs,
  TextField,
} from "../ds";
import { diaReciente, hoy } from "../formato";
import { useCambios } from "../useCambios";
import {
  type ContextoCuenta,
  type Cuenta,
  calcularCuenta,
  calcularSaldo,
  cambiosDeBorrarCuenta,
  cambiosDeCuentaNueva,
  cambiosDeSaldo,
  type FormCuenta,
  type FormSaldo,
  historialDe,
  type LineaCuenta,
  nombreDeCuenta,
} from "./cuenta";
import { deFecha } from "./formulario";
import "./panel.css";
import { dinero } from "../../data";

/** Qué abre el panel: el saldo de una cuenta o, sin cuenta, una nueva. `vez` cambia en cada apertura. */
export interface AperturaCuenta {
  cuenta: Cuenta | null;
  vez: number;
}

const sim = (moneda: string) => (moneda === "USD" ? "US$" : "$");

function Valor({ l }: { l: LineaCuenta }) {
  if (typeof l.value === "string") return <>{l.value}</>;
  return (
    <>
      <Amount
        money={l.value}
        currency={sim(l.value.currency)}
        size="sm"
        sign={l.signo ? "always" : "auto"}
        tone={l.signo ? "auto" : "neutral"}
      />
      {l.extra}
    </>
  );
}

const AsiQueda = ({ resumen }: { resumen: LineaCuenta[] }) => (
  <Section title="Así queda">
    <Details items={resumen.map((l) => ({ label: l.label, value: <Valor l={l} /> }))} />
  </Section>
);

/** Panel de Cuentas: cargar o corregir el saldo de una, borrarla, o sumar un banco o una billetera. */
export function PanelCuenta(p: {
  apertura: AperturaCuenta | null;
  onCerrar: () => void;
  ctx: ContextoCuenta;
}) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  const comun = { abierto: !!p.apertura, onCerrar: p.onCerrar, ctx: p.ctx };
  return ultima.cuenta ? (
    <PanelSaldo key={ultima.vez} cuenta={ultima.cuenta} {...comun} />
  ) : (
    <PanelNueva key={ultima.vez} {...comun} />
  );
}

interface Comun {
  abierto: boolean;
  onCerrar: () => void;
  ctx: ContextoCuenta;
}

function PanelSaldo({ cuenta, abierto, onCerrar, ctx }: Comun & { cuenta: Cuenta }) {
  const guardar = useCambios();
  const historial = historialDe(cuenta, ctx.saldos);
  const [f, setF] = useState<FormSaldo>(() => ({
    monto: historial[0] ? Number.parseFloat(historial[0].monto) : null,
    fecha: ctx.hoyF,
  }));
  const [intentado, setIntentado] = useState(false);
  const c = calcularSaldo(f, cuenta, ctx);
  const nombre = nombreDeCuenta(cuenta);

  function guardarTodo() {
    if (c.error) {
      setIntentado(true);
      return;
    }
    guardar(cambiosDeSaldo(f, c, cuenta, ctx.saldos), { aviso: `Guardaste el saldo de ${nombre}` });
    onCerrar();
  }
  function borrarTodo() {
    guardar(cambiosDeBorrarCuenta(cuenta), {
      aviso: historial.length
        ? `Borraste ${nombre}. Sus saldos anteriores quedan en la evolución`
        : `Borraste ${nombre}`,
    });
    onCerrar();
  }

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      eyebrow="Cuentas"
      icon={cuenta.tipo === "banco" ? "buildings-2" : "wallet-2"}
      title={nombre}
      description={
        historial.length
          ? "Cargá lo que dice la app hoy. El saldo anterior queda guardado."
          : "Cargá lo que dice la app hoy."
      }
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={guardarTodo}>
            Guardar
          </Button>
        </>
      }
      footerStart={
        <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
          Borrar
        </Button>
      }
    >
      <div className="panel-form">
        <div className="panel-f2">
          <AmountInput
            label="Saldo"
            size="md"
            currency={sim(cuenta.moneda)}
            defaultValue={f.monto ?? undefined}
            onChange={(monto) => setF((s) => ({ ...s, monto }))}
            allowNegative
            placeholder="0"
            error={intentado ? c.error : undefined}
          />
          <DatePicker
            label="Al día"
            value={deFecha(f.fecha)}
            onChange={(d) => setF((s) => ({ ...s, fecha: hoy(d) }))}
            max={deFecha(ctx.hoyF)}
          />
        </div>
      </div>
      <AsiQueda resumen={c.resumen} />
      {historial.length > 0 && (
        <Section title="Saldos anteriores">
          <Details
            items={historial.map((s) => ({
              label: diaReciente(s.fecha, ctx.hoyF),
              value: (
                <Amount
                  money={dinero(s.monto, cuenta.moneda)}
                  currency={sim(cuenta.moneda)}
                  size="sm"
                />
              ),
            }))}
          />
        </Section>
      )}
    </Sheet>
  );
}

function PanelNueva({ abierto, onCerrar, ctx }: Comun) {
  const guardar = useCambios();
  const [f, setF] = useState<FormCuenta>({
    nombre: "",
    tipo: "banco",
    moneda: "ARS",
    monto: null,
  });
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormCuenta>) => setF((s) => ({ ...s, ...x }));
  const c = calcularCuenta(f, ctx);

  function agregar() {
    if (c.error) {
      setIntentado(true);
      return;
    }
    guardar(cambiosDeCuentaNueva(f, c, ctx), { aviso: `Sumaste ${f.nombre.trim()} a tus cuentas` });
    onCerrar();
  }

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      eyebrow="Cuentas"
      icon="wallet-2"
      title="Nueva cuenta"
      description="Un banco o una billetera, con lo que tiene hoy."
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={agregar}>
            Agregar
          </Button>
        </>
      }
    >
      <div className="panel-form">
        <TextField
          label="Nombre"
          defaultValue={f.nombre}
          onChange={(e) => set({ nombre: e.target.value })}
          placeholder="Ej. Galicia"
          error={intentado ? c.error : undefined}
        />
        <div className="panel-f2">
          <div className="panel-campo">
            <span className="fa-field__label">Tipo</span>
            <div>
              <Tabs
                items={[
                  { value: "banco", label: "Banco", icon: "buildings-2" },
                  { value: "billetera", label: "Billetera", icon: "wallet-2" },
                ]}
                value={f.tipo}
                onChange={(v) => set({ tipo: v as FormCuenta["tipo"] })}
                variant="segmented"
                aria-label="Tipo de cuenta"
              />
            </div>
          </div>
          <div className="panel-campo">
            <span className="fa-field__label">Moneda</span>
            <div>
              <Tabs
                items={[
                  { value: "ARS", label: "Pesos", icon: "banknote-2" },
                  { value: "USD", label: "Dólares", icon: "dollar-minimalistic" },
                ]}
                value={f.moneda}
                onChange={(v) => set({ moneda: v as FormCuenta["moneda"] })}
                variant="segmented"
                aria-label="Moneda de la cuenta"
              />
            </div>
          </div>
        </div>
        <AmountInput
          label="Saldo de hoy"
          size="md"
          currency={sim(f.moneda)}
          onChange={(monto) => set({ monto })}
          allowNegative
          placeholder="0"
          hint="Lo que dice la app ahora."
        />
      </div>
      <AsiQueda resumen={c.resumen} />
    </Sheet>
  );
}
