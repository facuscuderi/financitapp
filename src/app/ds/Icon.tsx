// Íconos Solar, siempre lineales (@solar-icons/react/linear). Los nombres son los del design system.
// Para sumar uno: importarlo de su archivo lineal y agregarlo a ICONS con el nombre del DS.
import { AddCircleIcon } from "@solar-icons/react/linear/add-circle";
import { AltArrowDownIcon } from "@solar-icons/react/linear/alt-arrow-down";
import { AltArrowLeftIcon } from "@solar-icons/react/linear/alt-arrow-left";
import { AltArrowRightIcon } from "@solar-icons/react/linear/alt-arrow-right";
import { ArrowLeftDownIcon } from "@solar-icons/react/linear/arrow-left-down";
import { ArrowRightUpIcon } from "@solar-icons/react/linear/arrow-right-up";
import { Banknote2Icon } from "@solar-icons/react/linear/banknote-2";
import { BellIcon } from "@solar-icons/react/linear/bell";
import { BillListIcon } from "@solar-icons/react/linear/bill-list";
import { BitcoinIcon } from "@solar-icons/react/linear/bitcoin";
import { Buildings2Icon } from "@solar-icons/react/linear/buildings-2";
import { CalendarIcon } from "@solar-icons/react/linear/calendar";
import { CalendarMarkIcon } from "@solar-icons/react/linear/calendar-mark";
import { CalendarMinimalisticIcon } from "@solar-icons/react/linear/calendar-minimalistic";
import { CalendarRangeIcon } from "@solar-icons/react/linear/calendar-range";
import { CardIcon } from "@solar-icons/react/linear/card";
import { CartLargeMinimalisticIcon } from "@solar-icons/react/linear/cart-large-minimalistic";
import { CaseMinimalisticIcon } from "@solar-icons/react/linear/case-minimalistic";
import { Chart2Icon } from "@solar-icons/react/linear/chart-2";
import { CheckIcon } from "@solar-icons/react/linear/check";
import { CheckCircleIcon } from "@solar-icons/react/linear/check-circle";
import { ClockCircleIcon } from "@solar-icons/react/linear/clock-circle";
import { CloseIcon } from "@solar-icons/react/linear/close";
import { CloseCircleIcon } from "@solar-icons/react/linear/close-circle";
import { CopyIcon } from "@solar-icons/react/linear/copy";
import { DocumentTextIcon } from "@solar-icons/react/linear/document-text";
import { DollarMinimalisticIcon } from "@solar-icons/react/linear/dollar-minimalistic";
import { DoubleAltArrowRightIcon } from "@solar-icons/react/linear/double-alt-arrow-right";
import { DownloadMinimalisticIcon } from "@solar-icons/react/linear/download-minimalistic";
import { FilterIcon } from "@solar-icons/react/linear/filter";
import { FingerprintIcon } from "@solar-icons/react/linear/fingerprint";
import { GasStationIcon } from "@solar-icons/react/linear/gas-station";
import { GlobalIcon } from "@solar-icons/react/linear/global";
import { GraphUpIcon } from "@solar-icons/react/linear/graph-up";
import { HamburgerMenuIcon } from "@solar-icons/react/linear/hamburger-menu";
import { HandMoneyIcon } from "@solar-icons/react/linear/hand-money";
import { HistoryIcon } from "@solar-icons/react/linear/history";
import { Home2Icon } from "@solar-icons/react/linear/home-2";
import { HomeSmileIcon } from "@solar-icons/react/linear/home-smile";
import { LetterIcon } from "@solar-icons/react/linear/letter";
import { ListIcon } from "@solar-icons/react/linear/list";
import { LockKeyholeMinimalisticIcon } from "@solar-icons/react/linear/lock-keyhole-minimalistic";
import { Logout2Icon } from "@solar-icons/react/linear/logout-2";
import { MagnifierIcon } from "@solar-icons/react/linear/magnifier";
import { MenuDotsIcon } from "@solar-icons/react/linear/menu-dots";
import { MinusCircleIcon } from "@solar-icons/react/linear/minus-circle";
import { MonitorIcon } from "@solar-icons/react/linear/monitor";
import { MoonIcon } from "@solar-icons/react/linear/moon";
import { MusicNote2Icon } from "@solar-icons/react/linear/music-note-2";
import { PenIcon } from "@solar-icons/react/linear/pen";
import { PieChart2Icon } from "@solar-icons/react/linear/pie-chart-2";
import { PillsIcon } from "@solar-icons/react/linear/pills";
import { PlugCircleIcon } from "@solar-icons/react/linear/plug-circle";
import { RefreshIcon } from "@solar-icons/react/linear/refresh";
import { SaleIcon } from "@solar-icons/react/linear/sale";
import { SettingsIcon } from "@solar-icons/react/linear/settings";
import { ShareIcon } from "@solar-icons/react/linear/share";
import { SortVerticalIcon } from "@solar-icons/react/linear/sort-vertical";
import { Sun2Icon } from "@solar-icons/react/linear/sun-2";
import { TicketIcon } from "@solar-icons/react/linear/ticket";
import { TransferHorizontalIcon } from "@solar-icons/react/linear/transfer-horizontal";
import { TrashBinMinimalisticIcon } from "@solar-icons/react/linear/trash-bin-minimalistic";
import { TvIcon } from "@solar-icons/react/linear/tv";
import { UndoLeftIcon } from "@solar-icons/react/linear/undo-left";
import { UserCircleIcon } from "@solar-icons/react/linear/user-circle";
import { UserHandUpIcon } from "@solar-icons/react/linear/user-hand-up";
import { UsersGroupRoundedIcon } from "@solar-icons/react/linear/users-group-rounded";
import { UsersGroupTwoRoundedIcon } from "@solar-icons/react/linear/users-group-two-rounded";
import { Wallet2Icon } from "@solar-icons/react/linear/wallet-2";
import { Widget5Icon } from "@solar-icons/react/linear/widget-5";
import { WineglassIcon } from "@solar-icons/react/linear/wineglass";
import type { CSSProperties, SVGProps } from "react";
import { cx } from "./util";

