import type { CaseSnapshot, Movement, Party, Plan } from "../shared/core";

export interface User { id: number; name: string; email: string; plan: string }
export interface Company { id: number; name: string; document: string; hasLogo: boolean }
export interface Client {
  id: number; name: string; contact: string; document: string; notes: string;
  hasPhoto: boolean; caseCount: number; createdAt: string; updatedAt: string;
}
export interface NextDeadline { id: number; title: string; dueDate: string }
export interface SavedCase {
  id: number; clientId: number | null; clientName: string; clientHasPhoto: boolean;
  nextDeadline: NextDeadline | null;
  numero: string; numeroFormatado: string; tribunalAlias: string; tribunalNome: string;
  classe: string; assuntos: string[]; orgaoJulgador: string; dataAjuizamento: string; grau: string;
  formato: string; sistema: string; nivelSigilo: number; partes: Party[]; movimentos: Movement[];
  ultimaMovimentacao: string; ultimaData: string; novidades: number; tag: string; note: string;
  archived: boolean; lastCheckedAt: string; createdAt: string; updatedAt: string;
}
export type DeadlineStatus = "open" | "done" | "canceled";
export interface Deadline {
  id: number; caseId: number; caseNumeroFormatado: string; tribunalAlias: string; caseClasse: string;
  clientId: number | null; clientName: string; alertId: number | null; title: string; dueDate: string;
  kind: string; status: DeadlineStatus; notes: string; completedAt: string | null;
  canceledAt: string | null; createdAt: string; updatedAt: string;
}
export interface AlertItem {
  id: number; caseId: number; message: string; status: string; createdAt: string;
  sentAt: string | null; resolvedAt: string | null; resolved: boolean;
}
export interface AppConfig {
  datajudConfigured: boolean; smtpConfigured: boolean;
  providers: { stripe: boolean; mercadopago: boolean }; plans: Plan[];
}
export interface Subscription {
  id: number; plan: string; status: string; provider: string; installments: number;
  totalCents: number; paidCents: number; remainingCents: number; createdAt: string; canceledAt: string | null;
}
export interface Payment {
  id: number; subscriptionId: number; plan: string; installments: number; subscriptionStatus: string;
  totalCents: number; paidCents: number; remainingCents: number; amountCents: number; status: string;
  provider: string; providerRef: string; createdAt: string; paidAt: string | null;
}
export interface Billing {
  plan: string; caseLimit: number; activeCaseCount: number;
  providers: { stripe: boolean; mercadopago: boolean };
  subscriptions: Subscription[]; payments: Payment[];
}
export interface Receipt {
  id: number; receiptNumber: string; issuedAt: string; officeName: string; officeDocument: string;
  userName: string; userEmail: string; plan: string; installments: number; subscriptionStatus: string;
  provider: string; providerRef: string; paymentStatus: string; amountCents: number;
  totalCents: number; paidCents: number; remainingCents: number;
}
export interface DeadlineInput {
  caseId?: number; title: string; dueDate: string; kind: string; notes: string;
  alertId?: number | null; status?: DeadlineStatus;
}

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: init.body instanceof FormData
        ? init.headers
        : { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError("network-error");
  }
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(text) as Record<string, unknown>; } catch { body = {}; }
  if (!res.ok) throw new ApiError(typeof body["error"] === "string" ? body["error"] : "network-error");
  return body as T;
}

const send = <T>(method: string, path: string, body: unknown): Promise<T> =>
  request<T>(path, { method, body: JSON.stringify(body) });
const post = <T>(path: string, body: unknown): Promise<T> => send<T>("POST", path, body);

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
  clients: () => request<{ clients: Client[] }>("/api/clients"),
  saveClient: (id: number | null, form: FormData) =>
    request<{ client: Client }>(id ? `/api/clients/${id}` : "/api/clients", { method: id ? "PUT" : "POST", body: form }),
  deleteClient: (id: number) => request<{ ok: boolean }>(`/api/clients/${id}`, { method: "DELETE" }),
  searchCase: (numero: string) =>
    post<{ case: CaseSnapshot; savedId: number | null }>("/api/cases/search", { numero }),
  saveCase: (numero: string, clientId: number | null) =>
    post<{ case: SavedCase; alreadySaved?: boolean }>("/api/cases", { numero, clientId }),
  cases: () => request<{ cases: SavedCase[] }>("/api/cases?all=1"),
  getCase: (id: number) => request<{ case: SavedCase }>(`/api/cases/${id}`),
  refreshCase: (id: number) =>
    post<{ case: SavedCase; newMovements: number }>(`/api/cases/${id}/refresh`, {}),
  refreshAll: () =>
    post<{ checked: number; newMovements: number; failures: string[] }>("/api/cases/refresh-all", {}),
  patchCase: (id: number, patch: { note?: string; tag?: string; archived?: boolean; clientId?: number | null }) =>
    send<{ case: SavedCase }>("PATCH", `/api/cases/${id}`, patch),
  deleteCase: (id: number) => request<{ ok: boolean }>(`/api/cases/${id}`, { method: "DELETE" }),
  deadlines: () => request<{ deadlines: Deadline[] }>("/api/deadlines"),
  createDeadline: (input: DeadlineInput) => post<{ deadline: Deadline }>("/api/deadlines", input),
  patchDeadline: (id: number, patch: Partial<DeadlineInput>) =>
    send<{ deadline: Deadline }>("PATCH", `/api/deadlines/${id}`, patch),
  deleteDeadline: (id: number) => request<{ ok: boolean }>(`/api/deadlines/${id}`, { method: "DELETE" }),
  alerts: () => request<{ alerts: AlertItem[]; smtpConfigured: boolean }>("/api/alerts"),
  resolveAlert: (id: number, resolved: boolean) =>
    send<{ alert: AlertItem }>("PATCH", `/api/alerts/${id}`, { resolved }),
  billing: () => request<Billing>("/api/billing"),
  checkout: (plan: string, provider: string, installments: number, amountCents: number) =>
    post<{ url: string; amountCents: number; remainingCents: number }>(
      "/api/billing/checkout", { plan, provider, installments, amountCents }),
  cancelSubscription: (id: number) =>
    post<{ subscription: Subscription }>(`/api/billing/subscriptions/${id}/cancel`, {}),
  receipt: (id: number) => request<{ receipt: Receipt }>(`/api/billing/payments/${id}/receipt`),
};
