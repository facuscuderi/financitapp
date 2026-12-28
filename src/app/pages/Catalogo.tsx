import { useState } from "react";
import {
  Amount,
  AmountInput,
  Brand,
  Button,
  Details,
  EmptyState,
  Illustration,
  illustrationNames,
  Loading,
  Modal,
  marca,
  Notice,
  NumberField,
  Panel,
  Section,
  Select,
  Sheet,
  Skeleton,
  SuggestField,
  SwipePanels,
  Switch,
  Table,
  type TableColumn,
  Tabs,
  Tag,
  TextField,
  useToast,
} from "../ds";
import { sugerir } from "../panel/sugerencias";
import { Encabezado } from "./Encabezado";

// Catálogo del design system en código, para revisarlo en el navegador en claro y en oscuro.
// No está en el menú: se entra por /ds.

interface Mov {
  id: number;
  grupo: string;
  que: string;
  cuota?: string;
  medio: string;
  monto: number;
}

const MOVS: Mov[] = [
  { id: 1, grupo: "Fijos", que: "Daily", medio: "Mercado Pago", monto: -412300 },
  { id: 2, grupo: "Fijos", que: "Alquiler", medio: "Transferencia", monto: -720000 },
  { id: 3, grupo: "Fijos", que: "Netflix", medio: "Visa Galicia", monto: -11999 },
  {
    id: 4,
    grupo: "Cuotas",
    que: "Vuelo a Bariloche",
    cuota: "3/6",
    medio: "Visa Galicia",
    monto: -82733,
  },
  {
    id: 5,
    grupo: "Cuotas",
    que: "Heladera Samsung",
    cuota: "11/12",
    medio: "Master Santander",
    monto: -64350.5,
  },
  {
    id: 6,
    grupo: "Únicos del mes",
    que: "Cena en Don Julio",
    medio: "Visa Galicia",
    monto: -86400,
  },
  { id: 7, grupo: "Únicos del mes", que: "Regalo de Enzo", medio: "MODO", monto: -38900 },
];

const COLS: TableColumn<Mov>[] = [
  { key: "que", label: "Qué", lead: { pre: (r) => r.cuota } },
  { key: "medio", label: "Medio", muted: true, brand: (r) => marca(r.medio), width: 240 },
  { key: "monto", label: "Monto", amount: true, width: 180 },
];

const LUGARES = [
  "Fiambrería La Nonna",
  "Farmacia del Sol",
  "Ferretería Rivas",
  "Kiosco La Esquina",
];

const MEDIOS = [
  { value: "mp", label: "Mercado Pago", brand: "mercadopago", group: "Billeteras" },
  { value: "modo", label: "MODO", brand: "modo", group: "Billeteras" },
  { value: "visa", label: "Visa Galicia", brand: "visa", group: "Tarjetas", hint: "cierra el 24" },
  {
    value: "master",
    label: "Master Santander",
    brand: "mastercard",
    group: "Tarjetas",
    hint: "cierra el 22",
  },
  { value: "efectivo", label: "Efectivo", icon: "wallet-2" as const, group: "Otros" },
];

