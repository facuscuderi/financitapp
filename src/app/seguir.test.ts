import { beforeEach, expect, it, vi } from "vitest";
import { gastoDelHash, seguirDespues, tomarPendiente } from "./seguir";

const ID = "99999999-0000-4000-8000-000000000001";
const guardado = new Map<string, string>();
beforeEach(() => {
  guardado.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => guardado.get(k) ?? null,
    setItem: (k: string, v: string) => guardado.set(k, v),
    removeItem: (k: string) => guardado.delete(k),
  });
});

it("saca el gasto del link", () => {
  expect(gastoDelHash(`#gasto=${ID}`)).toBe(ID);
  expect(gastoDelHash(`gasto=${ID}`)).toBe(ID);
  for (const h of ["", "actividad", "gasto=", "gasto=1", `gasto=${ID}&x`])
    expect(gastoDelHash(h)).toBeNull();
});

it("sin sesión recuerda a dónde ibas, una sola vez y por una hora", () => {
  seguirDespues("/compartido/agos", `#gasto=${ID}`, 1000);
  expect(tomarPendiente(2000)).toEqual({ to: "/compartido/agos", hash: `gasto=${ID}` });
  expect(tomarPendiente(2000)).toBeNull();
  seguirDespues("/compartido/agos", `gasto=${ID}`, 1000);
  expect(tomarPendiente(1000 + 61 * 60_000)).toBeNull();
});

it("no recuerda otra cosa que un gasto del grupo", () => {
  seguirDespues("/daily", `gasto=${ID}`);
  seguirDespues("/compartido/agos", "actividad");
  seguirDespues("//otro.test", `gasto=${ID}`);
  expect(guardado.size).toBe(0);
  for (const malo of [
    "no es json",
    JSON.stringify({ to: "//otro.test", hash: `gasto=${ID}`, hasta: 2000 }),
    JSON.stringify({ to: "/compartido/agos", hash: "otra", hasta: 2000 }),
  ]) {
    guardado.set("fa-seguir", malo);
    expect(tomarPendiente(1000)).toBeNull();
  }
});
