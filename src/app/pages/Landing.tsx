import html from "virtual:landing";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { activarLanding } from "../landing/activar";
import { useTheme } from "../theme";

/**
 * La landing adentro de la app: la ve quien ya la tiene guardada en el navegador (service worker) y no entró, o recién
 * cerró sesión. Es el mismo HTML que da el Worker en `/`, con la misma vida (`landing/`).
 */
export function Landing() {
  const { setPref } = useTheme();
  const navigate = useNavigate();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    return activarLanding(ref.current, {
      tema: setPref,
      entrar: () => void navigate({ to: "/login" }),
    });
  }, [setPref, navigate]);
  // biome-ignore lint/security/noDangerouslySetInnerHtml: es nuestro, lo escribe el build desde Marcado.tsx
  return <div ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
}
