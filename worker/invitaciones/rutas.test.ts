import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { datosDeLaCuenta, supabaseLocal, TOKEN_DE_ENTRADA, tokenDe } from "../../scripts/base/auth";
import { baseLocal } from "../../scripts/base/local";
import { idDe, OTRA, sembrar, UNA } from "../../scripts/base/sembrar";
import { invitaciones } from "./rutas";

let db: PGlite;
const PERSONA = idDe(UNA, 1);
const MAIL = "sofia@ejemplo.test";
const send = vi.fn();
const env = {
  SUPABASE_URL: "https://base.test",
  SUPABASE_SECRET_KEY: "sb_secret_prueba",
  MAILS: { send },
} as unknown as Env;

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
  await db.query("insert into public.admins (user_id) values ($1)", [UNA]);
  await db.query("update public.perfiles set nombre = 'Ana' where id = $1", [UNA]);
}, 60_000);
afterAll(() => db.close());
beforeEach(async () => {
  await db.exec("delete from public.invitaciones");
  await db.query("delete from auth.users where id not in ($1, $2)", [UNA, OTRA]);
  await db.query("update public.personas set borrada_at = null");
  send.mockReset().mockResolvedValue({ messageId: "1" });
  vi.stubGlobal("fetch", supabaseLocal(db));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

async function pedir(metodo: string, ruta: string, cuerpo?: object, quien?: string) {
  const r = await invitaciones(
    new Request(`https://financitapp.com/api/invitaciones${ruta}`, {
      method: metodo,
      body: cuerpo && JSON.stringify(cuerpo),
      headers: quien ? { authorization: `Bearer ${tokenDe(quien)}` } : {},
    }),
    env,
  );
  expect(r.headers.get("cache-control")).toBe("no-store");
  return { status: r.status, cuerpo: (await r.json()) as Record<string, unknown> };
}
const invitar = (mail = MAIL, quien: string | undefined = UNA, persona_id = PERSONA) =>
  pedir("POST", "", { persona_id, mail }, quien);
const guardada = async () =>
  (await db.query<Record<string, string | null>>("select * from public.invitaciones")).rows[0];
const link = async () => `/${(await guardada())?.token}`;

describe("invitar", () => {
  it("manda el mail con el link y vence a los 7 días", async () => {
    expect(await invitar("  Sofia@Ejemplo.test ")).toEqual({
      status: 200,
      cuerpo: { enviada: true },
    });
    const i = await guardada();
    expect(i).toMatchObject({ owner_id: UNA, persona_id: PERSONA, mail: MAIL, usuario_id: null });
    expect(i?.enviada_at).toBeTruthy();
    const dias = (new Date(i?.vence_at ?? 0).getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeCloseTo(7, 2);
    const m = send.mock.calls[0]?.[0];
    expect(m).toMatchObject({ to: MAIL, subject: "Ana te invitó a Financitapp" });
    expect(m.text).toContain(`https://financitapp.com/invitacion/${i?.token}`);
  });

  it("solo invita quien administra, y a una persona suya", async () => {
    expect((await invitar(MAIL, OTRA, idDe(OTRA, 1))).status).toBe(404);
    expect((await pedir("POST", "", { persona_id: PERSONA, mail: MAIL })).status).toBe(404);
    expect((await invitar(MAIL, UNA, idDe(OTRA, 1))).status).toBe(404);
    expect((await invitar("sofia@")).cuerpo).toEqual({ error: "mail" });
    expect((await invitar(MAIL, UNA, "x' or 1=1")).cuerpo).toEqual({ error: "persona" });
    expect(await guardada()).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it("si el mail no sale, queda el link para pasarlo", async () => {
    send.mockRejectedValue(Object.assign(new Error("no"), { code: "E_RECIPIENT_PLAN_RESTRICTED" }));
    expect((await invitar()).cuerpo).toEqual({ enviada: false });
    expect((await guardada())?.enviada_at).toBeNull();
    expect((await pedir("GET", await link())).status).toBe(200);
  });

  it("mandarla de nuevo cambia el link, y cancelarla lo apaga", async () => {
    await invitar();
    const viejo = await link();
    await invitar("otro@ejemplo.test");
    const nuevo = await link();
    expect((await pedir("GET", viejo)).status).toBe(404);
    expect((await pedir("GET", nuevo)).cuerpo).toMatchObject({ mail: "otro@ejemplo.test" });
    expect((await pedir("DELETE", `?persona=${PERSONA}`, undefined, OTRA)).status).toBe(404);
    expect((await pedir("GET", nuevo)).status).toBe(200);
    expect((await pedir("DELETE", `?persona=${PERSONA}`, undefined, UNA)).status).toBe(200);
    expect((await pedir("GET", nuevo)).status).toBe(404);
  });
});

describe("crear la cuenta", () => {
  it("la crea con el mail de la invitación, la liga a la ficha y no sirve otra vez", async () => {
    await invitar();
    const l = await link();
    expect((await pedir("GET", l)).cuerpo).toEqual({ de: "Ana", nombre: "Alguien", mail: MAIL });
    const r = await pedir("POST", l, { nombre: "  Sofía ", mail: "intruso@ejemplo.test" });
    expect(r).toEqual({ status: 200, cuerpo: { token_hash: TOKEN_DE_ENTRADA } });

    const i = await guardada();
    expect(i).toMatchObject({ token: null, persona_id: PERSONA });
    const { rows } = await db.query(
      "select u.email, p.nombre from auth.users u join public.perfiles p on p.id = u.id where u.id = $1",
      [i?.usuario_id],
    );
    expect(rows).toEqual([{ email: MAIL, nombre: "Sofía" }]);
    // para decirle «Enterate cuando Ana arme el grupo» antes de que haya uno
    expect(datosDeLaCuenta.get(i?.usuario_id ?? "")).toEqual({ invito: "Ana" });

    expect((await pedir("POST", l, { nombre: "Otra" })).status).toBe(404);
    expect((await invitar()).cuerpo).toEqual({ error: "ya_tiene_cuenta" });
    await pedir("DELETE", `?persona=${PERSONA}`, undefined, UNA);
    expect((await guardada())?.usuario_id).toBe(i?.usuario_id);
  });

  it("dos pedidos a la vez no la usan los dos", async () => {
    await invitar();
    const l = await link();
    const dos = await Promise.all([1, 2].map(() => pedir("POST", l, { nombre: "Sofía" })));
    expect(dos.map((r) => r.status).sort()).toEqual([200, 404]);
  });

  it("no sirve vencida, sin nombre, inventada ni si se borró la persona", async () => {
    await invitar();
    const l = await link();
    expect((await pedir("POST", l, { nombre: " " })).cuerpo).toEqual({ error: "nombre" });
    expect((await pedir("GET", `/${"0".repeat(48)}`)).status).toBe(404);
    expect((await pedir("GET", "/x&select=*")).status).toBe(404);
    await db.exec("update public.personas set borrada_at = now()");
    expect((await pedir("GET", l)).status).toBe(404);
    expect((await pedir("POST", l, { nombre: "Sofía" })).status).toBe(404);
    await db.exec("update public.personas set borrada_at = null");
    expect((await pedir("GET", l)).status).toBe(200);
    await db.exec("update public.invitaciones set vence_at = now() - interval '1 minute'");
    expect((await pedir("GET", l)).status).toBe(404);
    expect((await pedir("POST", l, { nombre: "Sofía" })).status).toBe(404);
  });

  it("un mail que ya tiene cuenta no se pisa, y la invitación queda como estaba", async () => {
    await invitar("bbbb@ejemplo.test");
    const l = await link();
    expect((await pedir("POST", l, { nombre: "Sofía" })).cuerpo).toEqual({
      error: "ya_tiene_cuenta",
    });
    expect(await guardada()).toMatchObject({ usada_at: null, usuario_id: null });
    const { rows } = await db.query("select nombre from public.perfiles where id = $1", [OTRA]);
    expect(rows).toEqual([{ nombre: null }]);
  });

  it("si se corta a mitad de camino, el segundo intento termina la misma cuenta", async () => {
    await invitar();
    const l = await link();
    const bien = supabaseLocal(db);
    vi.stubGlobal("fetch", (u: string, o?: RequestInit) =>
      u.endsWith("generate_link")
        ? Promise.resolve(Response.json({}, { status: 500 }))
        : bien(u, o),
    );
    expect((await pedir("POST", l, { nombre: "Sofía" })).status).toBe(500);
    expect(await guardada()).toMatchObject({ usada_at: null, usuario_id: null });
    vi.stubGlobal("fetch", bien);
    expect((await pedir("POST", l, { nombre: "Sofía" })).status).toBe(200);
    const { rows } = await db.query("select count(*)::int as n from auth.users");
    expect(rows).toEqual([{ n: 3 }]);
  });
});
