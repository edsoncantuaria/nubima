import { Printer } from "lucide-react";
import { Button } from "../ui/Inputs";
import { Modal } from "../ui/Modal";
import { formatDate } from "../format";
import { useI18n } from "../i18n";
import { useWorkspace } from "../workspace";

export function ReportModal({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n();
  const { cases, company } = useWorkspace();
  const rows = cases.filter((c) => !c.archived);
  const cols = t("reportCols").split("|");
  return (
    <Modal title={t("reportTitle")} onClose={onClose} wide
      footer={<>
        <Button onClick={onClose}>{t("close")}</Button>
        <Button variant="primary" icon={<Printer size={16} aria-hidden="true" />} onClick={() => window.print()}>{t("reportPrint")}</Button>
      </>}>
      <div className="print-area">
        <h3 className="serif print-title">{company?.name} — {t("reportTitle")}</h3>
        <p className="muted">{t("reportGenerated", { d: formatDate(new Date().toISOString(), locale) })}</p>
        <table className="table">
          <thead><tr>{cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="mono">{c.numeroFormatado}</td>
                <td>{c.clientName || "—"}</td>
                <td>{c.tribunalAlias.toUpperCase()}</td>
                <td>{c.ultimaMovimentacao ? `${c.ultimaMovimentacao} (${formatDate(c.ultimaData, locale)})` : "—"}</td>
                <td className="mono">{c.nextDeadline ? `${formatDate(c.nextDeadline.dueDate, locale)} — ${c.nextDeadline.title}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
