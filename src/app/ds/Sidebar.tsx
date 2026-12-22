import { Link } from "@tanstack/react-router";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Icon, type IconName } from "./Icon";
import { Logo } from "./Logo";
import { ScrollArea } from "./ScrollArea";
import { cx } from "./util";

export interface NavItem {
  id: string;
  label: string;
  icon?: IconName;
  badge?: number;
  /** Ruta de la pantalla. */
  to: string;
}

export interface NavSection {
  id: string;
  label?: string | null;
  items: NavItem[];
}

const ROW = 36;
const ROW_GAP = 2;
const STEP = ROW + ROW_GAP;

interface Drag {
  i: number;
  y0: number;
  dy: number;
  on: boolean;
}

interface NavGroupProps {
  label?: string | null;
  items: NavItem[];
  active?: string;
  onSelect: (id: string) => void;
  onReorder?: (items: NavItem[]) => void;
  onDragging: (on: boolean) => void;
  onLayout: () => void;
  btnRef: (id: string, el: HTMLElement | null) => void;
}

/** Un grupo del menú: título opcional y lista que se reordena arrastrando (o con Alt y las flechas). */
function NavGroup(p: NavGroupProps) {
  const [items, setItems] = useState(p.items);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [settle, setSettle] = useState<{ id: string; rem: number } | null>(null);
  const suppress = useRef(false);
  const dragOn = !!drag?.on;

  // los badges y textos cambian sin perder el orden; los que se suman van al final y los que ya no están salen
  useEffect(() => {
    setItems((cur) => [
      ...cur.flatMap((it) => p.items.find((n) => n.id === it.id) ?? []),
      ...p.items.filter((n) => !cur.some((it) => it.id === n.id)),
    ]);
  }, [p.items]);
  useEffect(() => {
    if (!settle) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setSettle(null));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [settle]);
  const { onDragging, onLayout } = p;
  useEffect(() => onDragging(dragOn), [dragOn, onDragging]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reubica la pastilla cuando el grupo se acomoda
  useLayoutEffect(() => {
    if (!drag && !settle) onLayout();
  }, [items, drag, settle]);

  function commit(list: NavItem[]) {
    setItems(list);
    p.onReorder?.(list);
  }
  const target = (d: Drag) =>
    Math.max(0, Math.min(items.length - 1, d.i + Math.round(d.dy / STEP)));
  function moveItem(from: number, to: number) {
    const l = items.slice();
    const [m] = l.splice(from, 1);
    if (m) l.splice(to, 0, m);
    return l;
  }
  function down(e: PointerEvent<HTMLElement>, i: number) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ i, y0: e.clientY, dy: 0, on: false });
  }
  function move(e: PointerEvent<HTMLElement>) {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    const on = drag.on || Math.abs(dy) > 4;
    setDrag({ ...drag, dy: on ? dy : 0, on });
  }
  function up() {
    if (!drag) return;
    const it = items[drag.i];
    if (drag.on && it) {
      suppress.current = true;
      const to = target(drag);
      if (to !== drag.i) {
        setSettle({ id: it.id, rem: drag.dy - (to - drag.i) * STEP });
        commit(moveItem(drag.i, to));
      } else setSettle({ id: it.id, rem: drag.dy });
    }
    setDrag(null);
  }
  function shift(i: number) {
    if (!drag?.on) return 0;
    const to = target(drag);
    if (i === drag.i) return drag.dy;
    if (drag.i < to && i > drag.i && i <= to) return -STEP;
    if (drag.i > to && i >= to && i < drag.i) return STEP;
    return 0;
  }
  function onKey(e: KeyboardEvent<HTMLElement>, i: number) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const to = e.key === "ArrowUp" ? i - 1 : i + 1;
    if (to < 0 || to >= items.length) return;
    commit(moveItem(i, to));
    const el = e.currentTarget;
    requestAnimationFrame(() => el.focus());
  }

  return (
    <div className="fa-navgroup">
      {p.label && <div className="fa-sidebar__label">{p.label}</div>}
      <ul className={cx("fa-sidebar__list", dragOn && "is-dragging", !!settle && "is-settling")}>
        {items.map((it, i) => {
          const lifted = dragOn && drag?.i === i;
          const settling = settle?.id === it.id;
          const ty = settling ? settle.rem : shift(i);
          const on = it.id === p.active;
          return (
            <li
              key={it.id}
              className={cx("fa-navitem-wrap", lifted && "is-lifted", settling && "is-landing")}
              style={ty ? { transform: `translateY(${ty}px)` } : undefined}
            >
              <Link
                to={it.to}
                draggable={false}
                ref={(el: HTMLAnchorElement | null) => p.btnRef(it.id, el)}
                className={cx("fa-navitem", on && "is-on")}
                aria-current={on ? "page" : undefined}
                aria-describedby="fa-sb-hint"
                onPointerDown={(e: PointerEvent<HTMLElement>) => down(e, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={() => setDrag(null)}
                onClick={(e) => {
                  if (suppress.current) {
                    suppress.current = false;
                    e.preventDefault();
                    return;
                  }
                  p.onSelect(it.id);
                }}
                onKeyDown={(e: KeyboardEvent<HTMLElement>) => onKey(e, i)}
              >
                {it.icon && <Icon name={it.icon} size={18} />}
                <span className="fa-navitem__label">{it.label}</span>
                {it.badge != null && <span className="fa-navitem__badge">{it.badge}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface SidebarProps {
  sections: NavSection[];
  active?: string;
  onSelect?: (id: string) => void;
  onReorder?: (items: NavItem[], sectionId: string) => void;
  brand?: ReactNode;
  footer?: ReactNode;
  className?: string;
  "aria-label"?: string;
}

/** Menú por secciones con una pastilla suave que se desliza al ítem activo. */
export function Sidebar(p: SidebarProps) {
  const [dragging, setDragging] = useState(false);
  const btns = useRef<Record<string, HTMLElement>>({});
  const wrap = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const activeRef = useRef(p.active);
  activeRef.current = p.active;

  const place = useRef(() => {
    const n = pill.current;
    const w = wrap.current;
    const b = activeRef.current ? btns.current[activeRef.current] : undefined;
    if (!n || !w) return;
    if (!b) {
      n.style.opacity = "0";
      return;
    }
    const y = b.getBoundingClientRect().top - w.getBoundingClientRect().top;
    if (!placed.current) n.style.transition = "none";
    n.style.transform = `translateY(${y}px)`;
    n.style.height = `${b.offsetHeight}px`;
    n.style.opacity = "1";
    if (!placed.current) {
      void n.offsetHeight;
      n.style.transition = "";
      placed.current = true;
    }
  }).current;

  // biome-ignore lint/correctness/useExhaustiveDependencies: la pastilla sigue al ítem activo
  useLayoutEffect(place, [p.active, p.sections]);
  useEffect(() => {
    document.fonts?.ready.then(place);
  }, [place]);

  return (
    <nav
      className={cx("fa-sidebar", dragging && "is-dragging", p.className)}
      aria-label={p["aria-label"] || "Principal"}
    >
      <div className="fa-sidebar__brand">{p.brand || <Logo size={17} />}</div>
      <ScrollArea className="fa-sidebar__scroll" viewportClassName="fa-sidebar__vp">
        <div className="fa-sidebar__groups" ref={wrap}>
          <span className="fa-sidebar__pill" ref={pill} aria-hidden="true" />
          {p.sections.map((g) => (
            <NavGroup
              key={g.id}
              label={g.label}
              items={g.items}
              active={p.active}
              onSelect={(id) => p.onSelect?.(id)}
              btnRef={(id, el) => {
                if (el) btns.current[id] = el;
                else delete btns.current[id];
              }}
              onReorder={p.onReorder ? (list) => p.onReorder?.(list, g.id) : undefined}
              onDragging={setDragging}
              onLayout={place}
            />
          ))}
        </div>
      </ScrollArea>
      <span id="fa-sb-hint" className="fa-sr">
        Arrastrá para ordenar, o usá Alt y las flechas.
      </span>
      {p.footer && <div className="fa-sidebar__foot">{p.footer}</div>}
    </nav>
  );
}
