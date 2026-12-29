import type * as React from 'react';

type IconName = string;
/** `gain`: solo lo positivo va en verde; lo demás, en tinta. */
type Tone = 'neutral' | 'auto' | 'gain' | 'up' | 'down';

export interface LogoProps { variant?: 'lockup' | 'mark'; size?: number; animate?: boolean; filled?: number; label?: string; className?: string }
export declare function Logo(props: LogoProps): React.ReactElement;

export interface IconProps { name: IconName; size?: number; label?: string; className?: string; style?: React.CSSProperties }
export declare function Icon(props: IconProps): React.ReactElement;

/** Id de una marca de `Financitapp.brands` (mercadopago, santander, visa, balanz…). */
type BrandId = string;
export interface BrandProps {
  /** Una de `Financitapp.brands`. */ id?: BrandId;
  /** Nombre para lectores de pantalla y para la inicial cuando no hay logo. */ name?: string;
  /** Imagen de afuera (logo de una cripto o una acción); le gana al logo del bundle. */ src?: string;
  /** 24 por defecto; 20 en filas de tabla, 32 en formularios, 40 en encabezados. */ size?: number;
  /** Si al lado ya está el nombre escrito. */ decorative?: boolean;
  className?: string; style?: React.CSSProperties;
}
export declare function Brand(props: BrandProps): React.ReactElement;
export declare const brands: { id: BrandId; name: string; group: string }[];

export interface AmountProps {
  value: number; currency?: string | null; unit?: string; decimals?: number; sign?: 'auto' | 'always';
  tone?: Tone; size?: 'xl' | 'lg' | 'md' | 'sm'; tabular?: boolean; fadeCents?: boolean; className?: string;
}
export declare function Amount(props: AmountProps): React.ReactElement;

export interface StatProps {
  label: React.ReactNode; value: number; currency?: string | null; unit?: string; decimals?: number; icon?: IconName;
  delta?: number; invertDelta?: boolean; hint?: React.ReactNode; size?: 'xl' | 'lg' | 'md'; tone?: Tone;
}
export declare function Stat(props: StatProps): React.ReactElement;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; size?: 'sm' | 'md' | 'lg';
  icon?: IconName; iconRight?: IconName; iconOnly?: boolean; kbd?: string;
  /** ghost que borra: al pasar, velo rojo tenue (`--destructive-hover`) */ destructive?: boolean;
}
export declare function Button(props: ButtonProps): React.ReactElement;

export interface TextFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; icon?: IconName; suffix?: React.ReactNode; size?: 'md' | 'lg';
}
export declare function TextField(props: TextFieldProps): React.ReactElement;

export interface AmountInputProps {
  label?: React.ReactNode; defaultValue?: number; onChange?: (value: number | null) => void; currency?: string;
  size?: 'lg' | 'md'; allowNegative?: boolean; placeholder?: string; hint?: React.ReactNode; error?: React.ReactNode; name?: string; id?: string;
}
export declare function AmountInput(props: AmountInputProps): React.ReactElement;

/** Marca para Table y Select: un id de `Financitapp.brands` o una imagen propia. */
type BrandRef = BrandId | { id?: BrandId; name?: string; src?: string };
export interface SelectOption { value: string; label: string; icon?: IconName; /** Logo en vez de ícono. */ brand?: BrandRef; hint?: string; /** Título del bloque: las opciones seguidas con el mismo group van juntas. */ group?: string; /** Más texto para el buscador. */ keywords?: string; /** Marcada y fija: no se puede sacar (lista con `values`). */ locked?: boolean }
export interface SelectProps {
  label?: React.ReactNode; options: SelectOption[]; value?: string; defaultValue?: string; onChange?: (value: string) => void;
  placeholder?: string; hint?: React.ReactNode; error?: React.ReactNode; id?: string; defaultOpen?: boolean;
  /** Varias elegidas: `onChange` avisa cuál se tocó y la lista queda abierta. Va con `text`. */
  values?: readonly string[];
  /** Lo que dice el campo con varias elegidas («Mitad con Agustina»). */
  text?: string;
  /** No aplica ahora: se ve apagado y no abre. */
  disabled?: boolean;
  /** Última fila de la lista, separada: «Agregar medio de pago». */
  action?: { label: string; icon?: IconName; onClick: () => void };
  /** Campo de búsqueda arriba de la lista (el texto es el placeholder): para listas largas, como los tickers del mercado. */
  search?: boolean | string;
  /** Muestra el hint de la opción elegida también en el campo (el ticker). */
  showHint?: boolean;
}
export declare function Select(props: SelectProps): React.ReactElement;
/** Dos `Select` que se leen juntos, unidos con una línea al medio. */
export declare function FieldPair(props: { children: React.ReactNode; className?: string }): React.ReactElement;

