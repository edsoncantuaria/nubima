import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button, IconButton } from "./Inputs";
import { useI18n } from "../i18n";

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]):not([type="file"]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ title, onClose, children, footer, variant = "dialog", alert = false, wide = false }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
  variant?: "dialog" | "drawer"; alert?: boolean; wide?: boolean;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = ref.current;
    const first = root?.querySelector<HTMLElement>("[data-autofocus]") ?? root?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    document.body.classList.add("is-locked");
    return () => {
      document.body.classList.remove("is-locked");
      previous?.focus();
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab" || !ref.current) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    const firstEl = items[0];
    const lastEl = items[items.length - 1];
    if (!firstEl || !lastEl) return;
    if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
  };

  return createPortal(
    <div className={`overlay overlay-${variant}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={`sheet sheet-${variant}${wide ? " sheet-wide" : ""}`} role={alert ? "alertdialog" : "dialog"}
        aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
        <header className="sheet-head">
          <h2 id={titleId} className="sheet-title">{title}</h2>
          <IconButton label={t("close")} icon={<X size={18} aria-hidden="true" />} onClick={onClose} />
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmOptions { title: string; text: string; cta: string; danger?: boolean }
type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback<ConfirmFn>((o) => new Promise((resolve) => setPending({ ...o, resolve })), []);
  const finish = (value: boolean) => { pending?.resolve(value); setPending(null); };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <Modal title={pending.title} alert onClose={() => finish(false)}
          footer={<>
            <Button onClick={() => finish(false)} data-autofocus>{t("cancel")}</Button>
            <Button variant={pending.danger ? "danger" : "primary"} onClick={() => finish(true)}>{pending.cta}</Button>
          </>}>
          <p className="sheet-text">{pending.text}</p>
        </Modal>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error("ConfirmProvider ausente");
  return fn;
}
