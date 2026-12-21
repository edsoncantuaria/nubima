import type { Context, Hono } from "hono";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { nowIso, one, run, sniffImage, type CompanyRow, type UserRow } from "./db.js";
import { sendResetEmail, smtpConfigured } from "./providers.js";

export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503;

export interface ServerDeps {
  requireUser: (c: Context) => UserRow | null;
  err: (c: Context, code: string, status: ErrorStatus) => Response;
  rateLimited: (c: Context, bucket: string, limit: number, windowMs?: number) => boolean;
  jsonBody: (c: Context) => Promise<Record<string, unknown>>;
  str: (v: unknown) => string;
}

const SESSION_COOKIE = "nubima_session";
const LEGACY_COOKIE = "dozra_session";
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

const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimited(c: Context, bucket: string, limit: number, windowMs = 15 * 60_000): boolean {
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

function readCookieToken(cookieHeader: string): string | null {
  const parts = cookieHeader.split(";").map((p) => p.trim());
  for (const name of [SESSION_COOKIE, LEGACY_COOKIE]) {
    const found = parts.find((p) => p.startsWith(`${name}=`));
    if (found) {
      const value = found.slice(name.length + 1);
      if (value) return value;
    }
  }
  return null;
}

export function requireUser(c: Context): UserRow | null {
  const token = readCookieToken(c.req.header("cookie") ?? "");
  if (!token) return null;
  const session = one<{ user_id: number; expires_at: number }>(
    "SELECT user_id, expires_at FROM sessions WHERE token_hash = ?", sha(token));
  if (!session || session.expires_at < Date.now()) return null;
  return one<UserRow>("SELECT * FROM users WHERE id = ?", session.user_id) ?? null;
}

function isSecureContext(c: Context): boolean {
  const proto = c.req.header("x-forwarded-proto") ?? "";
  return proto === "https" || (process.env.APP_URL ?? "").startsWith("https://");
}

function startSession(c: Context, userId: number): void {
  const token = randomBytes(32).toString("hex");
  run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    sha(token), userId, Date.now() + 30 * 24 * 3600_000);
  const secure = isSecureContext(c) ? "; Secure" : "";
  c.header("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure}`);
}

export const err = (c: Context, code: string, status: ErrorStatus): Response =>
  c.json({ error: code }, status);

export async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json() as unknown;
    return body !== null && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export function publicUser(u: UserRow) {
  return { id: u.id, name: u.name, email: u.email, plan: u.plan };
}

export function publicCompany(co: CompanyRow) {
  return { id: co.id, name: co.name, document: co.document, hasLogo: Boolean(co.logo) };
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

export function registerAuthAndOffice(app: Hono): void {
  app.post("/api/auth/register", async (c) => {
    if (rateLimited(c, "register", 15)) return err(c, "rate-limited", 429);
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
    if (rateLimited(c, "login", 25)) return err(c, "rate-limited", 429);
    const body = await jsonBody(c);
    const email = str(body["email"]).toLowerCase();
    const password = str(body["password"]);
    const user = one<UserRow>("SELECT * FROM users WHERE email = ?", email);
    if (!user || !verifyPassword(password, user.pass_hash)) return err(c, "credentials-invalid", 401);
    startSession(c, user.id);
    return c.json({ user: publicUser(user) });
  });

  app.post("/api/auth/logout", (c) => {
    const token = readCookieToken(c.req.header("cookie") ?? "");
    if (token) run("DELETE FROM sessions WHERE token_hash = ?", sha(token));
    const secure = isSecureContext(c) ? "; Secure" : "";
    c.header("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`);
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
    if (!user) return err(c, "unauthorized", 401);
    const company = one<CompanyRow>(
      "SELECT * FROM companies WHERE id = ? AND owner_id = ?", Number(c.req.param("id")), user.id);
    if (!company?.logo || !company.logo_mime) return err(c, "not-found", 404);
    return new Response(new Uint8Array(company.logo), {
      headers: { "Content-Type": company.logo_mime, "Cache-Control": "private, max-age=60" },
    });
  });
}
