import { useState } from "react";
import { BellOff, CalendarPlus, Check, RotateCcw, ScrollText } from "lucide-react";
import { api, ApiError, type AlertItem } from "../api";
import { Button } from "../ui/Inputs";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { formatDateTime } from "../format";
import { errorKey, useI18n } from "../i18n";
import { useWorkspace } from "../workspace";
import { DeadlineDrawer, type DeadlineDraft } from "./DeadlineParts";

export function AlertsDrawer({ onClose }: { onClose: () => void }) {
  const { t, locale } = useI18n();
  const notify = useToast();
  const { alerts, cases, smtpConfigured, reload, selectCase } = useWorkspace();
  const [draft, setDraft] = useState<DeadlineDraft | null>(null);

  const toggle = async (a: AlertItem) => {
    try {
      await api.resolveAlert(a.id, !a.resolved);
      await reload("alerts", "cases");
      if (!a.resolved) notify({ text: t("alertResolvedToast") });
    } catch (e) {
      notify({ kind: "error", text: t(errorKey(e instanceof ApiError ? e.code : "network-error")) });
    }
  };
  const openCase = (id: number) => { selectCase(id); onClose(); };

  return (
    <Modal title={t("alertsTitle")} variant="drawer" onClose={onClose}>
      {!smtpConfigured && <p className="notice" role="note"><BellOff size={16} aria-hidden="true" /> {t("alertSmtpOff")}</p>}
      {alerts.length === 0 ? <p className="muted">{t("alertsEmpty")}</p> : (
        <ul className="alert-list">
          {alerts.map((a) => {
            const known = cases.some((c) => c.id === a.caseId);
            return (
              <li key={a.id} className={a.resolved ? "alert-row is-resolved" : "alert-row"}>
                <p className="alert-msg">{a.message}</p>
                <p className="muted mono">{formatDateTime(a.createdAt, locale)} · {a.resolved ? t("alertResolved") : a.status === "sent" ? t("alertSent") : t("alertPending")}</p>
                <div className="row-gap wrap">
                  <Button icon={a.resolved ? <RotateCcw size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                    onClick={() => void toggle(a)}>{a.resolved ? t("alertReopen") : t("alertResolve")}</Button>
                  {known && !a.resolved && (
                    <Button icon={<CalendarPlus size={16} aria-hidden="true" />}
                      onClick={() => setDraft({ caseId: a.caseId, title: a.message.split(": ").slice(1).join(": "), alertId: a.id })}>{t("alertToDeadline")}</Button>
                  )}
                  {known && <Button variant="ghost" icon={<ScrollText size={16} aria-hidden="true" />} onClick={() => openCase(a.caseId)}>{t("alertOpenCase")}</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {draft && <DeadlineDrawer draft={draft} onClose={() => setDraft(null)} />}
    </Modal>
  );
}
