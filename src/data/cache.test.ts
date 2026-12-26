import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const disco = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (k: string) => disco.get(k),
  set: async (k: string, v: unknown) => void disco.set(k, v),
  del: async (k: string) => void disco.delete(k),
}));

const sesion = new Map<string, string>();
const entra = (id: string) =>
  sesion.set(
    "sb-omddarsajjgyhezclhvn-auth-token",
    JSON.stringify({
      access_token: "a",
      refresh_token: "r",
      expires_at: 9_999_999_999,
      user: { id },
    }),
  );

/** Abre la app de cero, como al recargar la página. */
async function abrir() {
  vi.resetModules();
  const { queryClient, restaurarCache } = await import("./cache");
  await restaurarCache();
  return queryClient;
}

beforeEach(() => {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => sesion.get(k) ?? null,
    setItem: (k: string, v: string) => sesion.set(k, v),
    removeItem: (k: string) => sesion.delete(k),
  });
});
afterEach(() => {
  disco.clear();
  sesion.clear();
  vi.unstubAllGlobals();
});

async function guardarComoUna() {
  entra("una");
  const qc = await abrir();
  qc.setQueryData(["filas", "movimientos"], ["de una"]);
  await vi.waitFor(() => expect(JSON.stringify([...disco])).toContain("de una"), { timeout: 3000 });
}

describe("la cache guardada", () => {
  it("la abre quien la guardó", async () => {
    await guardarComoUna();
    expect((await abrir()).getQueryData(["filas", "movimientos"])).toEqual(["de una"]);
  });

  it("no la abre otra persona en el mismo navegador", async () => {
    await guardarComoUna();
    entra("otra");
    expect((await abrir()).getQueryData(["filas", "movimientos"])).toBeUndefined();
    await vi.waitFor(() => expect(disco.size).toBe(0));
  });
});
