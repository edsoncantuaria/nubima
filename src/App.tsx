import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type AppConfig, type Company, type User } from "./api";
import { Auth, type AuthMode } from "./Auth";
import { Landing } from "./Landing";
import { Shell } from "./Shell";
import { WorkspaceProvider, useWorkspace } from "./workspace";
import { Pauta } from "./views/Pauta";
import { ClientsView } from "./views/Clients";
import { DeadlinesView } from "./views/Deadlines";
import { BillingView } from "./views/Billing";
import { OfficeView } from "./views/Office";
import { ConfirmProvider } from "./ui/Modal";
import { ToastProvider } from "./ui/Toast";
import { detectLang, I18nContext, localeOf, makeTranslate, type Lang } from "./i18n";

function Views({ onLogout }: { onLogout: () => void }) {
  const { view, company } = useWorkspace();
  if (!company) return <OfficeView setup />;
  return (
    <Shell onLogout={onLogout}>
      {view === "pauta" && <Pauta />}
      {view === "clients" && <ClientsView />}
      {view === "deadlines" && <DeadlinesView />}
      {view === "billing" && <BillingView />}
      {view === "office" && <OfficeView />}
    </Shell>
  );
}

const EMPTY_CONFIG: AppConfig = {
  datajudConfigured: false, smtpConfigured: false, providers: { stripe: false, mercadopago: false }, plans: [],
};

export function App() {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const [boot, setBoot] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [config, setConfig] = useState<AppConfig>(EMPTY_CONFIG);
  const [screen, setScreen] = useState<"landing" | "auth">("landing");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const resetToken = useMemo(() => new URLSearchParams(location.search).get("reset") ?? "", []);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem("nubima.lang", l);
    document.documentElement.lang = localeOf(l);
    setLangState(l);
  }, []);
  const i18n = useMemo(() => ({ lang, locale: localeOf(lang), t: makeTranslate(lang), setLang }), [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = localeOf(lang);
    document.title = `Nubima — ${makeTranslate(lang)("tagline")}`;
  }, [lang]);

  useEffect(() => {
    if (resetToken) { setScreen("auth"); setAuthMode("reset"); }
    void Promise.all([api.config().catch(() => EMPTY_CONFIG), api.me().catch(() => ({ user: null, company: null }))])
      .then(([cfg, me]) => { setConfig(cfg); setUser(me.user); setCompany(me.company); })
      .finally(() => setBoot(true));
  }, [resetToken]);

  const logout = async () => {
    await api.logout().catch(() => undefined);
    setUser(null);
    setCompany(null);
    setScreen("landing");
    setAuthMode("login");
    location.hash = "";
  };
  const openAuth = (mode: AuthMode) => { setAuthMode(mode); setScreen("auth"); };

  if (!boot) return null;
  return (
    <I18nContext.Provider value={i18n}>
      <ToastProvider>
        <ConfirmProvider>
          {user ? (
            <WorkspaceProvider key={user.id} user={user} company={company} config={config}>
              <Views onLogout={() => void logout()} />
            </WorkspaceProvider>
          ) : screen === "auth" ? (
            <Auth mode={authMode} setMode={setAuthMode} resetToken={resetToken}
              onAuthed={async (u) => { const m = await api.me(); setCompany(m.company); setUser(u); }}
              onBack={() => setScreen("landing")} />
          ) : (
            <Landing config={config} onStart={() => openAuth("register")} onEnter={() => openAuth("login")} />
          )}
        </ConfirmProvider>
      </ToastProvider>
    </I18nContext.Provider>
  );
}
