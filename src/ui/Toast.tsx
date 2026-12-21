import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck, X } from "lucide-react";
import { IconButton } from "./Inputs";
import { useI18n } from "../i18n";

export interface ToastInput { text: string; kind?: "ok" | "error"; action?: { label: string; run: () => void } }
interface ToastItem extends ToastInput { id: number }
type Notify = (t: ToastInput) => void;
const ToastContext = createContext<Notify | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((i) => i.id !== id)), []);
  const notify = useCallback<Notify>((input) => {
    const id = (seq.current += 1);
    setItems((list) => [...list.slice(-2), { ...input, id }]);
    window.setTimeout(() => dismiss(id), input.action ? 10000 : 6000);
  }, [dismiss]);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} className={`toast toast-${i.kind ?? "ok"}`}>
            {i.kind === "error"
              ? <CircleAlert size={18} aria-hidden="true" />
              : <CircleCheck size={18} aria-hidden="true" />}
            <span className="toast-text">{i.text}</span>
            {i.action && (
              <button type="button" className="toast-action"
                onClick={() => { i.action?.run(); dismiss(i.id); }}>{i.action.label}</button>
            )}
            <IconButton label={t("close")} icon={<X size={16} aria-hidden="true" />} onClick={() => dismiss(i.id)} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): Notify {
  const fn = useContext(ToastContext);
  if (!fn) throw new Error("ToastProvider ausente");
  return fn;
}
