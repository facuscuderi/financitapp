import { describe, expect, it } from "vitest";
import { leerSantander, type Mail, nombreDeComercio, textoDe } from "./santander";

// Mails de mentira con la forma de los reales: nunca van al repo tarjetas, CUIT ni CBU de verdad.
const AHORA = new Date("2026-12-22T15:00:00Z");
const fila = (k: string, v: string) =>
  `<tr><td style="padding:0">${k}</td><td align="right"><b>${v}</b></td></tr>`;
const consumo = (filas: Record<string, string>, debito = false) =>
  `<html><head><style>.a{color:red}</style></head><body><p>Información sobre tu pago</p>
  <p>Te acercamos el detalle ${debito ? "del débito con tu" : "de tu consumo con la"} <b>Tarjeta Santander
  Visa Cr&eacute;dito</b> terminada en <b>0000${debito ? ".</b>" : "</b>."}</p>
  <table>${Object.entries(filas)
    .map(([k, v]) => fila(k, v))
    .join("\n")}</table>
  <p>Si vos no hiciste este pago, te pedimos que denuncies la tarjeta</p></body></html>`;
const transferencia = (importe: string, destinatario = "20123456789") =>
  `<h1>Información sobre tu transferencia</h1><p>Se realiz&oacute; la siguiente transferencia a tu nombre:</p>
  <table>${fila("Destinatario", destinatario)}${fila("Cuenta de origen", "Cuenta en Pesos XXX-XXX 0000")}
  ${fila("CBU de Destino", "0000000000000000000001")}${fila("Importe", importe)}
  ${fila("N&uacute;mero de comprobante", "12345678")}</table>`;
const mail = (html: string, extra: Partial<Mail> = {}): Mail => ({
  id: "<abc@santander>",
  asunto: "Pagaste $12.345,00",
  fecha: "2026-12-18T16:09:00.000Z",
  texto: null,
  html,
  ...extra,
});
const PEDIDO = {
  Monto: "$12.345,00",
  Cuotas: "1",
  Comercio: "PedidosYa*Market",
  Fecha: "14/12/2026",
  Hora: "18:33",
};

describe("leerSantander", () => {
  it("un consumo con tarjeta", () => {
    expect(leerSantander(mail(consumo(PEDIDO)), AHORA)).toEqual({
      que: "salida",
      salida: {
        id: "mail:<abc@santander>",
        fecha: "2026-12-14",
        hora: "18:33",
        monto: "12345.00",
        moneda: "ARS",
        claves: ["nombre:pedidosya market"],
        nombre: "PedidosYa Market",
        medio: "Tarjeta Santander Visa Crédito",
        cuotas: 1,
      },
    });
  });

  it("en dólares", () => {
    const m = mail(consumo({ ...PEDIDO, Monto: "U$S15,50", Comercio: "PlayStation Network" }));
    expect(leerSantander(m, AHORA)).toMatchObject({
      salida: { monto: "15.50", moneda: "USD", nombre: "PlayStation Network" },
    });
  });

  it("en cuotas avisa que hay que mirar el monto", () => {
    expect(leerSantander(mail(consumo({ ...PEDIDO, Cuotas: "6" })), AHORA)).toMatchObject({
      salida: { cuotas: 6, nota: "En 6 cuotas: revisá si el monto es el total" },
    });
  });

  it("un débito automático, sin cuotas y con el comercio en dos líneas", () => {
    const { Cuotas: _, ...sinCuotas } = PEDIDO;
    const html = consumo({ ...sinCuotas, Comercio: "CLUB DEL<br>BARRIO" }, true);
    expect(leerSantander(mail(html), AHORA)).toMatchObject({
      salida: { nombre: "Club del Barrio", claves: ["nombre:club del barrio"], cuotas: 1 },
    });
  });

  it("una transferencia: la fecha es la del mail y la clave, el CBU", () => {
    const m = mail(transferencia("$ 9.800,00"), { asunto: "Aviso de transferencia" });
    expect(leerSantander(m, AHORA)).toEqual({
      que: "salida",
      salida: {
        id: "mail:transferencia:12345678",
        fecha: "2026-12-18",
        hora: "13:09",
        monto: "9800.00",
        moneda: "ARS",
        claves: ["cuenta:0000000000000000000001"],
        nombre: "Transferencia a 20-12345678-9",
        medio: "Santander débito",
        cuotas: 1,
        canal: "modo",
      },
    });
  });

  it("lee también la versión de texto", () => {
    const texto = textoDe(consumo(PEDIDO)).replace(
      / (Monto|Cuotas|Comercio|Fecha|Hora) /g,
      "\r\n$1\r\n",
    );
    expect(leerSantander(mail("", { html: null, texto }), AHORA).que).toBe("salida");
  });

  it("dos compras iguales en el mismo minuto son dos mails", () => {
    const [a, b] = ["<1@x>", "<2@x>"].map((id) =>
      leerSantander(mail(consumo(PEDIDO), { id }), AHORA),
    );
    expect(a).not.toEqual(b);
  });

  it("la publicidad no es un pago, y un pago con otro formato avisa", () => {
    const promo = mail("<p>Ahorrá con tu Tarjeta</p>", { asunto: "Hasta 30% de ahorro" });
    expect(leerSantander(promo, AHORA)).toEqual({ que: "otro" });
    expect(leerSantander(mail("<p>Gastaste $ 100</p>"), AHORA)).toEqual({ que: "sin_leer" });
    const sinMonto = mail(consumo({ ...PEDIDO, Monto: "€ 10,00" }));
    expect(leerSantander(sinMonto, AHORA)).toEqual({ que: "sin_leer" });
  });
});

it("nombreDeComercio", () => {
  expect(nombreDeComercio("PAN Y VINO")).toBe("Pan y Vino");
  expect(nombreDeComercio("MERPAGO*CAFEOYAMBRE")).toBe("Cafeoyambre");
  expect(nombreDeComercio("  ")).toBeNull();
});

it("Spotify queda sin su código: todos sus cobros tienen la misma clave", () => {
  for (const c of ["Spotify P1A2B3C4D5", "SPOTIFY P9F8E7D6C5", "Spotify*P123456789", "Spotify"])
    expect(leerSantander(mail(consumo({ ...PEDIDO, Comercio: c })), AHORA)).toMatchObject({
      salida: { nombre: "Spotify", claves: ["nombre:spotify"] },
    });
  expect(nombreDeComercio("Spotify Premium")).toBe("Spotify Premium");
});

it("textoDe: sin estilos, comentarios ni caracteres de relleno", () => {
  expect(textoDe("<style>p{}</style><!-- x --><p>A&nbsp;&#8203;b&#xF3;</p><p>c&amp;d</p>")).toBe(
    "A bó c&d",
  );
});
