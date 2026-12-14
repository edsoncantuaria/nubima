import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { MorphIcon } from "morphicons/react";

/** Chevron de estado (fechado/aberto) com morph de mola; respeita reduced-motion do sistema. */
export function StateChevron({ open }: { open: boolean }) {
  return (
    <MorphIcon
      className="picker-chevron"
      icon={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"}
      size={14}
      strokeWidth={2}
      reducedMotion="user"
      aria-hidden="true"
    />
  );
}

export function BrandMark({ label, small = false }: { label: string; small?: boolean }) {
  return (
    <span className={small ? "brand-mark brand-mark-small" : "brand-mark"} aria-hidden="true">
      <span className="brand-mark-text">{label}</span>
    </span>
  );
}

export function InfoTip({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <span className="infotip" ref={ref}>
      <button type="button" className="infotip-btn" aria-label={label} aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>i</button>
      {open && <span className="infotip-pop" role="note">{text}</span>}
    </span>
  );
}

export interface PickerOption { value: string; label: string }

export function Picker({ label, value, options, onChange, compact = false }: {
  label: string; value: string; options: PickerOption[];
  onChange: (value: string) => void; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className={compact ? "picker picker-compact" : "picker"} ref={ref}>
      <span className="field-label" id={`picker-${label}`}>{label}</span>
      <button type="button" className="picker-btn" aria-haspopup="listbox" aria-expanded={open}
        aria-labelledby={`picker-${label}`}
        onClick={() => setOpen((v) => !v)}>
        <span>{current?.label ?? value}</span>
        <StateChevron open={open} />
      </button>
      {open && (
        <ul className="picker-list" role="listbox" aria-label={label}>
          {options.map((option) => (
            <li key={option.value}>
              <button type="button" role="option" aria-selected={option.value === value}
                className={option.value === value ? "picker-option is-active" : "picker-option"}
                onClick={() => { onChange(option.value); setOpen(false); }}>
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Modal({ title, children, onClose, closeLabel }: {
  title: string; children: ReactNode; onClose: () => void; closeLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={closeLabel} onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Drawer({ title, children, onClose, closeLabel }: {
  title: string; children: ReactNode; onClose: () => void; closeLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="drawer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="drawer-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label={closeLabel} onClick={onClose}>×</button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export interface ActionMenuItem {
  id: string;
  label: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  dividerBefore?: boolean;
}

export function ActionMenu({ label, items }: {
  label: string; items: ActionMenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="action-menu" ref={ref}>
      <button type="button" className="btn btn-ghost action-menu-btn"
        aria-label={label} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">…</span>
      </button>
      {open && (
        <div className="action-menu-list" role="menu" aria-label={label}>
          {items.map((item) => (
            <div key={item.id} className={item.dividerBefore ? "action-menu-divider" : undefined}>
              {item.href ? (
                <a role="menuitem" className="action-menu-item" href={item.href}
                  onClick={() => setOpen(false)}>
                  {item.label}
                </a>
              ) : (
                <button type="button" role="menuitem"
                  className={item.danger ? "action-menu-item is-danger" : "action-menu-item"}
                  onClick={() => { setOpen(false); item.onClick?.(); }}>
                  {item.label}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Combobox({
  id, label, value, options, onChange, placeholder, emptyLabel, emptyText, clearLabel, compact = false,
}: {
  id: string; label: string; value: string; options: PickerOption[];
  onChange: (value: string) => void; placeholder: string; emptyLabel: string;
  emptyText: string; clearLabel: string; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const current = options.find((o) => o.value === value);

  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function select(val: string) {
    onChange(val);
    setOpen(false);
    setQuery("");
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) { setOpen(true); setActiveIndex(0); return; }
      setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); setActiveIndex(Math.max(0, filtered.length - 1)); return; }
      setActiveIndex((i) => (filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) select(target.value);
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }

  const listId = `${id}-listbox`;

  return (
    <div className={compact ? "combobox combobox-compact" : "combobox"} ref={ref}>
      <label className={compact ? "visually-hidden" : "field-label"} htmlFor={id}>{label}</label>
      <div className="combobox-control">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          className="combobox-input"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder={current ? current.label : placeholder}
          value={open ? query : (current?.label ?? "")}
          onFocus={() => { setOpen(true); setQuery(""); setActiveIndex(0); }}
          onClick={() => { setOpen(true); setActiveIndex(0); }}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); setActiveIndex(0); }}
          onKeyDown={handleKeyDown}
        />
        {value ? (
          <button type="button" className="combobox-clear" aria-label={clearLabel}
            onClick={() => { select(""); inputRef.current?.focus(); }}>×</button>
        ) : (
          <button type="button" className="combobox-toggle" tabIndex={-1} aria-hidden="true"
            onClick={() => { setOpen((v) => !v); inputRef.current?.focus(); }}>▾</button>
        )}
      </div>
      {open && (
        <ul id={listId} className="picker-list combobox-list" role="listbox" aria-label={label}>
          {value && !query.trim() && (
            <li>
              <button type="button" role="option" aria-selected={false}
                className="picker-option combobox-option-muted"
                onClick={() => select("")}>
                {emptyLabel}
              </button>
            </li>
          )}
          {filtered.length === 0 ? (
            <li className="combobox-empty">{emptyText}</li>
          ) : (
            filtered.map((option, idx) => (
              <li key={option.value}>
                <button type="button" role="option" aria-selected={option.value === value}
                  className={
                    option.value === value
                      ? "picker-option is-active"
                      : idx === activeIndex
                        ? "picker-option is-focused"
                        : "picker-option"
                  }
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => select(option.value)}>
                  {option.label}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

export interface Toast {
  id: number;
  text: string;
  kind: "ok" | "error";
  action?: { label: string; onClick: () => void };
}

export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.kind}`} role="status">
          <span className="toast-mark" aria-hidden="true">{toast.kind === "ok" ? "✓" : "!"}</span>
          <span className="toast-text">{toast.text}</span>
          {toast.action && (
            <button type="button" className="toast-action" onClick={toast.action.onClick}>
              {toast.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export function FileButton({ label, onFile }: { label: string; onFile: (file: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => ref.current?.click()}>
        {label}
      </button>
      <input ref={ref} className="visually-hidden" type="file" accept="image/png,image/jpeg,image/gif,image/webp"
        aria-label={label}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }} />
    </>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
