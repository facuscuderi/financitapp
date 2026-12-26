import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { consultas } from "../../data";
import { soyAdmin } from "../../data/admin";
import { Icon, ThemeToggle } from "../ds";
import { useTheme } from "../theme";
import { useCerrarSesion } from "./useMenu";

/**
 * Pie del menú: tu nombre en una pastilla que abre el menú de tu cuenta hacia arriba (Configuración, Administración si
 * sos admin y, tras un divisor, Cerrar sesión), y el toggle de tema en su caja fija de 64 px.
 */
const itemsDe = (m: HTMLElement | null) =>
  Array.from(m?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

export function PieDelMenu() {
  const { theme, setPref } = useTheme();
  const cerrarSesion = useCerrarSesion();
  const nombre = useQuery(consultas.perfil()).data?.[0]?.nombre?.trim();
  const admin = !!useQuery(soyAdmin()).data;
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const porTeclado = useRef(false);

  const items = () => itemsDe(menu.current);
  useEffect(() => {
    if (!open) return;
    if (porTeclado.current) itemsDe(menu.current)[0]?.focus();
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function onMenuKey(e: KeyboardEvent) {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = list.length;
      const j = e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n;
      list[j]?.focus();
    } else if (e.key === "Tab") setOpen(false);
  }

  return (
    <div className="pie">
      <button
        ref={btn}
        type="button"
        className="yo"
        aria-haspopup="menu"
        aria-expanded={open}
        onPointerDown={() => {
          porTeclado.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowUp") porTeclado.current = true;
          if (e.key === "ArrowUp" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="yo__av">
          {nombre ? nombre.charAt(0).toUpperCase() : <Icon name="user-circle" size={18} />}
        </span>
        <span className="yo__nombre">{nombre || "Tu cuenta"}</span>
      </button>
      <span className="pie__tema">
        <ThemeToggle theme={theme} onChange={(t, from) => setPref(t, from)} />
      </span>
      {open && (
        <>
          {/* biome-ignore lint/a11y/noStaticElementInteractions: fondo que cierra el menú al tocar afuera */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: con teclado se cierra con Esc */}
          <div className="yo-fondo" onClick={() => setOpen(false)} />
          <div
            ref={menu}
            className="fa-pop yo-menu"
            role="menu"
            aria-label="Tu cuenta"
            tabIndex={-1}
            onKeyDown={onMenuKey}
          >
            <Link
              to="/configuracion"
              className="fa-option yo-menu__item"
              role="menuitem"
              onClick={() => setOpen(false)}
            >
              <Icon name="settings" size={18} />
              Configuración
            </Link>
            {admin && (
              <Link
                to="/admin"
                className="fa-option yo-menu__item"
                role="menuitem"
                onClick={() => setOpen(false)}
              >
                <Icon name="users-group-rounded" size={18} />
                Administración
              </Link>
            )}
            <button
              type="button"
              className="fa-option fa-option--action fa-option--destructive yo-menu__item"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                void cerrarSesion();
              }}
            >
              <Icon name="logout-2" size={18} />
              Cerrar sesión
            </button>
          </div>
        </>
      )}
    </div>
  );
}
