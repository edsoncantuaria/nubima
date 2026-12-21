import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Download, FileJson, Gavel, PanelLeftClose, PanelLeftOpen, Plus, Printer, RefreshCw, Search, SlidersHorizontal, UsersRound, X } from "lucide-react";
import { api, ApiError, type SavedCase } from "../api";
import { TAGS } from "../../shared/core";
import { Avatar, Button, IconButton } from "../ui/Inputs";
import { Combobox } from "../ui/Combobox";
import { Menu } from "../ui/Menu";
import { Modal } from "../ui/Modal";
import { useToast } from "../ui/Toast";
import { daysUntil, formatDate, todayYmd } from "../format";
import { errorKey, useI18n, type Key } from "../i18n";
import { useWorkspace } from "../workspace";
import { AlertsDrawer } from "./AlertsDrawer";
import { CaseDetail } from "./CaseDetail";
import { clientPhotoUrl, ClientDrawer } from "./ClientDrawer";
import { EmptyState, PageHead } from "./Common";
import { ConsultModal } from "./ConsultModal";
import { ReportModal } from "./Report";

type Scope = "active" | "archived" | "all";

export function Pauta() {
  const { t } = useI18n();
  const notify = useToast();
  const { cases, clients, deadlines, alerts, selectedId, selectCase, reload, clientFilter, setClientFilter, go } = useWorkspace();
  const [query, setQuery] = useState("");
  const [court, setCourt] = useState("");
  const [tag, setTag] = useState("");
  const [scope, setScope] = useState<Scope>("active");
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("nubima.list") === "collapsed");
  const [consult, setConsult] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [report, setReport] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fresh, setFresh] = useState<Record<number, number>>({});
  const seen = useRef(new Set<number>());

  useEffect(() => { localStorage.setItem("nubima.list", collapsed ? "collapsed" : "open"); }, [collapsed]);

  const courts = useMemo(() => [...new Set(cases.map((c) => c.tribunalAlias))].sort(), [cases]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
      if (scope === "active" && c.archived) return false;
      if (scope === "archived" && !c.archived) return false;
      if (clientFilter && String(c.clientId ?? "") !== clientFilter) return false;
      if (court && c.tribunalAlias !== court) return false;
      if (tag && c.tag !== tag) return false;
      return !q || `${c.numeroFormatado} ${c.numero} ${c.clientName} ${c.classe} ${c.tribunalAlias}`.toLowerCase().includes(q);
    });
  }, [cases, query, scope, clientFilter, court, tag]);

  const selected = cases.find((c) => c.id === selectedId) ?? null;
  const open = (id: number | null) => {
    selectCase(id);
    if (id === null) return;
    const item = cases.find((c) => c.id === id);
    if (item && item.novidades > 0 && !seen.current.has(id)) {
      seen.current.add(id);
      setFresh((f) => ({ ...f, [id]: item.novidades }));
      void api.getCase(id).then(() => reload("cases")).catch(() => undefined);
    }
  };

  useEffect(() => {
    if (selectedId !== null && !cases.some((c) => c.id === selectedId)) selectCase(null);
    if (selectedId === null && filtered[0] && window.matchMedia("(min-width: 960px)").matches) open(filtered[0].id);
  }, [filtered, selectedId, cases]);

  const today = todayYmd();
  const newCount = cases.filter((c) => !c.archived && c.novidades > 0).length;
  const overdue = deadlines.filter((d) => d.status === "open" && d.dueDate < today).length;
  const pendingAlerts = alerts.filter((a) => !a.resolved).length;
  const hasFilters = Boolean(query || court || tag || clientFilter || scope !== "active");
  const clear = () => { setQuery(""); setCourt(""); setTag(""); setScope("active"); setClientFilter(""); };
  const noCases = cases.length === 0;

  const refreshAll = async () => {
    setBusy(true);
    try {
      const r = await api.refreshAll();
      await reload("cases", "alerts");
      if (r.failures.length > 0 && r.checked === 0) {
        notify({ kind: "error", text: t(errorKey(r.failures[0] ?? "datajud-unavailable")) });
      } else if (r.failures.length > 0) {
        notify({ text: t("refreshedPartial", { ok: r.checked, bad: r.failures.length, reason: t(errorKey(r.failures[0] ?? "")) }) });
      } else {
        notify({ text: r.newMovements > 0 ? t("refreshedNew", { n: r.newMovements }) : t("refreshedNone") });
      }
    } catch (e) {
      notify({ kind: "error", text: t(errorKey(e instanceof ApiError ? e.code : "network-error")) });
    } finally {
      setBusy(false);
    }
  };

  const clientOptions = [{ value: "", label: t("all") }, ...clients.map((c) => ({ value: String(c.id), label: c.name }))];
  const courtOptions = [{ value: "", label: t("all") }, ...courts.map((c) => ({ value: c, label: c.toUpperCase() }))];
  const tagOptions = [{ value: "", label: t("all") }, ...TAGS.map((x) => ({ value: x, label: t(`tag.${x}` as Key) }))];
  const scopeOptions = [
    { value: "active", label: t("scopeActive") }, { value: "archived", label: t("scopeArchived") }, { value: "all", label: t("scopeAll") },
  ];

  const filterDefs = [
    { key: "client", label: t("filterClient"), value: clientFilter, initial: "", options: clientOptions, set: setClientFilter, searchable: true },
    { key: "court", label: t("filterCourt"), value: court, initial: "", options: courtOptions, set: setCourt },
    { key: "tag", label: t("filterTag"), value: tag, initial: "", options: tagOptions, set: setTag },
    { key: "scope", label: t("filterScope"), value: scope, initial: "active", options: scopeOptions, set: (v: string) => setScope(v as Scope) },
  ];
  const chips = filterDefs.filter((f) => f.value !== f.initial);

  return (
    <section className={`pauta${selected ? " has-detail" : ""}${collapsed ? " list-collapsed" : ""}`} aria-labelledby="page-title">
      <PageHead title={t("pautaTitle")} id="page-title" actions={<>
        <Button icon={<RefreshCw size={16} aria-hidden="true" className={busy ? "spin" : ""} />} busy={busy} disabled={noCases}
          onClick={() => void refreshAll()}>{busy ? t("refreshing") : t("refreshAll")}</Button>
        <IconButton label={t("alertsTitle")} icon={<Bell size={18} aria-hidden="true" />} onClick={() => setAlertsOpen(true)} />
        <Menu label={t("more")} items={[
          { label: t("exportCsv"), icon: <Download size={16} aria-hidden="true" />, onSelect: () => window.location.assign("/api/cases/export.csv") },
          { label: t("exportBackup"), icon: <FileJson size={16} aria-hidden="true" />, onSelect: () => window.location.assign("/api/account/export.json") },
          { label: t("printReport"), icon: <Printer size={16} aria-hidden="true" />, onSelect: () => setReport(true) },
        ]} />
        <Button variant={noCases ? "quiet" : "primary"} icon={<Plus size={17} aria-hidden="true" />} onClick={() => setConsult(true)}>{t("consult")}</Button>
      </>} />

      {(newCount > 0 || overdue > 0 || pendingAlerts > 0) && (
        <div className="exceptions" role="region" aria-label={t("alertsTitle")}>
          {newCount > 0 && <div className="exc exc-new"><span>{t("excNew", { n: newCount })}</span>
            <button type="button" className="link" onClick={() => { clear(); const c = cases.find((x) => !x.archived && x.novidades > 0); if (c) open(c.id); }}>{t("excViewCases")}</button></div>}
          {overdue > 0 && <div className="exc exc-late"><span>{t("excOverdue", { n: overdue })}</span>
            <button type="button" className="link" onClick={() => go("deadlines")}>{t("excViewDeadlines")}</button></div>}
          {pendingAlerts > 0 && <div className="exc exc-new"><span>{t("excAlerts", { n: pendingAlerts })}</span>
            <button type="button" className="link" onClick={() => setAlertsOpen(true)}>{t("excViewAlerts")}</button></div>}
        </div>
      )}

      {noCases ? (
        <EmptyState icon={<Gavel size={28} aria-hidden="true" />} title={t("emptyTitle")} text={t("emptyText")}
          action={<div className="onboarding">
            <ol className="steps">
              <li className="is-done">{t("onbStep1")}</li>
              <li className={clients.length ? "is-done" : ""}>{t("onbStep2")}{!clients.length && (
                <Button icon={<UsersRound size={16} aria-hidden="true" />} onClick={() => setNewClient(true)}>{t("onbStep2Cta")}</Button>)}</li>
              <li>{t("onbStep3")}<Button variant="primary" icon={<Plus size={17} aria-hidden="true" />} onClick={() => setConsult(true)}>{t("consult")}</Button></li>
            </ol>
          </div>} />
      ) : (
        <div className="pauta-body">
          <div className="pauta-list">
            <div className="filters">
              <div className="list-head">
                <div className="search-box">
                  <Search size={17} aria-hidden="true" />
                  <input className="search-input" aria-label={t("searchCases")} placeholder={t("searchHint")}
                    value={query} onChange={(e) => setQuery(e.target.value)} />
                </div>
                <Button className="filters-open" icon={<SlidersHorizontal size={16} aria-hidden="true" />}
                  aria-haspopup="dialog" onClick={() => setFiltersOpen(true)}>{t("filters")}</Button>
                <IconButton host={`list-toggle only-wide${collapsed ? " tip-right" : ""}`}
                  label={collapsed ? t("listExpand") : t("listCollapse")} aria-expanded={!collapsed}
                  icon={collapsed ? <PanelLeftOpen size={18} aria-hidden="true" /> : <PanelLeftClose size={18} aria-hidden="true" />}
                  onClick={() => setCollapsed((v) => !v)} />
              </div>
              {hasFilters && (
                <div className="filter-chips">
                  {chips.map((f) => {
                    const text = `${f.label}: ${f.options.find((o) => o.value === f.value)?.label ?? f.value}`;
                    return (
                      <button type="button" key={f.key} className="filter-chip" aria-label={t("removeFilter", { filter: text })}
                        onClick={() => f.set(f.initial)}>
                        <span>{text}</span><X size={14} aria-hidden="true" />
                      </button>
                    );
                  })}
                  <button type="button" className="link" onClick={clear}>{t("clearFilters")}</button>
                </div>
              )}
            </div>
            <ul className="case-list" aria-label={t("listLabel")}>
              {filtered.map((c) => <CaseItem key={c.id} item={c} active={c.id === selectedId} onOpen={() => open(c.id)} />)}
              {filtered.length === 0 && <li className="muted case-none">{t("noResults")}</li>}
            </ul>
          </div>
          <div className="pauta-detail">
            {selected
              ? <CaseDetail key={selected.id} item={selected} fresh={fresh[selected.id] ?? 0}
                  onFresh={(n) => setFresh((f) => ({ ...f, [selected.id]: n }))} onBack={() => selectCase(null)} />
              : <p className="muted detail-empty">{t("selectCase")}</p>}
          </div>
        </div>
      )}
      {consult && <ConsultModal onClose={() => setConsult(false)} onTracked={(id) => { setClientFilter(""); setScope("active"); selectCase(id); }} />}
      {alertsOpen && <AlertsDrawer onClose={() => setAlertsOpen(false)} />}
      {filtersOpen && (
        <Modal title={t("filters")} variant="drawer" onClose={() => setFiltersOpen(false)}
          footer={<>
            <Button disabled={!hasFilters} onClick={clear}>{t("clearFilters")}</Button>
            <Button variant="primary" onClick={() => setFiltersOpen(false)}>{t("showResults", { n: filtered.length })}</Button>
          </>}>
          <div className="filter-fields">
            {filterDefs.map((f) => (
              <Combobox key={f.key} label={f.label} value={f.value} options={f.options} searchable={f.searchable} onChange={f.set} />
            ))}
          </div>
        </Modal>
      )}
      {report && <ReportModal onClose={() => setReport(false)} />}
      {newClient && <ClientDrawer onClose={() => setNewClient(false)} />}
    </section>
  );
}

