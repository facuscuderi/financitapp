import type { PGlite } from "@electric-sql/pglite";

/** Dos personas inventadas, cada una con al menos una fila en cada tabla. */
export const UNA = "aaaaaaaa-0000-4000-8000-000000000000";
export const OTRA = "bbbbbbbb-0000-4000-8000-000000000000";

/** El id de una fila de esa persona: `idDe(UNA, 3)`. */
export const idDe = (dueno: string, n: number) =>
  `${dueno.slice(0, 8)}-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** El grupo que comparten, y el lugar de cada una (`miembroDe(UNA)`). Arranca en diciembre de 2026, sin gastos. */
export const GRUPO = "eeeeeeee-0000-4000-8000-000000000001";
export const miembroDe = (dueno: string) => idDe(dueno, 21);

const ACTIVO = "cccccccc-0000-4000-8000-000000000001";

/** Las filas de una persona. Una tabla nueva con dueño suma la suya acá: si falta, los tests de permisos avisan. */
function filasDe(dueno: string): [tabla: string, fila: Record<string, unknown>][] {
  const id = (n: number) => idDe(dueno, n);
  const plata = { monto: "1000.50", moneda: "ARS" };
  return [
    ["personas", { id: id(1), nombre: "Alguien" }],
    [
      "fichas_de_miembros",
      { miembro_id: miembroDe(dueno === UNA ? OTRA : UNA), persona_id: id(1) },
    ],
    ["cuentas", { id: id(2), nombre: "Banco", tipo: "banco" }],
    ["saldos", { id: id(3), cuenta_id: id(2), fecha: "2026-12-01", monto: "5000" }],
    ["medios_de_pago", { id: id(4), nombre: "Tarjeta", tipo: "credito", dia_cierre: 12 }],
    ["cierres_de_tarjeta", { medio_id: id(4), mes: "2026-12", cierre: "2026-12-12" }],
    [
      "movimientos",
      {
        ...plata,
        id: id(5),
        tipo: "gasto",
        descripcion: "Cena",
        fecha: "2026-12-01",
        mes_impacto: "2026-12",
        medio_id: id(4),
        reparto: "mitad",
        reparto_con: `{${id(1)}}`,
      },
    ],
    [
      "fijos",
      { id: id(6), descripcion: "Luz", grupo: "servicios_casa", desde: "2026-01", medio_id: id(4) },
    ],
    ["fijo_montos", { id: id(7), fijo_id: id(6), mes: "2026-01", monto: "300" }],
    ["contratos", { id: id(8), fijo_id: id(6), desde: "2026-01", meses: 24 }],
    ["mp_reglas", { id: id(9), clave: "nombre:luz", fijo_id: id(6) }],
    [
      "planes_de_cuotas",
      {
        id: id(10),
        descripcion: "Viaje",
        fecha_compra: "2026-12-01",
        total: "12000",
        cantidad: 12,
        primer_mes: "2027-01",
        medio_id: id(4),
      },
    ],
    [
      "pagos_entre_personas",
      { ...plata, id: id(11), persona_id: id(1), sentido: "me_paso", fecha: "2026-12-02" },
    ],
    ["clientes", { id: id(12), nombre: "Cliente" }],
    [
      "facturas",
      { ...plata, id: id(13), cliente_id: id(12), tipo: "C", numero: 1, fecha: "2026-12-01" },
    ],
    ["plataformas", { id: id(14), nombre: "Bróker", tipo: "tradicional" }],
    [
      "operaciones",
      {
        ...plata,
        id: id(15),
        plataforma_id: id(14),
        tipo: "compra",
        fecha: "2026-12-01",
        activo_id: ACTIVO,
        cantidad: "0.123456789012",
      },
    ],
    [
      "plazos_fijos",
      {
        id: id(16),
        plataforma_id: id(14),
        activo_id: ACTIVO,
        cantidad: "10",
        desde: "2026-12-01",
        hasta: "2026-12-31",
      },
    ],
    [
      "pagos_mp",
      {
        ...plata,
        id: `pago-${dueno.slice(0, 8)}`,
        fecha: "2026-12-01",
        clave: "nombre:x",
        resultado: "ignorado",
      },
    ],
    ["buzones", { clave: dueno.slice(0, 8).padEnd(12, "0") }],
    ["avisos_del_banco", { id: id(17), resultado: "otro" }],
    ["sincronizaciones", { origen: "binance" }],
    ["uso", { dia: "2026-12-01", pantalla: "daily", dispositivo: "compu" }],
    ["aceptaciones", { version: 1, acepta: false }],
    [
      "invitaciones",
      {
        id: id(20),
        persona_id: id(1),
        mail: `invitada-${dueno.slice(0, 4)}@ejemplo.test`,
        token: dueno.slice(0, 8).repeat(6),
        vence_at: "2027-01-01T00:00:00Z",
      },
    ],
    ["mis_pagos_de_grupo", { pago_id: id(22), medio_id: id(4), nota: "Mía" }],
    [
      "dispositivos",
      {
        id: id(23),
        endpoint: `https://web.push.apple.com/${dueno.slice(0, 8)}`,
        p256dh: "p".repeat(87),
        auth: "a".repeat(22),
        nombre: "iPhone",
      },
    ],
    ["preferencias_de_avisos", { montos: false }],
    ["admin_accesos", { id: id(19), admin_id: dueno }],
    ["papelera", { tabla: "movimientos", fila_id: id(18), fila: "{}" }],
  ];
}

export const conDueno = filasDe(UNA).map(([tabla]) => tabla);

export async function sembrar(db: PGlite) {
  await db.query(
    "insert into public.activos (id, ticker, nombre, clase, moneda) values ($1, 'PRUEBA', 'Prueba', 'cedear', 'USD')",
    [ACTIVO],
  );
  await db.query(
    "insert into public.grupos (id, nombre, desde) values ($1, 'Las dos', '2026-12')",
    [GRUPO],
  );
  for (const dueno of [UNA, OTRA]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [
      dueno,
      `${dueno.slice(0, 4)}@ejemplo.test`,
    ]);
    await db.query(
      "insert into public.miembros (id, grupo_id, usuario_id, nombre) values ($1, $2, $3, 'Alguien')",
      [miembroDe(dueno), GRUPO, dueno],
    );
  }
  // un pago borrado de cada una: no suma en la cuenta, y de él cuelga lo privado
  for (const [de, a] of [
    [UNA, OTRA],
    [OTRA, UNA],
  ] as const)
    await db.query(
      `insert into public.pagos_de_grupo (id, grupo_id, de, a, monto, moneda, fecha, borrado_at)
       values ($1, $2, $3, $4, 10, 'ARS', '2026-12-01', now())`,
      [idDe(de, 22), GRUPO, miembroDe(de), miembroDe(a)],
    );
  for (const dueno of [UNA, OTRA]) {
    for (const [tabla, campos] of filasDe(dueno)) {
      const fila = { owner_id: dueno, ...campos };
      const nombres = Object.keys(fila);
      await db.query(
        `insert into public.${tabla} (${nombres.join(", ")}) values (${nombres.map((_, i) => `$${i + 1}`).join(", ")})`,
        Object.values(fila),
      );
    }
  }
}