export interface ToggleProps { label?: React.ReactNode; hint?: React.ReactNode; checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void; disabled?: boolean; 'aria-label'?: string }
export declare function Toggle(props: ToggleProps): React.ReactElement;

export interface CheckTileProps { label: string; icon?: IconName; /** Logo en vez de ícono. */ brand?: BrandRef; checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void; /** No aplica ahora: se ve apagada, en su lugar. */ disabled?: boolean; className?: string }
export declare function CheckTile(props: CheckTileProps): React.ReactElement;

/** Copiar al portapapeles; `copied` es lo último copiado, por 1,6 s. `copy` da false si el navegador no deja. */
export declare function useCopy(): { copied: string | null; copy(text: string): Promise<boolean> };
export interface CopyFieldProps { label: React.ReactNode; value: string; /** Lo que copia, para lectores de pantalla («Copiar el remitente»). */ copyLabel: string; copied?: boolean; onCopy: () => void }
/** Un dato para copiar: se lee entero, y si no entra baja de renglón. */
export declare function CopyField(props: CopyFieldProps): React.ReactElement;

export interface Step { id: string; title: React.ReactNode; /** El título una vez hecho («Email sumado»). */ doneTitle?: React.ReactNode; children?: React.ReactNode }
export interface StepsProps {
  items: Step[];
  /** El paso abierto, desde 0. Los anteriores van tildados; con `items.length`, todos. */
  current: number;
  /** El paso abierto espera algo de afuera: su marca gira. */
  waiting?: boolean; className?: string;
}
export declare function Steps(props: StepsProps): React.ReactElement;

export interface ConnectionNode { label: string; /** Una marca, un ícono o, sin ninguno, el anillo de Financitapp. */ brand?: BrandRef; icon?: IconName }
export interface ConnectionCable {
  /** Las dos fichas separadas, casi juntas o enchufadas. */
  state: 'far' | 'near' | 'joined';
  /** El del paso en curso, en cobalto. */ active?: boolean;
  /** Una señal corre hasta la ficha y no pasa. */ waiting?: boolean;
  /** Se acaba de enchufar: destella una vez. */ clicks?: boolean;
}
export interface ConnectionProps {
  /** Qué está conectado con qué, para lectores de pantalla. */
  label: string;
  nodes: [ConnectionNode, ConnectionNode, ConnectionNode]; cables: [ConnectionCable, ConnectionCable];
  /** Lo que viaja: por el segundo cable (`second`, 760 ms) o de punta a punta (`through`, 2,2 s). */
  travel?: { path: 'second' | 'through'; content: React.ReactNode } | null; className?: string;
}
export declare function Connection(props: ConnectionProps): React.ReactElement;

export interface DatePickerProps {
  label?: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; placeholder?: string; id?: string;
  value?: Date | null; defaultValue?: Date | null; onChange?: (date: Date) => void;
  /** Suma la rueda de hora y el pie con «Listo». */
  time?: boolean; minuteStep?: number; min?: Date; max?: Date;
  shortcuts?: { label: string; date: Date }[] | false; defaultOpen?: boolean; align?: 'left' | 'right';
  className?: string; style?: React.CSSProperties;
}
export declare function DatePicker(props: DatePickerProps): React.ReactElement;

export interface MonthPickerProps {
  /** El mes: un `Date` (cualquier día) o `'2026-12'`. */
  value?: Date | string; defaultValue?: Date | string;
  /** Recibe el primer día del mes elegido. */
  onChange?: (date: Date) => void;
  /** Cuántos meses muestra la pantalla desde el elegido. Las flechas corren siempre uno. */
  span?: number;
  /** Años de la lista: 10 para atrás y 5 para adelante. */
  yearsBack?: number; yearsAhead?: number;
  defaultOpen?: boolean; 'aria-label'?: string; className?: string; style?: React.CSSProperties;
}
export declare function MonthPicker(props: MonthPickerProps): React.ReactElement;

export interface MonthStripProps {
  /** El mes: un `Date` (cualquier día) o `'2026-12'`. */
  value?: Date | string; defaultValue?: Date | string;
  /** Recibe el primer día del mes tocado. */
  onChange?: (date: Date) => void;
  /** Cuántos meses muestra la pantalla desde el elegido. */
  span?: number;
  'aria-label'?: string; className?: string; style?: React.CSSProperties;
}
/** Los meses de una pantalla en el teléfono: una tira que se desliza y se toca. */
export declare function MonthStrip(props: MonthStripProps): React.ReactElement;

