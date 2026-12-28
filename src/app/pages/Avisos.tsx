import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { dispositivos } from "../../data/avisos";
import { deApple } from "../avisos";
import { Button, EmptyState, Loading, Notice, Skeleton, Switch } from "../ds";
import { cuandoLlego } from "../formato";
import { PasosDeInicio } from "../panel/PasosDeInicio";
import { type AvisosAca, useAvisos } from "../useAvisos";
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
      Mandar uno de prueba
    </Button>
  );
}

/**
 * La sección Avisos de Configuración (canvas: Avisos.dc.html): lo de este dispositivo y dónde más te llegan. Baja aparte, al
 * abrirla. «Mandar uno de prueba» va, en la compu, en `lugar` (a la derecha de las secciones); en el teléfono, debajo de la perilla.
 */
export function Avisos({ lugar }: { lugar: HTMLElement | null }) {
  const avisos = useAvisos();
  const telefono = useTelefono();
  const apple = deApple(navigator);
  const este = apple ? `Este ${apple}` : "Este navegador";
  if (!avisos.estado)
    return (
      <Loading label="Mirando los avisos de este dispositivo">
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
          texto={`El ${apple} solo deja avisar a las apps que están en la pantalla de inicio.`}
        >
          <PasosDeInicio>
            Abrí Financitapp desde el ícono nuevo, entrá a tu cuenta y activá los avisos acá mismo.
          </PasosDeInicio>
        </Afuera>
      );
    case "no-disponible":
      return (
        <EmptyState size="page" illustration="sin-avisos" title={`${este} no puede recibir avisos`}>
          {apple
            ? `Hace falta iOS 16.4 o más nuevo. Actualizalo desde la Configuración del ${apple}, en General, o activalos en otro dispositivo.`
            : "Puede ser una ventana de incógnito o un navegador viejo. Activalos desde otro navegador o desde tu teléfono."}
        </EmptyState>
      );
    case "caidos":
      return (
        <EmptyState
          size="page"
          illustration="sin-avisos"
          title="Los avisos no están disponibles por ahora"
        >
          No es tu dispositivo. Probá de nuevo más tarde.
        </EmptyState>
      );
    case "apagados":
      return (
        <EmptyState
          size="page"
          illustration="avisos"
          title="Activá los avisos en este dispositivo"
          actions={[
            <Button
              key="activar"
              variant="primary"
              icon="bell"
              onClick={avisos.activar}
              disabled={avisos.ocupado}
            >
              {avisos.ocupado ? "Activando…" : "Activar avisos"}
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
          Por ahora podés mandarte uno de prueba para ver que te llegue. Los de los gastos que
          compartís vienen después.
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
          label={`Avisos en ${donde}`}
          hint="Se activan en cada dispositivo por separado."
          checked
          onChange={avisos.apagar}
          disabled={avisos.ocupado}
        />
        <div className="solo-celu">
          <ProbarAviso avisos={avisos} />
        </div>
      </section>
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
      titulo="Los avisos están bloqueados"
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
        Ya los permití
      </Button>
      {avisos.falla && (
        <Notice tone="error">
          {avisos.falla === "activar"
            ? "No se pudieron activar. Revisá la conexión y probá de nuevo."
            : "Siguen bloqueados. Revisá los pasos y probá de nuevo."}
        </Notice>
      )}
    </Afuera>
  );
}