/** Persona con llave (passkey): no está en Solar, dibujada con su geometría: trazo 1,5 y puntas redondeadas. */
function PasskeyIcon({
  size,
  strokeWidth,
  ...p
}: SVGProps<SVGSVGElement> & { size?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...p}>
      <g
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
      >
        <circle cx="9" cy="6.5" r="3.5" />
        <path d="M2.5 20.5c0-3.31 2.91-6 6.5-6 1.2 0 2.3.3 3.25.8" />
        <circle cx="18" cy="10.5" r="2.75" />
        <path d="M18 13.25V21M18 17.5h2M18 19.75h1.5" />
      </g>
    </svg>
  );
}

const ICONS = {
  "add-circle": AddCircleIcon,
  "alt-arrow-down": AltArrowDownIcon,
  "alt-arrow-left": AltArrowLeftIcon,
  "alt-arrow-right": AltArrowRightIcon,
  "arrow-left-down": ArrowLeftDownIcon,
  "arrow-right-up": ArrowRightUpIcon,
  "banknote-2": Banknote2Icon,
  bell: BellIcon,
  "bill-list": BillListIcon,
  bitcoin: BitcoinIcon,
  "buildings-2": Buildings2Icon,
  calendar: CalendarIcon,
  "calendar-mark": CalendarMarkIcon,
  "calendar-minimalistic": CalendarMinimalisticIcon,
  "calendar-range": CalendarRangeIcon,
  card: CardIcon,
  "cart-large-minimalistic": CartLargeMinimalisticIcon,
  "case-minimalistic": CaseMinimalisticIcon,
  "chart-2": Chart2Icon,
  check: CheckIcon,
  "check-circle": CheckCircleIcon,
  "clock-circle": ClockCircleIcon,
  close: CloseIcon,
  "close-circle": CloseCircleIcon,
  copy: CopyIcon,
  "document-text": DocumentTextIcon,
  "dollar-minimalistic": DollarMinimalisticIcon,
  "double-alt-arrow-right": DoubleAltArrowRightIcon,
  "download-minimalistic": DownloadMinimalisticIcon,
  filter: FilterIcon,
  fingerprint: FingerprintIcon,
  "gas-station": GasStationIcon,
  global: GlobalIcon,
  "graph-up": GraphUpIcon,
  "hamburger-menu": HamburgerMenuIcon,
  "hand-money": HandMoneyIcon,
  history: HistoryIcon,
  "home-2": Home2Icon,
  "home-smile": HomeSmileIcon,
  letter: LetterIcon,
  list: ListIcon,
  "lock-keyhole-minimalistic": LockKeyholeMinimalisticIcon,
  "logout-2": Logout2Icon,
  magnifer: MagnifierIcon,
  "menu-dots": MenuDotsIcon,
  "minus-circle": MinusCircleIcon,
  monitor: MonitorIcon,
  moon: MoonIcon,
  "music-note-2": MusicNote2Icon,
  pen: PenIcon,
  passkey: PasskeyIcon,
  "pie-chart-2": PieChart2Icon,
  pills: PillsIcon,
  "plug-circle": PlugCircleIcon,
  refresh: RefreshIcon,
  sale: SaleIcon,
  settings: SettingsIcon,
  share: ShareIcon,
  "sort-vertical": SortVerticalIcon,
  "sun-2": Sun2Icon,
  ticket: TicketIcon,
  "transfer-horizontal": TransferHorizontalIcon,
  "trash-bin-minimalistic": TrashBinMinimalisticIcon,
  tv: TvIcon,
  "undo-left": UndoLeftIcon,
  "user-circle": UserCircleIcon,
  "user-hand-up": UserHandUpIcon,
  "users-group-rounded": UsersGroupRoundedIcon,
  "users-group-two-rounded": UsersGroupTwoRoundedIcon,
  "wallet-2": Wallet2Icon,
  "widget-5": Widget5Icon,
  wineglass: WineglassIcon,
};

export type IconName = keyof typeof ICONS;
export const iconNames = Object.keys(ICONS) as IconName[];

export interface IconProps {
  name: IconName;
  size?: number;
  /** Con label es una imagen con nombre; sin label queda oculto para lectores de pantalla. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function Icon({ name, size = 20, label, className, style }: IconProps) {
  const Comp = ICONS[name];
  return (
    <Comp
      size={size}
      strokeWidth={1.5}
      className={cx("fa-icon", className)}
      style={style}
      focusable="false"
      role={label ? "img" : undefined}
      aria-label={label}
    />
  );
}