function CaseItem({ item, active, onOpen }: { item: SavedCase; active: boolean; onOpen: () => void }) {
  const { t, locale } = useI18n();
  const { clients } = useWorkspace();
  const client = clients.find((c) => c.id === item.clientId);
  const dl = item.nextDeadline;
  const days = dl ? daysUntil(dl.dueDate) : null;
  return (
    <li>
      <button type="button" className={`case-item${active ? " is-active" : ""}${item.archived ? " is-archived" : ""}`}
        aria-current={active ? "true" : undefined} onClick={onOpen}>
        <Avatar name={item.clientName || "?"} src={client?.hasPhoto ? clientPhotoUrl(client) : null} size={34} />
        <span className="case-main">
          <span className="case-top"><span className="mono case-cnj">{item.numeroFormatado}</span>
            <span className="court-tag">{item.tribunalAlias.toUpperCase()}</span></span>
          <span className="case-client">{item.clientName || t("noClient")}</span>
          <span className="case-last muted">{item.ultimaMovimentacao
            ? `${item.ultimaMovimentacao} · ${formatDate(item.ultimaData, locale)}` : t("noMove")}</span>
          <span className="case-flags">
            {item.novidades > 0 && <span className="pill pill-soon">{t("newBadge")}</span>}
            {dl && days !== null && <span className={`pill ${days < 0 ? "pill-late" : days === 0 ? "pill-today" : "pill-calm"}`}>{formatDate(dl.dueDate, locale)}</span>}
            {item.tag && <span className="pill pill-tag">{t(`tag.${item.tag}` as Key)}</span>}
          </span>
        </span>
      </button>
    </li>
  );
}
