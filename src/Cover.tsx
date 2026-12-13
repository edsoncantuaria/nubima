import type { CaseSnapshot } from "../shared/core";
import type { Translate } from "./i18n";

export function formatDate(value: string, locale: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}
export function formatDateTime(value: string, locale: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(date);
}
export function CoverSheet({ snapshot, t, locale, newCount = 0, footer }: {
  snapshot: CaseSnapshot; t: Translate; locale: string; newCount?: number; footer?: string;
}) {
  const fields: [string, string][] = [
    [t("classe"), snapshot.classe || "—"],
    [t("assuntos"), snapshot.assuntos.join("; ") || "—"],
    [t("orgao"), snapshot.orgaoJulgador || "—"],
    [t("filedOn"), formatDate(snapshot.dataAjuizamento, locale)],
    [t("grau"), snapshot.grau || "—"],
    [t("formato"), snapshot.formato || "—"],
    [t("sistema"), snapshot.sistema || "—"],
    [t("sigilo"), snapshot.nivelSigilo > 0
      ? t("sigiloLevel", { n: snapshot.nivelSigilo })
      : t("sigiloPublic")],
  ];
  return (
    <article className="cover" aria-label={t("cover")}>
      <div className="cover-body">
        <header className="cover-head">
          <div>
            <p className="cover-kicker">{snapshot.tribunalNome}</p>
            <h2 className="cover-number">{snapshot.numeroFormatado}</h2>
          </div>
          {newCount > 0 && (
            <span className="cover-seal" aria-label={t("newMoves", { n: newCount })}>
              <span className="cover-seal-count num">{newCount}</span>
            </span>
          )}
        </header>
        <dl className="cover-fields">
          {fields.map(([label, value]) => (
            <div key={label} className="cover-field">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <section className="cover-section">
          <h3>{t("parties")}</h3>
          {snapshot.partes.length === 0 ? (
            <p className="muted">{t("noParties")}</p>
          ) : (
            <ul className="party-list">
              {snapshot.partes.map((party, i) => (
                <li key={`${party.name}-${i}`}>
                  <span className="party-pole">{party.pole || "—"}</span>
                  <span className="party-name">{party.name}</span>
                  {party.lawyers.length > 0 && (
                    <span className="party-lawyers">{party.lawyers.join(", ")}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="cover-section cover-timeline-section">
          <div className="timeline-head">
            <h3>{t("movements")}</h3>
            {snapshot.movimentos.length > 0 && (
              <span className="timeline-count num">
                {t("timelineCount", { n: snapshot.movimentos.length })}
              </span>
            )}
          </div>
          {snapshot.movimentos.length === 0 ? (
            <p className="muted">{t("noMovements")}</p>
          ) : (
            <ol className="movement-timeline" aria-label={t("movements")}>
              {snapshot.movimentos.map((movement, i) => {
                const isNew = newCount > 0 && i < newCount;
                const isLatest = i === 0;
                return (
                  <li key={`${movement.at}-${movement.name}-${i}`}
                    className={isNew ? "timeline-item is-new" : isLatest ? "timeline-item is-latest" : "timeline-item"}>
                    <span className="timeline-date">{formatDateTime(movement.at, locale)}</span>
                    <span className="timeline-rail" aria-hidden="true">
                      <span className="timeline-dot" />
                    </span>
                    <div className="timeline-content">
                      <p className="movement-name">
                        {movement.name}
                        {isNew && <span className="timeline-new-badge">{t("newMoveBadge")}</span>}
                      </p>
                      {movement.complements.length > 0 && (
                        <p className="movement-complements">{movement.complements.join(" · ")}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
        {footer && <p className="cover-foot">{footer}</p>}
      </div>
    </article>
  );
}
