import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { dispositivos } from "../../data/avisos";
import { deApple } from "../avisos";
import { Button, EmptyState, Loading, Notice, Skeleton, Switch } from "../ds";
import { cuandoLlego } from "../formato";
import { MuestraDeAviso } from "../panel/MuestraDeAviso";
import { PasosDeInicio } from "../panel/PasosDeInicio";
import { type AvisosAca, useAvisos } from "../useAvisos";
import { useGrupos } from "../useGrupo";
import { usePreferencias } from "../usePreferencias";
import { useTelefono } from "../useTelefono";
import "./avisos.css";

function ProbarAviso({ avisos }: { avisos: AvisosAca }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      icon="bell"
      onClick={avisos.probar}
      disabled={avisos.ocupado}
    >
      {avisos.mandando ? "Mandando…" : "Mandar una de prueba"}
    </Button>
  );
}

/**
 * La sección Notificaciones de Configuración (canvas: Avisos.dc.html): lo de este dispositivo, qué te avisa y dónde más te llegan. Baja
 * aparte, al abrirla. «Mandar una de prueba» va, en la compu, en `lugar` (a la derecha de las secciones); en el teléfono, debajo de la perilla.
 */
export function Avisos({ lugar }: { lugar: HTMLElement | null }) {
  const avisos = useAvisos();
  const telefono = useTelefono();
  const apple = deApple(navigator);
  const este = apple ? `Este ${apple}` : "Este navegador";
  if (!avisos.estado)
    return (
      <Loading label="Mirando las notificaciones de este dispositivo">
        <Skeleton kind="table" rows={3} head={false} columns={["1fr", 120]} />
      </Loading>
    );
  switch (avisos.estado) {
    case "activos":
      return (
        <>
          {lugar && !telefono && createPortal(<ProbarAviso avisos={avisos} />, lugar)}
          <Activos avisos={avisos} donde={este.replace("Este", "este")} />
        </>
      );
    case "bloqueados":
      return <Bloqueados avisos={avisos} apple={apple} />;
    case "sin-instalar":
      return (
        <Afuera
          titulo="Primero, poné Financitapp en tu inicio"
          texto={`El ${apple} solo deja mandar notificaciones a las apps que están en la pantalla de inicio.`}
        >
          <PasosDeInicio>
            Abrí Financitapp desde el ícono nuevo, entrá a tu cuenta y activá las notificaciones acá
            mismo.
          </PasosDeInicio>
        </Afuera>
      );
    case "no-disponible":
      return (
        <EmptyState
          size="page"
          illustration="sin-avisos"
          title={`${este} no puede recibir notificaciones`}
        >
          {apple
            ? `Hace falta iOS 16.4 o más nuevo. Actualizalo desde la Configuración del ${apple}, en General, o activalas en otro dispositivo.`
            : "Puede ser una ventana de incógnito o un navegador viejo. Activalas desde otro navegador o desde tu teléfono."}
        </EmptyState>
      );
    case "caidos":
      return (
        <EmptyState
          size="page"
          illustration="sin-avisos"
          title="Las notificaciones no están disponibles por ahora"
        >
          No es tu dispositivo. Probá de nuevo más tarde.
        </EmptyState>
      );
    case "apagados":
      return (
        <EmptyState
          size="page"
          illustration="avisos"
          title="Activá las notificaciones en este dispositivo"
          actions={[
            <Button
              key="activar"
              variant="primary"
              icon="bell"
              onClick={avisos.activar}
              disabled={avisos.ocupado}
            >
              {avisos.ocupado ? "Activando…" : "Activar notificaciones"}
            </Button>,
            avisos.falla === "activar" && (
              <div key="falla" className="cfg-aviso-vacio">
                <Notice tone="error">
                  No se pudieron activar. Revisá la conexión y probá de nuevo.
                </Notice>
              </div>
            ),
          ]}
        >
          Te avisan cuando alguien carga un gasto que comparten, cambia tu parte o te pasa plata.
        </EmptyState>
      );
  }
}

