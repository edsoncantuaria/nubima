import { useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

type Variant = "primary" | "quiet" | "danger" | "ghost";

export function Button({ variant = "quiet", icon, busy, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; icon?: ReactNode; busy?: boolean;
}) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy}
      className={`btn btn-${variant} ${className}`.trim()} aria-busy={busy || undefined}>
      {icon}
      {children !== undefined && <span>{children}</span>}
    </button>
  );
}

/** Botão só com ícone; o rótulo vira aria-label e tooltip próprio. */
export function IconButton({ label, icon, variant = "ghost", className = "", host = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string; icon: ReactNode; variant?: Variant; host?: string;
}) {
  return (
    <span className={`tip-host ${host}`.trim()}>
      <button type="button" {...rest} aria-label={label} className={`btn btn-icon btn-${variant} ${className}`.trim()}>{icon}</button>
      <span className="tip" aria-hidden="true">{label}</span>
    </span>
  );
}

export function Chevron({ open }: { open: boolean }) {
  return <ChevronDown className="chevron" data-open={open} size={16} aria-hidden="true" />;
}

export function Field({ label, error, hint, children, htmlFor }: {
  label: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string;
}) {
  return (
    <div className={error ? "field has-error" : "field"}>
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <p className="field-hint">{hint}</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

export function TextInput({ label, error, hint, className = "", ...rest }: InputHTMLAttributes<HTMLInputElement> & {
  label: string; error?: string; hint?: string;
}) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} htmlFor={id}>
      <input id={id} {...rest} className={`input ${className}`.trim()} aria-invalid={error ? true : undefined} />
    </Field>
  );
}

export function TextArea({ label, error, hint, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string; error?: string; hint?: string;
}) {
  const id = useId();
  return (
    <Field label={label} error={error} hint={hint} htmlFor={id}>
      <textarea id={id} {...rest} className="input textarea" aria-invalid={error ? true : undefined} />
    </Field>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void;
}) {
  const move = (dir: number) => {
    const enabled = options.filter((o) => !o.disabled);
    const index = enabled.findIndex((o) => o.value === value);
    const next = enabled[(index + dir + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); }
          if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); }
        }}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value}
            tabIndex={o.value === value ? 0 : -1} disabled={o.disabled}
            className={o.value === value ? "seg is-on" : "seg"} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FileButton({ label, accept = "image/png,image/jpeg,image/webp,image/gif", onFile, variant = "quiet" }: {
  label: string; accept?: string; onFile: (file: File) => void; variant?: Variant;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept={accept} className="file-hidden" tabIndex={-1} aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }} />
      <Button variant={variant} onClick={() => ref.current?.click()}>{label}</Button>
    </>
  );
}

export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
  return (
    <span className={src ? "avatar" : "avatar is-initials"} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {src ? <img src={src} alt="" width={size} height={size} /> : initials || "?"}
    </span>
  );
}
