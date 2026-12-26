import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { admin, soyAdmin, type UsuarioAdmin } from "../../data/admin";
import { mesDe } from "../../domain";
import {
  cargasPorMes,
  comoEntran,
  conexionesDe,
  type FilaPantalla,
  type FilaTabla,
  type FilaTarea,
  filasDelResumen,
  filasDePantallas,
  filasDeTablas,
  filasDeTareas,
  nombreDe,
  notaDeActivos,
  notaDeTareas,
  paraAtender,
  periodoDeActivos,
  porciento,
  puntosDeActivos,
  type Seccion,
} from "../admin";
import {
  Amount,
  type AmountProps,
  BarChart,
  EmptyState,
  Icon,
  type IconName,
  LineChart,
  Loading,
  marca,
  Skeleton,
  type TabItem,
  Table,
  type TableColumn,
  Tabs,
  Tag,
} from "../ds";
import { cuandoLlego, diaReciente, fechaCorta, hoy, nombreMes } from "../formato";
import { Encabezado } from "./Encabezado";
import { NoEncontrada } from "./Vacia";

const SECCIONES: TabItem[] = [
  { value: "resumen", label: "Resumen", icon: "widget-5" },
  { value: "usuarios", label: "Usuarios", icon: "users-group-rounded" },
  { value: "uso", label: "Uso", icon: "chart-2" },
  { value: "sistema", label: "Sistema", icon: "monitor" },
];

/** Un conteo: entero, a la derecha y con los mismos números que los montos. */
const Conteo = ({ n, ...p }: { n: number } & AmountProps) => (
  <Amount value={n} currency={null} decimals={0} size="sm" tabular {...p} />
);
const cuenta = (
  key: string,
  label: string,
  width: number,
  mobile = true,
  // biome-ignore lint/suspicious/noExplicitAny: sirve para las filas de cualquiera de las tablas
): TableColumn<any> => ({
  key,
  label,
  width,
  mobile,
  align: "right",
  render: (v) => <Conteo n={v as number} />,
});

function Fila(p: { icono?: IconName; nombre: string; dato: string; n: number }) {
  return (
    <div className="daily-fila">
      {p.icono && <Icon name={p.icono} size={18} className="adm-icono" />}
      <span className="daily-fila__nombre">{p.nombre}</span>
      {p.dato && <span className="k">{p.dato}</span>}
      <span className="adm-n">
        <Conteo n={p.n} />
      </span>
    </div>
  );
}

function Titulo({ children, dato }: { children: ReactNode; dato?: ReactNode }) {
  return (
    <div className="sec__head">
      <h2 className="h2">{children}</h2>
      {dato && <span className="k">{dato}</span>}
    </div>
  );
}

const FallaDeCarga = ({ reintentar }: { reintentar: () => void }) => (
  <EmptyState
    size="page"
    tone="error"
    illustration="error"
    title="No se pudieron traer los datos"
    actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: reintentar }]}
  >
    Puede ser tu conexión o la base. Probá de nuevo en un rato.
  </EmptyState>
);

/** Mientras no estén todos los datos de la sección, su carga; si alguno falló y no hay nada guardado, el error. */
function Espera<T extends readonly unknown[]>(p: {
  de: { [K in keyof T]: UseQueryResult<T[K]> };
  cargando: ReactNode;
  children: (...datos: T) => ReactNode;
}) {
  const qs = p.de as readonly UseQueryResult<unknown>[];
  if (qs.every((q) => q.data !== undefined)) return p.children(...(qs.map((q) => q.data) as never));
  if (qs.some((q) => q.data === undefined && q.isError))
    return (
      <FallaDeCarga
        reintentar={() => {
          for (const q of qs) if (q.isError) void q.refetch();
        }}
      />
    );
  return <Loading label="Cargando la administración">{p.cargando}</Loading>;
}

const EsqueletoDeArriba = ({ titulo }: { titulo: string }) => (
  <section className="daily-arriba">
    <div className="daily-total">
      <span className="k">{titulo}</span>
      <Skeleton kind="amount-xl" />
      <Skeleton kind="text" width={240} />
    </div>
    <div className="daily-medios">
      <Skeleton kind="table" head={false} rows={4} columns={["1fr", 88]} />
    </div>
  </section>
);
const EsqueletoDeTabla = ({ titulo, filas }: { titulo?: string; filas: number }) => (
  <section className="sec">
    {titulo && <Titulo>{titulo}</Titulo>}
    <Skeleton kind="table" rows={filas} columns={["1fr", 180, 88]} />
  </section>
);

