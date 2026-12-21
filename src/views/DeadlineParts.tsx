import { useMemo, useState } from "react";
import { Ban, CalendarClock, Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { api, ApiError, type Deadline } from "../api";
import { daysUntil, formatDate, todayYmd } from "../format";
import { DEADLINE_KINDS } from "../../shared/core";
import { Button } from "../ui/Inputs";
import { Combobox } from "../ui/Combobox";
import { DatePicker } from "../ui/DatePicker";
import { Menu } from "../ui/Menu";
import { Modal, useConfirm } from "../ui/Modal";
import { TextArea, TextInput } from "../ui/Inputs";
import { useToast } from "../ui/Toast";
import { errorKey, useI18n, type Key } from "../i18n";
import { useWorkspace } from "../workspace";

export interface DeadlineDraft {
  caseId?: number; title?: string; alertId?: number | null; existing?: Deadline; reschedule?: boolean;
}

export function DeadlineDrawer({ draft, onClose }: { draft: DeadlineDraft; onClose: () => void }) {
  const { t, locale } = useI18n();
  const notify = useToast();
  const { cases, reload } = useWorkspace();
  const ex = draft.existing;
  const [caseId, setCaseId] = useState(String(ex?.caseId ?? draft.caseId ?? ""));
  const [title, setTitle] = useState(ex?.title ?? draft.title ?? "");
  const [kind, setKind] = useState(ex?.kind ?? "prazo");
  const [dueDate, setDueDate] = useState(ex?.dueDate ?? "");
  const [notes, setNotes] = useState(ex?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const caseOptions = useMemo(() => cases.filter((c) => !c.archived || c.id === ex?.caseId).map((c) => ({
    value: String(c.id), label: c.numeroFormatado, hint: c.clientName || c.classe,
  })), [cases, ex]);
  const kinds = DEADLINE_KINDS.map((k) => ({ value: k, label: t(`kind.${k}` as Key) }));
  const reschedule = Boolean(draft.reschedule);

  const submit = async () => {
    const next: Record<string, string> = {};
    if (!ex && !caseId) next["case"] = t("error.not-found");
    if (title.trim().length < 2) next["title"] = t("error.deadline-title-required");
    if (!dueDate) next["date"] = t("error.deadline-date-invalid");
    else if (dueDate < todayYmd() && dueDate !== ex?.dueDate) next["date"] = t("error.deadline-past");
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      if (ex) await api.patchDeadline(ex.id, { title: title.trim(), dueDate, kind, notes });
      else await api.createDeadline({ caseId: Number(caseId), title: title.trim(), dueDate, kind, notes, alertId: draft.alertId ?? null });
      await reload("deadlines", "cases", "alerts");
      notify({ text: t(ex ? "dlUpdated" : "dlCreated") + ` — ${formatDate(dueDate, locale)}` });
      onClose();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "network-error";
      setErrors({ form: t(errorKey(code)) });
    } finally {
      setBusy(false);
    }
  };

  const heading = reschedule ? t("dlRescheduleTitle") : ex ? t("editDeadline") : t("newDeadline");
  return (
    <Modal title={heading} variant="drawer" onClose={onClose}
      footer={<>
        <Button onClick={onClose}>{t("cancel")}</Button>
        <Button variant="primary" busy={busy} onClick={() => void submit()}>{busy ? t("saving") : t("save")}</Button>
      </>}>
      <div className="form-stack">
        {errors["form"] && <p className="form-error" role="alert">{errors["form"]}</p>}
        {!reschedule && !ex && (
          <Combobox label={t("dlCase")} value={caseId} options={caseOptions} searchable placeholder={t("dlPickCase")}
            onChange={setCaseId} error={errors["case"]} />
        )}
        {reschedule
          ? <p className="sheet-text"><strong>{title}</strong></p>
          : <TextInput label={t("dlTitle")} value={title} maxLength={240} data-autofocus
              onChange={(e) => setTitle(e.target.value)} error={errors["title"]} />}
        {!reschedule && <Combobox label={t("dlKind")} value={kind} options={kinds} onChange={setKind} />}
        <DatePicker label={t("dlDate")} value={dueDate} onChange={setDueDate} min={ex ? undefined : todayYmd()} error={errors["date"]} />
        {!reschedule && <TextArea label={t("dlNotes")} value={notes} rows={3} onChange={(e) => setNotes(e.target.value)} />}
      </div>
    </Modal>
  );
}

export function dueInfo(d: Deadline, t: ReturnType<typeof useI18n>["t"]): { text: string; tone: "late" | "today" | "soon" | "calm" } {
  const days = daysUntil(d.dueDate);
  if (days < 0) return { text: t("dueOverdue", { n: -days }), tone: "late" };
  if (days === 0) return { text: t("dueToday"), tone: "today" };
  return { text: t("dueIn", { n: days }), tone: days <= 3 ? "soon" : "calm" };
}

export function DeadlineRow({ deadline, onEdit, showCase = true, onOpenCase }: {
  deadline: Deadline; onEdit: (draft: DeadlineDraft) => void; showCase?: boolean; onOpenCase?: (id: number) => void;
}) {
  const { t, locale } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { reload } = useWorkspace();
  const open = deadline.status === "open";
  const info = open ? dueInfo(deadline, t) : null;

  const setStatus = async (status: "open" | "done" | "canceled", toast: Key) => {
    try {
      await api.patchDeadline(deadline.id, { status });
      await reload("deadlines", "cases");
      notify({ text: t(toast), action: status === "open" ? undefined : { label: t("undo"), run: () => {
        void api.patchDeadline(deadline.id, { status: "open" }).then(() => reload("deadlines", "cases"));
      } } });
    } catch (e) {
      notify({ kind: "error", text: t(errorKey(e instanceof ApiError ? e.code : "network-error")) });
    }
  };
  const cancel = async () => {
    const ok = await confirm({ title: t("confirmCancelDlTitle"), text: t("confirmCancelDlText"), cta: t("confirmCancelDlCta"), danger: true });
    if (ok) await setStatus("canceled", "dlCanceledToast");
  };
  const del = async () => {
    const ok = await confirm({ title: t("dlDelete"), text: t("confirmDeleteDlText"), cta: t("dlDelete"), danger: true });
    if (!ok) return;
    await api.deleteDeadline(deadline.id);
    await reload("deadlines", "cases");
    notify({ text: t("dlDeleted") });
  };

  return (
    <li className={`dl-row dl-${deadline.status}`}>
      <div className="dl-main">
        <p className="dl-title">{deadline.title}</p>
        <p className="dl-meta">
          <span className="mono">{formatDate(deadline.dueDate, locale)}</span>
          <span>{t(`kind.${deadline.kind}` as Key)}</span>
          {showCase && (onOpenCase
            ? <button type="button" className="link mono" onClick={() => onOpenCase(deadline.caseId)}>{deadline.caseNumeroFormatado}</button>
            : <span className="mono">{deadline.caseNumeroFormatado}</span>)}
          {showCase && deadline.clientName && <span>{deadline.clientName}</span>}
        </p>
      </div>
      {info && <span className={`pill pill-${info.tone}`}>{info.text}</span>}
      {!open && <span className={`pill pill-${deadline.status === "done" ? "ok" : "late"}`}>
        {deadline.status === "done" ? <Check size={14} aria-hidden="true" /> : <Ban size={14} aria-hidden="true" />}
        {t(deadline.status === "done" ? "dlDone" : "dlCanceled")}
      </span>}
      {open && <Button icon={<Check size={16} aria-hidden="true" />} onClick={() => void setStatus("done", "dlCompleted")}>{t("dlComplete")}</Button>}
      <Menu label={t("more")} items={[
        { label: t("dlReschedule"), icon: <CalendarClock size={16} aria-hidden="true" />, hidden: !open,
          onSelect: () => onEdit({ existing: deadline, reschedule: true, title: deadline.title }) },
        { label: t("edit"), icon: <Pencil size={16} aria-hidden="true" />, onSelect: () => onEdit({ existing: deadline }) },
        { label: t("dlCancel"), icon: <Ban size={16} aria-hidden="true" />, hidden: !open, onSelect: () => void cancel() },
        { label: t("dlReopen"), icon: <RotateCcw size={16} aria-hidden="true" />, hidden: open,
          onSelect: () => void setStatus("open", "dlUpdated") },
        { label: t("dlDelete"), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => void del() },
      ]} />
    </li>
  );
}