function Activos({ avisos, donde }: { avisos: AvisosAca; donde: string }) {
  const lista = useQuery(dispositivos());
  // el de acá, primero
  const filas = [...(lista.data ?? [])].sort(
    (a, b) => Number(b.id === avisos.id) - Number(a.id === avisos.id),
  );
  return (
    <div className="avs">
      <section className="avs__parte">
        <Switch
          label={`Notificaciones en ${donde}`}
          hint="Se activan en cada dispositivo por separado."
          checked
          onChange={avisos.apagar}
          disabled={avisos.ocupado}
        />
        <div className="solo-celu">
          <ProbarAviso avisos={avisos} />
        </div>
      </section>
      <QueTeAvisa />
      <section className="avs__parte">
        <h2 className="h2">Dónde te llegan</h2>
        {!lista.data ? (
          lista.isError ? (
            <Notice
              tone="error"
              action={{ label: "Probar de nuevo", onClick: () => void lista.refetch() }}
            >
              No se pudieron traer tus dispositivos.
            </Notice>
          ) : (
            <Loading label="Cargando tus dispositivos">
              <Skeleton kind="table" rows={2} head={false} columns={["1fr", 120]} />
            </Loading>
          )
        ) : (
          <ul className="avs__lista">
            {filas.map((d) => {
              const aca = d.id === avisos.id;
              return (
                <li key={d.id} className="avs__disp">
                  <span className="avs__nombre">{d.nombre}</span>
                  <span className="k">
                    {aca
                      ? "Este"
                      : d.ultimo_at
                        ? `Último, ${cuandoLlego(d.ultimo_at).toLowerCase()}`
                        : ""}
                  </span>
                  {!aca && (
                    <span className="avs__sacar">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Sacar ${d.nombre}`}
                        onClick={() => avisos.sacar(d)}
                        disabled={avisos.ocupado}
                      >
                        Sacar
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Qué te avisa y si los montos se leen con el teléfono bloqueado. Vale para todos tus dispositivos. */
function QueTeAvisa() {
  const { datos, error, reintentar, cambiar } = usePreferencias();
  const otro = useGrupos().grupos[0]?.nombre;
  if (!datos)
    return (
      <section className="avs__parte">
        <h2 className="h2">Qué te avisa</h2>
        {error ? (
          <Notice tone="error" action={{ label: "Probar de nuevo", onClick: reintentar }}>
            No se pudo traer lo que elegiste.
          </Notice>
        ) : (
          <Loading label="Cargando lo que elegiste">
            <Skeleton kind="table" rows={3} head={false} columns={["1fr", 52]} />
          </Loading>
        )}
      </section>
    );
  return (
    <>
      <section className="avs__parte">
        <h2 className="h2">Qué te avisa</h2>
        <Switch
          label="Un gasto nuevo"
          checked={datos.gastos}
          onChange={(si) => cambiar("gastos", si)}
        />
        <Switch
          label="Un cambio en tu parte"
          hint={`También si ${otro ?? "alguien"} borra o recupera un gasto.`}
          checked={datos.cambios}
          onChange={(si) => cambiar("cambios", si)}
        />
        <Switch
          label="Plata que se pasan"
          checked={datos.pagos}
          onChange={(si) => cambiar("pagos", si)}
        />
        <span className="k">Lo que hacés vos nunca te llega.</span>
      </section>
      <section className="avs__parte">
        <h2 className="h2">En la pantalla bloqueada</h2>
        <Switch
          label="Mostrar los montos"
          hint="Se leen sin desbloquear el teléfono."
          checked={datos.montos}
          onChange={(si) => cambiar("montos", si)}
        />
        <MuestraDeAviso
          titulo={`${otro ?? "Sofía"} cargó Merienda en Las Violetas`}
          texto={
            datos.montos ? "$ 20.000, tu parte es $ 10.000" : "Abrí Financitapp para ver tu parte"
          }
        />
      </section>
    </>
  );
}

/** Lo que hay que resolver afuera de la app: qué pasa y los pasos. */
function Afuera(p: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <div className="avs-fuera">
      <div className="avs-fuera__t">
        <h2 className="h2">{p.titulo}</h2>
        <p>{p.texto}</p>
      </div>
      {p.children}
    </div>
  );
}

function Bloqueados({ avisos, apple }: { avisos: AvisosAca; apple: string | null }) {
  const telefono = useTelefono();
  return (
    <Afuera
      titulo="Las notificaciones están bloqueadas"
      texto={
        apple
          ? `En algún momento elegiste No permitir, y el ${apple} no deja volver a preguntarte desde acá.`
          : "En algún momento elegiste Bloquear, y el navegador no deja volver a preguntarte desde acá."
      }
    >
      {apple ? (
        <ol className="pasos-av">
          <li>
            Abrí <b>Configuración</b> del {apple}, la app del engranaje.
          </li>
          <li>
            Entrá a <b>Notificaciones</b> y buscá Financitapp en la lista.
          </li>
          <li>
            Prendé <b>Permitir notificaciones</b> y volvé acá.
          </li>
        </ol>
      ) : (
        <ol className="pasos-av">
          <li>
            Tocá el ícono que está a la izquierda de <b>financitapp.com</b>, en la barra de
            direcciones.
          </li>
          <li>
            En <b>Notificaciones</b>, elegí Permitir.
          </li>
          <li>Volvé acá. Si el navegador te pide recargar, recargá.</li>
        </ol>
      )}
      <Button
        variant="primary"
        size={telefono ? "lg" : "md"}
        onClick={avisos.activar}
        disabled={avisos.ocupado}
      >
        Ya las permití
      </Button>
      {avisos.falla && (
        <Notice tone="error">
          {avisos.falla === "activar"
            ? "No se pudieron activar. Revisá la conexión y probá de nuevo."
            : "Siguen bloqueadas. Revisá los pasos y probá de nuevo."}
        </Notice>
      )}
    </Afuera>
  );
}
