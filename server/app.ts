import { Hono, type Context } from "hono";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import {
  all, nowIso, one, run,
  type AlertRow, type CaseRow, type CompanyRow, type UserRow,
} from "./db.js";
import { DataJudError, datajudConfigured, lookupCase } from "./datajud.js";
import { sendMovementAlert, sendResetEmail, smtpConfigured } from "./providers.js";
import { registerBilling } from "./billing.js";
import {
  csvEscape, newMovements, planById, PLANS, TAGS,
  type CaseSnapshot, type Movement, type Party,
} from "../shared/core.js";

export const app = new Hono();

const SESSION_COOKIE = "dozra_session";
const sha = (v: string): string => createHash("sha256").update(v).digest("hex");

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

// --- rate limit (in-memory, per ip+bucket) ---
const buckets = new Map<string, { count: number; resetAt: number }>();
function rateLimited(c: Context, bucket: string, limit: number, windowMs = 15 * 60_000): boolean {
  const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

function currentUser(c: Context): UserRow | undefined {
  const cookie = c.req.header("cookie") ?? "";
  const match = cookie.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return undefined;
  const token = match.slice(SESSION_COOKIE.length + 1);
  const session = one<{ user_id: number; expires_at: number }>(
    "SELECT user_id, expires_at FROM sessions WHERE token_hash = ?", sha(token));
  if (!session || session.expires_at < Date.now()) return undefined;
  return one<UserRow>("SELECT * FROM users WHERE id = ?", session.user_id);
}
function requireUser(c: Context): UserRow | null {
  return currentUser(c) ?? null;
}
function startSession(c: Context, userId: number): void {
  const token = randomBytes(32).toString("hex");
  run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    sha(token), userId, Date.now() + 30 * 24 * 3600_000);
  const secure = (process.env.APP_URL ?? "").startsWith("https://") ? "; Secure" : "";
  c.header("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure}`);
}
const err = (c: Context, code: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503) =>
  c.json({ error: code }, status);

async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json() as unknown;
    return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function publicUser(u: UserRow) {
  return { id: u.id, name: u.name, email: u.email, plan: u.plan };
}
function publicCompany(co: CompanyRow) {
  return { id: co.id, name: co.name, document: co.document, hasLogo: Boolean(co.logo) };
}
function publicCase(row: CaseRow) {
  return {
    id: row.id, numero: row.numero, numeroFormatado: row.numero_formatado,
    tribunalAlias: row.tribunal_alias, tribunalNome: row.tribunal_nome,
    classe: row.classe, assuntos: JSON.parse(row.assuntos_json) as string[],
    orgaoJulgador: row.orgao, dataAjuizamento: row.ajuizamento, grau: row.grau,
    formato: row.formato, sistema: row.sistema, nivelSigilo: row.sigilo,
    partes: JSON.parse(row.partes_json) as Party[],
    movimentos: JSON.parse(row.movimentos_json) as Movement[],
    ultimaMovimentacao: row.ultima_movimentacao, ultimaData: row.ultima_data,
    novidades: row.novidades, tag: row.tag, note: row.note,
    archived: row.archived === 1, lastCheckedAt: row.last_checked_at,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

app.get("/api/health", (c) => c.json({ ok: true, app: "dozra" }));
app.get("/api/config", (c) => c.json({
  datajudConfigured: datajudConfigured(),
  smtpConfigured: smtpConfigured(),
  providers: {
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    mercadopago: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN),
  },
  plans: PLANS,
}));

// --- auth ---
app.post("/api/auth/register", async (c) => {
  if (rateLimited(c, "register", 10)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  const name = str(body["name"]);
  const email = str(body["email"]).toLowerCase();
  const password = str(body["password"]);
  if (name.length < 2) return err(c, "name-required", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(c, "email-invalid", 400);
  if (password.length < 8) return err(c, "password-short", 400);
  if (one("SELECT id FROM users WHERE email = ?", email)) return err(c, "email-taken", 409);
  const id = run("INSERT INTO users (name, email, pass_hash, created_at) VALUES (?, ?, ?, ?)",
    name, email, hashPassword(password), nowIso());
  startSession(c, id);
  const user = one<UserRow>("SELECT * FROM users WHERE id = ?", id) as UserRow;
  return c.json({ user: publicUser(user) }, 201);
});

app.post("/api/auth/login", async (c) => {
  if (rateLimited(c, "login", 20)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  const email = str(body["email"]).toLowerCase();
  const password = str(body["password"]);
  const user = one<UserRow>("SELECT * FROM users WHERE email = ?", email);
  if (!user || !verifyPassword(password, user.pass_hash)) return err(c, "credentials-invalid", 401);
  startSession(c, user.id);
  return c.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", (c) => {
  const cookie = c.req.header("cookie") ?? "";
  const match = cookie.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${SESSION_COOKIE}=`));
  if (match) run("DELETE FROM sessions WHERE token_hash = ?", sha(match.slice(SESSION_COOKIE.length + 1)));
  c.header("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`);
  return c.json({ ok: true });
});

app.get("/api/auth/me", (c) => {
  const user = requireUser(c);
  if (!user) return c.json({ user: null, company: null });
  const company = one<CompanyRow>("SELECT * FROM companies WHERE owner_id = ? ORDER BY id LIMIT 1", user.id);
  return c.json({ user: publicUser(user), company: company ? publicCompany(company) : null });
});

app.post("/api/auth/forgot", async (c) => {
  if (rateLimited(c, "forgot", 10)) return err(c, "rate-limited", 429);
  if (!smtpConfigured()) return err(c, "smtp-not-configured", 503);
  const body = await jsonBody(c);
  const email = str(body["email"]).toLowerCase();
  const user = one<UserRow>("SELECT * FROM users WHERE email = ?", email);
  if (user) {
    const token = randomBytes(32).toString("hex");
    run("INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
      sha(token), user.id, Date.now() + 3600_000);
    const appUrl = process.env.APP_URL ?? "http://localhost:8787";
    try {
      await sendResetEmail(email, `${appUrl}/?reset=${token}`);
    } catch {
      return err(c, "smtp-failed", 502);
    }
  }
  return c.json({ ok: true });
});

app.post("/api/auth/reset", async (c) => {
  if (rateLimited(c, "reset", 10)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  const token = str(body["token"]);
  const password = str(body["password"]);
  if (password.length < 8) return err(c, "password-short", 400);
  const row = one<{ user_id: number; expires_at: number; used: number }>(
    "SELECT user_id, expires_at, used FROM reset_tokens WHERE token_hash = ?", sha(token));
  if (!row || row.used === 1 || row.expires_at < Date.now()) return err(c, "reset-invalid", 400);
  run("UPDATE reset_tokens SET used = 1 WHERE token_hash = ?", sha(token));
  run("UPDATE users SET pass_hash = ? WHERE id = ?", hashPassword(password), row.user_id);
  run("DELETE FROM sessions WHERE user_id = ?", row.user_id);
  return c.json({ ok: true });
});

// --- company / office with logo ---
function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length > 2 * 1024 * 1024) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}

async function readCompanyForm(c: Context) {
  const form = await c.req.formData();
  const name = str(form.get("name"));
  const document = str(form.get("document"));
  const removeLogo = form.get("removeLogo") === "1";
  const file = form.get("logo");
  let logo: Uint8Array | null = null;
  let logoMime: string | null = null;
  let logoInvalid = false;
  if (file instanceof File && file.size > 0) {
    logo = new Uint8Array(await file.arrayBuffer());
    logoMime = sniffImage(logo);
    if (!logoMime) logoInvalid = true;
  }
  return { name, document, removeLogo, logo, logoMime, logoInvalid };
}

app.post("/api/companies", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const f = await readCompanyForm(c);
  if (f.name.length < 2) return err(c, "company-name-required", 400);
  if (f.logoInvalid) return err(c, "logo-invalid", 400);
  const id = run(
    "INSERT INTO companies (owner_id, name, document, logo_mime, logo, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    user.id, f.name, f.document, f.logoMime, f.logo, nowIso());
  const company = one<CompanyRow>("SELECT * FROM companies WHERE id = ?", id) as CompanyRow;
  return c.json({ company: publicCompany(company) }, 201);
});

app.put("/api/companies/:id", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const id = Number(c.req.param("id"));
  const company = one<CompanyRow>("SELECT * FROM companies WHERE id = ? AND owner_id = ?", id, user.id);
  if (!company) return err(c, "not-found", 404);
  const f = await readCompanyForm(c);
  if (f.name.length < 2) return err(c, "company-name-required", 400);
  if (f.logoInvalid) return err(c, "logo-invalid", 400);
  if (f.logo) {
    run("UPDATE companies SET name = ?, document = ?, logo_mime = ?, logo = ? WHERE id = ?",
      f.name, f.document, f.logoMime, f.logo, id);
  } else if (f.removeLogo) {
    run("UPDATE companies SET name = ?, document = ?, logo_mime = NULL, logo = NULL WHERE id = ?",
      f.name, f.document, id);
  } else {
    run("UPDATE companies SET name = ?, document = ? WHERE id = ?", f.name, f.document, id);
  }
  const updated = one<CompanyRow>("SELECT * FROM companies WHERE id = ?", id) as CompanyRow;
  return c.json({ company: publicCompany(updated) });
});

app.get("/api/companies/:id/logo", (c) => {
  const user = requireUser(c);
  if (!user) return c.json({ user: null, company: null });
  const company = one<CompanyRow>(
    "SELECT * FROM companies WHERE id = ? AND owner_id = ?", Number(c.req.param("id")), user.id);
  if (!company?.logo || !company.logo_mime) return err(c, "not-found", 404);
  return new Response(new Uint8Array(company.logo), {
    headers: { "Content-Type": company.logo_mime, "Cache-Control": "private, max-age=60" },
  });
});

// --- cases ---
function snapshotParams(s: CaseSnapshot) {
  const last = s.movimentos[0];
  return {
    classe: s.classe, assuntos: JSON.stringify(s.assuntos), orgao: s.orgaoJulgador,
    ajuizamento: s.dataAjuizamento, grau: s.grau, formato: s.formato, sistema: s.sistema,
    sigilo: s.nivelSigilo, partes: JSON.stringify(s.partes),
    movimentos: JSON.stringify(s.movimentos),
    ultima: last?.name ?? "", ultimaData: last?.at ?? "",
  };
}

async function refreshStoredCase(user: UserRow, row: CaseRow): Promise<{ row: CaseRow; fresh: Movement[] }> {
  const snapshot = await lookupCase(row.numero);
  const previous = JSON.parse(row.movimentos_json) as Movement[];
  const fresh = newMovements(previous, snapshot.movimentos);
  const p = snapshotParams(snapshot);
  run(`UPDATE cases SET classe = ?, assuntos_json = ?, orgao = ?, ajuizamento = ?, grau = ?,
       formato = ?, sistema = ?, sigilo = ?, partes_json = ?, movimentos_json = ?,
       ultima_movimentacao = ?, ultima_data = ?, novidades = novidades + ?,
       last_checked_at = ?, updated_at = ? WHERE id = ?`,
    p.classe, p.assuntos, p.orgao, p.ajuizamento, p.grau, p.formato, p.sistema, p.sigilo,
    p.partes, p.movimentos, p.ultima, p.ultimaData, fresh.length, nowIso(), nowIso(), row.id);
  if (fresh.length > 0) {
    const message = `${row.numero_formatado}: ${(fresh[0] as Movement).name}`;
    const alertId = run(
      "INSERT INTO alerts (owner_id, case_id, message, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
      user.id, row.id, message, nowIso());
    if (smtpConfigured()) {
      try {
        await sendMovementAlert(user.email, row.numero_formatado, (fresh[0] as Movement).name);
        run("UPDATE alerts SET status = 'sent', sent_at = ? WHERE id = ?", nowIso(), alertId);
      } catch {
        // stays pending and visible in the app; never pretend it was sent
      }
    }
  }
  return { row: one<CaseRow>("SELECT * FROM cases WHERE id = ?", row.id) as CaseRow, fresh };
}

function dataJudFailure(c: Context, e: unknown) {
  if (e instanceof DataJudError) {
    return err(c, e.code, e.status as 400 | 404 | 429 | 502 | 503);
  }
  return err(c, "datajud-unavailable", 502);
}

app.post("/api/cases/search", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  if (rateLimited(c, "search", 60)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  try {
    const snapshot = await lookupCase(str(body["numero"]));
    const saved = one<CaseRow>("SELECT * FROM cases WHERE owner_id = ? AND numero = ?", user.id, snapshot.numero);
    return c.json({ case: snapshot, savedId: saved?.id ?? null });
  } catch (e) {
    return dataJudFailure(c, e);
  }
});

app.post("/api/cases", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  if (rateLimited(c, "search", 60)) return err(c, "rate-limited", 429);
  const body = await jsonBody(c);
  let snapshot: CaseSnapshot;
  try {
    snapshot = await lookupCase(str(body["numero"]));
  } catch (e) {
    return dataJudFailure(c, e);
  }
  const existing = one<CaseRow>(
    "SELECT * FROM cases WHERE owner_id = ? AND numero = ?", user.id, snapshot.numero);
  if (existing) {
    const { row } = await refreshStoredCase(user, existing).catch(() => ({ row: existing }));
    return c.json({ case: publicCase(row), alreadySaved: true });
  }
  const limit = planById(user.plan).caseLimit;
  const count = one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM cases WHERE owner_id = ? AND archived = 0", user.id)?.n ?? 0;
  if (limit > 0 && count >= limit) return err(c, "plan-limit", 403);
  const company = one<CompanyRow>("SELECT * FROM companies WHERE owner_id = ? ORDER BY id LIMIT 1", user.id);
  const p = snapshotParams(snapshot);
  const id = run(`INSERT INTO cases (owner_id, company_id, numero, numero_formatado, tribunal_alias,
      tribunal_nome, classe, assuntos_json, orgao, ajuizamento, grau, formato, sistema, sigilo,
      partes_json, movimentos_json, ultima_movimentacao, ultima_data, last_checked_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    user.id, company?.id ?? null, snapshot.numero, snapshot.numeroFormatado, snapshot.tribunalAlias,
    snapshot.tribunalNome, p.classe, p.assuntos, p.orgao, p.ajuizamento, p.grau, p.formato,
    p.sistema, p.sigilo, p.partes, p.movimentos, p.ultima, p.ultimaData, nowIso(), nowIso(), nowIso());
  const row = one<CaseRow>("SELECT * FROM cases WHERE id = ?", id) as CaseRow;
  return c.json({ case: publicCase(row) }, 201);
});

app.get("/api/cases", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const archived = c.req.query("archived") === "1" ? 1 : 0;
  const rows = all<CaseRow>(
    "SELECT * FROM cases WHERE owner_id = ? AND archived = ? ORDER BY ultima_data DESC, id DESC",
    user.id, archived);
  return c.json({ cases: rows.map(publicCase) });
});

app.get("/api/cases/export.csv", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const rows = all<CaseRow>("SELECT * FROM cases WHERE owner_id = ? ORDER BY ultima_data DESC", user.id);
  const header = "numero;tribunal;classe;orgao;ajuizamento;ultima_movimentacao;ultima_data;etiqueta;arquivado";
  const lines = rows.map((r) => [
    r.numero_formatado, r.tribunal_nome, r.classe, r.orgao, r.ajuizamento,
    r.ultima_movimentacao, r.ultima_data, r.tag, r.archived ? "sim" : "nao",
  ].map(csvEscape).join(";"));
  return new Response(`\uFEFF${header}\n${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="dozra-processos.csv"',
    },
  });
});

