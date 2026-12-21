import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Field, IconButton } from "./Inputs";
import { Popover } from "./Popover";
import { useI18n } from "../i18n";
import { addDaysYmd, todayYmd } from "../../shared/core";

const ymd = (y: number, m: number, d: number): string =>
  `${String(y).padStart(4, "0")}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function DatePicker({ label, value, onChange, min, error }: {
  label: string; value: string; onChange: (v: string) => void; min?: string; error?: string;
}) {
  const { t, locale } = useI18n();
  const anchor = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const base = value || todayYmd();
  const [view, setView] = useState({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
  const [focused, setFocused] = useState(base);

  const fmtLong = useMemo(() => new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), [locale]);
  const fmtShort = useMemo(() => new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }), [locale]);
  const monthName = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(view.y, view.m, 1)));
  const dateOf = (s: string) => new Date(`${s}T00:00:00Z`);
  const weekdays = useMemo(() => Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 7 + i)))), [locale]);

  const first = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay();
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells = [...Array<null>(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];

  useEffect(() => {
    if (open) grid.current?.querySelector<HTMLButtonElement>(`[data-ymd="${focused}"]`)?.focus();
  }, [open, focused, view]);

  const openPicker = () => {
    const start = value || todayYmd();
    setView({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
    setFocused(start);
    setOpen(true);
  };
  const close = () => { setOpen(false); anchor.current?.querySelector("button")?.focus(); };
  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  };
  const moveFocus = (days: number) => {
    const next = addDaysYmd(focused, days);
    setFocused(next);
    setView({ y: Number(next.slice(0, 4)), m: Number(next.slice(5, 7)) - 1 });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) { e.preventDefault(); moveFocus(map[e.key] as number); }
    else if (e.key === "Tab") { e.preventDefault(); close(); }
  };
  const pick = (s: string) => { onChange(s); setOpen(false); anchor.current?.querySelector("button")?.focus(); };

  return (
    <Field label={label} error={error}>
      <div ref={anchor} className="date-host">
        <button type="button" className="input date-trigger" aria-haspopup="dialog" aria-expanded={open}
          aria-label={`${label}: ${value ? fmtLong.format(dateOf(value)) : t("pickDate")}`}
          onClick={() => (open ? close() : openPicker())}>
          <CalendarDays size={16} aria-hidden="true" />
          <span className={value ? "" : "is-placeholder"}>{value ? fmtShort.format(dateOf(value)) : t("pickDate")}</span>
        </button>
      </div>
      <Popover anchor={anchor} open={open} onClose={close}>
        <div className="calendar" role="dialog" aria-label={label} onKeyDown={onKey}>
          <div className="cal-head">
            <IconButton label={t("prevMonth")} icon={<ChevronLeft size={18} aria-hidden="true" />} onClick={() => shiftMonth(-1)} />
            <strong className="cal-month" aria-live="polite">{monthName}</strong>
            <IconButton label={t("nextMonth")} icon={<ChevronRight size={18} aria-hidden="true" />} onClick={() => shiftMonth(1)} />
          </div>
          <div className="cal-grid" ref={grid} role="grid">
            {weekdays.map((w, i) => <span key={i} className="cal-wd" aria-hidden="true">{w}</span>)}
            {cells.map((d, i) => {
              if (d === null) return <span key={`b${i}`} />;
              const s = ymd(view.y, view.m, d);
              const disabled = min !== undefined && s < min;
              return (
                <button key={s} type="button" data-ymd={s} disabled={disabled} tabIndex={s === focused ? 0 : -1}
                  aria-label={fmtLong.format(dateOf(s))} aria-pressed={s === value}
                  className={`cal-day${s === value ? " is-selected" : ""}${s === todayYmd() ? " is-today" : ""}`}
                  onClick={() => pick(s)}>{d}</button>
              );
            })}
          </div>
        </div>
      </Popover>
    </Field>
  );
}