export function Catalogo() {
  const [sheet, setSheet] = useState(false);
  const [modal, setModal] = useState(false);
  const [carga, setCarga] = useState(false);
  const [cantidad, setCantidad] = useState("0,5");
  const [concepto, setConcepto] = useState("");
  const { show } = useToast();

  return (
    <>
      <Encabezado
        titulo="Design system"
        moneda={
          <Tabs
            variant="segmented"
            aria-label="Moneda"
            items={[
              { value: "ars", icon: "banknote-2", label: "ARS" },
              { value: "usd", icon: "dollar-minimalistic", label: "USD" },
            ]}
          />
        }
        acciones={
          <Button variant="primary" icon="add-circle" kbd="N" onClick={() => setSheet(true)}>
            Cargar gasto
          </Button>
        }
        ajustes={[{ label: "Cargar gasto", icon: "add-circle", onClick: () => setSheet(true) }]}
      />
      <div className="pagina">
        <section className="sec">
          <span className="k">Patrimonio total</span>
          <Amount value={45917908.32} size="xl" />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "baseline" }}>
            <Amount value={11353028} size="lg" />
            <Amount value={-82733} size="md" tone="down" />
            <Amount value={59200} size="md" tone="auto" sign="always" />
            <Amount value={0.10277} currency={null} unit="BTC" decimals={5} size="md" />
            <Amount
              value={2.4}
              currency={null}
              unit="%"
              decimals={1}
              sign="always"
              tone="auto"
              size="sm"
            />
            <Amount value={7812.4} currency="US$" size="sm" />
          </div>
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Botones y etiquetas</h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <Button variant="primary" icon="add-circle">
              Cargar movimiento
            </Button>
            <Button icon="check-circle">
              Confirmaciones <Tag>3</Tag>
            </Button>
            <Button variant="ghost" iconRight="alt-arrow-down">
              Diciembre
            </Button>
            <Button variant="ghost" icon="trash-bin-minimalistic" destructive>
              Borrar
            </Button>
            <Button variant="danger">Borrar para siempre</Button>
            <Button size="sm" icon="share">
              Compartir
            </Button>
            <Button iconOnly icon="menu-dots" aria-label="Más" />
            <Button disabled>Deshabilitado</Button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <Tag>Daily</Tag>
            <Tag>Único</Tag>
            <Tag fixed>2/12</Tag>
            <Tag fixed>22 nov</Tag>
            <Brand id="santander" size={32} />
            <Brand id="balanz" size={32} />
            <Brand name="Café Tostado" size={32} />
          </div>
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Gasto del mes</h2>
            <span className="k">Tabla agrupada, subtotales en rojo</span>
          </div>
          <Table<Mov>
            columns={COLS}
            rows={MOVS}
            groupBy={(r) => r.grupo}
            groupTotal="monto"
            groupTone={() => "down"}
            onRowClick={() => setSheet(true)}
          />
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Campos</h2>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 16,
            }}
          >
            <AmountInput label="Monto" defaultValue={9800} />
            <SuggestField
              label="Concepto"
              value={concepto}
              onChange={setConcepto}
              suggestions={sugerir(LUGARES, concepto)}
              placeholder="Fiambrería La Nonna"
            />
            <Select
              label="Medio de pago"
              options={MEDIOS}
              defaultValue="visa"
              action={{ label: "Agregar medio de pago", onClick: () => {} }}
            />
            <Select
              label="Ticker"
              search="Buscá un ticker"
              showHint
              options={[
                { value: "META", label: "Meta", hint: "META" },
                { value: "GOOGL", label: "Alphabet", hint: "GOOGL" },
                { value: "MELI", label: "Mercado Libre", hint: "MELI" },
                { value: "KO", label: "Coca-Cola", hint: "KO" },
              ]}
            />
            <AmountInput label="Cuota" size="md" currency="US$" />
            <NumberField label="Cantidad" value={cantidad} onChange={setCantidad} suffix="BTC" />
            <TextField
              label="Número de factura"
              defaultValue="00003-00000128"
              error="Ya existe una factura C con ese número."
            />
          </div>
          <div style={{ maxWidth: 480, display: "flex", flexDirection: "column", gap: 16 }}>
            <Switch
              label="Su parte del daily suma a su cuenta"
              hint="Si no, el daily compartido no genera deuda."
            />
            <Switch label="Botón rápido" defaultChecked />
          </div>
          <Tabs
            items={[
              { value: "mes", label: "Mes", icon: "calendar" },
              { value: "cinco", label: "5 meses", icon: "chart-2" },
              { value: "anio", icon: "calendar", label: "Año", count: 12 },
            ]}
          />
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Tabs que se deslizan</h2>
          </div>
          <div style={{ maxWidth: 480, display: "flex", flexDirection: "column", gap: 16 }}>
            <Tabs
              full
              swipe="ds-paneles"
              aria-label="Clase de gasto"
              items={[
                { value: "fijos", label: "Fijos", icon: "refresh" },
                { value: "cuotas", label: "Cuotas", icon: "card" },
                { value: "unicos", label: "Únicos", icon: "wallet-2" },
              ]}
            />
            <SwipePanels id="ds-paneles">
              {["Fijos", "Cuotas", "Únicos del mes"].map((g) => (
                <div key={g} style={{ padding: "0 4px 16px" }}>
                  <Table<Mov>
                    columns={COLS.filter((c) => c.key !== "medio")}
                    rows={MOVS.filter((m) => m.grupo === g)}
                  />
                  <Button size="sm">Ver todo</Button>
                </div>
              ))}
            </SwipePanels>
            <Tabs
              full
              variant="segmented"
              aria-label="Período"
              items={[
                { value: "mes", label: "Mes", icon: "calendar" },
                { value: "cinco", label: "5 meses", icon: "chart-2" },
                { value: "anio", label: "Año", icon: "calendar" },
              ]}
            />
          </div>
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Estados</h2>
            <Button size="sm" onClick={() => setCarga((c) => !c)}>
              {carga ? "Ver cargado" : "Ver cargando"}
            </Button>
          </div>
          {carga ? (
            <Loading label="Cargando los movimientos">
              <Skeleton kind="amount-xl" />
              <Skeleton kind="table" rows={4} columns={["1fr", 240, 180]} />
            </Loading>
          ) : (
            <>
              <EmptyState actions={{ label: "Cargar cuota", icon: "add-circle" }}>
                No tenés cuotas en enero.
              </EmptyState>
              <EmptyState tone="error" actions={{ label: "Probar de nuevo", icon: "refresh" }}>
                No pudimos cargar los movimientos.
              </EmptyState>
              <Notice action={{ label: "Probar de nuevo", onClick: () => {} }}>
                Precios de las 14:20. Balanz no responde.
              </Notice>
            </>
          )}
          <EmptyState
            size="page"
            illustration="bienvenida"
            title="Acá vas a ver tu patrimonio y el mes"
            actions={[
              {
                label: "Cargar movimiento",
                icon: "add-circle",
                variant: "primary",
                to: "/movimientos",
              },
              { label: "Conectar cuentas", to: "/configuracion" },
            ]}
          >
            Cargá un gasto o conectá Mercado Pago, MODO y Santander para que entren solos.
          </EmptyState>
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Ilustraciones</h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
            {illustrationNames
              .filter((n) => n !== "landing")
              .map((n) => (
                <div key={n} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <Illustration name={n} />
                  <span className="k">{n}</span>
                </div>
              ))}
          </div>
        </section>

        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Paneles y avisos</h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Button onClick={() => setSheet(true)}>Abrir panel</Button>
            <Button onClick={() => setModal(true)}>Abrir modal</Button>
            <Button
              onClick={() =>
                show({
                  message: "Borraste Netflix.",
                  icon: "trash-bin-minimalistic",
                  action: { label: "Deshacer", onClick: () => {} },
                })
              }
            >
              Mostrar aviso
            </Button>
          </div>
          <Panel title="Cuenta compartida con Agos" subtitle="Diciembre">
            <span className="k">Agos te debe </span>
            <Amount value={8984.87} size="sm" />
          </Panel>
        </section>
      </div>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title="Cargar gasto"
        description="Lo pagaste vos, con tu medio."
        footerStart={
          <Button
            variant="ghost"
            icon="trash-bin-minimalistic"
            destructive
            onClick={() => setSheet(false)}
          >
            Borrar
          </Button>
        }
        footer={
          <>
            <Button onClick={() => setSheet(false)}>Cancelar</Button>
            <Button variant="primary" onClick={() => setSheet(false)}>
              Guardar
            </Button>
          </>
        }
      >
        <AmountInput label="Monto" />
        <TextField label="Concepto" placeholder="Fiambrería La Nonna" />
        <Select label="Medio de pago" options={MEDIOS} defaultValue="mp" search />
        <Section title="Así queda">
          <Details
            items={[
              { label: "Tu parte", value: <Amount value={-4900} size="sm" />, icon: "user-circle" },
              {
                label: "Agos te debe",
                value: <Amount value={4900} size="sm" />,
                icon: "users-group-rounded",
              },
              { label: "Va a", value: "Daily de diciembre", icon: "calendar" },
            ]}
          />
        </Section>
      </Sheet>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        size="sm"
        title="Borrar la cuenta de Agos"
        description="Se borran los 48 movimientos compartidos. No se puede deshacer."
        footer={
          <>
            <Button onClick={() => setModal(false)}>Cancelar</Button>
            <Button variant="danger" onClick={() => setModal(false)}>
              Borrar para siempre
            </Button>
          </>
        }
      >
        <span className="k">Tu gasto del mes no cambia: tu parte ya está en cada movimiento.</span>
      </Modal>
    </>
  );
}
