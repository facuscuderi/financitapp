import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { formatAmount } from "./format";
import { cx } from "./util";

// Ilustraciones: piezas reales de la app, trazo 1,5 (2 el dato activo), un solo acento. Las piezas entran escalonadas,
// se dibujan o flotan en un ciclo de 6,4 s; se pausan fuera de pantalla y quedan quietas con movimiento reducido.

const dl = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });
const plata = (v: number, sign?: "always") => formatAmount(v, { decimals: 0, sign });

function illSeg(c0: number, c1: number, r: number, n: number, i: number, gap: number) {
  const a0 = ((-90 + (i * 360) / n + gap) * Math.PI) / 180;
  const a1 = ((-90 + ((i + 1) * 360) / n - gap) * Math.PI) / 180;
  return `M${(c0 + r * Math.cos(a0)).toFixed(2)} ${(c1 + r * Math.sin(a0)).toFixed(2)}A${r} ${r} 0 0 1 ${(c0 + r * Math.cos(a1)).toFixed(2)} ${(c1 + r * Math.sin(a1)).toFixed(2)}`;
}

/** El anillo de la marca: 6 tramos, los primeros `on` en tinta; con `delay`, entran de a uno. */
function illRing(
  key: string,
  c0: number,
  c1: number,
  r: number,
  sw: number,
  on: number,
  delay?: number,
  step = 0,
) {
  return Array.from({ length: 6 }, (_, i) => (
    <path
      // biome-ignore lint/suspicious/noArrayIndexKey: los tramos del anillo son fijos
      key={key + i}
      d={illSeg(c0, c1, r, 6, i, 7)}
      strokeWidth={sw}
      className={i < on ? cx("fa-ill__ink", delay != null && "fa-ill__in") : "fa-ill__track"}
      style={i < on && delay != null ? dl(delay + i * step) : undefined}
    />
  ));
}

function illRow(key: string, y: number, label: string, value: number, delay: number) {
  return (
    <g key={key} className="fa-ill__in" style={dl(delay)}>
      <circle className="fa-ill__s" cx={34.5} cy={y - 4.5} r={6} />
      <text className="fa-ill__t" x={48} y={y}>
        {label}
      </text>
      <text className="fa-ill__t" x={212} y={y} textAnchor="end">
        {plata(value, "always")}
      </text>
    </g>
  );
}

/** Una cuenta de Bancos y billeteras: su logo, el nombre y el saldo de hoy. */
function illCuenta(key: string, y: number, label: string, value: number | null, delay: number) {
  return (
    <g key={key} className="fa-ill__in" style={dl(delay)}>
      <circle className="fa-ill__s" cx={34.5} cy={y} r={6} />
      <text className="fa-ill__t" x={48} y={y + 4}>
        {label}
      </text>
      {value != null && (
        <text className="fa-ill__t" x={212} y={y + 4} textAnchor="end">
          {plata(value)}
        </text>
      )}
    </g>
  );
}

function illBars(key: string, ys: number[], left: number[], right: number[]) {
  return ys.map((y, i) => (
    <g key={key + y}>
      <path className="fa-ill__bar" d={`M31.5 ${y}h${left[i]}`} />
      <path className="fa-ill__bar" d={`M${208.5 - (right[i] ?? 0)} ${y}h${right[i]}`} />
    </g>
  ));
}

/** Una fila del panel del mes (lienzo de landing): cuota opcional como etiqueta antes del nombre. */
function illFila(
  key: string,
  y: number,
  label: string,
  value: number,
  delay: number,
  cuota?: string,
) {
  return (
    <g key={key} className="fa-ill__in" style={dl(delay)}>
      {cuota && <rect className="fa-ill__s" x={44.5} y={y - 9.5} width={30} height={18} rx={4} />}
      {cuota && (
        <text className="fa-ill__tm" x={59.5} y={y + 3.5} textAnchor="middle">
          {cuota}
        </text>
      )}
      <text className="fa-ill__t" x={cuota ? 84 : 44} y={y + 4}>
        {label}
      </text>
      <text className="fa-ill__t" x={330} y={y + 4} textAnchor="end">
        {plata(value, "always")}
      </text>
    </g>
  );
}

