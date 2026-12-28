// Los avisos push (docs/plan-avisos.md). El service worker de la app (sw.js, que arma Workbox) lo suma con `importScripts` y una
// versión en el nombre (`vite.config.ts`): si cambia este archivo, se sube esa versión. No puede tirar un error al cargarse.
(() => {
  // Un aviso siempre muestra algo, aunque no se entienda lo que llegó: Safari le saca el permiso a quien recibe uno y no lo muestra.
  const leer = (data) => {
    try {
      const n = data.json().notification;
      if (n && typeof n.title === "string") return n;
    } catch {
      // vacío o en otro formato
    }
    return { title: "Financitapp", body: "Hay algo nuevo" };
  };

  /** Solo direcciones de la app: cualquier otra cosa abre la entrada. */
  const direccion = (navigate) => {
    try {
      const url = new URL(navigate, self.location.origin);
      if (typeof navigate === "string" && url.origin === self.location.origin) return url.href;
    } catch {
      // no es una dirección
    }
    return `${self.location.origin}/`;
  };

  self.addEventListener("push", (e) => {
    const n = leer(e.data);
    e.waitUntil(
      self.registration.showNotification(n.title, {
        body: n.body,
        icon: "/pwa-192.png?v=3",
        lang: "es-AR",
        tag: n.tag,
        // sin esto, uno que reemplaza a otro llega callado
        renotify: !!n.tag,
        data: { abre: direccion(n.navigate) },
      }),
    );
  });

  self.addEventListener("notificationclick", (e) => {
    e.notification.close();
    const abre = direccion(e.notification.data?.abre);
    e.waitUntil(
      (async () => {
        const [ventana] = await self.clients.matchAll({ type: "window" });
        if (!ventana) return self.clients.openWindow(abre);
        await ventana.focus();
        // si no la puede llevar (todavía no la controla), abre otra
        return ventana.navigate(abre).catch(() => self.clients.openWindow(abre));
      })(),
    );
  });
})();
