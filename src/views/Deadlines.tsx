import { useState } from "react";
import { CalendarClock, Plus } from "lucide-react";
import { Button, Segmented } from "../ui/Inputs";
import { useI18n } from "../i18n";
import { useWorkspace } from "../workspace";
import { DeadlineDrawer, DeadlineRow, type DeadlineDraft } from "./DeadlineParts";
import { EmptyState, PageHead } from "./Common";

export function DeadlinesView() {
  const { t } = useI18n();
  const { deadlines, cases, go, selectCase } = useWorkspace();
  const [status, setStatus] = useState<"open" | "done" | "canceled">("open");
  const [draft, setDraft] = useState<DeadlineDraft | null>(null);
  const rows = deadlines.filter((d) => d.status === status);
  const noCase = cases.filter((c) => !c.archived).length === 0;

  return (
    <section className="page" aria-labelledby="page-title">
      <PageHead title={t("deadlinesTitle")} id="page-title"
        actions={<Button variant="primary" icon={<Plus size={17} aria-hidden="true" />} disabled={noCase}
          onClick={() => setDraft({})}>{t("newDeadline")}</Button>} />
      {noCase && <p className="muted">{t("dlNeedCase")}</p>}
      <Segmented label={t("filterScope")} value={status} onChange={setStatus} options={[
        { value: "open", label: t("statusOpen") },
        { value: "done", label: t("statusDone") },
        { value: "canceled", label: t("statusCanceled") },
      ]} />
      {rows.length === 0 ? (
        <EmptyState icon={<CalendarClock size={28} aria-hidden="true" />} title={t("dlEmptyTitle")} text={t("dlEmptyText")} />
      ) : (
        <ul className="dl-list">
          {rows.map((d) => (
            <DeadlineRow key={d.id} deadline={d} onEdit={setDraft}
              onOpenCase={(id) => { selectCase(id); go("pauta"); }} />
          ))}
        </ul>
      )}
      {draft && <DeadlineDrawer draft={draft} onClose={() => setDraft(null)} />}
    </section>
  );
}
