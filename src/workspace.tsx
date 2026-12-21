import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  api, type AlertItem, type AppConfig, type Billing, type Client, type Company, type Deadline, type SavedCase, type User,
} from "./api";

export type View = "pauta" | "clients" | "deadlines" | "billing" | "office";

export interface Workspace {
  user: User; company: Company | null; config: AppConfig;
  cases: SavedCase[]; clients: Client[]; deadlines: Deadline[]; alerts: AlertItem[];
  smtpConfigured: boolean; billing: Billing | null; ready: boolean;
  reload: (...parts: ("cases" | "clients" | "deadlines" | "alerts" | "billing")[]) => Promise<void>;
  setCompany: (c: Company) => void;
  setUser: (u: User) => void;
  view: View; go: (v: View) => void;
  selectedId: number | null; selectCase: (id: number | null) => void;
  clientFilter: string; setClientFilter: (v: string) => void;
}

const Ctx = createContext<Workspace | null>(null);
export const useWorkspace = (): Workspace => {
  const v = useContext(Ctx);
  if (!v) throw new Error("Workspace ausente");
  return v;
};

const VIEWS: View[] = ["pauta", "clients", "deadlines", "billing", "office"];
const viewFromHash = (): View => {
  const h = location.hash.replace("#", "") as View;
  return VIEWS.includes(h) ? h : "pauta";
};

export function WorkspaceProvider({ user: initialUser, company: initialCompany, config, children }: {
  user: User; company: Company | null; config: AppConfig; children: ReactNode;
}) {
  const [user, setUser] = useState(initialUser);
  const [company, setCompany] = useState(initialCompany);
  const [cases, setCases] = useState<SavedCase[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [deadlines, setDeadlines] = useState<Deadline[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [smtpConfigured, setSmtp] = useState(config.smtpConfigured);
  const [billing, setBilling] = useState<Billing | null>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>(viewFromHash);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [clientFilter, setClientFilter] = useState("");

  const reload = useCallback(async (...parts: ("cases" | "clients" | "deadlines" | "alerts" | "billing")[]) => {
    const all = parts.length === 0 ? (["cases", "clients", "deadlines", "alerts", "billing"] as const) : parts;
    await Promise.all(all.map(async (part) => {
      if (part === "cases") setCases((await api.cases()).cases);
      if (part === "clients") setClients((await api.clients()).clients);
      if (part === "deadlines") setDeadlines((await api.deadlines()).deadlines);
      if (part === "alerts") {
        const r = await api.alerts();
        setAlerts(r.alerts);
        setSmtp(r.smtpConfigured);
      }
      if (part === "billing") {
        const b = await api.billing();
        setBilling(b);
        setUser((u) => (u.plan === b.plan ? u : { ...u, plan: b.plan }));
      }
    }));
  }, []);

  useEffect(() => { void reload().catch(() => undefined).finally(() => setReady(true)); }, [reload]);
  useEffect(() => {
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = useCallback((v: View) => { location.hash = v; setView(v); }, []);
  const value = useMemo<Workspace>(() => ({
    user, company, config, cases, clients, deadlines, alerts, smtpConfigured, billing, ready, reload,
    setCompany, setUser, view, go, selectedId, selectCase: setSelectedId, clientFilter, setClientFilter,
  }), [user, company, config, cases, clients, deadlines, alerts, smtpConfigured, billing, ready, reload, view, go, selectedId, clientFilter]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
