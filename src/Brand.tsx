import { Scale } from "lucide-react";

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <span className="logo-mark" style={{ width: size, height: size }} aria-hidden="true">
      <Scale size={Math.round(size * 0.58)} strokeWidth={1.75} />
    </span>
  );
}

export function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={onDark ? "logo logo-dark" : "logo"}>
      <LogoMark />
      <span className="logo-word">Nubima</span>
    </span>
  );
}
