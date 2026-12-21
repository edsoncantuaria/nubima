import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Backward compatibility: NUBIMA_DB is primary; DOZRA_DB is still honored if configured.
const dbPath = process.env.NUBIMA_DB ?? process.env.DOZRA_DB ?? "data/nubima.db";
if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS reset_tokens (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL,
  document TEXT NOT NULL DEFAULT '', logo_mime TEXT, logo BLOB, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL, contact TEXT NOT NULL DEFAULT '', document TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '', photo_mime TEXT, photo BLOB,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_clients_owner ON clients(owner_id, name);
CREATE TABLE IF NOT EXISTS cases (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
  company_id INTEGER REFERENCES companies(id),
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
  numero TEXT NOT NULL, numero_formatado TEXT NOT NULL,
  tribunal_alias TEXT NOT NULL, tribunal_nome TEXT NOT NULL,
  classe TEXT NOT NULL DEFAULT '', assuntos_json TEXT NOT NULL DEFAULT '[]',
  orgao TEXT NOT NULL DEFAULT '', ajuizamento TEXT NOT NULL DEFAULT '',
  grau TEXT NOT NULL DEFAULT '', formato TEXT NOT NULL DEFAULT '',
  sistema TEXT NOT NULL DEFAULT '', sigilo INTEGER NOT NULL DEFAULT 0,
  partes_json TEXT NOT NULL DEFAULT '[]', movimentos_json TEXT NOT NULL DEFAULT '[]',
  ultima_movimentacao TEXT NOT NULL DEFAULT '', ultima_data TEXT NOT NULL DEFAULT '',
  novidades INTEGER NOT NULL DEFAULT 0, tag TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0,
  last_checked_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  UNIQUE(owner_id, numero));
CREATE INDEX IF NOT EXISTS idx_cases_owner ON cases(owner_id, archived, ultima_data);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
  case_id INTEGER NOT NULL REFERENCES cases(id), message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, sent_at TEXT,
  resolved_at TEXT);
CREATE TABLE IF NOT EXISTS deadlines (
  id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
  case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  alert_id INTEGER REFERENCES alerts(id) ON DELETE SET NULL,
  title TEXT NOT NULL, due_date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'prazo', status TEXT NOT NULL DEFAULT 'open',
  notes TEXT NOT NULL DEFAULT '', completed_at TEXT, canceled_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_deadlines_owner ON deadlines(owner_id, status, due_date);
CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), plan TEXT NOT NULL,
  status TEXT NOT NULL, provider TEXT NOT NULL, installments INTEGER NOT NULL DEFAULT 1,
  total_cents INTEGER NOT NULL, paid_cents INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
  canceled_at TEXT);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, subscription_id INTEGER NOT NULL REFERENCES subscriptions(id),
  user_id INTEGER NOT NULL, amount_cents INTEGER NOT NULL, status TEXT NOT NULL,
  provider TEXT NOT NULL, provider_ref TEXT NOT NULL DEFAULT '', event_key TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, paid_at TEXT);
`);

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("cases", "client_id", "INTEGER REFERENCES clients(id) ON DELETE SET NULL");
ensureColumn("alerts", "resolved_at", "TEXT");
ensureColumn("subscriptions", "canceled_at", "TEXT");
ensureColumn("payments", "event_key", "TEXT NOT NULL DEFAULT ''");

export interface UserRow { id: number; name: string; email: string; pass_hash: string; plan: string; created_at: string }
export interface CompanyRow { id: number; owner_id: number; name: string; document: string; logo_mime: string | null; logo: Uint8Array | null; created_at: string }
export interface ClientRow {
  id: number; owner_id: number; name: string; contact: string; document: string;
  notes: string; photo_mime: string | null; photo: Uint8Array | null;
  created_at: string; updated_at: string;
}
export interface CaseRow {
  id: number; owner_id: number; company_id: number | null; client_id: number | null;
  numero: string; numero_formatado: string;
  tribunal_alias: string; tribunal_nome: string; classe: string; assuntos_json: string; orgao: string;
  ajuizamento: string; grau: string; formato: string; sistema: string; sigilo: number;
  partes_json: string; movimentos_json: string; ultima_movimentacao: string; ultima_data: string;
  novidades: number; tag: string; note: string; archived: number; last_checked_at: string;
  created_at: string; updated_at: string;
}
export interface AlertRow {
  id: number; owner_id: number; case_id: number; message: string;
  status: string; created_at: string; sent_at: string | null; resolved_at: string | null;
}
export interface DeadlineRow {
  id: number; owner_id: number; case_id: number; alert_id: number | null;
  title: string; due_date: string; kind: string; status: string; notes: string;
  completed_at: string | null; canceled_at: string | null; created_at: string; updated_at: string;
}
export interface SubscriptionRow {
  id: number; user_id: number; plan: string; status: string; provider: string;
  installments: number; total_cents: number; paid_cents: number; created_at: string;
  canceled_at: string | null;
}
export interface PaymentRow {
  id: number; subscription_id: number; user_id: number; amount_cents: number; status: string;
  provider: string; provider_ref: string; event_key: string; created_at: string; paid_at: string | null;
}

type Param = string | number | null | Uint8Array;

export function one<T>(sql: string, ...params: Param[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}
export function all<T>(sql: string, ...params: Param[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}
export function run(sql: string, ...params: Param[]): number {
  const r = db.prepare(sql).run(...params);
  return Number(r.lastInsertRowid);
}
export const nowIso = (): string => new Date().toISOString();

export function sniffImage(bytes: Uint8Array): string | null {
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
  return null;
}