const ILL = {
  // primer uso del Dashboard: el patrimonio, el mes y los movimientos que van entrando
  bienvenida: () => [
    <text key="l" className="fa-ill__tm fa-ill__in" x={28} y={30}>
      Patrimonio
    </text>,
    <text key="v" className="fa-ill__big fa-ill__in" style={dl(150)} x={28} y={51}>
      {plata(2480000)}
    </text>,
    illRing("r", 196, 34, 14, 4, 3, 500, 220),
    <path key="g" className="fa-ill__soft" d="M28.5 72.5h184M28.5 100.5h184" />,
    <path
      key="s"
      className="fa-ill__s fa-ill__draw"
      style={dl(300)}
      pathLength={100}
      d="M28.5 100.5L51.5 94.5L74.5 97.5L97.5 86.5L120.5 89.5L143.5 78.5L166.5 80.5L189.5 70.5"
    />,
    <path
      key="a"
      className="fa-ill__a fa-ill__draw"
      style={dl(1250)}
      pathLength={100}
      d="M189.5 70.5L212.5 60.5"
    />,
    <circle
      key="d"
      className="fa-ill__dot fa-ill__pop"
      style={dl(1700)}
      cx={212.5}
      cy={60.5}
      r={3.5}
    />,
    illRow("r1", 124, "Sueldo", 1200000, 2000),
    illRow("r2", 148, "Coto", -48210, 2400),
  ],
  // sin movimientos: el panel de carga con el monto recién escrito
  movimiento: () => [
    <rect key="p" className="fa-ill__panel" x={24.5} y={14.5} width={191} height={131} rx={10} />,
    <text key="l1" className="fa-ill__tm" x={44} y={40}>
      Monto
    </text>,
    <rect
      key="f1"
      className="fa-ill__field fa-ill__a"
      x={44}
      y={48}
      width={152}
      height={36}
      rx={6}
    />,
    <text key="m" className="fa-ill__big fa-ill__in" style={dl(200)} x={56} y={71.5}>
      {plata(9800)}
    </text>,
    <path key="c" className="fa-ill__a fa-ill__caret" d="M121 58v16" />,
    <text key="l2" className="fa-ill__tm" x={44} y={104}>
      Qué es
    </text>,
    <rect key="f2" className="fa-ill__field" x={44} y={111} width={152} height={22} rx={5} />,
    <text key="t" className="fa-ill__t fa-ill__in" style={dl(900)} x={54} y={126}>
      Fiambrería La Nonna
    </text>,
  ],
  // búsqueda sin resultados: la lupa recorre la lista y no encuentra nada
  busqueda: () => [
    <rect key="f" className="fa-ill__field" x={28.5} y={16.5} width={183} height={28} rx={6} />,
    <text key="q" className="fa-ill__t" x={40} y={35}>
      fiambre
    </text>,
    <path key="c" className="fa-ill__a fa-ill__caret" d="M85.5 24v13" />,
    illBars("b", [64.5, 86.5, 108.5, 130.5], [92, 66, 104, 78], [34, 46, 30, 42]),
    <g key="m" className="fa-ill__scan">
      <circle className="fa-ill__panel" cx={84.5} cy={97.5} r={20} />
      <path className="fa-ill__a" d="M99 112l12 12" />
    </g>,
  ],
  // sin inversiones: una cotización que se dibuja hasta el precio de hoy
  cotizacion: () => [
    <text key="n" className="fa-ill__tm" x={28} y={30}>
      META
    </text>,
    <text key="v" className="fa-ill__big fa-ill__in" x={28} y={50}>
      {plata(41250)}
    </text>,
    <path key="g" className="fa-ill__soft" d="M28.5 74.5h184M28.5 102.5h184M28.5 130.5h184" />,
    <path
      key="l"
      className="fa-ill__s fa-ill__draw"
      style={dl(200)}
      pathLength={100}
      d="M28.5 124.5l26-8 22 6 26-22 22 8 26-24 22 4"
    />,
    <path
      key="a"
      className="fa-ill__a fa-ill__draw"
      style={dl(1150)}
      pathLength={100}
      d="M172.5 88.5l26-20"
    />,
    <circle
      key="d"
      className="fa-ill__dot fa-ill__pop"
      style={dl(1600)}
      cx={198.5}
      cy={68.5}
      r={4}
    />,
  ],
  // un mes sin cuotas: lo que pagabas por mes en cuotas baja hasta cero
  cuotas: () => {
    const meses: [string, number][] = [
      ["oct", 64],
      ["nov", 46],
      ["dic", 26],
      ["ene", 0],
      ["feb", 0],
    ];
    return [
      <text key="l" className="fa-ill__tm" x={28} y={30}>
        Cuotas por mes
      </text>,
      <path key="b" className="fa-ill__s" d="M28.5 128.5h184" />,
      ...meses.map(([mes, alto], i) => {
        const x = 35 + i * 37;
        const cur = i === 3;
        return (
          <g key={mes}>
            {alto > 0 && (
              <rect
                className="fa-ill__col fa-ill__grow"
                style={dl(150 + i * 150)}
                x={x}
                y={127 - alto}
                width={22}
                height={alto}
                rx={3}
              />
            )}
            {alto === 0 && (
              <path
                className={cur ? "fa-ill__a fa-ill__draw" : "fa-ill__dash"}
                style={cur ? dl(700) : undefined}
                pathLength={100}
                d={`M${x + 0.5} 128.5h21`}
              />
            )}
            <text
              className={cur ? "fa-ill__t" : "fa-ill__tm"}
              x={x + 11}
              y={147}
              textAnchor="middle"
            >
              {mes}
            </text>
          </g>
        );
      }),
      <text
        key="v"
        className="fa-ill__strong fa-ill__pop"
        style={dl(950)}
        x={157}
        y={116}
        textAnchor="middle"
      >
        {plata(0)}
      </text>,
    ];
  },
  // nada para confirmar: lo que llegó de cada medio, confirmado de a uno
  "al-dia": () =>
    (
      [
        [40, "12/12", "Mercado Pago"],
        [80, "13/12", "MODO"],
        [120, "14/12", "Santander"],
      ] as const
    ).map(([c, fecha, medio], i) => (
      <g key={c}>
        {i > 0 && <path className="fa-ill__soft" d={`M28.5 ${c - 19.5}h184`} />}
        <rect className="fa-ill__s" x={28.5} y={c - 10.5} width={44} height={20} rx={4} />
        <text className="fa-ill__tm" x={50.5} y={c + 3.5} textAnchor="middle">
          {fecha}
        </text>
        <text className="fa-ill__t" x={86} y={c + 4.5}>
          {medio}
        </text>
        <circle
          className="fa-ill__s fa-ill__pop"
          style={dl(300 + i * 450)}
          cx={202.5}
          cy={c}
          r={9}
        />
        <path
          className="fa-ill__a fa-ill__draw"
          style={dl(500 + i * 450)}
          pathLength={100}
          d={`M198 ${c}l3 3 6-6.5`}
        />
      </g>
    )),
  // sin facturas: la factura que se escribe sola
  factura: () => [
    <rect key="p" className="fa-ill__panel" x={56.5} y={12.5} width={127} height={136} rx={8} />,
    <text key="h" className="fa-ill__tm" x={70} y={36}>
      Factura C
    </text>,
    <path
      key="l1"
      className="fa-ill__bar fa-ill__draw"
      style={dl(150)}
      pathLength={100}
      d="M73.5 58.5h80"
    />,
    <path
      key="l2"
      className="fa-ill__bar fa-ill__draw"
      style={dl(400)}
      pathLength={100}
      d="M73.5 74.5h58"
    />,
    <path
      key="l3"
      className="fa-ill__bar fa-ill__draw"
      style={dl(650)}
      pathLength={100}
      d="M73.5 90.5h70"
    />,
    <path key="d" className="fa-ill__s" d="M70.5 112.5h100" />,
    <text key="t" className="fa-ill__tm" x={70} y={134}>
      Total
    </text>,
    <text
      key="v"
      className="fa-ill__strong fa-ill__in"
      style={dl(950)}
      x={170}
      y={134}
      textAnchor="end"
    >
      {plata(850000)}
    </text>,
    <path
      key="u"
      className="fa-ill__a fa-ill__draw"
      style={dl(1300)}
      pathLength={100}
      d="M110.5 141.5h60"
    />,
  ],
  // a mano: lo que te pasó cubre lo compartido y el saldo queda en cero
  "a-mano": () => [
    <g key="r1" className="fa-ill__in">
      <text className="fa-ill__t" x={28} y={42}>
        Agos te pasó
      </text>
      <text className="fa-ill__t" x={212} y={42} textAnchor="end">
        {plata(59200, "always")}
      </text>
    </g>,
    <path key="d1" className="fa-ill__soft" d="M28.5 56.5h184" />,
    <g key="r2" className="fa-ill__in" style={dl(300)}>
      <text className="fa-ill__t" x={28} y={78}>
        Compartido
      </text>
      <text className="fa-ill__t" x={212} y={78} textAnchor="end">
        {plata(-59200)}
      </text>
    </g>,
    <path key="d2" className="fa-ill__s" d="M28.5 94.5h184" />,
    <g key="r3" className="fa-ill__in" style={dl(700)}>
      <text className="fa-ill__strong" x={28} y={120}>
        Saldo
      </text>
      <text className="fa-ill__strong" x={182} y={120} textAnchor="end">
        {plata(0)}
      </text>
    </g>,
    <circle key="o" className="fa-ill__s fa-ill__pop" style={dl(950)} cx={201} cy={115.5} r={9} />,
    <path
      key="k"
      className="fa-ill__a fa-ill__draw"
      style={dl(1150)}
      pathLength={100}
      d="M196.5 115.5l3 3 6-6.5"
    />,
  ],
  // sin cuentas conectadas: la app y tus medios, con los datos viajando por la conexión
  conectar: () => [
    illRing("r", 60, 80.5, 16, 4, 4),
    <path
      key="c"
      className="fa-ill__dash"
      d="M84.5 80.5H165.5M84.5 76.5C122.5 76.5 126.5 40.5 165.5 40.5M84.5 84.5C122.5 84.5 126.5 120.5 165.5 120.5"
    />,
    ...[40.5, 80.5, 120.5].map((y, i) => (
      <g key={`n${y}`} className="fa-ill__in" style={dl(i * 200)}>
        <circle className="fa-ill__panel" cx={180.5} cy={y} r={13} />
        <rect className="fa-ill__s" x={174.5} y={y - 4} width={12} height={8} rx={2} />
      </g>
    )),
    <circle
      key="d1"
      className="fa-ill__dot fa-ill__travel"
      style={{ "--ill-x": "-76px" } as CSSProperties}
      cx={163.5}
      cy={80.5}
      r={3}
    />,
    <circle
      key="d2"
      className="fa-ill__dot fa-ill__travel"
      style={{ "--ill-x": "-76px", animationDelay: "1600ms" } as CSSProperties}
      cx={163.5}
      cy={80.5}
      r={3}
    />,
  ],
  // daily sin gastos: los días del mes y hoy todavía en cero
  daily: () => {
    const hs = [38, 52, 30, 61, 44, 26, 49, 57, 35, 42, 64, 31, 47];
    return [
      <text key="l" className="fa-ill__tm" x={28} y={46}>
        Daily
      </text>,
      <text key="v" className="fa-ill__tm" x={212} y={46} textAnchor="end">
        {plata(25000)}
      </text>,
      <path key="p" className="fa-ill__dash" d="M28.5 56.5h184" />,
      ...hs.map((v, i) => (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: barras fijas del dibujo
          key={`b${i}`}
          className="fa-ill__bar fa-ill__grow"
          style={dl(i * 70)}
          d={`M${34.5 + i * 13} 126.5V${126.5 - v}`}
        />
      )),
      <path key="b" className="fa-ill__s" d="M28.5 132.5h184" />,
      <circle
        key="d"
        className="fa-ill__dot fa-ill__pop"
        style={dl(1100)}
        cx={203.5}
        cy={126.5}
        r={3.5}
      />,
      <text key="h" className="fa-ill__tm" x={203.5} y={150} textAnchor="middle">
        Hoy
      </text>,
    ];
  },
  // no cargó: la lista sin datos y el enchufe suelto, que se acerca sin llegar a conectar
  // el grupo con alguien, en cero: un ticket que se parte entre los dos (`initials`, la tuya y la suya)
  grupo: ([yo, otro]) => [
    <path key="d" className="fa-ill__dash" d="M66.5 80.5h20M153.5 80.5h20" />,
    <circle key="c" className="fa-ill__panel" cx={42.5} cy={80.5} r={18} />,
    <text key="y" className="fa-ill__strong" x={42.5} y={85} textAnchor="middle">
      {yo}
    </text>,
    <circle key="c2" className="fa-ill__panel" cx={197.5} cy={80.5} r={18} />,
    <text key="o" className="fa-ill__strong" x={197.5} y={85} textAnchor="middle">
      {otro}
    </text>,
    <path
      key="t"
      className="fa-ill__panel"
      d="M92.5 34.5h55v92l-6.9-5-6.9 5-6.8-5-6.9 5-6.9-5-6.9 5-6.8-5-6.9 5z"
    />,
    <path key="b" className="fa-ill__bar" d="M103 52.5h9M128 52.5h9M103 68.5h7M128 68.5h7" />,
    <path
      key="a"
      className="fa-ill__a fa-ill__draw"
      style={dl(500)}
      pathLength={100}
      d="M120 42.5v66"
    />,
    <text
      key="m"
      className="fa-ill__t fa-ill__in"
      style={dl(1000)}
      x={106}
      y={100}
      textAnchor="middle"
    >
      ½
    </text>,
    <text
      key="m2"
      className="fa-ill__t fa-ill__in"
      style={dl(1000)}
      x={134}
      y={100}
      textAnchor="middle"
    >
      ½
    </text>,
  ],
  error: () => [
    <text key="h" className="fa-ill__tm" x={28} y={26}>
      Diciembre
    </text>,
    illBars("b", [44.5, 62.5], [96, 72], [40, 52]),
    <g key="e" className="fa-ill__float">
      <path className="fa-ill__s" d="M24.5 140.5C56.5 140.5 52.5 106.5 84.5 106.5" />
      <rect className="fa-ill__panel" x={84.5} y={94.5} width={20} height={24} rx={4} />
      <path className="fa-ill__s" d="M104.5 100.5h8M104.5 112.5h8" />
    </g>,
    <g key="z" className="fa-ill__float" style={{ "--ill-x": "-5px" } as CSSProperties}>
      <rect className="fa-ill__panel" x={129.5} y={94.5} width={20} height={24} rx={4} />
      <path
        className="fa-ill__s"
        d="M133.5 100.5h3M133.5 112.5h3M149.5 106.5C181.5 106.5 183.5 140.5 215.5 140.5"
      />
    </g>,
  ],
  // una dirección que no existe: la dirección mal escrita, subrayada, y el anillo de la marca con una pieza suelta
  perdida: () => [
    <rect key="f" className="fa-ill__field" x={28.5} y={16.5} width={183} height={28} rx={6} />,
    <text key="u" className="fa-ill__t" x={138} y={35} textAnchor="end">
      financitapp.com/
    </text>,
    <text key="p" className="fa-ill__t" x={138} y={35}>
      gsatos
    </text>,
    <path
      key="s"
      className="fa-ill__a fa-ill__draw"
      style={dl(200)}
      pathLength={100}
      d="M138.5 39.5h36"
    />,
    <path key="h" className="fa-ill__track" strokeWidth={8} d={illSeg(112, 106, 30, 6, 0, 7)} />,
    [1, 2, 3, 4, 5].map((i) => (
      <path
        key={i}
        className="fa-ill__ink fa-ill__in"
        style={dl(360 + i * 140)}
        strokeWidth={8}
        d={illSeg(112, 106, 30, 6, i, 7)}
      />
    )),
    <g key="e" className="fa-ill__float">
      <path
        className="fa-ill__a"
        style={{ strokeWidth: 8, strokeLinecap: "butt" }}
        transform="rotate(24 160 82)"
        d={illSeg(142, 100, 30, 6, 0, 7)}
      />
    </g>,
  ],
  // login, inicio: el mail que se escribe y el link que viaja hasta la app, que se arma en el anillo de la marca
  ingresar: () => [
    <text key="l" className="fa-ill__tm" x={24.5} y={56}>
      Mail
    </text>,
    <rect key="f" className="fa-ill__field" x={24.5} y={62.5} width={116} height={36} rx={6} />,
    <text key="t" className="fa-ill__t fa-ill__in" style={dl(300)} x={36} y={84.5}>
      tu@mail.com
    </text>,
    <path key="c" className="fa-ill__a fa-ill__caret" d="M112.5 71v18" />,
    <path key="d" className="fa-ill__dash" d="M146.5 80.5h12" />,
    <circle
      key="o"
      className="fa-ill__dot fa-ill__travel"
      style={{ "--ill-x": "14px" } as CSSProperties}
      cx={146.5}
      cy={80.5}
      r={2.5}
    />,
    illRing("r", 186, 80.5, 22, 4, 6, 800, 160),
  ],
  // login, revisá tu mail: el sobre con el visto, y las líneas de lo que salió
  enviado: () => [
    <path
      key="m"
      className="fa-ill__soft fa-ill__in"
      style={dl(150)}
      d="M24.5 62.5h20M32.5 80.5h20M24.5 98.5h20"
    />,
    <rect key="p" className="fa-ill__panel" x={60.5} y={44.5} width={128} height={88} rx={8} />,
    <path
      key="v"
      className="fa-ill__s fa-ill__draw"
      style={dl(250)}
      pathLength={100}
      d="M64.5 50.5L124.5 100L184.5 50.5"
    />,
    <circle
      key="o"
      className="fa-ill__panel fa-ill__pop"
      style={dl(900)}
      cx={188.5}
      cy={44.5}
      r={11}
    />,
    <path
      key="k"
      className="fa-ill__a fa-ill__draw"
      style={dl(1100)}
      pathLength={100}
      d="M183.5 44.5l3.5 3.5 6-6.5"
    />,
  ],
  // sin cuentas: los bancos y billeteras entran a la lista y el saldo de la última se está cargando
  cuentas: () => [
    <text key="l" className="fa-ill__tm fa-ill__in" x={28} y={30}>
      En bancos y billeteras
    </text>,
    <text key="v" className="fa-ill__big fa-ill__in" style={dl(150)} x={28} y={51}>
      {plata(1702480)}
    </text>,
    <path key="g" className="fa-ill__soft" d="M28.5 66.5h184M28.5 94.5h184M28.5 122.5h184" />,
    illCuenta("c1", 80.5, "Santander", 942310, 400),
    illCuenta("c2", 108.5, "Mercado Pago", 611870, 700),
    illCuenta("c3", 136.5, "Ualá", null, 1000),
    <rect
      key="f"
      className="fa-ill__field fa-ill__a fa-ill__pop"
      style={dl(1300)}
      x={128.5}
      y={126.5}
      width={84}
      height={20}
      rx={5}
    />,
    <text
      key="m"
      className="fa-ill__t fa-ill__in"
      style={dl(1500)}
      x={202}
      y={140.5}
      textAnchor="end"
    >
      {plata(148300)}
    </text>,
    <path key="k" className="fa-ill__a fa-ill__caret" d="M205.5 131v11" />,
  ],
  // passkey: la llave entra en el marco de Face ID y el link viaja hasta la app, que se arma en el anillo de la marca
  passkey: () => [
    <path
      key="m"
      className="fa-ill__s fa-ill__in"
      d="M44.5 58.5v-8a6 6 0 0 1 6-6h8M102.5 44.5h8a6 6 0 0 1 6 6v8M116.5 102.5v8a6 6 0 0 1-6 6h-8M58.5 116.5h-8a6 6 0 0 1-6-6v-8"
    />,
    <path
      key="k"
      className="fa-ill__s fa-ill__draw"
      style={dl(250)}
      pathLength={100}
      d="M77.5 80.5a11 11 0 1 1-22 0a11 11 0 1 1 22 0H106.5M98.5 80.5v8M104.5 80.5v6"
    />,
    <circle
      key="o"
      className="fa-ill__a fa-ill__pop"
      style={dl(900)}
      cx={66.5}
      cy={80.5}
      r={3.5}
    />,
    <path key="d" className="fa-ill__dash" d="M128.5 80.5h12" />,
    <circle
      key="v"
      className="fa-ill__dot fa-ill__travel"
      style={{ "--ill-x": "14px" } as CSSProperties}
      cx={128.5}
      cy={80.5}
      r={2.5}
    />,
    illRing("r", 172, 80.5, 22, 4, 6, 1100, 160),
  ],
  // invitacion: quien invita, el link que viaja y tu nombre que se escribe en la cuenta nueva
  invitacion: () => [
    <circle key="q" className="fa-ill__panel" cx={42.5} cy={80.5} r={18} />,
    <circle key="c" className="fa-ill__s" cx={42.5} cy={75.5} r={4.5} />,
    <path key="h" className="fa-ill__s" d="M33.5 90a9 6.5 0 0 1 18 0" />,
    <path key="d" className="fa-ill__dash" d="M68.5 80.5h20" />,
    <circle
      key="v"
      className="fa-ill__dot fa-ill__travel"
      style={{ "--ill-x": "20px" } as CSSProperties}
      cx={68.5}
      cy={80.5}
      r={2.5}
    />,
    <rect key="p" className="fa-ill__panel" x={96.5} y={38.5} width={120} height={84} rx={8} />,
    <text key="t" className="fa-ill__tm" x={110} y={61}>
      Tu nombre
    </text>,
    <rect key="f" className="fa-ill__field" x={110.5} y={69.5} width={92} height={32} rx={6} />,
    <text key="n" className="fa-ill__t fa-ill__in" style={dl(700)} x={121} y={89.5}>
      Sofía
    </text>,
    <path key="k" className="fa-ill__a fa-ill__caret" d="M151.5 78v15" />,
  ],
  // medios: con qué pagás, y el visto que se dibuja en cada uno
  medios: () => [
    <path key="s" className="fa-ill__soft" d="M28.5 57.5h184M28.5 101.5h184" />,
    <g key="m1" className="fa-ill__in" style={dl(150)}>
      <rect className="fa-ill__s" x={28.5} y={27.5} width={26} height={17} rx={3} />
      <circle className="fa-ill__s" cx={41.5} cy={36} r={3.5} />
      <text className="fa-ill__t" x={66} y={40}>
        Efectivo
      </text>
    </g>,
    <g key="m2" className="fa-ill__in" style={dl(350)}>
      <rect className="fa-ill__s" x={28.5} y={71.5} width={26} height={17} rx={3} />
      <path className="fa-ill__s" d="M46.5 80h8" />
      <text className="fa-ill__t" x={66} y={84}>
        Billetera
      </text>
    </g>,
    <g key="m3" className="fa-ill__in" style={dl(550)}>
      <rect className="fa-ill__s" x={28.5} y={115.5} width={26} height={17} rx={3} />
      <path className="fa-ill__s" d="M28.5 121.5h26" />
      <text className="fa-ill__t" x={66} y={128}>
        Tarjeta de crédito
      </text>
    </g>,
    ...[36, 80, 124].flatMap((y, i) => [
      <circle key={`c${y}`} className="fa-ill__s" cx={203.5} cy={y} r={8.5} />,
      <path
        key={`k${y}`}
        className="fa-ill__a fa-ill__draw"
        style={dl(900 + i * 400)}
        pathLength={100}
        d={`M199.5 ${y + 0.5}l3 3 5-6`}
      />,
    ]),
  ],
  // cortado: la escena de la invitación, con el link cortado y la cuenta sin armar
  cortado: () => [
    <circle key="q" className="fa-ill__panel" cx={38.5} cy={80.5} r={18} />,
    <circle key="c" className="fa-ill__s" cx={38.5} cy={75.5} r={4.5} />,
    <path key="h" className="fa-ill__s" d="M29.5 90a9 6.5 0 0 1 18 0" />,
    <path key="d" className="fa-ill__dash" d="M62.5 80.5h9M95.5 80.5h9" />,
    <path key="x" className="fa-ill__a fa-ill__pop" style={dl(500)} d="M79 76l9 9M88 76l-9 9" />,
    <rect
      key="p"
      className="fa-ill__soft"
      x={112.5}
      y={38.5}
      width={104}
      height={84}
      rx={8}
      strokeDasharray="4 6"
    />,
    <path key="b" className="fa-ill__bar" d="M129 59.5h38" />,
    <rect key="f" className="fa-ill__soft" x={126.5} y={73.5} width={76} height={30} rx={6} />,
  ],
  // avisos apagados: uno que llega al teléfono
  avisos: () => [
    <path
      key="t"
      className="fa-ill__s"
      d="M82.5 150.5v-120a16 16 0 0 1 16-16h43a16 16 0 0 1 16 16v120"
    />,
    <path key="o" className="fa-ill__s" d="M112.5 24.5h15" />,
    <path key="l" className="fa-ill__soft" d="M98.5 116.5h43M98.5 130.5h28" />,
    <rect
      key="p"
      className="fa-ill__panel fa-ill__in"
      style={dl(300)}
      x={50.5}
      y={48.5}
      width={139}
      height={44}
      rx={10}
    />,
    <circle key="c" className="fa-ill__a fa-ill__pop" style={dl(900)} cx={71.5} cy={70.5} r={8} />,
    <path key="b" className="fa-ill__bar fa-ill__in" style={dl(650)} d="M93 63.5h66M93 77.5h42" />,
  ],
  // no puede recibir avisos: una ventana del navegador con el lugar vacío
  "sin-avisos": () => [
    <rect key="p" className="fa-ill__panel" x={34.5} y={22.5} width={171} height={116} rx={10} />,
    <path key="l" className="fa-ill__soft" d="M34.5 46.5h171" />,
    <path key="o" className="fa-ill__s" d="M48.5 34.5h.01M58.5 34.5h.01M68.5 34.5h.01" />,
    <rect key="v" className="fa-ill__dash" x={105.5} y={60.5} width={84} height={34} rx={8} />,
    <path
      key="a"
      className="fa-ill__a fa-ill__draw"
      style={dl(500)}
      pathLength={100}
      d="M118 77.5h20"
    />,
    <path key="b" className="fa-ill__bar" d="M52 110.5h64M52 124.5h40" />,
  ],
  // landing (lienzo propio, 400 × 240): el mes armándose solo; un gasto entra y queda confirmado
  landing: () => [
    <rect key="p" className="fa-ill__panel" x={20.5} y={20.5} width={359} height={199} rx={12} />,
    <text key="m" className="fa-ill__tm fa-ill__in" x={44} y={50}>
      Diciembre
    </text>,
    <text key="v" className="fa-ill__big fa-ill__in" style={dl(150)} x={44} y={80}>
      {plata(1218430)}
    </text>,
    illRing("r", 326, 68, 22, 4, 4, 400, 120),
    <path key="s" className="fa-ill__soft" d="M44.5 100.5h311" />,
    <path key="d1" className="fa-ill__soft" d="M44.5 138.5h311M44.5 162.5h311M44.5 186.5h311" />,
    illFila("f1", 126, "Coto", -48210, 600),
    illFila("f2", 150, "Vuelo a Bariloche", -82733, 900, "3/6"),
    illFila("f3", 174, "Fiambrería La Nonna", -9800, 1200),
    illFila("f4", 198, "Café Tostado", -4600, 1500),
    <circle key="ok" className="fa-ill__s fa-ill__pop" style={dl(1700)} cx={356} cy={194} r={7} />,
    <path
      key="k"
      className="fa-ill__a fa-ill__draw"
      style={dl(1850)}
      pathLength={100}
      d="M352.5 194l2.5 2.5 4.5-5"
    />,
  ],
} satisfies Record<string, (letras: readonly [string, string]) => ReactNode>;

export type IllustrationName = keyof typeof ILL;
export const illustrationNames = Object.keys(ILL) as IllustrationName[];

// lienzos de cada dibujo; los que no están, son de la app (240 × 160)
const LIENZO: Partial<Record<IllustrationName, [number, number]>> = { landing: [400, 240] };

export interface IllustrationProps {
  name: IllustrationName;
  animate?: boolean;
  label?: string;
  width?: number;
  height?: number;
  /** Las iniciales de dos personas, en los dibujos que las llevan («grupo»). */
  initials?: readonly [string, string];
  className?: string;
}

export function Illustration({
  name,
  initials = ["F", "A"],
  animate,
  label,
  width,
  height,
  className,
}: IllustrationProps) {
  const ref = useRef<SVGSVGElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setOn(true);
      return;
    }
    const io = new IntersectionObserver((es) => setOn(!!es[0]?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const [w, h] = LIENZO[name] || [240, 160];
  return (
    <svg
      ref={ref}
      className={cx("fa-ill", `fa-ill--${name}`, on && animate !== false && "is-on", className)}
      viewBox={`0 0 ${w} ${h}`}
      width={width || w}
      height={height || h}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      fill="none"
    >
      {ILL[name](initials)}
    </svg>
  );
}
