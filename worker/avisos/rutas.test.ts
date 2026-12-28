import { createECDH, randomBytes } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseLocal, tokenDe } from "../../scripts/base/auth";
import { baseLocal } from "../../scripts/base/local";
import { idDe, OTRA, sembrar, UNA } from "../../scripts/base/sembrar";
import { avisos } from "./rutas";

let db: PGlite;
let env: Env;
const MIO = idDe(UNA, 23);
const servicio = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const alLog = vi.fn();

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
  // una clave de navegador de verdad: con la de muestra no se puede cifrar
  await db.query("update public.dispositivos set p256dh = $1, auth = $2", [
    createECDH("prime256v1").generateKeys("base64url"),
    randomBytes(16).toString("base64url"),
  ]);
  const { privateKey } = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  env = {
    SUPABASE_URL: "https://base.test",
    SUPABASE_SECRET_KEY: "sb_secret_prueba",
    VAPID_CLAVE: JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey)),
  } as unknown as Env;
}, 60_000);
afterAll(() => db.close());
beforeEach(() => {
  servicio.mockReset().mockResolvedValue(new Response(null, { status: 201 }));
  alLog.mockReset();
  const local = supabaseLocal(db);
  vi.stubGlobal("fetch", (a: string, b: RequestInit) =>
    a.startsWith("https://base.test") ? local(a, b) : servicio(a, b),
  );
  vi.spyOn(console, "warn").mockImplementation(alLog);
  vi.spyOn(console, "error").mockImplementation(alLog);
});

async function pedir(metodo: string, ruta: string, cuerpo?: unknown, quien?: string, con = env) {
  const r = await avisos(
    new Request(`https://financitapp.com/api/avisos/${ruta}`, {
      method: metodo,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      headers: quien ? { authorization: `Bearer ${tokenDe(quien)}` } : {},
    }),
    con,
  );
  expect(r.headers.get("cache-control")).toBe("no-store");
  return { status: r.status, cuerpo: (await r.json()) as Record<string, unknown> };
}
const probar = (id: unknown = MIO, quien: string | undefined = UNA) =>
  pedir("POST", "prueba", { id }, quien);
const ultimo = async () =>
  (
    await db.query<{ ultimo_at: string | null }>(
      "select ultimo_at from public.dispositivos where id = $1",
      [MIO],
    )
  ).rows[0]?.ultimo_at;

describe("mandar uno de prueba", () => {
  it("se lo entrega cifrado y firmado al servicio de ese navegador, y anota cuándo", async () => {
    expect(await ultimo()).toBeNull();
    expect(await probar()).toEqual({ status: 200, cuerpo: { ok: true } });
    expect(servicio).toHaveBeenCalledOnce();
    const [url, init] = servicio.mock.calls[0] ?? [];
    expect(url).toBe("https://web.push.apple.com/aaaaaaaa");
    expect(init).toMatchObject({ method: "POST", redirect: "manual" });
    const h = new Headers(init?.headers);
    expect(h.get("content-encoding")).toBe("aes128gcm");
    expect(h.get("ttl")).toBe("86400");
    expect(h.get("authorization")).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]{87}$/);
    expect(Buffer.from(init?.body as Uint8Array).toString("latin1")).not.toContain("prueba");
    expect(await ultimo()).toBeTruthy();
  });

  it("no renueva la firma en cada aviso", async () => {
    await probar();
    await probar();
    const [a, b] = servicio.mock.calls.map(([, i]) => new Headers(i.headers).get("authorization"));
    expect(a).toBe(b);
  });

  it("solo a un dispositivo propio y con sesión", async () => {
    expect(await probar(MIO, OTRA)).toEqual({ status: 404, cuerpo: { error: "no_esta" } });
    expect((await probar(idDe(UNA, 99))).cuerpo).toEqual({ error: "no_esta" });
    expect((await probar("x' or 1=1")).cuerpo).toEqual({ error: "dispositivo" });
    expect((await pedir("POST", "prueba", undefined, UNA)).status).toBe(400);
    expect((await pedir("POST", "prueba", { id: MIO })).status).toBe(401);
    expect(servicio).not.toHaveBeenCalled();
  });

  it.each([429, 500, 503, 403])(
    "si el servicio contesta %i, avisa que no salió y no lo borra",
    async (status) => {
      servicio.mockResolvedValue(new Response(null, { status }));
      expect(await probar()).toEqual({ status: 502, cuerpo: { error: "no_salio" } });
      expect(await ultimo()).not.toBeUndefined();
      // al log va el servicio, nunca la dirección entera
      expect(JSON.stringify(alLog.mock.calls)).not.toContain("aaaaaaaa");
    },
  );

  it("si el servicio no contesta, tampoco se rompe", async () => {
    servicio.mockRejectedValue(new TypeError("sin red"));
    expect((await probar()).status).toBe(502);
  });

  it("recién dado de alta, un 410 puede ser pasajero: no se borra", async () => {
    servicio.mockResolvedValue(new Response(null, { status: 410 }));
    await db.query("update public.dispositivos set created_at = now() - interval '9 minutes'");
    expect(await probar()).toEqual({ status: 425, cuerpo: { error: "todavia_no" } });
    expect(await ultimo()).not.toBeUndefined();
    await db.query("update public.dispositivos set created_at = now() - interval '1 day'");
  });

  it.each([404, 410])("con %i, ese dispositivo ya no existe y se borra", async (status) => {
    // se guarda la fila para devolverla al final
    const { rows } = await db.query<Record<string, unknown>>(
      "select * from public.dispositivos where id = $1",
      [MIO],
    );
    servicio.mockResolvedValue(new Response(null, { status }));
    expect(await probar()).toEqual({ status: 410, cuerpo: { error: "vencido" } });
    expect(await ultimo()).toBeUndefined();
    const f = rows[0] ?? {};
    await db.query(
      `insert into public.dispositivos (${Object.keys(f).join(", ")}) values (${Object.keys(f)
        .map((_, i) => `$${i + 1}`)
        .join(", ")})`,
      Object.values(f),
    );
  });
});

describe("la clave y el apagado", () => {
  it("da la clave pública sin sesión, nunca la privada", async () => {
    const r = await pedir("GET", "clave");
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({ clave: expect.stringMatching(/^B[\w-]{86}$/) });
  });

  it("sin la clave, o con una rota, contesta 503", async () => {
    for (const VAPID_CLAVE of [undefined, "", "rota", "{}"])
      for (const [metodo, ruta] of [
        ["GET", "clave"],
        ["POST", "prueba"],
      ] as const)
        expect(
          await pedir(metodo, ruta, metodo === "POST" && { id: MIO }, UNA, { ...env, VAPID_CLAVE }),
        ).toEqual({ status: 503, cuerpo: { error: "sin_configurar" } });
    expect(servicio).not.toHaveBeenCalled();
  });

  it("otra dirección no existe, y cada una tiene su método", async () => {
    expect((await pedir("GET", "otra")).status).toBe(404);
    expect((await pedir("GET", "prueba")).status).toBe(405);
    expect((await pedir("POST", "clave", {})).status).toBe(405);
  });
});
