import { useEffect, useState, type FormEvent } from "react";
import { money, parseMoneyInput, PLANS } from "../shared/core";
import { api, ApiError, type Billing, type Company, type User } from "./api";
import { errorKey, type Key, type Translate } from "./i18n";
import { Field, FileButton, Picker, BrandMark } from "./components";
import { formatDateTime } from "./Cover";

type Notify = (text: string, kind?: "ok" | "error") => void;

export function OfficePanel({ t, company, onSaved, notify, first = false }: {
  t: Translate; company: Company | null; onSaved: (company: Company) => void;
  notify: Notify; first?: boolean;
}) {
  const [name, setName] = useState(company?.name ?? "");
  const [document, setDocument] = useState(company?.document ?? "");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!logoFile) { setPreview(null); return; }
    const url = URL.createObjectURL(logoFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const currentLogo = !removeLogo && company?.hasLogo
    ? `/api/companies/${company.id}/logo` : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const form = new FormData();
      form.set("name", name);
      form.set("document", document);
      if (logoFile) form.set("logo", logoFile);
      if (removeLogo) form.set("removeLogo", "1");
      const { company: saved } = company
        ? await api.updateCompany(company.id, form)
        : await api.createCompany(form);
      onSaved(saved);
      setLogoFile(null);
      setRemoveLogo(false);
      notify(t("officeSaved"));
    } catch (err) {
      notify(t(errorKey(err instanceof ApiError ? err.code : "generic")), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h1>{t("officeTitle")}</h1>
      {first && <p className="panel-intro">{t("officeFirst")}</p>}
      <form className="form-grid" onSubmit={submit}>
        <Field label={t("officeName")}>
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label={t("officeDocument")}>
          <input value={document} onChange={(e) => setDocument(e.target.value)} />
        </Field>
        <div className="field">
          <span className="field-label">{t("officeLogo")}</span>
          <div className="logo-row">
            {preview ? (
              <img className="logo-preview" src={preview} alt={t("officeLogo")} />
            ) : currentLogo ? (
              <img className="logo-preview" src={currentLogo} alt={t("officeLogo")} />
            ) : (
              <BrandMark label="DZ" small />
            )}
            <div className="logo-actions">
              <FileButton
                label={preview || currentLogo ? t("changeLogo") : t("chooseLogo")}
                onFile={(file) => { setLogoFile(file); setRemoveLogo(false); }} />
              {(preview || currentLogo) && (
                <button type="button" className="btn btn-ghost"
                  onClick={() => { setLogoFile(null); setRemoveLogo(true); }}>
                  {t("removeLogo")}
                </button>
              )}
            </div>
          </div>
          <span className="field-hint">{preview || currentLogo ? t("logoHint") : t("noLogo")}</span>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {company ? t("saveOffice") : t("createOffice")}
        </button>
      </form>
    </section>
  );
}

export function BillingPanel({ t, locale, user, notify }: {
  t: Translate; locale: string; user: User; notify: Notify;
}) {
  const [billing, setBilling] = useState<Billing | null>(null);
  const [plan, setPlan] = useState("escritorio");
  const [provider, setProvider] = useState("mercadopago");
  const [installments, setInstallments] = useState("1");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.billing().then(setBilling).catch(() => setBilling(null));
  }, []);

  const selected = PLANS.find((p) => p.id === plan) ?? PLANS[1];
  const openSub = billing?.subscriptions.find(
    (s) => s.plan === plan && (s.status === "pending" || s.status === "partial"));
  const remaining = openSub
    ? openSub.totalCents - openSub.paidCents
    : (selected?.priceCents ?? 0);
  const providerReady = billing
    ? (provider === "stripe" ? billing.providers.stripe : billing.providers.mercadopago)
    : false;
  const anyProvider = billing ? billing.providers.stripe || billing.providers.mercadopago : false;

  async function checkout() {
    const amountCents = amount.trim() ? parseMoneyInput(amount) : remaining;
    if (!amountCents || amountCents > remaining) {
      notify(t("err.generic"), "error");
      return;
    }
    setBusy(true);
    try {
      const { url } = await api.checkout(plan, provider, Number(installments), amountCents);
      window.location.href = url;
    } catch (err) {
      notify(t(errorKey(err instanceof ApiError ? err.code : "generic")), "error");
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h1>{t("billingTitle")}</h1>
      <p className="panel-intro">
        {t("currentPlan")}: <strong>{t(`plan.${user.plan}` as Key)}</strong>
        {openSub && (
          <> · {t("paidOf", {
            paid: money(openSub.paidCents, locale),
            total: money(openSub.totalCents, locale),
          })}</>
        )}
      </p>

      {!anyProvider && billing && (
        <p className="notice notice-warn" role="status">{t("providerMissing")}</p>
      )}

      <div className="plan-strip plan-strip-app">
        {PLANS.filter((p) => p.id !== "free").map((p) => (
          <button key={p.id} type="button"
            className={plan === p.id ? "plan-card is-active" : "plan-card"}
            aria-pressed={plan === p.id}
            onClick={() => setPlan(p.id)}>
            <span className="plan-name">{t(`plan.${p.id}` as Key)}</span>
            <span className="plan-price">{money(p.priceCents, locale)}<small>{t("perMonth")}</small></span>
            <span className="plan-limit">
              {p.caseLimit === 0 ? t("casesUnlimited") : t("casesIncluded", { n: p.caseLimit })}
            </span>
          </button>
        ))}
      </div>

      <div className="form-grid form-grid-3">
        <Picker label={t("provider")} value={provider}
          options={[
            { value: "mercadopago", label: "Mercado Pago" },
            { value: "stripe", label: "Stripe" },
          ]}
          onChange={setProvider} />
        <Picker label={t("installments")} value={installments}
          options={Array.from({ length: 12 }, (_, i) => ({
            value: String(i + 1),
            label: t("installmentsOption", { n: i + 1 }),
          }))}
          onChange={setInstallments} />
        <Field label={t("amountNow")} hint={t("amountHint")}>
          <input inputMode="decimal" value={amount}
            placeholder={(remaining / 100).toFixed(2).replace(".", ",")}
            onChange={(e) => setAmount(e.target.value)} />
        </Field>
      </div>
      <button type="button" className="btn btn-primary" disabled={busy || !providerReady}
        onClick={checkout}>
        {t("checkout")}
      </button>

      <h2 className="panel-subtitle">{t("history")}</h2>
      {!billing || billing.payments.length === 0 ? (
        <p className="muted">{t("noPayments")}</p>
      ) : (
        <div className="table-wrap">
          <table className="dense-table">
            <thead>
              <tr>
                <th>{t("colDate")}</th><th>{t("colPlan")}</th><th>{t("colAmount")}</th>
                <th>{t("provider")}</th><th>{t("colStatus")}</th><th>{t("receipt")}</th>
              </tr>
            </thead>
            <tbody>
              {billing.payments.map((payment) => {
                const sub = billing.subscriptions.find((s) => s.id === payment.subscriptionId);
                return (
                  <tr key={payment.id}>
                    <td>{formatDateTime(payment.paidAt ?? payment.createdAt, locale)}</td>
                    <td>{sub ? t(`plan.${sub.plan}` as Key) : "—"}</td>
                    <td className="num">{money(payment.amountCents, locale)}</td>
                    <td>{payment.provider === "stripe" ? "Stripe" : "Mercado Pago"}</td>
                    <td>{t(`status.${payment.status}` as Key)}</td>
                    <td className="num">{payment.providerRef || `#${payment.id}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
