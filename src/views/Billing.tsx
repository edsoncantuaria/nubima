import { useMemo, useState } from "react";
import { Ban, Receipt as ReceiptIcon } from "lucide-react";
import { api, ApiError, type Payment, type Subscription } from "../api";
import { money, parseMoneyInput, planById } from "../../shared/core";
import { Button, Segmented, TextInput } from "../ui/Inputs";
import { Combobox } from "../ui/Combobox";
import { useConfirm } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { formatDate } from "../format";
import { errorKey, useI18n, type Key } from "../i18n";
import { useWorkspace } from "../workspace";
import { PageHead } from "./Common";
import { ReceiptModal } from "./ReceiptModal";

type PlanId = "essencial" | "escritorio" | "banca";
type Provider = "mercadopago" | "stripe";

export function BillingView() {
  const { t, locale } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { billing, config, reload } = useWorkspace();
  const [plan, setPlan] = useState<PlanId>("essencial");
  const [provider, setProvider] = useState<Provider>(config.providers.mercadopago || !config.providers.stripe ? "mercadopago" : "stripe");
  const [installments, setInstallments] = useState("1");
  const [amountText, setAmountText] = useState("");
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receiptId, setReceiptId] = useState<number | null>(null);

  const open = billing?.subscriptions.find((s) => (s.status === "pending" || s.status === "partial") && s.plan === plan);
  const remaining = open ? open.remainingCents : planById(plan).priceCents;
  const options = useMemo(() => Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1), label: t("installmentOpt", { n: i + 1, v: money(Math.ceil(remaining / (i + 1)), locale) }),
  })), [remaining, locale, t]);
  const providerReady = provider === "stripe" ? config.providers.stripe : config.providers.mercadopago;
  const limit = billing?.caseLimit ?? 0;
  const used = billing?.activeCaseCount ?? 0;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const openCharges = billing?.subscriptions.filter((s) => s.status === "pending" || s.status === "partial") ?? [];

  const subscribe = async () => {
    setError("");
    const typed = amountText.trim() === "" ? remaining : parseMoneyInput(amountText);
    if (typed === null || typed < 100 || typed > remaining) { setAmountError(t("error.amount-invalid")); return; }
    setAmountError("");
    setBusy(true);
    try {
      const r = await api.checkout(plan, provider, Number(installments), typed);
      window.location.href = r.url;
    } catch (e) {
      setError(t(errorKey(e instanceof ApiError ? e.code : "network-error")));
      setBusy(false);
    }
  };

  const cancel = async (s: Subscription) => {
    const ok = await confirm({ title: t("confirmCancelChargeTitle"), text: t("confirmCancelChargeText"),
      cta: t("confirmCancelChargeCta"), danger: true });
    if (!ok) return;
    try {
      await api.cancelSubscription(s.id);
      await reload("billing");
      notify({ text: t("chargeCanceled") });
    } catch (e) {
      notify({ kind: "error", text: t(errorKey(e instanceof ApiError ? e.code : "network-error")) });
    }
  };

  const planLabel = (id: string) => t(`plan.${id}` as Key);
  const limitText = (id: string) => {
    const p = planById(id);
    return p.caseLimit > 0 ? t("planUpTo", { n: p.caseLimit }) : t("planUnlimited");
  };

  return (
    <section className="page page-narrow" aria-labelledby="page-title">
      <PageHead title={t("billingTitle")} id="page-title" />
      <div className="panel">
        <p className="eyebrow">{t("currentPlan")}</p>
        <p className="plan-now">{planLabel(billing?.plan ?? "free")} <span className="muted">· {limitText(billing?.plan ?? "free")}</span></p>
        <p className="muted">{limit > 0 ? t("usage", { used, limit }) : t("usageUnlimited", { used })}</p>
        {limit > 0 && <div className="meter" role="progressbar" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}
          aria-label={t("usage", { used, limit })}><span style={{ width: `${pct}%` }} className={pct >= 100 ? "is-full" : ""} /></div>}
      </div>

      {openCharges.length > 0 && (
        <div className="panel">
          <h2 className="panel-title">{t("openCharges")}</h2>
          <ul className="charge-list">
            {openCharges.map((s) => (
              <li key={s.id} className="charge-row">
                <div>
                  <p className="client-name">{planLabel(s.plan)} <span className={`pill pill-${s.status === "partial" ? "soon" : "calm"}`}>{t(`status.${s.status}` as Key)}</span></p>
                  <p className="muted mono">{t("paidOf", { paid: money(s.paidCents, locale), total: money(s.totalCents, locale) })} · {t("remainingLabel", { v: money(s.remainingCents, locale) })}</p>
                </div>
                <Button variant="danger" icon={<Ban size={16} aria-hidden="true" />} onClick={() => void cancel(s)}>{t("cancelCharge")}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="panel">
        <h2 className="panel-title">{t("subscribe")}</h2>
        <Segmented<PlanId> label={t("receiptPlan")} value={plan} onChange={(v) => { setPlan(v); setAmountText(""); }}
          options={(["essencial", "escritorio", "banca"] as const).map((id) => ({
            value: id, label: `${planLabel(id)} · ${money(planById(id).priceCents, locale)}${t("landPlanPerMonth")}`,
          }))} />
        <p className="muted">{limitText(plan)}</p>
        <Segmented<Provider> label={t("providerLabel")} value={provider} onChange={setProvider} options={[
          { value: "mercadopago", label: t("providerMp"), disabled: !config.providers.mercadopago },
          { value: "stripe", label: t("providerStripe"), disabled: !config.providers.stripe },
        ]} />
        {!providerReady && <p className="field-hint">{t("providerOff")}</p>}
        <div className="grid-2">
          <Combobox label={t("installmentsLabel")} value={installments} options={options} onChange={setInstallments} />
          <TextInput label={t("chargeAmount")} inputMode="decimal" className="mono" value={amountText} error={amountError}
            placeholder={money(remaining, locale)} hint={t("chargeHint")} onChange={(e) => setAmountText(e.target.value)} />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div><Button variant="primary" busy={busy} disabled={!providerReady} onClick={() => void subscribe()}>
          {busy ? t("subscribing") : t("subscribe")}</Button></div>
      </div>

      <div className="panel">
        <h2 className="panel-title">{t("history")}</h2>
        {(billing?.payments.length ?? 0) === 0 ? <p className="muted">{t("historyEmpty")}</p> : (
          <table className="table">
            <thead><tr>
              <th scope="col">{t("receipt")}</th><th scope="col">{t("receiptPlan")}</th>
              <th scope="col">{t("receiptAmount")}</th><th scope="col">{t("filterScope")}</th><th scope="col"><span className="visually-hidden">{t("open")}</span></th>
            </tr></thead>
            <tbody>
              {billing?.payments.map((p: Payment) => (
                <tr key={p.id}>
                  <td className="mono">{formatDate(p.paidAt ?? p.createdAt, locale)}</td>
                  <td>{planLabel(p.plan)}</td>
                  <td className="mono">{money(p.amountCents, locale)}</td>
                  <td><span className={`pill pill-${p.status === "paid" ? "ok" : p.status === "pending" ? "calm" : "late"}`}>{t(`status.${p.status}` as Key)}</span></td>
                  <td><Button variant="ghost" icon={<ReceiptIcon size={16} aria-hidden="true" />} onClick={() => setReceiptId(p.id)}>{t("receipt")}</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {receiptId !== null && <ReceiptModal id={receiptId} onClose={() => setReceiptId(null)} />}
    </section>
  );
}
