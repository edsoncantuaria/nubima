import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { api, type Receipt } from "../api";
import { money } from "../../shared/core";
import { Button } from "../ui/Inputs";
import { Modal } from "../ui/Modal";
import { formatDateTime } from "../format";
import { errorKey, useI18n, type Key } from "../i18n";
import { ApiError } from "../api";

export function ReceiptModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, locale } = useI18n();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.receipt(id).then((r) => setReceipt(r.receipt))
      .catch((e) => setError(t(errorKey(e instanceof ApiError ? e.code : "network-error"))));
  }, [id, t]);

  const rows: [string, string][] = receipt ? [
    [t("receiptOffice"), `${receipt.officeName}${receipt.officeDocument ? ` · ${receipt.officeDocument}` : ""}`],
    [t("receiptPayer"), `${receipt.userName} · ${receipt.userEmail}`],
    [t("receiptPlan"), `${t(`plan.${receipt.plan}` as Key)} · ${receipt.installments}x`],
    [t("receiptProvider"), receipt.provider + (receipt.providerRef ? ` · ${receipt.providerRef}` : "")],
    [t("filterScope"), t(`status.${receipt.paymentStatus}` as Key)],
    [t("receiptAmount"), money(receipt.amountCents, locale)],
    [t("receiptPaid"), `${money(receipt.paidCents, locale)} / ${money(receipt.totalCents, locale)}`],
    [t("receiptRemaining"), money(receipt.remainingCents, locale)],
  ] : [];

  return (
    <Modal title={receipt ? t("receiptNumber", { n: receipt.receiptNumber }) : t("receipt")} onClose={onClose}
      footer={<>
        <Button onClick={onClose}>{t("close")}</Button>
        <Button variant="primary" icon={<Printer size={16} aria-hidden="true" />} disabled={!receipt} onClick={() => window.print()}>{t("receiptPrint")}</Button>
      </>}>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!receipt && !error && <p className="muted">{t("loading")}</p>}
      {receipt && (
        <div className="print-area">
          <h3 className="serif print-title">Nubima — {t("receiptNumber", { n: receipt.receiptNumber })}</h3>
          <p className="muted">{formatDateTime(receipt.issuedAt, locale)}</p>
          <dl className="kv">
            {rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd className="mono">{v}</dd></div>))}
          </dl>
        </div>
      )}
    </Modal>
  );
}
