import { money, PLANS, type CaseSnapshot } from "../shared/core";
import { LANGS, type Lang, type Translate } from "./i18n";
import { BrandMark } from "./components";
import { LanguagePicker } from "./LanguagePicker";
import { CoverSheet } from "./Cover";

export function exampleSnapshot(t: Translate): CaseSnapshot {
  return {
    numero: "10023457320248260100",
    numeroFormatado: "1002345-73.2024.8.26.0100",
    tribunalAlias: "tjsp",
    tribunalNome: "TJSP — Tribunal de Justiça de São Paulo",
    classe: t("exampleClass"),
    assuntos: [t("exampleSubject")],
    orgaoJulgador: t("exampleCourt"),
    dataAjuizamento: "2024-03-14T00:00:00.000Z",
    grau: "G1",
    formato: "Eletrônico",
    sistema: "e-SAJ",
    nivelSigilo: 0,
    partes: [
      { pole: "ATIVO", name: t("examplePartyA"), kind: "", lawyers: [] },
      { pole: "PASSIVO", name: t("examplePartyB"), kind: "", lawyers: [] },
    ],
    movimentos: [
      { code: 51, name: t("exampleMove1"), at: "2026-12-10T14:32:00.000Z", complements: [] },
      { code: 11, name: t("exampleMove2"), at: "2026-11-28T09:05:00.000Z", complements: [] },
      { code: 60, name: t("exampleMove3"), at: "2026-11-12T16:40:00.000Z", complements: [] },
    ],
  };
}

export function Landing({ t, lang, locale, onLang, onStart, onEnter }: {
  t: Translate; lang: Lang; locale: string;
  onLang: (lang: Lang) => void; onStart: () => void; onEnter: () => void;
}) {
  return (
    <div className="landing">
      <header className="landing-top">
        <span className="brand">
          <BrandMark label="DZ" small />
          <strong>Dozra</strong>
        </span>
        <div className="landing-top-actions">
          <LanguagePicker label={t("language")} value={lang}
            options={LANGS.map((l) => ({ value: l.id, code: l.id.toUpperCase(), name: l.label }))}
            onChange={(v) => onLang(v as Lang)} />
          <button type="button" className="btn btn-ghost-light" onClick={onEnter}>
            {t("heroEnter")}
          </button>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-intro">
          <p className="landing-kicker">{t("tagline")}</p>
          <h1>{t("heroTitle")}</h1>
          <p className="landing-text">{t("heroText")}</p>
          <button type="button" className="btn btn-primary btn-large" onClick={onStart}>
            {t("heroCta")}
          </button>
          <h2 className="how-title">{t("howTitle")}</h2>
          <ol className="how-list">
            {([
              ["how1Title", "how1Text"],
              ["how2Title", "how2Text"],
              ["how3Title", "how3Text"],
            ] as const).map(([title, text], i) => (
              <li key={title}>
                <span className="how-number" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3>{t(title)}</h3>
                  <p>{t(text)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="landing-cover" aria-label={t("exampleCover")}>
          <p className="example-label">{t("exampleCover")}</p>
          <CoverSheet snapshot={exampleSnapshot(t)} t={t} locale={locale} />
        </section>
      </main>

      <section className="landing-plans">
        <h2>{t("plansTitle")}</h2>
        <div className="plan-strip">
          {PLANS.filter((p) => p.id !== "free").map((plan) => (
            <div key={plan.id} className="plan-strip-item">
              <span className="plan-name">{t(`plan.${plan.id}` as "plan.essencial")}</span>
              <span className="plan-price">
                {money(plan.priceCents, locale)}<small>{t("perMonth")}</small>
              </span>
              <span className="plan-limit">
                {plan.caseLimit === 0
                  ? t("casesUnlimited")
                  : t("casesIncluded", { n: plan.caseLimit })}
              </span>
            </div>
          ))}
        </div>
        <p className="landing-footer">{t("footerNote")}</p>
      </section>
    </div>
  );
}
