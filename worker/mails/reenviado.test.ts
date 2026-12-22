import { expect, it } from "vitest";
import { fechaDelOriginal } from "./reenviado";

const DE = "De: Aviso Santander <mensajesyavisos@mails.santander.com.ar>";

it("fechaDelOriginal: como la escribe cada correo", () => {
  for (const [texto, fecha] of [
    ["Date: vie, 18 dic 2026 a las 13:09 Subject: Aviso", "2026-12-18T13:09"],
    ["Date: vie, 4 de sept de 2026 a la(s) 1:09 p.m. Subject: Aviso", "2026-09-04T13:09"],
    ["Date: Fri, Dec 18, 2026 at 12:09 AM Subject: Aviso", "2026-12-18T00:09"],
    ["Fecha: 18 de diciembre de 2026, 9:09:00 GMT-3 Para: x", "2026-12-18T09:09"],
    ["Date: December 18, 2026 at 1:09:00 PM GMT-3 To: x", "2026-12-18T13:09"],
    ["Date: ayer", null],
  ] as const)
    expect(fechaDelOriginal(`${DE} ${texto}`)).toBe(fecha);
  expect(fechaDelOriginal("vie, 18 dic 2026 a las 13:09")).toBeNull();
});
