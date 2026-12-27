import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { soyAdmin } from "../../data/admin";
import { Icon, type NavItem, ThemeToggle } from "../ds";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { useCargar } from "../shell/cargar";
import { BARRA } from "../shell/nav";
import { useCerrarSesion, useMenu } from "../shell/useMenu";
import { useTheme } from "../theme";
import { Encabezado } from "./Encabezado";
import "./mas.css";

const enBarra = new Set(BARRA.map((i) => i.id));

function Fila({ item }: { item: Pick<NavItem, "label" | "icon" | "to"> }) {
  return (
    <Link to={item.to} className="mas-fila">
      {item.icon && <Icon name={item.icon} size={22} />}
      <span className="mas-fila__texto">{item.label}</span>
      <Icon name="alt-arrow-right" size={18} className="mas-fila__ir" />
    </Link>
  );
}

let vez = 0;

/** Más: lo que no entra en la barra de abajo del teléfono, con las secciones y el orden del menú, y tu cuenta. */
export function Mas() {
  const { sections } = useMenu();
  const { theme, setPref } = useTheme();
  const cerrarSesion = useCerrarSesion();
  const admin = !!useQuery(soyAdmin()).data;
  const [mov, setMov] = useState<Apertura | null>(null);
  useCargar("Cargar movimiento", () => {
    vez += 1;
    setMov({
      base: { kind: "nuevo", moneda: "ARS" },
      modo: "nuevo",
      titulo: "Nuevo movimiento",
      vez,
    });
  });
  const grupos = sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !enBarra.has(i.id)) }))
    .filter((s) => s.items.length);
  return (
    <>
      <Encabezado titulo="Más" />
      <div className="pagina mas">
        {grupos.map((s) => (
          <section key={s.id} className="mas-grupo" aria-label={s.label ?? "General"}>
            {s.label && <h2 className="k mas-grupo__titulo">{s.label}</h2>}
            {s.items.map((i) => (
              <Fila key={i.id} item={i} />
            ))}
          </section>
        ))}
        <section className="mas-grupo" aria-label="Tu cuenta">
          <h2 className="k mas-grupo__titulo">Tu cuenta</h2>
          <Fila item={{ label: "Configuración", icon: "settings", to: "/configuracion" }} />
          {admin && (
            <Fila item={{ label: "Administración", icon: "users-group-rounded", to: "/admin" }} />
          )}
          <div className="mas-fila">
            <Icon name="sun-2" size={22} />
            <span className="mas-fila__texto">Tema</span>
            <ThemeToggle theme={theme} onChange={(t, from) => setPref(t, from)} />
          </div>
          <button type="button" className="mas-fila mas-fila--salir" onClick={cerrarSesion}>
            <Icon name="logout-2" size={22} />
            <span className="mas-fila__texto">Cerrar sesión</span>
          </button>
        </section>
      </div>
      <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />
    </>
  );
}
