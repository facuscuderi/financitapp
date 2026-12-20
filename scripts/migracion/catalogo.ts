/**
 * Lo que la hoja no dice y hay que decidir por nombre: qué es fijo en las solapas viejas (que no
 * tienen la marca de negrita + itálica), a qué grupo va cada fijo, nombres que son el mismo, y las
 * personas de las cuentas compartidas. Todo por nombre normalizado (ver `normalizar`).
 */

export type GrupoDeFijo =
  "alquiler_expensas" | "servicios_casa" | "clubes_servicios" | "impuestos" | "suscripciones";

/** Nombres que son el mismo fijo, plan o cliente. */
export const ALIAS: Readonly<Record<string, string>> = {
  "nafta mensual": "nafta",
  "nafta y aceite": "nafta",
  "alquiler renovacion": "alquiler",
  "fantasy ar": "fantasy",
  kiranimport: "kiran",
};

export function alias(normalizado: string): string {
  return ALIAS[normalizado] ?? normalizado;
}

/**
 * Lo que la hoja anotaba como "1/2", "2/2" pero no era una compra en cuotas: pagos en efectivo en meses
 * distintos (los muebles, en dos pagos en el local). Cada pago va como un gasto del mes con su monto real.
 */
export const PAGOS_EN_PARTES: ReadonlySet<string> = new Set(["muebles"]);

/**
 * Lo que Facu contó del sueldo de MODO y la hoja no dice: el SAC de un mes cuya celda no tiene fórmula
 * (va del total; el resto es el sueldo) y el día en que se cobró el bono.
 */
export interface CorreccionDeSueldo {
  readonly sac?: bigint;
  readonly fechaDelBono?: string;
  readonly motivo: string;
}

export const CORRECCIONES_SUELDO_MODO: Readonly<Record<string, CorreccionDeSueldo>> = {
  "2026-07": {
    sac: 80_277_778n,
    motivo:
      "SAC proporcional sobre $ 3.400.000: 3.400.000 / 2 × 85 / 180 = $ 802.777,78 (dato de Facu)",
  },
  "2026-08": {
    fechaDelBono: "2026-08-18",
    motivo: "el bono se cobró el 18 de agosto (dato de Facu)",
  },
};

/**
 * Un mes en que la celda de un fijo trae algo más que su monto: el fijo queda con `centavos` y lo que sobra
 * de la celda va como un gasto único del mes, con su nota.
 */
export interface ExtraDeFijo {
  readonly clave: string;
  readonly mes: string;
  readonly centavos: bigint;
  readonly descripcion: string;
  readonly nota: string;
}

export const EXTRAS_DE_FIJO: readonly ExtraDeFijo[] = [
  {
    clave: "alquiler",
    mes: "2026-08",
    centavos: 60_000_000n,
    descripcion: "Renovación del alquiler",
    nota:
      "Renovación 2026: diferencia de depósito $ 300.000, honorarios $ 900.000 y gastos $ 120.000. " +
      "Parte de los honorarios ($ 775.000) se pagó con dólares; acá va lo que salió en pesos.",
  },
];

/** Quién pagó (clave de persona; null, vos) y de quién es cada parte, como en `src/domain/reparto.ts`. */
export interface RepartoDeLaHoja {
  readonly pagadoPor: string | null;
  readonly reparto: "mio" | "mitad" | "otro" | "varios";
  /** Claves de personas: con quién es la mitad, de quién es todo o, en `varios`, con quién más se divide. */
  readonly con: readonly string[];
}

/**
 * Lo compartido que arma lo que queda por saldar en "Gastos familia". La hoja solo tiene la foto del mes a
 * saldar (enero 2027); lo de antes ya se saldó. Facu lo confirmó el 20/12/2026: el Vuelo BRC es a medias con
 * Agos y lo paga él; Regalo Enzo es todo de Agos en su tarjeta; Mi gusto, Coto, Cena Olivos y el sillón son a
 * medias (la hoja anota la mitad); Netflix lo paga Agustina y le cuesta $ 13.627 desde diciembre; Regalo
 * mamá y Regalo Juan los pagó Agustina y la hoja anota su parte.
 */
