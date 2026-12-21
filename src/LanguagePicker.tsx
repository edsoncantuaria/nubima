import { useRef, useState } from "react";
import { Check } from "lucide-react";
import { Chevron } from "./ui/Inputs";
import { Popover } from "./ui/Popover";
import { LANGS, useI18n } from "./i18n";
import brFlag from "./assets/flags/br.svg";
import usFlag from "./assets/flags/us.svg";
import esFlag from "./assets/flags/es.svg";

// Bandeiras flag-icons 4x3 (lipis, MIT) embutidas: pt-BR = Brasil, EN = EUA, ES = Espanha.
const FLAGS: Record<string, string> = { PT: brFlag, EN: usFlag, ES: esFlag };

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const anchor = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const current = LANGS.find((l) => l.id === lang) ?? LANGS[0]!;
  return (
    <div className="lang" ref={anchor}>
      <button type="button" className="btn btn-ghost lang-btn" aria-haspopup="listbox" aria-expanded={open}
        aria-label={`${t("language")}: ${current.name}`} onClick={() => setOpen((v) => !v)}>
        <img className="lang-flag" src={FLAGS[current.code]} alt="" width={22} height={16} />
        {!compact && <span className="lang-code">{current.code}</span>}
        {!compact && <Chevron open={open} />}
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)}>
        <ul className="listbox" role="listbox" aria-label={t("language")}>
          {LANGS.map((l) => (
            <li key={l.id} role="option" aria-selected={l.id === lang} tabIndex={0} aria-label={l.name}
              className={l.id === lang ? "option is-selected" : "option"}
              onClick={() => { setLang(l.id); setOpen(false); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setLang(l.id); setOpen(false); } }}>
              <img className="lang-flag" src={FLAGS[l.code]} alt="" width={22} height={16} />
              <span className="lang-code">{l.code}</span>
              {l.id === lang && <Check size={16} aria-hidden="true" />}
            </li>
          ))}
        </ul>
      </Popover>
    </div>
  );
}