function ownCase(c: Context, user: UserRow): CaseRow | undefined {
  return one<CaseRow>("SELECT * FROM cases WHERE id = ? AND owner_id = ?",
    Number(c.req.param("id")), user.id);
}

app.get("/api/cases/:id", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const row = ownCase(c, user);
  if (!row) return err(c, "not-found", 404);
  if (row.novidades > 0) run("UPDATE cases SET novidades = 0 WHERE id = ?", row.id);
  return c.json({ case: publicCase({ ...row, novidades: 0 }) });
});

app.post("/api/cases/:id/refresh", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  if (rateLimited(c, "search", 60)) return err(c, "rate-limited", 429);
  const row = ownCase(c, user);
  if (!row) return err(c, "not-found", 404);
  try {
    const { row: updated, fresh } = await refreshStoredCase(user, row);
    return c.json({ case: publicCase(updated), newMovements: fresh.length });
  } catch (e) {
    return dataJudFailure(c, e);
  }
});

app.post("/api/cases/refresh-all", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  if (rateLimited(c, "refresh-all", 10)) return err(c, "rate-limited", 429);
  const rows = all<CaseRow>("SELECT * FROM cases WHERE owner_id = ? AND archived = 0", user.id);
  let checked = 0;
  let freshTotal = 0;
  const failures: string[] = [];
  for (const row of rows) {
    try {
      const { fresh } = await refreshStoredCase(user, row);
      checked += 1;
      freshTotal += fresh.length;
    } catch (e) {
      failures.push(e instanceof DataJudError ? e.code : "datajud-unavailable");
    }
  }
  return c.json({ checked, newMovements: freshTotal, failures });
});

