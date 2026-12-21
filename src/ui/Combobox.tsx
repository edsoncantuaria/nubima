import { useId, useMemo, useRef, useState } from "react";
import { Chevron, Field } from "./Inputs";
import { Popover } from "./Popover";

export interface Option { value: string; label: string; hint?: string }

export function Combobox({ label, value, options, onChange, searchable = false, placeholder = "", error, noMatch = "—" }: {
  label: string; value: string; options: Option[]; onChange: (value: string) => void;
  searchable?: boolean; placeholder?: string; error?: string; noMatch?: string;
}) {
  const uid = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.value === value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const close = () => { setOpen(false); setQuery(""); };
  const pick = (o: Option) => { onChange(o.value); close(); };
  const openList = () => {
    setOpen(true);
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { openList(); return; }
      const dir = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (shown.length ? (i + dir + shown.length) % shown.length : 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const o = shown[active];
      if (o) pick(o);
    } else if (e.key === "Home" && open) { e.preventDefault(); setActive(0); }
    else if (e.key === "End" && open) { e.preventDefault(); setActive(Math.max(0, shown.length - 1)); }
    else if (e.key === "Tab") close();
  };

  return (
    <Field label={label} error={error} htmlFor={`${uid}-in`}>
      <div className="combo" ref={anchor}>
        <input id={`${uid}-in`} className="input combo-input" role="combobox" aria-expanded={open}
          aria-controls={`${uid}-list`} aria-haspopup="listbox" aria-autocomplete={searchable ? "list" : "none"}
          aria-activedescendant={open && shown[active] ? `${uid}-o${active}` : undefined}
          aria-invalid={error ? true : undefined} autoComplete="off" readOnly={!searchable}
          placeholder={placeholder}
          value={open && searchable ? query : (selected?.label ?? "")}
          onChange={(e) => { setQuery(e.target.value); setActive(0); if (!open) setOpen(true); }}
          onClick={() => (open ? close() : openList())} onKeyDown={onKey} />
        <span className="combo-chevron"><Chevron open={open} /></span>
      </div>
      <Popover anchor={anchor} open={open} onClose={close} matchWidth className="popover-list">
        <ul id={`${uid}-list`} role="listbox" aria-label={label} className="listbox">
          {shown.map((o, i) => (
            <li key={o.value} id={`${uid}-o${i}`} role="option" aria-selected={o.value === value}
              className={`option${i === active ? " is-active" : ""}${o.value === value ? " is-selected" : ""}`}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => pick(o)}>
              <span>{o.label}</span>
              {o.hint && <span className="option-hint">{o.hint}</span>}
            </li>
          ))}
          {shown.length === 0 && <li className="option option-empty" aria-disabled="true">{noMatch}</li>}
        </ul>
      </Popover>
    </Field>
  );
}
