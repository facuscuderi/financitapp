import type * as React from 'react';

type IconName = string;
type Tone = 'neutral' | 'auto' | 'up' | 'down';

export interface LogoProps { variant?: 'lockup' | 'mark'; size?: number; animate?: boolean; filled?: number; label?: string; className?: string }
export declare function Logo(props: LogoProps): React.ReactElement;

/** `filled` usa la versión Solar bold (`<name>-bold`) si existe; para lo activo de la navegación. */
export interface IconProps { name: IconName; size?: number; filled?: boolean; label?: string; className?: string; style?: React.CSSProperties }
export declare function Icon(props: IconProps): React.ReactElement;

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

export interface SelectOption { value: string; label: string; icon?: IconName; hint?: string }
export interface SelectProps {
  label?: React.ReactNode; options: SelectOption[]; value?: string; defaultValue?: string; onChange?: (value: string) => void;
  placeholder?: string; hint?: React.ReactNode; error?: React.ReactNode; id?: string; defaultOpen?: boolean;
}
export declare function Select(props: SelectProps): React.ReactElement;

export interface ToggleProps { label?: React.ReactNode; hint?: React.ReactNode; checked?: boolean; defaultChecked?: boolean; onChange?: (on: boolean) => void; disabled?: boolean; 'aria-label'?: string }
export declare function Toggle(props: ToggleProps): React.ReactElement;

export interface ThemeToggleProps { theme?: 'light' | 'dark'; defaultTheme?: 'light' | 'dark'; onChange?: (theme: 'light' | 'dark') => void; applyToDocument?: boolean }
export declare function ThemeToggle(props: ThemeToggleProps): React.ReactElement;

export interface ChipProps { label: string; count?: number; icon?: IconName; selected?: boolean; defaultSelected?: boolean; onToggle?: (on: boolean) => void; onRemove?: () => void }
export declare function Chip(props: ChipProps): React.ReactElement;

export interface TabItem { value: string; label: React.ReactNode; count?: number; icon?: IconName }
export interface TabsProps { items: TabItem[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; variant?: 'line' | 'segmented'; 'aria-label'?: string }
export declare function Tabs(props: TabsProps): React.ReactElement;

export interface NavItem { id: string; label: string; icon?: IconName; badge?: number }
export interface SidebarProps {
  items: NavItem[]; active?: string; defaultActive?: string; onSelect?: (id: string) => void; onReorder?: (items: NavItem[]) => void;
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
}
export interface TableProps<R = Record<string, unknown>> {
  columns: TableColumn<R>[]; rows: R[]; defaultSort?: { key: string; dir: 'asc' | 'desc' };
  footer?: Record<string, React.ReactNode | number>; onRowClick?: (row: R) => void; caption?: string;
  /** Con alto máximo el encabezado queda fijo y el cuerpo scrollea con barra flotante. */
  maxHeight?: number | string;
}
export declare function Table(props: TableProps): React.ReactElement;

export interface Datum { label: string; value: number; title?: string }
export interface LineChartProps {
  data: Datum[]; currency?: string | null; height?: number; highlight?: number; label?: string; zero?: boolean;
  /** Valores del período anterior, alineados con `data`; se dibujan punteados. */
  compare?: Array<number | null>; seriesLabel?: string; compareLabel?: string;
}
export declare function LineChart(props: LineChartProps): React.ReactElement;
export interface BarChartProps extends LineChartProps { barWidth?: number }
export declare function BarChart(props: BarChartProps): React.ReactElement;
export interface RingChartProps { data: Datum[]; currency?: string | null; size?: number; thickness?: number; gap?: number; totalLabel?: string; legend?: boolean; decimals?: number; label?: string }
export declare function RingChart(props: RingChartProps): React.ReactElement;

export interface ModalProps { open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode; footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg'; autoFocus?: boolean; contained?: boolean; children?: React.ReactNode }
export declare function Modal(props: ModalProps): React.ReactElement | null;
export interface SheetProps { open: boolean; onClose: () => void; title: React.ReactNode; eyebrow?: React.ReactNode; footer?: React.ReactNode; width?: number; autoFocus?: boolean; contained?: boolean; children?: React.ReactNode }
export declare function Sheet(props: SheetProps): React.ReactElement | null;

export interface ToastProps { message?: React.ReactNode; children?: React.ReactNode; icon?: IconName; action?: { label: string; onClick: () => void }; onClose?: () => void }
export declare function Toast(props: ToastProps): React.ReactElement;
export declare function Toaster(props: { toasts: (ToastProps & { id: string })[]; contained?: boolean }): React.ReactElement;

export interface PanelProps { title?: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; flush?: boolean; children?: React.ReactNode }
export declare function Panel(props: PanelProps): React.ReactElement;

export interface ScrollAreaProps {
  children?: React.ReactNode; axis?: 'y' | 'x' | 'both'; maxHeight?: number | string;
  className?: string; style?: React.CSSProperties; as?: string;
  viewportAs?: string; viewportClassName?: string; viewportStyle?: React.CSSProperties;
  viewportProps?: Record<string, unknown>; viewportRef?: React.Ref<HTMLElement>;
  onScroll?: (e: React.UIEvent<HTMLElement>) => void;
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
      TextField: typeof TextField; AmountInput: typeof AmountInput; Select: typeof Select; Toggle: typeof Toggle; ThemeToggle: typeof ThemeToggle;
      Chip: typeof Chip; Tabs: typeof Tabs; Sidebar: typeof Sidebar; CommandMenu: typeof CommandMenu; Table: typeof Table;
      LineChart: typeof LineChart; BarChart: typeof BarChart; RingChart: typeof RingChart; Modal: typeof Modal; Sheet: typeof Sheet;
      Toast: typeof Toast; Toaster: typeof Toaster; Panel: typeof Panel; ScrollArea: typeof ScrollArea; AppShell: typeof AppShell;
      formatAmount: typeof formatAmount; formatCompact: typeof formatCompact; parseAmount: typeof parseAmount; icons: IconName[];
    };
  }
}
