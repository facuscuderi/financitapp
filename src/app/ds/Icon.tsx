// Íconos Solar, siempre lineales (@solar-icons/react/linear). Los nombres son los del design system.
// Para sumar uno: importarlo de su archivo lineal y agregarlo a ICONS con el nombre del DS.
import { AddCircleIcon } from "@solar-icons/react/linear/add-circle";
import { AltArrowDownIcon } from "@solar-icons/react/linear/alt-arrow-down";
import { AltArrowLeftIcon } from "@solar-icons/react/linear/alt-arrow-left";
import { AltArrowRightIcon } from "@solar-icons/react/linear/alt-arrow-right";
import { BellIcon } from "@solar-icons/react/linear/bell";
import { BillListIcon } from "@solar-icons/react/linear/bill-list";
import { CalendarIcon } from "@solar-icons/react/linear/calendar";
import { CardIcon } from "@solar-icons/react/linear/card";
import { CartLargeMinimalisticIcon } from "@solar-icons/react/linear/cart-large-minimalistic";
import { Chart2Icon } from "@solar-icons/react/linear/chart-2";
import { CheckIcon } from "@solar-icons/react/linear/check";
import { CheckCircleIcon } from "@solar-icons/react/linear/check-circle";
import { ClockCircleIcon } from "@solar-icons/react/linear/clock-circle";
import { CloseIcon } from "@solar-icons/react/linear/close";
import { CloseCircleIcon } from "@solar-icons/react/linear/close-circle";
import { CopyIcon } from "@solar-icons/react/linear/copy";
import { DocumentTextIcon } from "@solar-icons/react/linear/document-text";
import { DownloadMinimalisticIcon } from "@solar-icons/react/linear/download-minimalistic";
import { FilterIcon } from "@solar-icons/react/linear/filter";
import { FingerprintIcon } from "@solar-icons/react/linear/fingerprint";
import { GasStationIcon } from "@solar-icons/react/linear/gas-station";
import { GraphUpIcon } from "@solar-icons/react/linear/graph-up";
import { HamburgerMenuIcon } from "@solar-icons/react/linear/hamburger-menu";
import { HandMoneyIcon } from "@solar-icons/react/linear/hand-money";
import { Home2Icon } from "@solar-icons/react/linear/home-2";
import { HomeSmileIcon } from "@solar-icons/react/linear/home-smile";
import { LetterIcon } from "@solar-icons/react/linear/letter";
import { LockKeyholeMinimalisticIcon } from "@solar-icons/react/linear/lock-keyhole-minimalistic";
import { Logout2Icon } from "@solar-icons/react/linear/logout-2";
import { MagnifierIcon } from "@solar-icons/react/linear/magnifier";
import { MenuDotsIcon } from "@solar-icons/react/linear/menu-dots";
import { MoonIcon } from "@solar-icons/react/linear/moon";
import { MusicNote2Icon } from "@solar-icons/react/linear/music-note-2";
import { PenIcon } from "@solar-icons/react/linear/pen";
import { PieChart2Icon } from "@solar-icons/react/linear/pie-chart-2";
import { PillsIcon } from "@solar-icons/react/linear/pills";
import { RefreshIcon } from "@solar-icons/react/linear/refresh";
import { SettingsIcon } from "@solar-icons/react/linear/settings";
import { ShareIcon } from "@solar-icons/react/linear/share";
import { SortVerticalIcon } from "@solar-icons/react/linear/sort-vertical";
import { Sun2Icon } from "@solar-icons/react/linear/sun-2";
import { TrashBinMinimalisticIcon } from "@solar-icons/react/linear/trash-bin-minimalistic";
import { TvIcon } from "@solar-icons/react/linear/tv";
import { UndoLeftIcon } from "@solar-icons/react/linear/undo-left";
import { UserCircleIcon } from "@solar-icons/react/linear/user-circle";
import { UsersGroupRoundedIcon } from "@solar-icons/react/linear/users-group-rounded";
import { Wallet2Icon } from "@solar-icons/react/linear/wallet-2";
import { Widget5Icon } from "@solar-icons/react/linear/widget-5";
import { WineglassIcon } from "@solar-icons/react/linear/wineglass";
import type { CSSProperties } from "react";
import { cx } from "./util";

const ICONS = {
  "add-circle": AddCircleIcon,
  "alt-arrow-down": AltArrowDownIcon,
  "alt-arrow-left": AltArrowLeftIcon,
  "alt-arrow-right": AltArrowRightIcon,
  bell: BellIcon,
  "bill-list": BillListIcon,
  calendar: CalendarIcon,
  card: CardIcon,
  "cart-large-minimalistic": CartLargeMinimalisticIcon,
  "chart-2": Chart2Icon,
  "check-circle": CheckCircleIcon,
  check: CheckIcon,
  "clock-circle": ClockCircleIcon,
  "close-circle": CloseCircleIcon,
  close: CloseIcon,
  copy: CopyIcon,
  "document-text": DocumentTextIcon,
  "download-minimalistic": DownloadMinimalisticIcon,
  filter: FilterIcon,
  fingerprint: FingerprintIcon,
  "gas-station": GasStationIcon,
  "graph-up": GraphUpIcon,
  "hamburger-menu": HamburgerMenuIcon,
  "hand-money": HandMoneyIcon,
  "home-2": Home2Icon,
  "home-smile": HomeSmileIcon,
  letter: LetterIcon,
  "lock-keyhole-minimalistic": LockKeyholeMinimalisticIcon,
  "logout-2": Logout2Icon,
  magnifer: MagnifierIcon,
  "menu-dots": MenuDotsIcon,
  moon: MoonIcon,
  "music-note-2": MusicNote2Icon,
  pen: PenIcon,
  "pie-chart-2": PieChart2Icon,
  pills: PillsIcon,
  refresh: RefreshIcon,
  settings: SettingsIcon,
  share: ShareIcon,
  "sort-vertical": SortVerticalIcon,
  "sun-2": Sun2Icon,
  "trash-bin-minimalistic": TrashBinMinimalisticIcon,
  tv: TvIcon,
  "undo-left": UndoLeftIcon,
  "user-circle": UserCircleIcon,
  "users-group-rounded": UsersGroupRoundedIcon,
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
