import { afterEach, describe, expect, it, vi } from "vitest";
import { conRegistro, filaDe } from "./procesos";

const ahora = new Date("2026-12-25T22:00:00Z");
const env = {
  SUPABASE_URL: "https://base.test",
  SUPABASE_SECRET_KEY: "sb_secret_x",
} as unknown as Env;

afterEach(() => vi.unstubAllGlobals());

describe("filaDe", () => {
  it("una pasada buena pisa la última que salió bien", () => {
    expect(filaDe("nexo", { ok: ["nexo"], fallas: [] }, ahora)).toEqual({
      nombre: "nexo",
      ultima_at: "2026-12-25T22:00:00.000Z",
      ultima_ok_at: "2026-12-25T22:00:00.000Z",
      fallas: [],
    });
  });

  it("con fallas no la toca", () => {
    expect(filaDe("nexo", { ok: [], fallas: ["sin red"] }, ahora)).not.toHaveProperty(
      "ultima_ok_at",
    );
  });
});

describe("conRegistro", () => {
  it("anota una tarea que revienta", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(null));
    vi.stubGlobal("fetch", fetch);
    const r = await conRegistro("mercado_pago", () => Promise.reject(new Error("401")), env, ahora);
    expect(r).toEqual({ ok: [], fallas: ["401"] });
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual([
      { nombre: "mercado_pago", ultima_at: "2026-12-25T22:00:00.000Z", fallas: ["401"] },
    ]);
  });

  it("si no se puede anotar, la tarea sale igual", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("no", { status: 500 })),
    );
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bien = { ok: ["listo"], fallas: [] };
    expect(await conRegistro("cierre", async () => bien, env, ahora)).toEqual(bien);
  });
});
