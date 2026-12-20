import { AuthApiError, AuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const guardado = new Map<string, string>();
beforeAll(() => {
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => guardado.set(k, v),
    removeItem: (k: string) => guardado.delete(k),
  });
});
afterEach(() => {
  guardado.clear();
  vi.restoreAllMocks();
});

const vieja = { access_token: "a", refresh_token: "r", expires_at: 1 } as Session;

async function conGetSession(error: Error | null) {
  const { supabase, sesionActual } = await import("./supabase");
  vi.spyOn(supabase.auth, "getSession").mockResolvedValue({
    data: { session: null },
    error,
  } as Awaited<ReturnType<typeof supabase.auth.getSession>>);
  return sesionActual;
}

describe("sesionActual", () => {
  it("sin red, la sesión guardada sigue valiendo aunque no se pudo renovar", async () => {
    guardado.set("sb-omddarsajjgyhezclhvn-auth-token", JSON.stringify(vieja));
    const sesionActual = await conGetSession(new AuthRetryableFetchError("Failed to fetch", 0));
    expect((await sesionActual())?.refresh_token).toBe("r");
  });

  it("si el servidor rechaza la sesión, no hay sesión", async () => {
    guardado.set("sb-omddarsajjgyhezclhvn-auth-token", JSON.stringify(vieja));
    const sesionActual = await conGetSession(
      new AuthApiError("Invalid Refresh Token", 400, "refresh_token_not_found"),
    );
    expect(await sesionActual()).toBeNull();
  });

  it("sin red y sin nada guardado, no hay sesión", async () => {
    const sesionActual = await conGetSession(new AuthRetryableFetchError("Failed to fetch", 0));
    expect(await sesionActual()).toBeNull();
  });
});
