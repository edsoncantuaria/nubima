import { useEffect, useMemo, useState } from "react";
import { TAGS, type CaseSnapshot } from "../shared/core";
import { api, type AlertItem, type SavedCase } from "./api";
import type { Key, Translate } from "./i18n";
import { ActionMenu, Combobox, Drawer, Field, Modal } from "./components";
import { CoverSheet, formatDate, formatDateTime } from "./Cover";

const SMTP_ENV_VARS = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"] as const;

function snapshotOf(saved: SavedCase): CaseSnapshot {
  return {
    numero: saved.numero, numeroFormatado: saved.numeroFormatado,
    tribunalAlias: saved.tribunalAlias, tribunalNome: saved.tribunalNome,
    classe: saved.classe, assuntos: saved.assuntos, orgaoJulgador: saved.orgaoJulgador,
    dataAjuizamento: saved.dataAjuizamento, grau: saved.grau, formato: saved.formato,
    sistema: saved.sistema, nivelSigilo: saved.nivelSigilo, partes: saved.partes,
    movimentos: saved.movimentos,
  };
}

export function ShelfPanel({
  t, locale, cases, archived, setArchived, alerts, smtpConfigured, onOpen, onSearch, onRefreshAll,
}: {
  t: Translate;
  locale: string; cases: SavedCase[]; archived: boolean;
  setArchived: (v: boolean) => void; alerts: AlertItem[]; smtpConfigured: boolean;
  onOpen: (saved: SavedCase) => void; onSearch: () => void; onRefreshAll: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [smtpOpen, setSmtpOpen] = useState(false);

  const tagOptions = useMemo(
    () => TAGS.map((tag) => ({ value: tag, label: t(`tag.${tag}` as Key) })),
    [t],
  );

  const visible = useMemo(() => cases.filter((saved) => {
    if (tagFilter && saved.tag !== tagFilter) return false;
    if (!filter) return true;
    const haystack = [
      saved.numeroFormatado, saved.classe, saved.tribunalNome,
      ...saved.partes.map((p) => p.name),
    ].join(" ").toLowerCase();
    return haystack.includes(filter.toLowerCase());
  }), [cases, filter, tagFilter]);

  const pending = alerts.filter((a) => a.status === "pending");
  const showSmtpBadge = pending.length > 0 || !smtpConfigured;
  const hasActiveFilters = Boolean(tagFilter || archived);

  return (
    <section className="panel panel-wide">
      <div className="panel-head">
        <div className="panel-title-group">
          <h1>{t("shelfTitle")}</h1>
          {showSmtpBadge && (
            <button type="button" className="status-badge status-badge-warn"
              onClick={() => setSmtpOpen(true)}>
              <span className="status-dot" aria-hidden="true" />
              {pending.length > 0
                ? t("smtpBadgePending", { n: pending.length })
                : t("smtpBadgeOff")}
            </button>
          )}
        </div>
        <div className="panel-actions">
          <ActionMenu
            label={t("moreActions")}
            items={[
              { id: "refresh", label: t("refreshAll"), onClick: onRefreshAll },
              { id: "csv", label: t("exportCsv"), href: "/api/cases/export.csv" },
              { id: "print", label: t("printReport"), onClick: () => window.print() },
              {
                id: "archived",
                label: archived ? t("showActive") : t("showArchived"),
                onClick: () => setArchived(!archived),
                dividerBefore: true,
              },
              {
                id: "smtp",
                label: t("smtpDrawerTitle"),
                onClick: () => setSmtpOpen(true),
              },
            ]}
          />
          <button type="button" className="btn btn-primary" onClick={onSearch}>
            {t("consultNow")}
          </button>
        </div>
      </div>

      <div className="shelf-tools">
        <input className="filter-input" value={filter} placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")} onChange={(e) => setFilter(e.target.value)} />
        <Combobox
          id="shelf-tag-filter"
          compact
          label={t("myTag")}
          value={tagFilter}
          options={tagOptions}
          placeholder={t("comboboxPlaceholder")}
          emptyLabel={t("allTags")}
          emptyText={t("comboboxEmpty")}
          clearLabel={t("clearTag")}
          onChange={setTagFilter}
        />
      </div>

      {hasActiveFilters && (
        <div className="filter-chips" aria-label={t("clearFilter")}>
          {tagFilter && (
            <button type="button" className="filter-chip" onClick={() => setTagFilter("")}>
              <span>{t("myTag")}: {t(`tag.${tagFilter}` as Key)}</span>
              <span className="filter-chip-x" aria-hidden="true">×</span>
            </button>
          )}
          {archived && (
            <button type="button" className="filter-chip" onClick={() => setArchived(false)}>
              <span>{t("filterArchivedChip")}</span>
              <span className="filter-chip-x" aria-hidden="true">×</span>
            </button>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="empty-shelf">
          <p>{t("shelfEmpty")}</p>
          <button type="button" className="btn btn-primary" onClick={onSearch}>
            {t("consultNow")}
          </button>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="dense-table shelf-table">
            <thead>
              <tr>
                <th>{t("colCase")}</th><th>{t("colClass")}</th><th>{t("colCourt")}</th>
                <th>{t("colLastMove")}</th><th>{t("colTag")}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((saved) => (
                <tr key={saved.id} className="shelf-row" onClick={() => onOpen(saved)}>
                  <td>
                    <span className="case-number">{saved.numeroFormatado}</span>
                    {saved.novidades > 0 && (
                      <span className="badge-new">{t("newMoves", { n: saved.novidades })}</span>
                    )}
                    {saved.archived && <span className="badge-muted">{t("archivedBadge")}</span>}
                  </td>
                  <td>
                    <span className="case-class">{saved.classe || "—"}</span>
                    <span className="case-parties">
                      {saved.partes.map((p) => p.name).join(" × ") || "—"}
                    </span>
                  </td>
                  <td>{saved.tribunalAlias.toUpperCase()}</td>
                  <td>
                    <span className="case-class">{saved.ultimaMovimentacao || "—"}</span>
                    <span className="case-parties">{formatDate(saved.ultimaData, locale)}</span>
                  </td>
                  <td>{saved.tag ? t(`tag.${saved.tag}` as Key) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {smtpOpen && (
        <Drawer title={t("smtpDrawerTitle")} closeLabel={t("close")}
          onClose={() => setSmtpOpen(false)}>
          <div className="drawer-section">
            <div className="smtp-status-row">
              <span className="field-label">{t("smtpStatusLabel")}</span>
              <span className={smtpConfigured ? "status-pill status-pill-ok" : "status-pill status-pill-warn"}>
                <span className="status-dot" aria-hidden="true" />
                {smtpConfigured ? t("smtpStatusOn") : t("smtpStatusOff")}
              </span>
            </div>
            {!smtpConfigured && (
              <>
                <p className="muted">{t("smtpConfigHint")}</p>
                <div className="env-list">
                  <span className="env-list-title">{t("smtpConfigTitle")}</span>
                  <ul>
                    {SMTP_ENV_VARS.map((name) => (
                      <li key={name}><code>{name}</code></li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </div>

          <div className="drawer-section">
            <h3>{t("pendingAlerts")}</h3>
            {pending.length === 0 ? (
              <p className="muted">{t("smtpNoPending")}</p>
            ) : (
              <>
                <p className="muted">{t("pendingAlertsText")}</p>
                <ul className="drawer-alert-list">
                  {pending.map((alert) => {
                    const targetCase = cases.find((c) => c.id === alert.caseId);
                    return (
                      <li key={alert.id} className="drawer-alert-item">
                        <p className="drawer-alert-msg">{alert.message}</p>
                        <div className="drawer-alert-meta">
                          <span>{t("alertPending")} · {formatDateTime(alert.createdAt, locale)}</span>
                          {targetCase && (
                            <button type="button" className="link-btn" onClick={() => {
                              setSmtpOpen(false);
                              onOpen(targetCase);
                            }}>
                              {t("openCase")}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </Drawer>
      )}

      <section className="print-report" aria-hidden="true">
        <h2>{t("reportTitle")}</h2>
        <p>{t("generatedBy")}</p>
        <table>
          <thead>
            <tr><th>{t("colCase")}</th><th>{t("colClass")}</th><th>{t("colCourt")}</th><th>{t("colLastMove")}</th></tr>
          </thead>
          <tbody>
            {cases.map((saved) => (
              <tr key={saved.id}>
                <td>{saved.numeroFormatado}</td>
                <td>{saved.classe}</td>
                <td>{saved.tribunalNome}</td>
                <td>{saved.ultimaMovimentacao} ({formatDate(saved.ultimaData, locale)})</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </section>
  );
}

export function DetailPanel({ t, locale, saved, notify, fail, onChange, onBack, onRemoved }: {
  t: Translate;
  locale: string; saved: SavedCase;
  notify: (text: string, kind?: "ok" | "error") => void;
  fail: (err: unknown) => void; onChange: (saved: SavedCase) => void;
  onBack: () => void; onRemoved: () => void;
}) {
  const [note, setNote] = useState(saved.note);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setNote(saved.note), [saved.id, saved.note]);

  const tagOptions = useMemo(
    () => TAGS.map((tag) => ({ value: tag, label: t(`tag.${tag}` as Key) })),
    [t],
  );

  async function refresh() {
    setBusy(true);
    try {
      const { case: updated, newMovements } = await api.refreshCase(saved.id);
      onChange(updated);
      notify(newMovements > 0 ? t("refreshedNew", { n: newMovements }) : t("refreshedNone"));
    } catch (err) { fail(err); } finally { setBusy(false); }
  }
  async function patch(patchBody: { note?: string; tag?: string; archived?: boolean }, toast: string) {
    try {
      const { case: updated } = await api.patchCase(saved.id, patchBody);
      onChange(updated);
      notify(toast);
    } catch (err) { fail(err); }
  }

  return (
    <section className="panel panel-wide">
      <div className="panel-head">
        <button type="button" className="btn btn-ghost" onClick={onBack}>{t("backToShelf")}</button>
        <div className="panel-actions">
          <span className="muted">{t("lastChecked")}: {formatDateTime(saved.lastCheckedAt, locale)}</span>
          <ActionMenu
            label={t("moreActions")}
            items={[
              { id: "print", label: t("printReport"), onClick: () => window.print() },
              {
                id: "archive",
                label: saved.archived ? t("unarchive") : t("archive"),
                onClick: () => void patch(
                  { archived: !saved.archived },
                  saved.archived ? t("unarchivedToast") : t("archivedToast"),
                ),
              },
              {
                id: "remove",
                label: t("remove"),
                onClick: () => setConfirmRemove(true),
                danger: true,
                dividerBefore: true,
              },
            ]}
          />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={refresh}>
            {busy ? t("consulting") : t("refreshCase")}
          </button>
        </div>
      </div>

      <CoverSheet snapshot={snapshotOf(saved)} t={t} locale={locale} newCount={saved.novidades} />

      <div className="detail-tools">
        <Field label={t("myNote")}>
          <textarea value={note} rows={3} placeholder={t("notePlaceholder")}
            onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="detail-side">
          <Combobox
            id="detail-tag-combobox"
            label={t("myTag")}
            value={saved.tag}
            options={tagOptions}
            placeholder={t("noTag")}
            emptyLabel={t("noTag")}
            emptyText={t("comboboxEmpty")}
            clearLabel={t("clearTag")}
            onChange={(tag) => void patch({ tag }, t("noteSaved"))}
          />
          <button type="button" className="btn btn-ghost"
            onClick={() => void patch({ note }, t("noteSaved"))}>
            {t("saveNote")}
          </button>
        </div>
      </div>

      {confirmRemove && (
        <Modal title={t("removeTitle")} closeLabel={t("cancel")}
          onClose={() => setConfirmRemove(false)}>
          <p>{t("removeText", { numero: saved.numeroFormatado })}</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmRemove(false)}>
              {t("cancel")}
            </button>
            <button type="button" className="btn btn-danger" onClick={async () => {
              try {
                await api.deleteCase(saved.id);
                notify(t("removedToast"));
                onRemoved();
              } catch (err) { fail(err); }
            }}>
              {t("confirmRemove")}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
