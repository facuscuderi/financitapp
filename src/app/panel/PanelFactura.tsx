import { useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { borrar, consultas, crear, type Fila, nuevaId } from "../../data";
import { type Fecha, money, partesDeFecha } from "../../domain";
import {
  AmountInput,
  Button,
  DatePicker,
  Details,
  Icon,
  Modal,
  NumberField,
  Section,
  Select,
  type SelectOption,
  Sheet,
  Tabs,
  TextField,
} from "../ds";
import type { AperturaFactura, SoltarEnPanel } from "../factura/contexto";
import { useLector } from "../factura/contexto";
import {
  asiQueda,
  cambiosDeEdicion,
  cambiosDeNueva,
  esCategoria,
  siguienteNumero,
  tasaIibb,
  yaCargada,
} from "../factura/factura";
import { ValorAsi } from "../factura/LeerFactura";
import { hoy, MESES } from "../formato";
import { useCambios } from "../useCambios";
import { opcionDeMedio } from "./catalogo";
import { aFecha, deFecha } from "./formulario";
import "./panel.css";

/** Valor del cliente que sale del PDF y se crea al guardar. */
const NUEVO = "__nuevo__";
/** En un teléfono no se arrastran archivos: se elige. */
const tactil = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

interface Form {
  tipo: "C" | "E";
  monto: number | null;
  concepto: string;
  cliente: string | null;
  /** `null`: el que sigue del tipo. */
  numero: number | null;
  fecha: Fecha;
  cobro: Fecha;
  /** El cobro sigue a la fecha de la factura hasta que lo cambiás a mano. */
  cobroAMano: boolean;
  medio: string | null;
  dolar: number | null;
  nota: string;
}

function formDe(a: AperturaFactura): Form {
  const hoyF = hoy();
  if (a.base.kind === "factura") {
    const f = a.base.fila;
    const cobro = f.fecha_cobro ?? f.fecha;
    return {
      tipo: f.tipo === "E" ? "E" : "C",
      monto: Number.parseFloat(f.monto),
      concepto: f.descripcion ?? "",
      cliente: f.cliente_id,
      numero: f.numero,
      fecha: f.fecha,
      cobro,
      cobroAMano: cobro !== f.fecha,
      medio: f.medio_id,
      dolar: f.tipo_cambio ? Number.parseFloat(f.tipo_cambio) : null,
      nota: f.nota ?? "",
    };
  }
  const p = a.base.prefill;
  const fecha = p?.fecha ?? hoyF;
  // lo que llega de un PDF se cobra hoy (o el día de la factura, si es más adelante)
  const cobro = p && fecha < hoyF ? hoyF : fecha;
  return {
    tipo: p?.tipo ?? "C",
    monto: p?.monto ?? null,
    concepto: p?.concepto ?? "",
    cliente: p?.cliente ?? (p?.clienteNuevo ? NUEVO : null),
    numero: p?.numero ?? null,
    fecha,
    cobro,
    cobroAMano: cobro !== fecha,
    medio: null,
    dolar: p?.dolar ?? null,
    nota: "",
  };
}

/** Panel de factura (canvas: CargarFactura): el mismo para cargar, completar con el PDF, editar y borrar. */
export function PanelFactura(p: {
  apertura: AperturaFactura | null;
  soltar: SoltarEnPanel;
  onCerrar: () => void;
}) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  return (
    <Formulario
      key={ultima.sesion}
      a={ultima}
      abierto={!!p.apertura}
      soltar={p.soltar}
      onCerrar={p.onCerrar}
    />
  );
}

