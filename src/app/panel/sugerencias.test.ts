import { describe, expect, it } from "vitest";
import { nombresUsados, sugerir } from "./sugerencias";

const f = (descripcion: string, fecha: string) => ({ descripcion, fecha });

describe("nombresUsados", () => {
  it("junta el mismo nombre aunque cambien mayúsculas, tildes o espacios, como se escribió la última vez", () => {
    expect(
      nombresUsados(
        [
          f("Café Martínez ", "2026-12-20"),
          f("cafe  martinez", "2026-12-01"),
          f("  ", "2026-12-01"),
        ],
        "2026-12-23",
      ),
    ).toEqual(["Café Martínez"]);
  });

  it("pone primero lo que más cargás ahora y después lo que más cargaste en total", () => {
    const viejo = ["2025-01-03", "2025-01-02", "2025-01-01"].map((d) => f("Kiosco viejo", d));
    expect(
      nombresUsados(
        [
          f("Verdulería", "2026-12-20"),
          f("Coto", "2026-12-19"),
          f("Coto", "2026-10-01"),
          f("Panadería", "2026-09-30"),
          ...viejo,
        ],
        "2026-12-23",
      ),
    ).toEqual(["Coto", "Verdulería", "Kiosco viejo", "Panadería"]);
  });
});

describe("sugerir", () => {
  const nombres = ["Súper Coto", "Coto", "Mascotas", "Costa Café", "Verdulería"];

  it("sin nada escrito no sugiere", () => {
    expect(sugerir(nombres, "")).toEqual([]);
    expect(sugerir(nombres, "  ")).toEqual([]);
  });

  it("primero los que empiezan así, después por palabra y al final en el medio", () => {
    expect(sugerir(nombres, "cot")).toEqual(["Coto", "Súper Coto", "Mascotas"]);
  });

  it("ignora tildes y mayúsculas", () => {
    expect(sugerir(nombres, "VERDULERIA")).toEqual(["Verdulería"]);
    expect(sugerir(nombres, "cafe")).toEqual(["Costa Café"]);
  });

  it("si ya está escrito entero y no hay otro, no sugiere", () => {
    expect(sugerir(nombres, "Verdulería")).toEqual([]);
    expect(sugerir(nombres, "Coto")).toEqual(["Coto", "Súper Coto"]);
  });

  it("no pasa del máximo", () => {
    expect(sugerir(nombres, "o", 2)).toHaveLength(2);
  });
});
