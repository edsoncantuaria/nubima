import { useEffect, useRef, useState } from "react";
import { StateChevron } from "./components";
import brFlag from "./assets/flags/br.svg";
import usFlag from "./assets/flags/us.svg";
import esFlag from "./assets/flags/es.svg";

// Bandeiras flag-icons 4x3 (lipis, MIT) embutidas no repo: pt-BR=Brasil, EN=EUA, ES=Espanha.
const FLAGS: Record<string, string> = { PT: brFlag, EN: usFlag, ES: esFlag };

export interface LanguageOption { value: string; code: string; name: string }

export function LanguagePicker({ label, value, options, onChange, align = "end" }: {
  label: string; value: string; options: LanguageOption[];
  onChange: (value: string) => void; align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? { value, code: "PT", name: value };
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
    <div className={align === "start" ? "lang-picker lang-picker-start" : "lang-picker"} ref={ref}>
      <button type="button" className="lang-btn" aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${label}: ${current.name}`}
        onClick={() => setOpen((v) => !v)}>
        <img className="lang-flag" src={FLAGS[current.code]} alt="" width={20} height={15} />
        <span className="lang-code">{current.code}</span>
        <StateChevron open={open} />
      </button>
      {open && (
        <ul className="lang-list" role="listbox" aria-label={label}>
          {options.map((option) => (
            <li key={option.value}>
              <button type="button" role="option" aria-selected={option.value === value}
                aria-label={option.name}
                className={option.value === value ? "lang-option is-active" : "lang-option"}
                onClick={() => { onChange(option.value); setOpen(false); }}>
                <img className="lang-flag" src={FLAGS[option.code]} alt="" width={20} height={15} />
                <span className="lang-code">{option.code}</span>
                <span className="lang-check" aria-hidden="true">{option.value === value ? "✓" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
