import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { IconButton } from "./Inputs";
import { Popover } from "./Popover";

export interface MenuItem { label: string; icon?: ReactNode; danger?: boolean; onSelect: () => void; hidden?: boolean }

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const visible = items.filter((i) => !i.hidden);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    anchor.current?.querySelector("button")?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const buttons = Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") { e.preventDefault(); buttons[(index + 1) % buttons.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); buttons[(index - 1 + buttons.length) % buttons.length]?.focus(); }
    else if (e.key === "Tab") { e.preventDefault(); close(); }
  };

  return (
    <span ref={anchor} className="menu-host">
      <IconButton label={label} icon={<Ellipsis size={18} aria-hidden="true" />}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} />
      <Popover anchor={anchor} open={open} onClose={close}>
        <div ref={list} role="menu" aria-label={label} className="menu" onKeyDown={onKey}>
          {visible.map((item) => (
            <button key={item.label} type="button" role="menuitem"
              className={item.danger ? "menu-item is-danger" : "menu-item"}
              onClick={() => { setOpen(false); item.onSelect(); }}>
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </Popover>
    </span>
  );
}
