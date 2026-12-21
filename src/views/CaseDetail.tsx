import { useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, CalendarPlus, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { api, ApiError, type SavedCase } from "../api";
import { Avatar, Button, IconButton } from "../ui/Inputs";
import { Menu } from "../ui/Menu";
import { useConfirm } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { formatDate, formatDateTime } from "../format";
import { errorKey, useI18n, type Key } from "../i18n";
import { useWorkspace } from "../workspace";
import { clientPhotoUrl } from "./ClientDrawer";
import { CaseEditDrawer } from "./CaseEditDrawer";
import { DeadlineDrawer, DeadlineRow, type DeadlineDraft } from "./DeadlineParts";

const SHOWN_MOVES = 12;

export function CaseDetail({ item, fresh, onFresh, onBack }: {
  item: SavedCase; fresh: number; onFresh: (n: number) => void; onBack: () => void;
}) {
  const { t, locale } = useI18n();
  const notify = useToast();
  const confirm = useConfirm();
  const { deadlines, clients, reload, selectCase } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DeadlineDraft | null>(null);
  const [showAll, setShowAll] = useState(false);
  const client = clients.find((c) => c.id === item.clientId);
  const own = deadlines.filter((d) => d.caseId === item.id && d.status === "open");
  const moves = showAll ? item.movimentos : item.movimentos.slice(0, SHOWN_MOVES);

  const refresh = async () => {
    setBusy(true);
    try {
      const r = await api.refreshCase(item.id);
      await reload("cases", "alerts");
      if (r.newMovements > 0) onFresh(r.newMovements);
      notify({ text: r.newMovements > 0 ? t("refreshedNew", { n: r.newMovements }) : t("refreshedNone") });
    } catch (e) {
      notify({ kind: "error", text: t(errorKey(e instanceof ApiError ? e.code : "network-error")) });
    } finally {
      setBusy(false);
    }
  };

  const archive = async (archived: boolean) => {
    try {
      await api.patchCase(item.id, { archived });
      await reload("cases");
      notify({
        text: t(archived ? "caseArchived" : "caseUnarchived"),
        action: { label: t("undo"), run: () => { void api.patchCase(item.id, { archived: !archived }).then(() => reload("cases")); } },
      });
    } catch (e) {
      notify({ kind: "error", text: t(errorKey(e instanceof ApiError ? e.code : "network-error")) });
    }
  };

  const removeCase = async () => {
    const ok = await confirm({ title: t("confirmRemoveCaseTitle"),
      text: t("confirmRemoveCaseText", { n: item.numeroFormatado }), cta: t("confirmRemoveCaseCta"), danger: true });
    if (!ok) return;
    await api.deleteCase(item.id);
    selectCase(null);
    await reload("cases", "deadlines", "alerts", "clients", "billing");
    notify({ text: t("caseRemoved") });
  };

  const fields: [string, string][] = [
    [t("classe"), item.classe || "—"],
    [t("assuntos"), item.assuntos.join("; ") || "—"],
    [t("orgao"), item.orgaoJulgador || "—"],
    [t("filedOn"), formatDate(item.dataAjuizamento, locale)],
    [t("grau"), [item.grau, item.formato, item.sistema].filter(Boolean).join(" · ") || "—"],
    [t("sigilo"), item.nivelSigilo > 0 ? t("sigiloLevel", { n: item.nivelSigilo }) : t("sigiloPublic")],
  ];
  const polos: [string, string][] = [["ATIVO", t("poloAtivo")], ["PASSIVO", t("poloPassivo")]];

  return (
    <article className="detail" aria-label={t("cover")}>
      <header className="detail-head">
        <IconButton host="only-narrow" label={t("back")} icon={<ArrowLeft size={19} aria-hidden="true" />} onClick={onBack} />
        <div className="detail-id">
          <p className="eyebrow">{item.tribunalNome}</p>
          <h2 className="cnj serif">{item.numeroFormatado}</h2>
        </div>
        <div className="detail-actions">
          <Button icon={<RefreshCw size={16} aria-hidden="true" className={busy ? "spin" : ""} />} busy={busy}
            onClick={() => void refresh()}>{busy ? t("refreshing") : t("refreshOne")}</Button>
          <Button icon={<CalendarPlus size={16} aria-hidden="true" />} onClick={() => setDraft({ caseId: item.id })}>{t("createDeadlineFor")}</Button>
          <Menu label={t("more")} items={[
            { label: t("noteEdit"), icon: <Pencil size={16} aria-hidden="true" />, onSelect: () => setEditing(true) },
            { label: t("archive"), icon: <Archive size={16} aria-hidden="true" />, hidden: item.archived, onSelect: () => void archive(true) },
            { label: t("unarchive"), icon: <ArchiveRestore size={16} aria-hidden="true" />, hidden: !item.archived, onSelect: () => void archive(false) },
            { label: t("removeCase"), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => void removeCase() },
          ]} />
        </div>
      </header>

      <div className="detail-strip">
        <div className="strip-client">
          <Avatar name={item.clientName || "?"} src={client?.hasPhoto ? clientPhotoUrl(client) : null} size={36} />
          <div>
            <p className="eyebrow">{t("client")}</p>
            {item.clientName ? <p className="strip-name">{item.clientName}</p>
              : <button type="button" className="link" onClick={() => setEditing(true)}>{t("linkClient")}</button>}
          </div>
        </div>
        {item.tag && <span className="pill pill-tag">{t(`tag.${item.tag}` as Key)}</span>}
        <p className="muted strip-note">{item.note || t("noteEmpty")}</p>
        {item.lastCheckedAt && <p className="muted mono strip-checked">{t("checkedAt", { d: formatDateTime(item.lastCheckedAt, locale) })}</p>}
      </div>

      <dl className="cover-grid">
        {fields.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
      </dl>

      <section className="detail-section" aria-labelledby={`dl-${item.id}`}>
        <h3 className="section-title" id={`dl-${item.id}`}>{t("caseDeadlines")}</h3>
        {own.length === 0 ? <p className="muted">{t("noDeadline")}</p> : (
          <ul className="dl-list dl-compact">
            {own.map((d) => <DeadlineRow key={d.id} deadline={d} showCase={false} onEdit={setDraft} />)}
          </ul>
        )}
      </section>

      <section className="detail-section" aria-labelledby={`tl-${item.id}`}>
        <h3 className="section-title" id={`tl-${item.id}`}>{t("andamento")}</h3>
        {moves.length === 0 ? <p className="muted">{t("noMove")}</p> : (
          <ol className="timeline movement-timeline">
            {moves.map((m, i) => (
              <li key={`${m.at}-${m.code}-${i}`} className={i < fresh ? "tl-item is-new" : "tl-item"} style={{ ["--i" as string]: Math.min(i, 8) }}>
                <span className="tl-node" aria-hidden="true" />
                <div className="tl-body">
                  <p className="tl-name">{m.name}{i < fresh && <span className="pill pill-soon timeline-new-badge">{t("newBadge")}</span>}</p>
                  <p className="tl-meta mono">{formatDateTime(m.at, locale)}</p>
                  {m.complements.length > 0 && <p className="tl-comp muted">{m.complements.join(" · ")}</p>}
                </div>
                <IconButton label={`${t("createDeadlineFor")}: ${m.name}`} icon={<CalendarPlus size={16} aria-hidden="true" />}
                  onClick={() => setDraft({ caseId: item.id, title: m.name })} />
              </li>
            ))}
          </ol>
        )}
        {!showAll && item.movimentos.length > SHOWN_MOVES && (
          <Button variant="ghost" onClick={() => setShowAll(true)}>{t("moveShowAll", { n: item.movimentos.length })}</Button>
        )}
      </section>

      <section className="detail-section" aria-labelledby={`pt-${item.id}`}>
        <h3 className="section-title" id={`pt-${item.id}`}>{t("parties")}</h3>
        <div className="parties">
          {polos.map(([polo, label]) => (
            <div key={polo}>
              <p className="eyebrow">{label}</p>
              {item.partes.filter((p) => p.pole.toUpperCase() === polo).map((p, i) => (
                <p key={i} className="party">{p.name}{p.lawyers.length > 0 && <span className="muted"> — {p.lawyers.join("; ")}</span>}</p>
              ))}
            </div>
          ))}
        </div>
      </section>

      {editing && <CaseEditDrawer item={item} onClose={() => setEditing(false)} />}
      {draft && <DeadlineDrawer draft={draft} onClose={() => setDraft(null)} />}
    </article>
  );
}
