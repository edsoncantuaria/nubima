import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** Camada flutuante em portal, ancorada ao elemento, que fecha com clique fora ou Esc. */
export function Popover({ anchor, open, onClose, children, matchWidth = false, className = "" }: {
  anchor: RefObject<HTMLElement | null>; open: boolean; onClose: () => void;
  children: ReactNode; matchWidth?: boolean; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({ visibility: "hidden" });

  useLayoutEffect(() => {
    if (!open || !anchor.current || !ref.current) return;
    const a = anchor.current.getBoundingClientRect();
    const h = ref.current.offsetHeight;
    const w = ref.current.offsetWidth;
    const below = window.innerHeight - a.bottom;
    const top = below < h + 8 && a.top > h + 8 ? a.top - h - 4 : a.bottom + 4;
    const left = Math.max(8, Math.min(a.left, window.innerWidth - w - 8));
    setStyle({ top, left, minWidth: matchWidth ? a.width : undefined, visibility: "visible" });
  }, [open, anchor, matchWidth, children]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchor.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, onClose, anchor]);

  if (!open) return null;
  return createPortal(
    <div ref={ref} className={`popover ${className}`.trim()} style={style}>{children}</div>,
    document.body,
  );
}