export interface CompartidoDeLaHoja {
  /** Planes que la hoja ya tiene como tuyos: pasan a compartidos. `cuota`: el total de cada cuota, si cambia. */
  readonly planes: readonly (RepartoDeLaHoja & {
    readonly descripcion: string;
    readonly primerMes: string;
    readonly cuota?: bigint;
  })[];
  /** Planes que la hoja no tiene (no son gasto tuyo, o tu parte no estaba). */
  readonly planesNuevos: readonly (RepartoDeLaHoja & {
    readonly descripcion: string;
    readonly primerMes: string;
    readonly cantidad: number;
    readonly cuota: bigint;
    /** El medio con que se paga (id de `medios_de_pago`, cargado a mano en la app), si se sabe. */
    readonly medioId?: string;
  })[];
  /** Fijos que desde `desde` paga otra persona o se reparten: el de la hoja termina el mes anterior. */
  readonly fijos: readonly (RepartoDeLaHoja & {
    readonly descripcion: string;
    readonly desde: string;
    readonly monto: bigint;
  })[];
  readonly movimientos: readonly (RepartoDeLaHoja & {
    readonly descripcion: string;
    readonly mes: string;
    readonly monto: bigint;
  })[];
}

const VOS = null;
/** Amex Santander: el medio lo creó la app (origen manual); la migración solo lo referencia. */
const AMEX_SANTANDER = "14b05313-492e-475f-b19a-39c3211bdf2c";
export const COMPARTIDO: CompartidoDeLaHoja = {
  planes: [
    {
      descripcion: "vuelo brc",
      primerMes: "2026-12",
      cuota: 23_583_600n,
      pagadoPor: VOS,
      reparto: "mitad",
      con: ["agos"],
    },
    // lo pagó Agustina y se divide entre los tres hermanos: la hoja tenía tu tercio (15.211 por mes)
    {
      descripcion: "regalo mama",
      primerMes: "2026-11",
      cuota: 4_563_300n,
      pagadoPor: "agustina",
      reparto: "varios",
      con: ["yami"],
    },
  ],
  planesNuevos: [
    {
      descripcion: "Regalo Enzo",
      primerMes: "2026-11",
      cantidad: 6,
      cuota: 1_066_600n,
      pagadoPor: VOS,
      reparto: "otro",
      con: ["agos"],
      medioId: AMEX_SANTANDER,
    },
    {
      descripcion: "Cosito sillón",
      primerMes: "2026-11",
      cantidad: 6,
      cuota: 1_000_000n,
      pagadoPor: "agos",
      reparto: "mitad",
      con: ["agos"],
    },
  ],
  fijos: [
    {
      descripcion: "netflix",
      desde: "2026-12",
      monto: 1_362_700n,
      pagadoPor: "agustina",
      reparto: "mio",
      con: [],
    },
  ],
  movimientos: [
    {
      descripcion: "Mi gusto",
      mes: "2027-01",
      monto: 5_200_000n,
      pagadoPor: VOS,
      reparto: "mitad",
      con: ["agos"],
    },
    {
      descripcion: "Coto",
      mes: "2027-01",
      monto: 9_815_200n,
      pagadoPor: VOS,
      reparto: "mitad",
      con: ["agos"],
    },
    {
      descripcion: "Cena Olivos",
      mes: "2027-01",
      monto: 12_650_000n,
      pagadoPor: VOS,
      reparto: "mitad",
      con: ["agos"],
    },
    {
      descripcion: "Regalo Juan",
      mes: "2027-01",
      monto: 1_850_000n,
      pagadoPor: "agustina",
      reparto: "mio",
      con: [],
    },
  ],
};

export const SIN_COMPARTIDO: CompartidoDeLaHoja = {
  planes: [],
  planesNuevos: [],
  fijos: [],
  movimientos: [],
};

