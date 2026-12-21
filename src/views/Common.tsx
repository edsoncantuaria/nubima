import type { ReactNode } from "react";

export function PageHead({ title, id, actions }: { title: string; id?: string; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <h1 className="serif page-title" id={id}>{title}</h1>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <h2 className="empty-title">{title}</h2>
      <p className="muted">{text}</p>
      {action}
    </div>
  );
}
