import type { CaseSnapshot } from "../shared/core";
import type { Translate } from "./i18n";
import { Seal } from "./components";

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
export function stampParts(value: string, locale: string): { day: string; rest: string } {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { day: "—", rest: value };
  return {
    day: new Intl.DateTimeFormat(locale, { day: "2-digit" }).format(date),
    rest: new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" }).format(date),
  };
}

export function CoverSheet({ snapshot, t, locale }: {
  snapshot: CaseSnapshot; t: Translate; locale: string;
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
      <div className="cover-spine" aria-hidden="true" />
      <div className="cover-body">
        <header className="cover-head">
          <div>
            <p className="cover-kicker">{snapshot.tribunalNome}</p>
            <h2 className="cover-number">{snapshot.numeroFormatado}</h2>
          </div>
          <Seal label="DZ" />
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
        <section className="cover-section">
          <h3>{t("movements")}</h3>
          {snapshot.movimentos.length === 0 ? (
            <p className="muted">{t("noMovements")}</p>
          ) : (
            <ol className="movement-list">
              {snapshot.movimentos.map((movement, i) => {
                const stamp = stampParts(movement.at, locale);
                return (
                  <li key={`${movement.at}-${movement.name}-${i}`} className="movement">
                    <span className="date-stamp" aria-hidden="true">
                      <strong>{stamp.day}</strong>
                      <small>{stamp.rest}</small>
                    </span>
                    <div className="movement-text">
                      <p className="movement-name">{movement.name}</p>
                      <p className="movement-meta">{formatDateTime(movement.at, locale)}</p>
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
      </div>
    </article>
  );
}
