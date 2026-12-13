import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { formatCnj, isValidCnj, type CaseSnapshot } from "../shared/core";
import {
  api, ApiError, type AlertItem, type AppConfig, type Company, type SavedCase, type User,
} from "./api";
import {
  errorKey, LANGS, localeOf, translate, type Key, type Lang, type Translate,
} from "./i18n";
import { Field, InfoTip, BrandMark, Toasts, type Toast } from "./components";
import { LanguagePicker } from "./LanguagePicker";
import { CoverSheet } from "./Cover";
import { DetailPanel, ShelfPanel } from "./Shelf";
import { Landing } from "./Landing";
import { AuthPanel, type AuthMode } from "./Auth";
import { BillingPanel, OfficePanel } from "./Panels";

type View = "landing" | "auth" | "shelf" | "search" | "detail" | "billing" | "office";

export function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem("dozra-lang");
    return saved === "en" || saved === "es" ? saved : "pt";
  });
  const locale = localeOf(lang);
  const t = useCallback(
    (key: Key, params?: Record<string, string | number>) => translate(lang, key, params),
    [lang],
  );
  const [view, setView] = useState<View>("landing");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [resetToken] = useState(() => new URLSearchParams(location.search).get("reset") ?? "");
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [cases, setCases] = useState<SavedCase[]>([]);
  const [archived, setArchived] = useState(false);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [selected, setSelected] = useState<SavedCase | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const notify = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 5200);
  }, []);

  const fail = useCallback((err: unknown) => {
    notify(t(errorKey(err instanceof ApiError ? err.code : "generic")), "error");
  }, [notify, t]);

  useEffect(() => {
    localStorage.setItem("dozra-lang", lang);
    document.documentElement.lang = locale;
  }, [lang, locale]);

  useEffect(() => {
    api.config().then(setConfig).catch(() => setConfig(null));
    if (resetToken) {
      setAuthMode("reset");
      setView("auth");
      return;
    }
    api.me().then(({ user: me, company: co }) => {
      if (!me) { setView("landing"); return; }
      setUser(me);
      setCompany(co);
      setView(co ? "shelf" : "office");
    }).catch(() => setView("landing"));
  }, [resetToken]);

  const loadCases = useCallback(async (arch: boolean) => {
    try {
      const { cases: list } = await api.listCases(arch);
      setCases(list);
      const alertData = await api.alerts();
      setAlerts(alertData.alerts);
      setSmtpConfigured(alertData.smtpConfigured);
    } catch (err) {
      fail(err);
    }
  }, [fail]);

  useEffect(() => {
    if (user && view === "shelf") void loadCases(archived);
  }, [user, view, archived, loadCases]);

  function onAuthed(me: User) {
    setUser(me);
    api.me().then(({ company: co }) => {
      setCompany(co);
      setView(co ? "shelf" : "office");
    }).catch(() => setView("office"));
  }

  async function logout() {
    await api.logout().catch(() => undefined);
    setUser(null);
    setCompany(null);
    setSelected(null);
    setView("landing");
  }

  if (!user) {
    return (
      <>
        {view === "auth" ? (
          <AuthPanel t={t} lang={lang} onLang={setLang} mode={authMode}
            setMode={setAuthMode} resetToken={resetToken} onAuthed={onAuthed} notify={notify} />
        ) : (
          <Landing t={t} lang={lang} locale={locale} onLang={setLang}
            onStart={() => { setAuthMode("register"); setView("auth"); }}
            onEnter={() => { setAuthMode("login"); setView("auth"); }} />
        )}
        <Toasts toasts={toasts} />
      </>
    );
  }

  const navItems: { view: View; label: string; icon: ReactNode }[] = [
    { view: "shelf", label: t("navShelf"), icon: <IconShelf /> },
    { view: "search", label: t("navSearch"), icon: <IconSearch /> },
    { view: "billing", label: t("navBilling"), icon: <IconBilling /> },
    { view: "office", label: t("navOffice"), icon: <IconOffice /> },
  ];
  const activeNav = view === "detail" ? "shelf" : view;

  return (
    <div className="app-shell">
      <aside className="shelf-rail">
        <div className="rail-brand">
          {company?.hasLogo ? (
            <img className="rail-logo" src={`/api/companies/${company.id}/logo`} alt={company.name} />
          ) : (
            <BrandMark label="DZ" small />
          )}
          <div className="rail-brand-text">
            <strong>Dozra</strong>
            <span>{company?.name ?? user.name}</span>
          </div>
        </div>
        <nav className="rail-nav" aria-label={t("navShelf")}>
          {navItems.map((item) => (
            <button key={item.view} type="button"
              className={activeNav === item.view ? "rail-link is-active" : "rail-link"}
              aria-current={activeNav === item.view ? "page" : undefined}
              onClick={() => setView(item.view)}>
              <span className="rail-icon" aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <LanguagePicker align="start" label={t("language")} value={lang}
            options={LANGS.map((l) => ({ value: l.id, code: l.id.toUpperCase(), name: l.label }))}
            onChange={(v) => setLang(v as Lang)} />
          <p className="rail-user">{user.name}<span>{user.email}</span></p>
          <button type="button" className="btn btn-ghost" onClick={logout}>
            {t("logout")}
          </button>
        </div>
      </aside>

      <main className="app-main">
        {view === "office" && (
          <OfficePanel t={t} company={company} first={!company} notify={notify}
            onSaved={(co) => { setCompany(co); if (!company) setView("shelf"); }} />
        )}
        {view === "billing" && (
          <BillingPanel t={t} locale={locale} user={user} notify={notify} />
        )}
        {view === "search" && (
          <SearchPanel t={t} locale={locale} config={config} notify={notify} fail={fail}
            onSaved={(saved) => { setSelected(saved); setView("detail"); }} />
        )}
        {view === "shelf" && (
          <ShelfPanel t={t} locale={locale} cases={cases} archived={archived}
            setArchived={setArchived} alerts={alerts}
            smtpConfigured={config?.smtpConfigured ?? smtpConfigured}
            onOpen={(saved) => {
              api.getCase(saved.id).then(({ case: fresh }) => {
                setSelected(fresh);
                setView("detail");
              }).catch(fail);
            }}
            onSearch={() => setView("search")}
            onRefreshAll={async () => {
              try {
                const result = await api.refreshAll();
                notify(result.newMovements > 0
                  ? t("refreshedNew", { n: result.newMovements })
                  : t("refreshedNone"));
                await loadCases(archived);
              } catch (err) { fail(err); }
            }} />
        )}
        {view === "detail" && selected && (
          <DetailPanel t={t} locale={locale} saved={selected} notify={notify} fail={fail}
            onChange={setSelected}
            onBack={() => setView("shelf")}
            onRemoved={() => { setSelected(null); setView("shelf"); }} />
        )}
      </main>

      <nav className="bottom-bar" aria-label={t("navShelf")}>
        {navItems.map((item) => (
          <button key={item.view} type="button"
            className={activeNav === item.view ? "bottom-link is-active" : "bottom-link"}
            aria-current={activeNav === item.view ? "page" : undefined}
            onClick={() => setView(item.view)}>
            <span aria-hidden="true">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
      <Toasts toasts={toasts} />
    </div>
  );
}

function SearchPanel({ t, locale, config, notify, fail, onSaved }: {
  t: Translate;
  locale: string; config: AppConfig | null;
  notify: (text: string, kind?: "ok" | "error") => void;
  fail: (err: unknown) => void; onSaved: (saved: SavedCase) => void;
}) {
  const [numero, setNumero] = useState("");
  const [preview, setPreview] = useState<CaseSnapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = isValidCnj(numero);

  async function consult() {
    setBusy(true);
    try {
      const { case: found } = await api.searchCase(numero);
      setPreview(found);
    } catch (err) {
      setPreview(null);
      fail(err);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setBusy(true);
    try {
      const { case: saved, alreadySaved } = await api.saveCase(numero);
      notify(alreadySaved ? t("alreadySaved") : t("savedToast"));
      onSaved(saved);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h1>{t("searchTitle")}</h1>
      <p className="panel-intro">{t("searchText")}</p>
      {config && !config.datajudConfigured && (
        <p className="notice notice-warn" role="status">{t("datajudMissing")}</p>
      )}
      <div className="search-row">
        <Field label={t("cnjLabel")}>
          <span className="cnj-input-wrap">
            <input className="cnj-input" value={numero} inputMode="numeric"
              placeholder="NNNNNNN-DD.AAAA.J.TR.OOOO"
              aria-invalid={numero.length > 0 && !valid}
              onChange={(e) => setNumero(formatCnj(e.target.value))} />
            <InfoTip text={t("cnjInfo")} label={t("aboutCnj")} />
          </span>
        </Field>
        <button type="button" className="btn btn-primary" disabled={!valid || busy} onClick={consult}>
          {busy ? t("consulting") : t("consult")}
        </button>
      </div>
      {preview && (
        <>
          <CoverSheet snapshot={preview} t={t} locale={locale} />
          <button type="button" className="btn btn-primary btn-large" disabled={busy} onClick={save}>
            {t("saveToShelf")}
          </button>
        </>
      )}
    </section>
  );
}


function iconProps() {
  return {
    width: 16, height: 16, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 1.8,
    strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
}
function IconShelf() {
  return (
    <svg {...iconProps()}>
      <path d="M4 5a1 1 0 0 1 1-1h3v16H5a1 1 0 0 1-1-1z" />
      <path d="M11 4h3v16h-3z" />
      <path d="m17.5 4.6 2.9.8-4 15.5-2.9-.8z" />
    </svg>
  );
}
function IconSearch() {
  return (
    <svg {...iconProps()}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.8-3.8" />
    </svg>
  );
}
function IconBilling() {
  return (
    <svg {...iconProps()}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 10h18" />
    </svg>
  );
}
function IconOffice() {
  return (
    <svg {...iconProps()}>
      <path d="M4 21h16" />
      <path d="M6 21v-9M10 21v-9M14 21v-9M18 21v-9" />
      <path d="m12 3 9 5H3z" />
    </svg>
  );
}