app.patch("/api/cases/:id", async (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const row = ownCase(c, user);
  if (!row) return err(c, "not-found", 404);
  const body = await jsonBody(c);
  const note = typeof body["note"] === "string" ? body["note"].slice(0, 4000) : row.note;
  const tag = typeof body["tag"] === "string" ? body["tag"] : row.tag;
  if (tag !== "" && !(TAGS as readonly string[]).includes(tag)) return err(c, "tag-invalid", 400);
  const archived = typeof body["archived"] === "boolean" ? (body["archived"] ? 1 : 0) : row.archived;
  run("UPDATE cases SET note = ?, tag = ?, archived = ?, updated_at = ? WHERE id = ?",
    note, tag, archived, nowIso(), row.id);
  const updated = one<CaseRow>("SELECT * FROM cases WHERE id = ?", row.id) as CaseRow;
  return c.json({ case: publicCase(updated) });
});

app.delete("/api/cases/:id", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const row = ownCase(c, user);
  if (!row) return err(c, "not-found", 404);
  run("DELETE FROM alerts WHERE case_id = ?", row.id);
  run("DELETE FROM cases WHERE id = ?", row.id);
  return c.json({ ok: true });
});

app.get("/api/alerts", (c) => {
  const user = requireUser(c);
  if (!user) return err(c, "unauthorized", 401);
  const rows = all<AlertRow>(
    "SELECT * FROM alerts WHERE owner_id = ? ORDER BY id DESC LIMIT 50", user.id);
  return c.json({
    alerts: rows.map((a) => ({
      id: a.id, caseId: a.case_id, message: a.message, status: a.status,
      createdAt: a.created_at, sentAt: a.sent_at,
    })),
    smtpConfigured: smtpConfigured(),
  });
});

registerBilling(app, { requireUser, err, rateLimited, jsonBody, str });
