// Design system de Financitapp en código. Fuente validada: design/system/ (artifact del DS).
// Las clases fa-* y los estilos de components.css son los mismos del DS publicado.
import "./tokens.css";
import "./components.css";

export { Amount, type AmountProps, Stat, type StatProps, type Tone } from "./Amount";
export { Brand, type BrandProps, type BrandRef, brands, marca } from "./Brand";
export { Button, ButtonLink, type ButtonProps, Tag } from "./Button";
export {
  BarChart,
  type BarChartProps,
  type BarDatum,
  LineChart,
  type LineChartProps,
  type LineDatum,
} from "./Chart";
export { CheckTile, type CheckTileProps } from "./CheckTile";
export { Chip, type ChipProps } from "./Chip";
export {
  Connection,
  type ConnectionCable,
  type ConnectionNode,
  type ConnectionProps,
} from "./Connection";
export { CopyField, type CopyFieldProps, useCopy } from "./CopyField";
export { DatePicker, type DatePickerProps } from "./DatePicker";
export {
  AmountInput,
  type AmountInputProps,
  NumberField,
  type NumberFieldProps,
  TextField,
  type TextFieldProps,
} from "./Field";
export { FieldPair } from "./FieldPair";
export { FloatingButton, type FloatingButtonProps } from "./FloatingButton";
export { formatAmount, formatCompact, formatEje, parseAmount } from "./format";
export { Icon, type IconName, iconNames } from "./Icon";
export { Illustration, type IllustrationName, illustrationNames } from "./Illustration";
export { installKeyboardModality } from "./kbd";
export { Logo, Mark } from "./Logo";
export { MonthPicker, type MonthPickerProps } from "./MonthPicker";
export { MonthStrip, type MonthStripProps } from "./MonthStrip";
export { Details, Modal, Section, Sheet, type SheetProps } from "./Overlay";
export { Panel } from "./Panel";
export { ScrollArea, type ScrollAreaProps } from "./ScrollArea";
export { Select, type SelectOption, type SelectProps } from "./Select";
export { type NavItem, type NavSection, Sidebar } from "./Sidebar";
export { type EmptyAction, EmptyState, Loading, Notice, Skeleton } from "./States";
export { type Step, Steps, type StepsProps } from "./Steps";
export { SuggestField, type SuggestFieldProps } from "./SuggestField";
export { Switch, ThemeToggle } from "./Switch";
export { TabBar, type TabBarItem } from "./TabBar";
export { Table, type TableColumn, type TableProps } from "./Table";
export { SwipePanels, type TabItem, Tabs, type TabsProps } from "./Tabs";
export { Toast, ToastProvider, useToast } from "./Toast";
export { cx } from "./util";