export interface ThemeToggleProps { theme?: 'light' | 'dark'; defaultTheme?: 'light' | 'dark'; onChange?: (theme: 'light' | 'dark') => void; applyToDocument?: boolean }
export declare function ThemeToggle(props: ThemeToggleProps): React.ReactElement;

export interface ChipProps { label: string; count?: number; icon?: IconName; selected?: boolean; defaultSelected?: boolean; onToggle?: (on: boolean) => void; onRemove?: () => void }
export declare function Chip(props: ChipProps): React.ReactElement;

export interface TabItem { value: string; label: React.ReactNode; count?: number; icon?: IconName; /** Con href, la tab es un link. */ href?: string }
export interface TabsProps { items: TabItem[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; variant?: 'line' | 'segmented'; /** Partes iguales, a todo el ancho. */ full?: boolean; /** Id del `.fa-swipe` con un panel por ítem: deslizarlo cambia de tab. */ swipe?: string; 'aria-label'?: string }
export declare function Tabs(props: TabsProps): React.ReactElement;

export interface NavItem { id: string; label: string; icon?: IconName; badge?: number; /** Con href, el ítem es un link. */ href?: string }
export interface NavSection { id: string; label?: string | null; items: NavItem[] }
export interface SidebarProps {
  /** Grupos con título. Si no lo pasás, `items` arma una sola lista. */
  sections?: NavSection[];
  items?: NavItem[]; active?: string; defaultActive?: string; onSelect?: (id: string) => void; onReorder?: (items: NavItem[], sectionId?: string) => void;
  onSearch?: () => void; footer?: React.ReactNode; brand?: React.ReactNode; sectionLabel?: string;
}
export declare function Sidebar(props: SidebarProps): React.ReactElement;

export interface CommandItem { id: string; label: string; icon?: IconName; hint?: string; kbd?: string; keywords?: string }
export interface CommandMenuProps {
  open: boolean; onClose: () => void; groups: { label: string; items: CommandItem[] }[]; onSelect?: (item: CommandItem) => void;
  placeholder?: string; autoFocus?: boolean; contained?: boolean;
}
export declare function CommandMenu(props: CommandMenuProps): React.ReactElement | null;

export interface TableColumn<R = Record<string, unknown>> {
  key: string; label: React.ReactNode; width?: number | string; align?: 'left' | 'right' | 'center';
  amount?: boolean; currency?: string | null; tone?: Tone; sign?: 'auto' | 'always'; muted?: boolean; sortable?: boolean;
  render?: (value: unknown, row: R) => React.ReactNode;
  /** Muestra el valor como etiqueta; todas las de la columna toman el ancho de la más larga. */
  tag?: boolean;
  /** Celda principal: nombre y una segunda línea en gris. */
  lead?: { sub?: (row: R) => React.ReactNode; icon?: (row: R) => IconName | null; /** Logo de 18 px, como los íconos; le gana al ícono. */ brand?: (row: R) => BrandRef | null; pre?: (row: R) => React.ReactNode };
  /** Logo de 18 px antes del texto de la celda (columnas Medio, Plataforma). Sin marca, solo el texto. */
  brand?: (row: R) => BrandRef | null;
  /** Fondo suave en toda la columna (el mes en curso). */
  highlight?: boolean;
  /** Fija la columna a la izquierda al scrollear de costado. */
  sticky?: boolean;
}
export interface TableProps<R = Record<string, unknown>> {
  columns: TableColumn<R>[]; rows: (R & { strong?: boolean; tone?: Tone })[]; defaultSort?: { key: string; dir: 'asc' | 'desc' };
  footer?: Record<string, React.ReactNode | number>; onRowClick?: (row: R) => void; caption?: string;
  /** Con `onRowClick`, qué filas se pueden tocar (las demás no cambian el cursor ni responden). Sin esto, todas. */
  rowClickable?: (row: R) => boolean;
  /** Filas que entran sin salto: las demás se corren con suavidad y la nueva aparece. Las filas necesitan `id`. */
  animateRows?: boolean;
  /** Con alto máximo el encabezado queda fijo y el cuerpo scrollea con barra flotante. */
  maxHeight?: number | string;
  /** Agrupa las filas y titula cada grupo. */
  groupBy?: (row: R) => string;
  /** Logo de 20 px en el encabezado del grupo (tenencias por plataforma). */
  groupBrand?: (key: string) => BrandRef | null;
  /** Claves de importe que se suman en el título de cada grupo, cada una en su columna. Un grupo con clave vacía va sin título. */
  groupTotal?: string | string[];
  /** Tono del subtotal de cada grupo, según su título (`down` para los grupos de gasto). */
  groupTone?: (group: string) => Tone;
  dense?: boolean;
}
export declare function Table(props: TableProps): React.ReactElement;

export interface Datum { label: string; value: number; title?: string }
export interface LineChartProps {
  data: Datum[]; currency?: string | null; height?: number; highlight?: number; label?: string; zero?: boolean;
  /** Valores del período anterior, alineados con `data`; se dibujan punteados. */
  compare?: Array<number | null>; seriesLabel?: string; compareLabel?: string;
  /** Decimales del globo. Con 0 (conteos, junto a `currency: null` y, en línea, `zero`) el eje marca solo enteros. */
  decimals?: number;
}
export declare function LineChart(props: LineChartProps): React.ReactElement;
export interface BarChartProps extends LineChartProps { barWidth?: number }
export declare function BarChart(props: BarChartProps): React.ReactElement;
export interface RingChartProps { data: Datum[]; currency?: string | null; size?: number; thickness?: number; gap?: number; totalLabel?: string; legend?: boolean | 'compact'; decimals?: number; label?: string }
export declare function RingChart(props: RingChartProps): React.ReactElement;

export interface ModalProps { open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg'; autoFocus?: boolean; contained?: boolean; children?: React.ReactNode }
export declare function Modal(props: ModalProps): React.ReactElement | null;
export interface SheetProps {
  open: boolean; onClose: () => void; title: React.ReactNode; /** Solo si dice algo que el título no dice. */ description?: React.ReactNode;
  footer?: React.ReactNode; footerStart?: React.ReactNode; width?: number; autoFocus?: boolean; contained?: boolean; children?: React.ReactNode;
}
export declare function Sheet(props: SheetProps): React.ReactElement | null;
export interface SectionProps { title?: React.ReactNode; action?: React.ReactNode; className?: string; children?: React.ReactNode }
export declare function Section(props: SectionProps): React.ReactElement;
export interface DetailsProps { items: { label: React.ReactNode; value: React.ReactNode; icon?: string }[]; className?: string }
export declare function Details(props: DetailsProps): React.ReactElement;

export interface ToastProps { message?: React.ReactNode; children?: React.ReactNode; icon?: IconName; action?: { label: string; onClick: () => void }; onClose?: () => void }
export declare function Toast(props: ToastProps): React.ReactElement;
export declare function Toaster(props: { toasts: (ToastProps & { id: string })[]; contained?: boolean }): React.ReactElement;

export interface SkeletonProps {
  /** `block` (con width/height), `text`, `label`, `title`, `amount-xl`, `amount-sm`, `table` o `chart`. */
  kind?: 'block' | 'text' | 'label' | 'title' | 'amount-xl' | 'amount-sm' | 'table' | 'chart';
  width?: number | string; height?: number | string; radius?: number | string;
  /** text: cuántas líneas (la última, más corta). */
  lines?: number;
  /** table: filas y anchos de columna (número en px o valor de grid, como `'1fr'`); la última va a la derecha, como un monto. */
  rows?: number; columns?: (number | string)[]; head?: boolean;
  /** chart: cuántas etiquetas en el eje. */
  labels?: number;
  className?: string; style?: React.CSSProperties;
}
/** Bloque gris con la forma de lo que está cargando. Late lento, solo opacidad. */
export declare function Skeleton(props: SkeletonProps): React.ReactElement;
/** Zona que carga: se muestra recién a los 300 ms y la anuncia a lectores de pantalla con `label`. */
export declare function Loading(props: { label?: string; className?: string; style?: React.CSSProperties; children?: React.ReactNode }): React.ReactElement;

export type IllustrationName = 'bienvenida' | 'movimiento' | 'busqueda' | 'cotizacion' | 'cuotas' | 'al-dia' | 'factura' | 'a-mano' | 'conectar' | 'daily' | 'error' | 'landing' | 'ingresar' | 'enviado' | 'passkey' | 'cuentas' | 'perdida' | 'invitacion' | 'medios' | 'cortado';
/** Ilustración de la marca: 240×160 en la app; `landing` es el lienzo de landing, 400×240 (`Illustration.names` las lista). Se anima, se pausa fuera de pantalla y queda quieta con movimiento reducido. */
export declare const Illustration: ((props: { name: IllustrationName; animate?: boolean; label?: string; width?: number; height?: number; className?: string }) => React.ReactElement | null) & { names: IllustrationName[] };

export interface EmptyStateProps {
  /** `section` (por defecto): una línea con su acción. `page`: pantalla entera con dibujo. */
  size?: 'section' | 'page';
  tone?: 'neutral' | 'error';
  /** En section va en tinta al principio de la línea; en page es el título. */
  title?: React.ReactNode;
  children?: React.ReactNode;
  illustration?: IllustrationName;
  /** section: ícono al principio. Con tone error, `close-circle`. */
  icon?: IconName;
  /** Botones: elementos o datos `{ label, icon?, variant?, size?, onClick?, href? }` (secundario; sm en sección, md en pantalla). */
  actions?: React.ReactNode | EmptyAction | EmptyAction[];
  className?: string; style?: React.CSSProperties;
}
export interface EmptyAction { label: string; icon?: IconName; variant?: 'primary' | 'secondary' | 'ghost'; size?: 'sm' | 'md'; onClick?: () => void; href?: string }
/** Vacío o error, en una sección o en una pantalla entera. */
export declare function EmptyState(props: EmptyStateProps): React.ReactElement;
export interface NoticeProps { message?: React.ReactNode; children?: React.ReactNode; tone?: 'neutral' | 'error'; icon?: IconName; action?: { label: string; onClick: () => void }; className?: string; style?: React.CSSProperties }
/** Aviso de una línea junto a un dato: precios de hace un rato, una integración que no responde. */
export declare function Notice(props: NoticeProps): React.ReactElement;

export interface PanelProps { title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; flush?: boolean; children?: React.ReactNode }
export declare function Panel(props: PanelProps): React.ReactElement;

export interface ScrollAreaProps {
  children?: React.ReactNode; axis?: 'y' | 'x' | 'both'; maxHeight?: number | string;
  className?: string; style?: React.CSSProperties; as?: string;
  viewportAs?: string; viewportClassName?: string; viewportStyle?: React.CSSProperties;
  viewportProps?: Record<string, unknown>; viewportRef?: React.Ref<HTMLElement>;
  onScroll?: (e: React.UIEvent<HTMLElement>) => void;
  /** Bordes que se desvanecen donde queda contenido. `'bottom'` solo abajo (con encabezados fijos). */
  fade?: boolean | 'bottom';
}
/** Contenedor con scroll y barra flotante tipo macOS. */
export declare function ScrollArea(props: ScrollAreaProps): React.ReactElement;

export interface AppShellProps { sidebar: React.ReactNode; title?: React.ReactNode; eyebrow?: React.ReactNode; actions?: React.ReactNode; height?: number; children?: React.ReactNode }
export declare function AppShell(props: AppShellProps): React.ReactElement;

export declare function formatAmount(value: number, opts?: { currency?: string | null; unit?: string; decimals?: number; sign?: 'auto' | 'always' }): string;
export declare function formatCompact(value: number, currency?: string | null): string;
export declare function parseAmount(text: string): number | null;

declare global {
  interface Window {
    Financitapp: {
      Logo: typeof Logo; Icon: typeof Icon; Amount: typeof Amount; Stat: typeof Stat; Button: typeof Button;
      TextField: typeof TextField; AmountInput: typeof AmountInput; Select: typeof Select; FieldPair: typeof FieldPair; DatePicker: typeof DatePicker; MonthPicker: typeof MonthPicker; MonthStrip: typeof MonthStrip; Toggle: typeof Toggle; CheckTile: typeof CheckTile; CopyField: typeof CopyField; useCopy: typeof useCopy; Steps: typeof Steps; Connection: typeof Connection; ThemeToggle: typeof ThemeToggle;
      Chip: typeof Chip; Tabs: typeof Tabs; Sidebar: typeof Sidebar; CommandMenu: typeof CommandMenu; Table: typeof Table;
      LineChart: typeof LineChart; BarChart: typeof BarChart; RingChart: typeof RingChart; Modal: typeof Modal; Sheet: typeof Sheet; Section: typeof Section; Details: typeof Details;
      Toast: typeof Toast; Toaster: typeof Toaster; Skeleton: typeof Skeleton; Loading: typeof Loading; Illustration: typeof Illustration;
      EmptyState: typeof EmptyState; Notice: typeof Notice; Panel: typeof Panel; ScrollArea: typeof ScrollArea; AppShell: typeof AppShell;
      formatAmount: typeof formatAmount; formatCompact: typeof formatCompact; parseAmount: typeof parseAmount; icons: IconName[];
    };
  }
}
