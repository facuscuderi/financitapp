import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firmado, linkDeEntrada, mailDeEntrada } from "./entrada";

const CLAVE = Buffer.from("clave de prueba de 32 caracteres").toString("base64");
const SECRETO = `v1,whsec_${CLAVE}`;
const send = vi.fn();
const env = {
  SUPABASE_URL: "https://base.test",
  MAIL_HOOK_SECRET: SECRETO,
  MAILS: { send },
} as unknown as Env;

const pedido = (tipo = "magiclink") =>
  JSON.stringify({
    user: { email: "sofia@ejemplo.test" },
    email_data: {
      token: "12345678",
      token_hash: "pkce_abc",
      redirect_to: "https://financitapp.com/login",
      email_action_type: tipo,
      site_url: "https://otra.test",
    },
  });

function firmar(cuerpo: string, { clave = CLAVE, hace = 0 } = {}) {
  const cuando = String(Math.floor(Date.now() / 1000) - hace);
  const firma = createHmac("sha256", Buffer.from(clave, "base64"))
    .update(`msg_1.${cuando}.${cuerpo}`)
    .digest("base64");
  return { "webhook-id": "msg_1", "webhook-timestamp": cuando, "webhook-signature": `v1,${firma}` };
}

async function llamar(cuerpo: string, headers: Record<string, string>, con = env) {
  const r = await mailDeEntrada(
    new Request("https://financitapp.com/api/mail-de-entrada", {
      method: "POST",
      body: cuerpo,
      headers,
    }),
    con,
  );
  // sin esto, Supabase toma cualquier respuesta como una falla
  expect(r.headers.get("content-type")).toContain("application/json");
  return r.status;
}

beforeEach(() => {
  send.mockReset().mockResolvedValue({ messageId: "1" });
  vi.spyOn(console, "error")
    .mockReset()
    .mockImplementation(() => undefined);
});

describe("el mail para entrar", () => {
  it("lo manda en español, con el link que verifica Supabase", async () => {
    expect(await llamar(pedido(), firmar(pedido()))).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
    const m = send.mock.calls[0]?.[0];
    expect(m).toMatchObject({
      to: "sofia@ejemplo.test",
      from: { email: "hola@financitapp.com" },
      subject: "Tu link para entrar a Financitapp",
    });
    expect(m.text).toContain(
      "https://base.test/auth/v1/verify?token=pkce_abc&type=magiclink&redirect_to=https%3A%2F%2Ffinancitapp.com%2Flogin",
    );
  });

  it("sin firma, con otra clave, viejo o cambiado no manda nada", async () => {
    const c = pedido();
    const otra = Buffer.from("otra clave de 32 caracteres 1234").toString("base64");
    expect(await llamar(c, {})).toBe(401);
    expect(await llamar(c, firmar(c, { clave: otra }))).toBe(401);
    expect(await llamar(c, firmar(c, { hace: 600 }))).toBe(401);
    expect(await llamar(c, firmar(c, { hace: -600 }))).toBe(401);
    expect(await llamar(c.replace("sofia", "otro"), firmar(c))).toBe(401);
    expect(await llamar(c, { ...firmar(c), "webhook-signature": "v1,%%% v1,abc" })).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("acepta varias firmas mientras se cambia el secreto", async () => {
    const h = firmar(pedido());
    const dos = { ...h, "webhook-signature": `v1,AAAA ${h["webhook-signature"]}` };
    expect(await firmado(new Headers(dos), pedido(), SECRETO)).toBe(true);
  });

  it("si el mail no sale contesta un error, y no deja la dirección ni el link en el registro", async () => {
    send.mockRejectedValue(Object.assign(new Error("sofia@ejemplo.test"), { code: "E_X" }));
    expect(await llamar(pedido(), firmar(pedido()))).toBe(500);
    expect(await llamar(pedido("email_change"), firmar(pedido("email_change")))).toBe(400);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/sofia|pkce/);
  });

  it("un aviso con otra forma o sin configurar no manda nada", async () => {
    for (const c of ["null", "no es json", "{}"]) expect(await llamar(c, firmar(c))).toBe(400);
    const c = pedido();
    expect(await llamar(c, firmar(c), { ...env, MAIL_HOOK_SECRET: undefined })).toBe(500);
    expect(send).not.toHaveBeenCalled();
  });

  it("el link va siempre a la base, aunque el pedido traiga otra dirección", () => {
    const url = linkDeEntrada("https://base.test", {
      token_hash: "a&type=x",
      email_action_type: "magiclink",
    });
    expect(url).toBe("https://base.test/auth/v1/verify?token=a%26type%3Dx&type=magiclink");
  });
});