function Resumen({ yo }: { yo: string }) {
  const titulo = `Usuarios activos en ${nombreMes(mesDe(hoy()))}`;
  return (
    <Espera
      de={[
        useQuery(admin.resumen()),
        useQuery(admin.activos()),
        useQuery(admin.usuarios()),
        useQuery(admin.tareas()),
      ]}
      cargando={
        <>
          <EsqueletoDeArriba titulo={titulo} />
          <EsqueletoDeTabla titulo="Para atender" filas={3} />
          <section className="sec">
            <Titulo>Activos por día</Titulo>
            <Skeleton kind="chart" height={240} />
          </section>
        </>
      }
    >
      {([r], dias, usuarios, tareas) => {
        if (!r) return null;
        const atender = paraAtender(usuarios, filasDeTareas(tareas), yo);
        return (
          <>
            <section className="daily-arriba">
              <div className="daily-total">
                <span className="k">{titulo}</span>
                <Conteo n={r.activos_mes} size="xl" tabular={false} />
                <span className="k">{notaDeActivos(r)}</span>
              </div>
              <div className="daily-medios">
                {filasDelResumen(r, usuarios).map((f) => (
                  <Fila key={f.titulo} nombre={f.titulo} dato={f.dato} n={f.n} />
                ))}
              </div>
            </section>
            <section className="sec">
              <Titulo>Para atender</Titulo>
              {atender.length ? (
                <div>
                  {atender.map((a) => (
                    <div key={a.id} className="daily-fila adm-atender">
                      <Icon name={a.icono} size={18} className="adm-icono" />
                      <span className="adm-atender__texto">{a.texto}</span>
                      <span className="k adm-atender__dato">{a.dato}</span>
                      <Link to="/admin" hash={a.seccion} className="lnk adm-atender__ver">
                        {a.ver}
                      </Link>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon="check-circle" title="Nada para atender.">
                  Si falla una tarea o no se lee un mail, aparece acá.
                </EmptyState>
              )}
            </section>
            <section className="sec">
              <Titulo dato={periodoDeActivos(dias)}>Activos por día</Titulo>
              <LineChart
                data={puntosDeActivos(dias)}
                currency={null}
                decimals={0}
                zero
                height={240}
                vsLabel={(d) => `vs. ${d.label}`}
                label="Usuarios activos por día"
              />
            </section>
          </>
        );
      }}
    </Espera>
  );
}

interface FilaUsuario {
  id: string;
  nombre: string;
  mail: string;
  conexiones: string;
  acceso: string;
  alta: string;
  ultima: string;
  dias: number;
  movimientos: number;
  [k: string]: unknown;
}
const COLS_USUARIOS: TableColumn<FilaUsuario>[] = [
  { key: "nombre", label: "Usuario", lead: { icon: () => "user-circle" } },
  { key: "mail", label: "Mail", muted: true, width: 220, mobile: false },
  { key: "conexiones", label: "Conexiones", muted: true, width: 240, mobile: false },
  { key: "acceso", label: "Qué ves", tag: true, width: 110, mobile: false },
  { key: "alta", label: "Alta", muted: true, width: 100, mobile: false },
  { key: "ultima", label: "Última vez", muted: true, width: 110 },
  cuenta("dias", "Días activos", 110),
  cuenta("movimientos", "Movimientos", 120, false),
];

function Usuarios({ yo }: { yo: string }) {
  return (
    <Espera de={[useQuery(admin.usuarios())]} cargando={<EsqueletoDeTabla filas={5} />}>
      {(usuarios) => {
        const hoyF = hoy();
        const dia = (iso: string) => diaReciente(hoy(new Date(iso)), hoyF);
        const filas = [...usuarios]
          .sort((a, b) => b.dias_activos - a.dias_activos)
          .map(
            (u): FilaUsuario => ({
              id: u.id,
              nombre: nombreDe(u, yo),
              // sin nombre, el mail ya está en la primera columna
              mail: u.nombre?.trim() ? u.mail : "",
              conexiones: conexionesDe(u),
              acceso: u.aceptada_at || u.id === yo ? "Completo" : "Solo uso",
              alta: fechaCorta(hoy(new Date(u.alta))),
              ultima: u.ultima_at ? dia(u.ultima_at) : "Nunca",
              dias: u.dias_activos,
              movimientos: u.movimientos,
            }),
          );
        return (
          <section className="sec">
            <Table caption="Usuarios de Financitapp" columns={COLS_USUARIOS} rows={filas} />
            {usuarios.length > 1 ? (
              <span className="k">
                <span className="cfg-largo">
                  Días activos y movimientos, de los últimos 30 días. «Solo uso» es quien no aceptó
                  que veas sus datos: ves cuánto usa la app, nunca su plata.
                </span>
                <span className="cfg-corto">Días activos de los últimos 30.</span>
              </span>
            ) : (
              <EmptyState icon="lock-keyhole-minimalistic" title="El registro está cerrado.">
                Cuando invites a alguien, aparece acá con su primer ingreso.
              </EmptyState>
            )}
          </section>
        );
      }}
    </Espera>
  );
}

const COLS_PANTALLAS: TableColumn<FilaPantalla>[] = [
  { key: "pantalla", label: "Pantalla", lead: { icon: (r) => r.icono } },
  cuenta("personas", "Usuarios", 140, false),
  { key: "telefono", label: "Desde el teléfono", muted: true, align: "right", width: 180 },
  cuenta("veces", "Veces", 100),
];

function Uso() {
  return (
    <Espera
      de={[useQuery(admin.pantallas()), useQuery(admin.cargas()), useQuery(admin.usuarios())]}
      cargando={
        <>
          <EsqueletoDeArriba titulo="Pantallas abiertas en 30 días" />
          <EsqueletoDeTabla titulo="Pantallas más abiertas" filas={6} />
        </>
      }
    >
      {(pantallas, cargas, usuarios) => {
        const { filas, total, telefono } = filasDePantallas(pantallas);
        return (
          <>
            <section className="daily-arriba">
              <div className="daily-total">
                <span className="k">Pantallas abiertas en 30 días</span>
                <Conteo n={total} size="xl" tabular={false} />
                {total > 0 && (
                  <span className="k">
                    {porciento(telefono, total)} desde el teléfono y{" "}
                    {porciento(total - telefono, total)} desde la compu.
                  </span>
                )}
              </div>
              <div className="daily-medios">
                <div className="sec__head daily-medios__head">
                  <span className="k">Cómo entran los movimientos</span>
                </div>
                {comoEntran(cargas).map((o) => (
                  <Fila key={o.nombre} icono={o.icono} nombre={o.nombre} dato={o.pct} n={o.n} />
                ))}
              </div>
            </section>
            <section className="sec">
              <Titulo dato="Últimos 30 días">Pantallas más abiertas</Titulo>
              {filas.length ? (
                <Table
                  caption="Pantallas más abiertas"
                  columns={COLS_PANTALLAS}
                  rows={filas}
                  footer={{
                    pantalla: "Total",
                    telefono: porciento(telefono, total),
                    veces: <Conteo n={total} />,
                  }}
                />
              ) : (
                <EmptyState icon="clock-circle" title="Todavía no se abrió ninguna." />
              )}
            </section>
            <section className="sec">
              <Titulo dato={usuarios.length > 1 ? "De todos los usuarios" : undefined}>
                Movimientos cargados por mes
              </Titulo>
              <BarChart
                data={cargasPorMes(cargas)}
                currency={null}
                decimals={0}
                height={240}
                label="Movimientos cargados por mes"
              />
            </section>
          </>
        );
      }}
    </Espera>
  );
}

const COLS_TAREAS: TableColumn<FilaTarea>[] = [
  { key: "tarea", label: "Tarea", lead: { icon: (r) => r.icono } },
  { key: "para", label: "Para", muted: true, width: 160, mobile: false },
  { key: "cada", label: "Cuándo corre", muted: true, width: 200, mobile: false },
  { key: "ultima", label: "Última que anduvo", muted: true, width: 180, mobile: false },
  {
    key: "estado",
    label: "Estado",
    width: 130,
    render: (_, r) => (
      <span title={r.fallas.join("\n") || undefined}>
        <Tag
          className={
            r.estado === "Con fallas" || r.estado === "Atrasada"
              ? "adm-estado adm-mal"
              : "adm-estado"
          }
        >
          {r.estado}
        </Tag>
      </span>
    ),
  },
];

interface FilaMail {
  id: string;
  nombre: string;
  banco: string;
  ultimo: string;
  leidos: number;
  sinLeer: number;
  [k: string]: unknown;
}
const COLS_MAILS: TableColumn<FilaMail>[] = [
  { key: "nombre", label: "Usuario", lead: { icon: () => "user-circle" } },
  {
    key: "banco",
    label: "Banco",
    muted: true,
    width: 200,
    brand: (r) => marca(r.banco),
    mobile: false,
  },
  { key: "ultimo", label: "Último aviso", muted: true, width: 180, mobile: false },
  cuenta("leidos", "Leídos", 80),
  cuenta("sinLeer", "Sin leer", 90),
];

const COLS_TABLAS: TableColumn<FilaTabla>[] = [
  { key: "tabla", label: "Tabla" },
  cuenta("filas", "Filas", 100),
  {
    key: "mb",
    label: "Tamaño",
    width: 110,
    align: "right",
    render: (v) => (
      <Amount
        value={v as number}
        currency={null}
        decimals={1}
        unit="MB"
        size="sm"
        tabular
        fadeCents={false}
      />
    ),
  },
];

const conMail = (u: UsuarioAdmin) => u.mail_ultimo_at !== null;

function Sistema({ yo }: { yo: string }) {
  return (
    <Espera
      de={[useQuery(admin.tareas()), useQuery(admin.usuarios()), useQuery(admin.base())]}
      cargando={
        <>
          <EsqueletoDeTabla titulo="Tareas" filas={5} />
          <EsqueletoDeTabla titulo="Mails del banco" filas={1} />
          <EsqueletoDeTabla titulo="Base de datos" filas={6} />
        </>
      }
    >
      {(datosDeTareas, usuarios, datosDeBase) => {
        const tareas = filasDeTareas(datosDeTareas);
        const base = filasDeTablas(datosDeBase);
        const mails = usuarios.filter(conMail).map(
          (u): FilaMail => ({
            id: u.id,
            nombre: nombreDe(u, yo),
            banco: "Santander",
            ultimo: u.mail_ultimo_at ? cuandoLlego(u.mail_ultimo_at) : "",
            leidos: u.mails_leidos,
            sinLeer: u.mails_sin_leer,
          }),
        );
        return (
          <>
            <section className="sec">
              <Titulo dato={notaDeTareas(tareas)}>Tareas</Titulo>
              <Table caption="Tareas automáticas" columns={COLS_TAREAS} rows={tareas} />
              {tareas
                .filter((t) => t.fallas.length)
                .map((t) => (
                  <span key={t.id} className="k adm-fallas">
                    {t.tarea}: {t.fallas.join(". ")}
                  </span>
                ))}
            </section>
            <section className="sec">
              <Titulo dato="Últimos 30 días">Mails del banco</Titulo>
              {mails.length ? (
                <Table caption="Mails del banco por usuario" columns={COLS_MAILS} rows={mails} />
              ) : (
                <EmptyState icon="letter" title="Todavía no llegó ninguno.">
                  Aparecen cuando alguien conecta su banco.
                </EmptyState>
              )}
            </section>
            <section className="sec">
              <Titulo dato={base.texto}>Base de datos</Titulo>
              <div className="adm-barra" aria-hidden="true">
                <div style={{ width: `${base.pct}%` }} />
              </div>
              <Table caption="Tamaño por tabla" columns={COLS_TABLAS} rows={base.filas} />
            </section>
          </>
        );
      }}
    </Espera>
  );
}

/**
 * Administración (canvas: Admin.dc.html): cuánta gente usa la app, quiénes son, qué pantallas abren y cómo viene lo
 * automático. Solo lectura y solo para quien administra: a los demás la base no les contesta y acá es una página que no
 * existe.
 */
export function Admin() {
  const quien = useQuery(soyAdmin());
  const navigate = useNavigate();
  const hash = useRouterState({ select: (s) => s.location.hash });
  const seccion = (SECCIONES.find((s) => s.value === hash)?.value ?? "resumen") as Seccion;
  const usuarios = useQuery({ ...admin.usuarios(), enabled: !!quien.data }).data?.length;
  if (quien.data === null) return <NoEncontrada />;
  // hasta saber quién es, ni el título: a quien no administra no se le muestra que la pantalla existe
  if (quien.isPending)
    return (
      <Loading className="pagina adm" label="Cargando">
        <Skeleton kind="table" rows={5} columns={["1fr", 180, 88]} />
      </Loading>
    );
  const yo = quien.data;
  return (
    <>
      <Encabezado titulo="Administración" />
      <div className="pagina adm">
        <div className="sec__head cfg-cabeza">
          <Tabs
            items={SECCIONES}
            value={seccion}
            onChange={(v) => void navigate({ to: "/admin", hash: v, replace: true })}
            variant="line"
            aria-label="Secciones de Administración"
            className="cfg-tabs"
          />
          {seccion === "usuarios" && usuarios !== undefined && (
            <span className="k">{usuarios === 1 ? "1 usuario" : `${usuarios} usuarios`}</span>
          )}
        </div>
        <div className="adm-seccion">
          {!yo ? (
            <FallaDeCarga reintentar={() => void quien.refetch()} />
          ) : seccion === "usuarios" ? (
            <Usuarios yo={yo} />
          ) : seccion === "uso" ? (
            <Uso />
          ) : seccion === "sistema" ? (
            <Sistema yo={yo} />
          ) : (
            <Resumen yo={yo} />
          )}
        </div>
      </div>
    </>
  );
}
