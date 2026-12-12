import type { CaseSnapshot, Movement, Party, Plan } from "../shared/core";

export interface User { id: number; name: string; email: string; plan: string }
export interface Company { id: number; name: string; document: string; hasLogo: boolean }
export interface SavedCase {
  id: number; numero: string; numeroFormatado: string; tribunalAlias: string; tribunalNome: string;
  classe: string; assuntos: string[]; orgaoJulgador: string; dataAjuizamento: string; grau: string;
  formato: string; sistema: string; nivelSigilo: number; partes: Party[]; movimentos: Movement[];
  ultimaMovimentacao: string; ultimaData: string; novidades: number; tag: string; note: string;
  archived: boolean; lastCheckedAt: string; createdAt: string; updatedAt: string;
}
export interface AlertItem { id: number; caseId: number; message: string; status: string; createdAt: string; sentAt: string | null }
export interface AppConfig {
  datajudConfigured: boolean; smtpConfigured: boolean;
  providers: { stripe: boolean; mercadopago: boolean }; plans: Plan[];
}
export interface Subscription {
  id: number; plan: string; status: string; provider: string; installments: number;
  totalCents: number; paidCents: number; createdAt: string;
}
export interface Payment {
  id: number; subscriptionId: number; amountCents: number; status: string; provider: string;
  providerRef: string; createdAt: string; paidAt: string | null;
}
export interface Billing {
  plan: string; providers: { stripe: boolean; mercadopago: boolean };
  subscriptions: Subscription[]; payments: Payment[];
}

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: init.body instanceof FormData
      ? init.headers
      : { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(text) as Record<string, unknown>; } catch { body = {}; }
  if (!res.ok) throw new ApiError(typeof body["error"] === "string" ? body["error"] : "network-error");
  return body as T;
}

const post = <T>(path: string, body: unknown): Promise<T> =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) });

export const api = {
  config: () => request<AppConfig>("/api/config"),
  me: () => request<{ user: User | null; company: Company | null }>("/api/auth/me"),
  register: (name: string, email: string, password: string) =>
    post<{ user: User }>("/api/auth/register", { name, email, password }),
  login: (email: string, password: string) => post<{ user: User }>("/api/auth/login", { email, password }),
  logout: () => post<{ ok: boolean }>("/api/auth/logout", {}),
  forgot: (email: string) => post<{ ok: boolean }>("/api/auth/forgot", { email }),
  reset: (token: string, password: string) => post<{ ok: boolean }>("/api/auth/reset", { token, password }),
  createCompany: (form: FormData) =>
    request<{ company: Company }>("/api/companies", { method: "POST", body: form }),
  updateCompany: (id: number, form: FormData) =>
    request<{ company: Company }>(`/api/companies/${id}`, { method: "PUT", body: form }),
  searchCase: (numero: string) =>
    post<{ case: CaseSnapshot; savedId: number | null }>("/api/cases/search", { numero }),
  saveCase: (numero: string) =>
    post<{ case: SavedCase; alreadySaved?: boolean }>("/api/cases", { numero }),
  listCases: (archived: boolean) =>
    request<{ cases: SavedCase[] }>(`/api/cases?archived=${archived ? 1 : 0}`),
  getCase: (id: number) => request<{ case: SavedCase }>(`/api/cases/${id}`),
  refreshCase: (id: number) =>
    post<{ case: SavedCase; newMovements: number }>(`/api/cases/${id}/refresh`, {}),
  refreshAll: () =>
    post<{ checked: number; newMovements: number; failures: string[] }>("/api/cases/refresh-all", {}),
  patchCase: (id: number, patch: { note?: string; tag?: string; archived?: boolean }) =>
    request<{ case: SavedCase }>(`/api/cases/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteCase: (id: number) => request<{ ok: boolean }>(`/api/cases/${id}`, { method: "DELETE" }),
  alerts: () => request<{ alerts: AlertItem[]; smtpConfigured: boolean }>("/api/alerts"),
  billing: () => request<Billing>("/api/billing"),
  checkout: (plan: string, provider: string, installments: number, amountCents: number) =>
    post<{ url: string; amountCents: number; remainingCents: number }>(
      "/api/billing/checkout", { plan, provider, installments, amountCents }),
};
