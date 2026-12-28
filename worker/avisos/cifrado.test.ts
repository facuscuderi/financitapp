import { describe, expect, it } from "vitest";
import { aBase64url, cifrar, deBase64url, firmaVapid, leerVapid, MAXIMO } from "./cifrado";

const P256 = { name: "ECDH", namedCurve: "P-256" };
/** Un par de claves del RFC: la pública sin comprimir y la privada, las dos en base64url. */
async function par(publica: string, privada: string): Promise<CryptoKeyPair> {
  const xy = deBase64url(publica);
  const jwk = {
    kty: "EC",
    crv: "P-256",
    x: aBase64url(xy.slice(1, 33)),
    y: aBase64url(xy.slice(33)),
    ext: true,
  };
  return {
    publicKey: await crypto.subtle.importKey("jwk", jwk, P256, true, []),
    privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d: privada }, P256, true, [
      "deriveBits",
    ]),
  };
}

// RFC 8291, sección 5 y apéndice A
const NAVEGADOR = {
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
};
const SERVIDOR = [
  "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
] as const;

describe("cifrar", () => {
  it("da byte por byte el ejemplo del RFC 8291", async () => {
    const cifrado = await cifrar("When I grow up, I want to be a watermelon", NAVEGADOR, {
      sal: deBase64url("DGv6ra1nlYgDCS1FRnbzlw"),
      par: await par(...SERVIDOR),
    });
    expect(aBase64url(cifrado)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("cada vez sale distinto, entra justo en 4 KB y no acepta más", async () => {
    const [uno, otro] = await Promise.all([cifrar("hola", NAVEGADOR), cifrar("hola", NAVEGADOR)]);
    expect(aBase64url(uno)).not.toBe(aBase64url(otro));
    expect(await cifrar("a".repeat(MAXIMO), NAVEGADOR)).toHaveLength(4096);
    await expect(cifrar("ñ".repeat(MAXIMO), NAVEGADOR)).rejects.toThrow("demasiado largo");
  });
});

describe("la firma VAPID", () => {
  it("la verifica quien tiene la clave pública, y dice para quién es y hasta cuándo", async () => {
    const claves = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    const secreto = JSON.stringify(await crypto.subtle.exportKey("jwk", claves.privateKey));
    const vapid = await leerVapid(secreto);
    const cruda = (await crypto.subtle.exportKey("raw", claves.publicKey)) as ArrayBuffer;
    expect(vapid.publica).toBe(aBase64url(cruda));

    const ahora = Date.parse("2026-12-28T12:00:00Z");
    const encabezado = await firmaVapid(vapid, "https://web.push.apple.com", ahora);
    const [, h, c, f, k] =
      /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(encabezado) ?? [];
    expect(k).toBe(vapid.publica);
    const leer = (x = "") => JSON.parse(new TextDecoder().decode(deBase64url(x)));
    expect(leer(h)).toEqual({ typ: "JWT", alg: "ES256" });
    expect(leer(c)).toEqual({
      aud: "https://web.push.apple.com",
      // Apple no acepta más de un día
      exp: ahora / 1000 + 12 * 3600,
      sub: "mailto:privacidad@financitapp.com",
    });
    expect(
      await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        claves.publicKey,
        deBase64url(f ?? ""),
        new TextEncoder().encode(`${h}.${c}`),
      ),
    ).toBe(true);
  });

  it("un secreto que no es una clave P-256 no sirve", async () => {
    await expect(leerVapid("{}")).rejects.toThrow("P-256");
    await expect(leerVapid("no es json")).rejects.toThrow();
  });
});
