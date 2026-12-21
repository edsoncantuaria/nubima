import { useState } from "react";
import { money, PLANS } from "../shared/core";
import type { AppConfig } from "./api";
import { Logo } from "./Brand";
import { LanguagePicker } from "./LanguagePicker";
import { Proof } from "./Proof";
import { Button, Chevron } from "./ui/Inputs";
import { useI18n, type Key } from "./i18n";

const FAQ: [Key, Key][] = [
  ["landFaq1Q", "landFaq1A"], ["landFaq2Q", "landFaq2A"], ["landFaq3Q", "landFaq3A"], ["landFaq4Q", "landFaq4A"],
];
const LIMITS: [Key, Key][] = [
  ["landLimit1Title", "landLimit1Text"], ["landLimit2Title", "landLimit2Text"], ["landLimit3Title", "landLimit3Text"],
];

export function Landing({ onStart, onEnter }: { config: AppConfig; onStart: () => void; onEnter: () => void }) {
  const { t, locale } = useI18n();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  return (
    <div className="landing">
      <a className="skip" href="#main">{t("skip")}</a>
      <header className="land-head">
        <Logo />
        <div className="land-head-actions">
          <LanguagePicker />
          <Button variant="ghost" onClick={onEnter}>{t("landEnter")}</Button>
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <div className="hero-copy">
            <h1 className="serif hero-title">{t("landHeroTitle")}</h1>
            <p className="hero-text">{t("landHeroText")}</p>
            <Button variant="primary" onClick={onStart}>{t("landCta")}</Button>
          </div>
          <Proof />
        </section>

        <section className="land-section" aria-labelledby="limits-title">
          <h2 className="serif land-h2" id="limits-title">{t("landLimitsTitle")}</h2>
          <dl className="limits">
            {LIMITS.map(([k, v]) => (<div key={k}><dt>{t(k)}</dt><dd>{t(v)}</dd></div>))}
          </dl>
        </section>

        <section className="land-section" aria-labelledby="plans-title">
          <h2 className="serif land-h2" id="plans-title">{t("landPlansTitle")}</h2>
          <table className="table plans-table">
            <tbody>
              {PLANS.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{t(`plan.${p.id}` as Key)}</th>
                  <td>{p.caseLimit > 0 ? t("planUpTo", { n: p.caseLimit }) : t("planUnlimited")}</td>
                  <td className="mono">{p.priceCents === 0 ? t("planFree") : `${money(p.priceCents, locale)}${t("landPlanPerMonth")}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="land-section" aria-labelledby="faq-title">
          <h2 className="serif land-h2" id="faq-title">{t("landFaqTitle")}</h2>
          <div className="faq">
            {FAQ.map(([q, a], i) => (
              <div key={q} className="faq-item">
                <h3>
                  <button type="button" className="faq-q" aria-expanded={openFaq === i} aria-controls={`faq-${i}`}
                    onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                    <span>{t(q)}</span><Chevron open={openFaq === i} />
                  </button>
                </h3>
                <div id={`faq-${i}`} role="region" aria-label={t(q)} className="faq-a" hidden={openFaq !== i}><p>{t(a)}</p></div>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="land-foot"><Logo /><p className="muted">{t("landFooter")}</p></footer>
    </div>
  );
}