/**
 * Fijos de Osceara y Brandformance (2019 a 2023), donde todo está en negrita. Son los que se
 * repiten todos los meses; Rappi o "Entradas Boca" también se repiten pero no son fijos.
 */
export const FIJOS_VIEJOS: ReadonlySet<string> = new Set([
  "spotify",
  "socio boca",
  "osde",
  "seg vida provincia",
  "edenor",
  "movistar",
  "telecentro",
  "adobe",
  "seguro auto",
  "amazon prime",
  "nafta",
  "patente",
  "natacion",
  "gimnasio",
  "youtube",
  "facultad",
  "socio estudiantil",
  "icloud",
]);

const GRUPOS: Readonly<Record<string, GrupoDeFijo>> = {
  alquiler: "alquiler_expensas",
  expensas: "alquiler_expensas",
  "seguro incendio": "alquiler_expensas",
  luz: "servicios_casa",
  gas: "servicios_casa",
  internet: "servicios_casa",
  "supermercado mensual": "servicios_casa",
  monotributo: "impuestos",
  patente: "impuestos",
  spotify: "suscripciones",
  youtube: "suscripciones",
  icloud: "suscripciones",
  netflix: "suscripciones",
  "amazon prime": "suscripciones",
  adobe: "suscripciones",
  framer: "suscripciones",
  claude: "suscripciones",
  "jumbo prime": "suscripciones",
};

/**
 * El grupo de un fijo. Lo de Vivir solo que no está en la lista va a servicios de la casa; el resto,
 * a clubes y servicios (Socio Boca, terapia, nafta, seguro del auto, Edenor de antes de mudarte).
 */
export function grupoDeFijo(clave: string, deVivirSolo: boolean): GrupoDeFijo {
  return GRUPOS[clave] ?? (deVivirSolo ? "servicios_casa" : "clubes_servicios");
}

/** Cómo se muestra un fijo cuando el nombre de la hoja no alcanza (los viejos en mayúsculas). */
const NOMBRES: Readonly<Record<string, string>> = {
  nafta: "Nafta",
  alquiler: "Alquiler",
  osde: "OSDE",
  "seg vida provincia": "Seguro de vida Provincia",
  icloud: "iCloud",
  youtube: "YouTube",
  fantasy: "Fantasy AR",
  kiran: "Kiranimport",
  ljyc: "LJYC",
  p2p: "P2P",
};

/** El nombre para mostrar: el del catálogo, o el de la hoja sin emojis ni "(…)" y sin gritar. */
export function nombreParaMostrar(clave: string, etiqueta: string): string {
  const fijo = NOMBRES[clave];
  if (fijo) return fijo;
  const limpio = etiqueta
    .replace(/\([^)]*\)/g, "")
    .replace(/[^\p{L}\p{N}\s.,&+'/-]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (limpio !== limpio.toUpperCase()) return limpio;
  const minus = limpio.toLowerCase();
  return minus.charAt(0).toUpperCase() + minus.slice(1);
}

export interface PersonaDelCatalogo {
  readonly clave: string;
  readonly nombre: string;
  /** Cómo aparece en la hoja (normalizado). */
  readonly enLaHoja: readonly string[];
  readonly cuenta: "familia" | "propia";
  readonly dailySumaACuenta: boolean;
  readonly botonRapido: boolean;
}

export const PERSONAS: readonly PersonaDelCatalogo[] = [
  {
    clave: "agustina",
    nombre: "Agustina",
    enLaHoja: ["agus", "agustina"],
    cuenta: "familia",
    dailySumaACuenta: true,
    botonRapido: false,
  },
  {
    clave: "yami",
    nombre: "Yami",
    enLaHoja: ["yami"],
    cuenta: "familia",
    dailySumaACuenta: true,
    botonRapido: false,
  },
  {
    clave: "agos",
    nombre: "Agos",
    enLaHoja: ["agos"],
    cuenta: "propia",
    dailySumaACuenta: false,
    botonRapido: true,
  },
];
