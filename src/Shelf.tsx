import { useEffect, useMemo, useState } from "react";
import { TAGS, type CaseSnapshot } from "../shared/core";
import { api, type AlertItem, type SavedCase } from "./api";
import type { Key, Translate } from "./i18n";
import { Field, Modal, Picker, Seal } from "./components";
import { CoverSheet, formatDate, formatDateTime } from "./Cover";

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

export function ShelfPanel({ t, locale, cases, archived, setArchived, alerts, onOpen, onSearch, onRefreshAll }: {
  t: Translate;
  locale: string; cases: SavedCase[]; archived: boolean;
  setArchived: (v: boolean) => void; alerts: AlertItem[];
  onOpen: (saved: SavedCase) => void; onSearch: () => void; onRefreshAll: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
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

  return (
    <section className="panel panel-wide">
      <div className="panel-head">
        <h1>{t("shelfTitle")}</h1>
        <div className="panel-actions">
          <button type="button" className="btn btn-ghost" onClick={onRefreshAll}>
            {t("refreshAll")}
          </button>
          <a className="btn btn-ghost" href="/api/cases/export.csv">{t("exportCsv")}</a>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            {t("printReport")}
          </button>
          <button type="button" className="btn btn-seal" onClick={onSearch}>
            {t("consultNow")}
          </button>
        </div>
      </div>

      {pending.length > 0 && (
        <div className="notice notice-warn" role="status">
          <strong>{t("pendingAlerts")}</strong>
          <p>{t("pendingAlertsText")}</p>
          <ul className="alert-list">
            {pending.slice(0, 5).map((alert) => (
              <li key={alert.id}>
                {alert.message} — {t("alertPending")} · {formatDateTime(alert.createdAt, locale)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="shelf-tools">
        <input className="filter-input" value={filter} placeholder={t("filterPlaceholder")}
          aria-label={t("filterPlaceholder")} onChange={(e) => setFilter(e.target.value)} />
        <Picker compact label={t("myTag")} value={tagFilter}
          options={[
            { value: "", label: t("allTags") },
            ...TAGS.map((tag) => ({ value: tag, label: t(`tag.${tag}` as Key) })),
          ]}
          onChange={setTagFilter} />
        <button type="button" className="btn btn-ghost" onClick={() => setArchived(!archived)}>
          {archived ? t("showActive") : t("showArchived")}
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="empty-shelf">
          <Seal label="DZ" />
          <p>{t("shelfEmpty")}</p>
          <button type="button" className="btn btn-seal" onClick={onSearch}>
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
          <button type="button" className="btn btn-seal" disabled={busy} onClick={refresh}>
            {busy ? t("consulting") : t("refreshCase")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            {t("printReport")}
          </button>
        </div>
      </div>

      <CoverSheet snapshot={snapshotOf(saved)} t={t} locale={locale} />

      <div className="detail-tools">
        <Field label={t("myNote")}>
          <textarea value={note} rows={3} placeholder={t("notePlaceholder")}
            onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="detail-side">
          <Picker label={t("myTag")} value={saved.tag}
            options={[
              { value: "", label: t("noTag") },
              ...TAGS.map((tag) => ({ value: tag, label: t(`tag.${tag}` as Key) })),
            ]}
            onChange={(tag) => void patch({ tag }, t("noteSaved"))} />
          <button type="button" className="btn btn-seal"
            onClick={() => void patch({ note }, t("noteSaved"))}>
            {t("saveNote")}
          </button>
          <button type="button" className="btn btn-ghost"
            onClick={() => void patch(
              { archived: !saved.archived },
              saved.archived ? t("unarchivedToast") : t("archivedToast"),
            )}>
            {saved.archived ? t("unarchive") : t("archive")}
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmRemove(true)}>
            {t("remove")}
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
