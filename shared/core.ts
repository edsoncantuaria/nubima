// Shared domain logic: CNJ unified number (mod 97), J.TR tribunal derivation, plans, deadlines, formatting.

export interface Movement {
  code: number | null;
  name: string;
  at: string;
  complements: string[];
}

export interface Party {
  pole: string;
  name: string;
  kind: string;
  lawyers: string[];
}

export interface CaseSnapshot {
  numero: string;
  numeroFormatado: string;
  tribunalAlias: string;
  tribunalNome: string;
  classe: string;
  assuntos: string[];
  orgaoJulgador: string;
  dataAjuizamento: string;
  grau: string;
  formato: string;
  sistema: string;
  nivelSigilo: number;
  partes: Party[];
  movimentos: Movement[];
}

export interface CnjParts {
  digits: string;
  formatted: string;
  seq: string;
  check: string;
  year: string;
  segment: string;
  tribunalCode: string;
  origin: string;
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatCnj(value: string): string {
  const d = onlyDigits(value).slice(0, 20);
  const parts = [d.slice(0, 7), d.slice(7, 9), d.slice(9, 13), d.slice(13, 14), d.slice(14, 16), d.slice(16, 20)];
  let out = parts[0] ?? "";
  if (parts[1]) out += `-${parts[1]}`;
  if (parts[2]) out += `.${parts[2]}`;
  if (parts[3]) out += `.${parts[3]}`;
  if (parts[4]) out += `.${parts[4]}`;
  if (parts[5]) out += `.${parts[5]}`;
  return out;
}

/** Check digit per CNJ Resolution 65/2008: DD = 98 - ((base + "00") mod 97). */
export function cnjCheckDigit(base18: string): string {
  const base = onlyDigits(base18);
  if (base.length !== 18) return "";
  let rest = 0;
  for (const ch of `${base}00`) rest = (rest * 10 + Number(ch)) % 97;
  return String(98 - rest).padStart(2, "0");
}

export function parseCnj(value: string): CnjParts | null {
  const digits = onlyDigits(value);
  if (digits.length !== 20) return null;
  const seq = digits.slice(0, 7);
  const check = digits.slice(7, 9);
  const year = digits.slice(9, 13);
  const segment = digits.slice(13, 14);
  const tribunalCode = digits.slice(14, 16);
  const origin = digits.slice(16, 20);
  const expected = cnjCheckDigit(`${seq}${year}${segment}${tribunalCode}${origin}`);
  if (expected !== check) return null;
  return { digits, formatted: formatCnj(digits), seq, check, year, segment, tribunalCode, origin };
}

export function isValidCnj(value: string): boolean {
  return parseCnj(value) !== null;
}

/** Diagnose CNJ input without losing typed digits: returns null if valid, or reason code. */
export function diagnoseCnj(value: string): null | "incomplete" | "check-digit" | "tribunal" {
  const digits = onlyDigits(value);
  if (digits.length < 20) return "incomplete";
  const seq = digits.slice(0, 7);
  const check = digits.slice(7, 9);
  const year = digits.slice(9, 13);
  const segment = digits.slice(13, 14);
  const tribunalCode = digits.slice(14, 16);
  const origin = digits.slice(16, 20);
  const expected = cnjCheckDigit(`${seq}${year}${segment}${tribunalCode}${origin}`);
  if (expected !== check) return "check-digit";
  if (!tribunalFor(segment, tribunalCode)) return "tribunal";
  return null;
}

const TJ: Record<string, [string, string]> = {
  "01": ["tjac", "TJAC — Tribunal de Justiça do Acre"],
  "02": ["tjal", "TJAL — Tribunal de Justiça de Alagoas"],
  "03": ["tjap", "TJAP — Tribunal de Justiça do Amapá"],
  "04": ["tjam", "TJAM — Tribunal de Justiça do Amazonas"],
  "05": ["tjba", "TJBA — Tribunal de Justiça da Bahia"],
  "06": ["tjce", "TJCE — Tribunal de Justiça do Ceará"],
  "07": ["tjdft", "TJDFT — Tribunal de Justiça do Distrito Federal e Territórios"],
  "08": ["tjes", "TJES — Tribunal de Justiça do Espírito Santo"],
  "09": ["tjgo", "TJGO — Tribunal de Justiça de Goiás"],
  "10": ["tjma", "TJMA — Tribunal de Justiça do Maranhão"],
  "11": ["tjmt", "TJMT — Tribunal de Justiça de Mato Grosso"],
  "12": ["tjms", "TJMS — Tribunal de Justiça de Mato Grosso do Sul"],
  "13": ["tjmg", "TJMG — Tribunal de Justiça de Minas Gerais"],
  "14": ["tjpa", "TJPA — Tribunal de Justiça do Pará"],
  "15": ["tjpb", "TJPB — Tribunal de Justiça da Paraíba"],
  "16": ["tjpr", "TJPR — Tribunal de Justiça do Paraná"],
  "17": ["tjpe", "TJPE — Tribunal de Justiça de Pernambuco"],
  "18": ["tjpi", "TJPI — Tribunal de Justiça do Piauí"],
  "19": ["tjrj", "TJRJ — Tribunal de Justiça do Rio de Janeiro"],
  "20": ["tjrn", "TJRN — Tribunal de Justiça do Rio Grande do Norte"],
  "21": ["tjrs", "TJRS — Tribunal de Justiça do Rio Grande do Sul"],
  "22": ["tjro", "TJRO — Tribunal de Justiça de Rondônia"],
  "23": ["tjrr", "TJRR — Tribunal de Justiça de Roraima"],
  "24": ["tjsc", "TJSC — Tribunal de Justiça de Santa Catarina"],
  "25": ["tjse", "TJSE — Tribunal de Justiça de Sergipe"],
  "26": ["tjsp", "TJSP — Tribunal de Justiça de São Paulo"],
  "27": ["tjto", "TJTO — Tribunal de Justiça do Tocantins"],
};

const TRE_UF: Record<string, string> = {
  "01": "ac", "02": "al", "03": "ap", "04": "am", "05": "ba", "06": "ce", "07": "df",
  "08": "es", "09": "go", "10": "ma", "11": "mt", "12": "ms", "13": "mg", "14": "pa",
  "15": "pb", "16": "pr", "17": "pe", "18": "pi", "19": "rj", "20": "rn", "21": "rs",
  "22": "ro", "23": "rr", "24": "sc", "25": "se", "26": "sp", "27": "to",
};

export interface Tribunal {
  alias: string;
  nome: string;
}

/** Derive the DataJud index alias from the J.TR segment of the CNJ number. */
export function tribunalFor(segment: string, code: string): Tribunal | null {
  const n = Number(code);
  switch (segment) {
    case "1":
      return code === "00" ? { alias: "stf", nome: "STF — Supremo Tribunal Federal" } : null;
    case "2":
      return code === "00" ? { alias: "cnj", nome: "CNJ — Conselho Nacional de Justiça" } : null;
    case "3":
      return code === "00" ? { alias: "stj", nome: "STJ — Superior Tribunal de Justiça" } : null;
    case "4":
      return n >= 1 && n <= 6
        ? { alias: `trf${n}`, nome: `TRF${n} — Tribunal Regional Federal da ${n}ª Região` }
        : null;
    case "5":
      if (code === "00") return { alias: "tst", nome: "TST — Tribunal Superior do Trabalho" };
      return n >= 1 && n <= 24
        ? { alias: `trt${n}`, nome: `TRT${n} — Tribunal Regional do Trabalho da ${n}ª Região` }
        : null;
    case "6": {
      if (code === "00") return { alias: "tse", nome: "TSE — Tribunal Superior Eleitoral" };
      const uf = TRE_UF[code];
      return uf ? { alias: `tre-${uf}`, nome: `TRE-${uf.toUpperCase()} — Tribunal Regional Eleitoral` } : null;
    }
    case "7":
      return code === "00" ? { alias: "stm", nome: "STM — Superior Tribunal Militar" } : null;
    case "8": {
      const tj = TJ[code];
      return tj ? { alias: tj[0], nome: tj[1] } : null;
    }
    case "9": {
      const tjm: Record<string, [string, string]> = {
        "13": ["tjmmg", "TJMMG — Tribunal de Justiça Militar de Minas Gerais"],
        "21": ["tjmrs", "TJMRS — Tribunal de Justiça Militar do Rio Grande do Sul"],
        "26": ["tjmsp", "TJMSP — Tribunal de Justiça Militar de São Paulo"],
      };
      const found = tjm[code];
      return found ? { alias: found[0], nome: found[1] } : null;
    }
    default:
      return null;
  }
}

export interface Plan {
  id: string;
  priceCents: number;
  caseLimit: number; // 0 = unlimited
}

export const PLANS: Plan[] = [
  { id: "free", priceCents: 0, caseLimit: 5 },
  { id: "essencial", priceCents: 4900, caseLimit: 50 },
  { id: "escritorio", priceCents: 11900, caseLimit: 300 },
  { id: "banca", priceCents: 24900, caseLimit: 0 },
];

export function planById(id: string): Plan {
  return PLANS.find((p) => p.id === id) ?? (PLANS[0] as Plan);
}

export const TAGS = ["urgente", "prazo", "aguardando", "cliente", "revisar"] as const;
export const DEADLINE_KINDS = ["prazo", "audiencia", "diligencia", "interno"] as const;
export type DeadlineKind = (typeof DEADLINE_KINDS)[number];
export type DeadlineStatus = "open" | "done" | "canceled";

export function isValidYmd(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function todayYmd(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(baseYmd: string, days: number): string {
  if (!isValidYmd(baseYmd)) return todayYmd();
  const [y, m, d] = baseYmd.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function movementKey(m: Movement): string {
  return `${m.code ?? ""}|${m.at}|${m.name}`;
}

export function newMovements(previous: Movement[], next: Movement[]): Movement[] {
  const seen = new Set(previous.map(movementKey));
  return next.filter((m) => !seen.has(movementKey(m)));
}

export function sortMovements(movements: Movement[]): Movement[] {
  return [...movements].sort((a, b) => b.at.localeCompare(a.at));
}

export function money(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(cents / 100);
}

export function parseMoneyInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed || !/\d/.test(trimmed)) return null;
  const clean = trimmed.replace(/[^\d.,-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number(clean);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

export function csvEscape(value: string): string {
  return /[",\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
