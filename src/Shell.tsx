import { useEffect, useState, type ReactNode } from "react";
import { CalendarClock, Gavel, LogOut, PanelLeftClose, PanelLeftOpen, Building2, Users, Wallet } from "lucide-react";
import { Logo, LogoMark } from "./Brand";
import { LanguagePicker } from "./LanguagePicker";
import { IconButton } from "./ui/Inputs";
import { useI18n, type Key } from "./i18n";
import { useWorkspace, type View } from "./workspace";

const NAV: { view: View; key: Key; icon: typeof Gavel }[] = [
  { view: "pauta", key: "navPauta", icon: Gavel },
  { view: "clients", key: "navClients", icon: Users },
  { view: "deadlines", key: "navDeadlines", icon: CalendarClock },
  { view: "billing", key: "navBilling", icon: Wallet },
  { view: "office", key: "navOffice", icon: Building2 },
];

export function Shell({ onLogout, children }: { onLogout: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const { view, go, company } = useWorkspace();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("nubima.nav") === "collapsed");
  useEffect(() => { localStorage.setItem("nubima.nav", collapsed ? "collapsed" : "open"); }, [collapsed]);

  return (
    <div className={collapsed ? "shell is-collapsed" : "shell"}>
      <a className="skip" href="#main">{t("skip")}</a>
      <aside className="sidebar">
        <div className="side-brand">{collapsed ? <LogoMark /> : <Logo onDark />}</div>
        <nav className="side-nav" aria-label={t("mainNav")}>
          {NAV.map(({ view: v, key, icon: Icon }) => (
            <span className="tip-host tip-right" key={v}>
              <button type="button" className={view === v ? "nav-item is-active" : "nav-item"}
                aria-current={view === v ? "page" : undefined} aria-label={t(key)} onClick={() => go(v)}>
                <Icon size={19} aria-hidden="true" />
                <span className="nav-label">{t(key)}</span>
              </button>
              {collapsed && <span className="tip" aria-hidden="true">{t(key)}</span>}
            </span>
          ))}
        </nav>
        <div className="side-foot">
          {company && !collapsed && <p className="side-office">{company.name}</p>}
          <LanguagePicker compact={collapsed} />
          <span className="tip-host tip-right">
            <button type="button" className="nav-item" onClick={onLogout} aria-label={t("logout")}>
              <LogOut size={19} aria-hidden="true" /><span className="nav-label">{t("logout")}</span>
            </button>
            {collapsed && <span className="tip" aria-hidden="true">{t("logout")}</span>}
          </span>
          <IconButton className="side-toggle" label={collapsed ? t("menuExpand") : t("menuCollapse")}
            icon={collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
            onClick={() => setCollapsed((v) => !v)} />
        </div>
      </aside>
      <main className="main" id="main" tabIndex={-1}>{children}</main>
      <nav className="bottom-nav" aria-label={t("mainNav")}>
        {NAV.map(({ view: v, key, icon: Icon }) => (
          <button key={v} type="button" className={view === v ? "bn-item is-active" : "bn-item"}
            aria-current={view === v ? "page" : undefined} onClick={() => go(v)}>
            <Icon size={20} aria-hidden="true" /><span>{t(key)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
