import { beforeEach, describe, expect, it, vi } from "vitest";

const YO = "yo";
const base = vi.hoisted(() => ({ filas: new Set<string>(), usuario: "yo", falla: false }));
vi.mock("./supabase", () => ({
  usuarioGuardado: () => base.usuario,
  sesionActual: async () => ({ user: { id: base.usuario }, access_token: "a.b.c" }),
  supabase: {
    // guardar tarda: ahí es donde se cruzaba una revisión
    rpc: async (_: string, p: { p_endpoint: string; p_reemplaza?: string }) => {
      await new Promise((r) => setTimeout(r, 20));
      if (base.falla) return { data: null, error: { message: "sin red" } };
      if (p.p_reemplaza) base.filas.delete(p.p_reemplaza);
      base.filas.add(`id-de-${p.p_endpoint}`);
      return { data: `id-de-${p.p_endpoint}`, error: null };
    },
    from: () => ({
      select: () => ({
        eq: async (_: string, id: string) =>
          base.falla
            ? { data: null, error: { message: "sin red" } }
            : { data: base.filas.has(id) ? [{ id }] : [], error: null },
      }),
      delete: () => ({
        eq: async (_: string, id: string) => {
          if (base.falla) return { error: { message: "sin red" } };
          base.filas.delete(id);
          return { error: null };
        },
      }),
    }),
  },
}));

/** Un navegador con lo justo: una suscripción, el permiso y los candados. */
function navegador() {
  let sub: { endpoint: string } | null = null;
  let n = 0;
  let cola: Promise<unknown> = Promise.resolve();
  const memoria = new Map<string, string>();
  const nueva = () => {
    const endpoint = `s${++n}`;
    const esta = {
      endpoint,
      toJSON: () => ({ keys: { p256dh: "p", auth: "a" } }),
      unsubscribe: async () => {
        if (sub === esta) sub = null;
        return true;
      },
    };
    return esta;
  };
  const registro = {
    pushManager: {
      getSubscription: async () => sub,
      subscribe: async () => {
        sub = nueva();
        return sub;
      },
    },
  };
  const permiso = { permission: "granted", requestPermission: async () => permiso.permission };
  vi.stubGlobal("navigator", {
    userAgent: "Chrome/159 Windows",
    maxTouchPoints: 0,
    serviceWorker: { ready: Promise.resolve(registro), getRegistration: async () => registro },
    locks: {
      request: (_: string, fn: () => Promise<unknown>) => {
        const esta = cola.then(fn);
        cola = esta.catch(() => undefined);
        return esta;
      },
    },
  });
  vi.stubGlobal("window", { PushManager: {}, Notification: {} });
  vi.stubGlobal("Notification", permiso);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => void memoria.set(k, v),
    removeItem: (k: string) => void memoria.delete(k),
  });
  vi.stubGlobal("fetch", async () => Response.json({ clave: "AAAA" }));
  return {
    permiso,
    hay: () => sub?.endpoint ?? null,
    /** El navegador la cambió solo. */
    rotar: () => {
      sub = nueva();
    },
  };
}

let nav: ReturnType<typeof navegador>;
let m: typeof import("./avisos");
beforeEach(async () => {
  vi.resetModules();
  Object.assign(base, { usuario: YO, falla: false });
  base.filas.clear();
  nav = navegador();
  m = await import("./avisos");
});

describe("los avisos de este navegador", () => {
  it("volver a la app mientras se activan no los corta", async () => {
    const activar = m.activar();
    // el cartel del permiso hace como que se sale y se vuelve
    const vueltas = [5, 10, 15].map(async (ms) => {
      await new Promise((r) => setTimeout(r, ms));
      return m.revisar();
    });
    expect(await activar).toBe("listo");
    await Promise.all(vueltas);
    expect(nav.hay()).not.toBeNull();
    expect(await m.revisar()).toBe(`id-de-${nav.hay()}`);
  });

  it("sin permiso no guarda nada", async () => {
    nav.permiso.permission = "denied";
    expect(await m.activar()).toBe("sin-permiso");
    expect([base.filas.size, nav.hay()]).toEqual([0, null]);
  });

  it("si no se puede guardar, no queda suscripto", async () => {
    base.falla = true;
    await expect(m.activar()).rejects.toThrow("no_se_guardo");
    expect(nav.hay()).toBeNull();
  });

  it("al apagar no queda nada, y sin red se corta igual", async () => {
    await m.activar();
    await m.apagar();
    expect([base.filas.size, nav.hay(), await m.revisar()]).toEqual([0, null, null]);
    await m.activar();
    base.falla = true;
    await m.apagar();
    expect(nav.hay()).toBeNull();
  });

  it("con otra cuenta se cortan; con la misma y sin red, no", async () => {
    await m.activar();
    base.falla = true;
    expect(await m.revisar()).not.toBeNull();
    base.usuario = "otra";
    expect(await m.revisar()).toBeNull();
    expect(nav.hay()).toBeNull();
  });

  it("si se sacó desde otro dispositivo o se quitó el permiso, se cortan", async () => {
    await m.activar();
    base.filas.clear();
    expect(await m.revisar()).toBeNull();
    expect(nav.hay()).toBeNull();
    await m.activar();
    nav.permiso.permission = "denied";
    expect(await m.revisar()).toBeNull();
    expect([base.filas.size, nav.hay()]).toEqual([0, null]);
  });

  it("si el navegador cambia la dirección, la nueva queda en lugar de la otra", async () => {
    await m.activar();
    nav.rotar();
    expect(await m.revisar()).toBe(`id-de-${nav.hay()}`);
    expect([...base.filas]).toEqual([`id-de-${nav.hay()}`]);
  });

  it("recién activado insiste hasta que el servicio lo reconoce; otra falla no espera", async () => {
    vi.useFakeTimers();
    try {
      const respuestas = ["todavia_no", "todavia_no", null];
      const fetch = vi.fn(async () => {
        const error = respuestas.shift();
        return Response.json(error ? { error } : { ok: true }, { status: error ? 425 : 200 });
      });
      vi.stubGlobal("fetch", fetch);
      const listo = m.probar("x");
      await vi.advanceTimersByTimeAsync(6000);
      await listo;
      expect(fetch).toHaveBeenCalledTimes(3);

      respuestas.push("no_salio");
      await expect(m.probar("x")).rejects.toThrow("no_salio");

      respuestas.push(...Array(40).fill("todavia_no"));
      const nunca = expect(m.probar("x")).rejects.toThrow("todavia_no");
      await vi.advanceTimersByTimeAsync(60_000);
      await nunca;
    } finally {
      vi.useRealTimers();
    }
  });
});