function Formulario({
  a,
  abierto,
  soltar,
  onCerrar,
}: {
  a: AperturaFactura;
  abierto: boolean;
  soltar: SoltarEnPanel;
  onCerrar: () => void;
}) {
  const hoyF = hoy();
  const guardar = useCambios();
  const lector = useLector();
  const facturas = useQuery(consultas.facturas()).data ?? [];
  const clientes = useQuery(consultas.clientes()).data ?? [];
  const perfil = useQuery(consultas.perfil()).data?.[0];
  const mep = useQuery(consultas.mep()).data?.[0];
  const medios = useQuery(consultas.medios()).data ?? [];
  const [f, setF] = useState<Form>(() => formDe(a));
  const [intentado, setIntentado] = useState(a.base.kind === "nueva" && !!a.base.marcar);
  const [modal, setModal] = useState<{ nombre: string } | null>(null);
  // una lectura con el panel abierto: el formulario vuelve a arrancar con lo leído, sin que el panel salga y entre
  const [vista, setVista] = useState(a);
  if (vista !== a) {
    setVista(a);
    setF(formDe(a));
    setIntentado(a.base.kind === "nueva" && !!a.base.marcar);
  }
  const set = (x: Partial<Form>) => setF((s) => ({ ...s, ...x }));

  const editando: Fila<"facturas"> | null = a.base.kind === "factura" ? a.base.fila : null;
  const prefill = a.base.kind === "nueva" ? a.base.prefill : undefined;
  const otras = facturas.filter((x) => x.id !== editando?.id);
  const E = f.tipo === "E";
  const sim = E ? "US$" : "$";
  const numero = f.numero ?? siguienteNumero(otras, f.tipo);
  const repetida = yaCargada(facturas, f.tipo, numero, editando?.id);
  const anterior = otras
    .filter((x) => x.tipo === f.tipo && x.numero < numero)
    .sort((x, y) => y.numero - x.numero)[0];
  // dónde entró la plata: las cuentas (no las tarjetas de crédito); sin cuentas, no se pregunta
  const cuentas = medios.filter((m) => m.tipo !== "credito" && (!m.borrado_at || m.id === f.medio));
  const medio = cuentas.find((m) => m.id === f.medio) ?? null;
  const dolarMep = mep ? Number.parseFloat(mep.tasa) : null;
  const dolar = E ? (f.dolar ?? dolarMep) : null;
  const monto = f.monto && f.monto > 0 ? money(f.monto.toFixed(2), E ? "USD" : "ARS") : null;

  const errores: Partial<Record<"monto" | "concepto" | "cliente" | "numero" | "cobro", string>> =
    {};
  if (!monto) errores.monto = "Falta el monto";
  if (!f.concepto.trim()) errores.concepto = "Contá qué facturaste";
  if (!f.cliente) errores.cliente = "Elegí un cliente";
  if (!numero) errores.numero = "Falta el número";
  else if (repetida) errores.numero = `Ya cargaste la ${f.tipo} ${numero}`;
  if (f.cobro < f.fecha) errores.cobro = "Es antes de la factura";
  const err = (k: keyof typeof errores) =>
    intentado || (k === "numero" && repetida) || k === "cobro" ? errores[k] : undefined;

  const resumen = asiQueda({
    tipo: f.tipo,
    monto,
    dolar: dolar ? String(dolar) : null,
    fecha: f.fecha,
    cobro: f.cobro,
    hoy: hoyF,
    medio: medio?.nombre ?? null,
    otras,
    tasa: tasaIibb(facturas),
    categoria: esCategoria(perfil?.monotributo_categoria) ? perfil.monotributo_categoria : null,
  });

  const opciones: SelectOption[] = [
    ...(prefill?.clienteNuevo
      ? [{ value: NUEVO, label: prefill.clienteNuevo.nombre, hint: "Nuevo" }]
      : []),
    ...clientes
      .filter((c) => !c.borrado_at || c.id === f.cliente)
      .map((c) => ({ value: c.id, label: c.nombre })),
  ];

  function guardarTodo() {
    if (Object.keys(errores).length || !monto) {
      setIntentado(true);
      return;
    }
    const comun = {
      tipo: f.tipo,
      numero,
      fecha: f.fecha,
      cobro: f.cobro,
      monto,
      descripcion: f.concepto,
      dolar: E && dolar ? String(dolar) : null,
      medio: f.medio,
      nota: f.nota,
      tasa: tasaIibb(facturas),
    };
    const pre = `${f.tipo} ${numero}`;
    if (editando) {
      guardar(
        cambiosDeEdicion(editando, { ...comun, clienteId: f.cliente ?? editando.cliente_id }),
        {
          aviso: `Guardaste la factura ${pre}`,
        },
      );
    } else {
      const nuevo = f.cliente === NUEVO && prefill?.clienteNuevo;
      const { cambios } = cambiosDeNueva({
        ...comun,
        cliente: nuevo
          ? { nuevo: prefill.clienteNuevo?.nombre ?? "", pais: prefill.clienteNuevo?.pais ?? null }
          : { id: f.cliente ?? "" },
        cuit: prefill?.cuit ?? null,
        razonSocial: prefill?.razonSocial ?? null,
      });
      guardar(cambios, { aviso: `Cargaste la factura ${pre}` });
    }
    onCerrar();
  }

  function borrarTodo() {
    if (!editando) return;
    guardar([borrar("facturas", editando)], {
      aviso: `Borraste la factura ${editando.tipo} ${editando.numero}`,
    });
    onCerrar();
  }

  function agregarCliente() {
    const nombre = modal?.nombre.trim();
    if (!nombre) return;
    const id = nuevaId();
    guardar(
      [
        crear("clientes", {
          id,
          nombre,
          pais: null,
          borrado_at: null,
          origen: "manual",
          origen_ref: null,
          created_at: new Date().toISOString(),
        }),
      ],
      { aviso: `Sumaste a ${nombre} a tus clientes` },
    );
    set({ cliente: id });
    setModal(null);
  }

  const nombreCliente = clientes.find((c) => c.id === editando?.cliente_id)?.nombre;
  const fechaDesc = editando ? partesDeFecha(editando.fecha) : null;
  const leido = !soltar.encima && !soltar.leyendo && !soltar.error && prefill?.archivo;
  const lee = a.base.kind === "nueva" && !!a.base.lee;

  return (
    <>
      <Sheet
        open={abierto}
        onClose={onCerrar}
        title={editando ? `Factura ${editando.tipo} ${editando.numero}` : "Nueva factura"}
        description={
          editando && fechaDesc
            ? `${nombreCliente ? `${nombreCliente}, ` : ""}${fechaDesc.dia} de ${MESES[fechaDesc.mes - 1]}`
            : undefined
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
          editando ? (
            <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
              Borrar
            </Button>
          ) : undefined
        }
      >
        <Fragment key={a.vez}>
          <Tabs
            items={[
              { value: "C", label: "Factura C", icon: "document-text" },
              { value: "E", label: "Factura E, al exterior", icon: "global" },
            ]}
            value={f.tipo}
            onChange={(v) => {
              const tipo = v === "E" ? "E" : "C";
              // al cambiar de tipo, el número pasa al que sigue (o vuelve al suyo, si estás editando)
              set({ tipo, numero: editando && editando.tipo === tipo ? editando.numero : null });
            }}
            aria-label="Tipo de factura"
          />
          {!editando && (
            <div
              className={`soltar${soltar.encima ? " soltar--encima" : soltar.error ? " soltar--error" : leido ? " soltar--leido" : ""}`}
            >
              <Icon name="document-text" size={18} />
              <span className="soltar__t">
                <b>
                  {soltar.encima
                    ? "Soltalo y se completa solo"
                    : soltar.leyendo
                      ? "Leyendo la factura…"
                      : soltar.error
                        ? soltar.error.titulo
                        : leido
                          ? "Completado con el PDF"
                          : tactil()
                            ? "Completala con el PDF"
                            : "Soltá el PDF de ARCA acá"}
                </b>
                {soltar.error
                  ? soltar.error.texto
                  : leido
                    ? prefill?.archivo
                    : tactil()
                      ? "Se lee en tu navegador."
                      : "O elegilo. Se lee en tu navegador."}
              </span>
              <Button variant="ghost" size="sm" onClick={lector.elegirPdf}>
                {leido ? "Elegir otro" : "Elegir PDF"}
              </Button>
            </div>
          )}
          <div className={`panel-form${lee ? " panel-form--lee" : ""}`}>
            <TextField
              label="Concepto"
              defaultValue={f.concepto}
              onChange={(e) => set({ concepto: e.target.value })}
              placeholder="Ej. Diseño de la landing"
              error={err("concepto")}
            />
            <AmountInput
              label="Monto"
              size="md"
              currency={sim}
              defaultValue={f.monto ?? undefined}
              onChange={(v) => set({ monto: v })}
              placeholder="0"
              hint={E ? "En dólares, como dice la factura" : undefined}
              error={err("monto")}
            />
            <div className="panel-f2">
              <Select
                label="Cliente"
                options={opciones}
                value={f.cliente ?? undefined}
                onChange={(v) => set({ cliente: v })}
                placeholder="Elegí un cliente"
                action={{ label: "Agregar cliente", onClick: () => setModal({ nombre: "" }) }}
                error={err("cliente")}
              />
              <NumberField
                label="Número"
                decimals={0}
                value={numero ? String(numero) : ""}
                onChange={(v) => {
                  const n = Number.parseInt(v.replace(/\D/g, ""), 10);
                  set({ numero: Number.isNaN(n) ? 0 : n });
                }}
                hint={
                  anterior
                    ? `La anterior es la ${anterior.tipo} ${anterior.numero}`
                    : `La primera ${f.tipo}`
                }
                error={err("numero")}
              />
            </div>
            <div className="panel-f2">
              <DatePicker
                label="Fecha de factura"
                defaultValue={deFecha(f.fecha)}
                onChange={(d) => {
                  const fecha = aFecha(d);
                  setF((s) => ({ ...s, fecha, cobro: s.cobroAMano ? s.cobro : fecha }));
                }}
              />
              <DatePicker
                label="Fecha de cobro"
                value={deFecha(f.cobro)}
                onChange={(d) => set({ cobro: aFecha(d), cobroAMano: true })}
                error={err("cobro")}
              />
            </div>
            {(cuentas.length > 0 || E) && (
              <div className={cuentas.length > 0 && E ? "panel-f2" : "panel-form"}>
                {cuentas.length > 0 && (
                  <Select
                    label="Dónde entró"
                    options={cuentas.map(opcionDeMedio)}
                    value={f.medio ?? undefined}
                    onChange={(v) => set({ medio: v })}
                    placeholder="Elegí la cuenta"
                  />
                )}
                {E && (
                  <AmountInput
                    label="Dólar del cobro"
                    size="md"
                    currency="$"
                    defaultValue={f.dolar ?? undefined}
                    onChange={(v) => set({ dolar: v })}
                    placeholder={dolarMep ? String(dolarMep).replace(".", ",") : undefined}
                    hint="Si lo dejás vacío, el MEP de hoy"
                  />
                )}
              </div>
            )}
          </div>
          <Section title="Así queda">
            <Details items={resumen.map((l) => ({ label: l.label, value: <ValorAsi l={l} /> }))} />
          </Section>
          <TextField
            label="Nota"
            defaultValue={f.nota}
            onChange={(e) => set({ nota: e.target.value })}
            placeholder="Opcional"
          />
        </Fragment>
      </Sheet>

      {/* sumar un cliente sin salir de la carga */}
      <Modal
        open={!!modal}
        onClose={() => setModal(null)}
        title="Nuevo cliente"
        description="Queda en tu lista para las próximas facturas."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(null)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={agregarCliente}>
              Agregar
            </Button>
          </>
        }
      >
        <div className="panel-form">
          <TextField
            label="Nombre"
            placeholder="Ej. Estudio Sur"
            onChange={(e) => setModal({ nombre: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") agregarCliente();
            }}
          />
        </div>
      </Modal>
    </>
  );
}
