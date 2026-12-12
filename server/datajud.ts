import {
  parseCnj, sortMovements, tribunalFor,
  type CaseSnapshot, type Movement, type Party,
} from "../shared/core.js";

export class DataJudError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function datajudConfigured(): boolean {
  return Boolean(process.env.DATAJUD_API_KEY);
}

type Json = Record<string, unknown>;

function asRecord(v: unknown): Json {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {};
}
function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function asText(v: unknown): string {
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
}
function named(v: unknown): string {
  if (typeof v === "string") return v;
  const r = asRecord(v);
  return asText(r["nome"]) || asText(r["descricao"]);
}

function parseMovements(raw: unknown): Movement[] {
  const movements = asArray(raw).map((item) => {
    const m = asRecord(item);
    const complements = asArray(m["complementosTabelados"]).map((c) => {
      const rec = asRecord(c);
      const label = asText(rec["nome"]) || asText(rec["descricao"]);
      const value = asText(rec["valor"]);
      return value && value !== label ? `${label}: ${value}` : label;
    }).filter(Boolean);
    const extra = asText(m["complemento"]);
    if (extra) complements.push(extra);
    return {
      code: typeof m["codigo"] === "number" ? m["codigo"] : null,
      name: asText(m["nome"]) || asText(m["descricao"]),
      at: asText(m["dataHora"]) || asText(m["data"]),
      complements,
    } satisfies Movement;
  }).filter((m) => m.name);
  return sortMovements(movements);
}

function parseParties(source: Json): Party[] {
  const parties: Party[] = [];
  const push = (raw: unknown, poleFallback: string) => {
    for (const item of asArray(raw)) {
      const p = asRecord(item);
      const name = asText(p["nome"]) || asText(p["nomeParte"]);
      if (!name) continue;
      const lawyers = asArray(p["advogados"]).map((a) => named(a)).filter(Boolean);
      parties.push({
        pole: asText(p["polo"]) || poleFallback,
        name,
        kind: asText(p["tipoPessoa"]) || asText(p["tipo"]),
        lawyers,
      });
    }
  };
  push(source["partes"], "");
  push(source["poloAtivo"], "ATIVO");
  push(source["poloPassivo"], "PASSIVO");
  push(source["sujeitos"], "");
  return parties;
}

export function parseDataJudHit(source: Json, numero: string, alias: string, tribunalNome: string): CaseSnapshot {
  const cnj = parseCnj(numero);
  const assuntos = asArray(source["assuntos"]).map(named).filter(Boolean);
  const single = named(source["assunto"]);
  if (single && !assuntos.includes(single)) assuntos.unshift(single);
  return {
    numero,
    numeroFormatado: cnj?.formatted ?? numero,
    tribunalAlias: alias,
    tribunalNome,
    classe: named(source["classe"]),
    assuntos,
    orgaoJulgador: named(source["orgaoJulgador"]),
    dataAjuizamento: asText(source["dataAjuizamento"]),
    grau: asText(source["grau"]),
    formato: named(source["formato"]),
    sistema: named(source["sistema"]),
    nivelSigilo: typeof source["nivelSigilo"] === "number" ? source["nivelSigilo"] : 0,
    partes: parseParties(source),
    movimentos: parseMovements(source["movimentos"]),
  };
}

export type FetchFn = typeof fetch;

/**
 * Real DataJud/CNJ public API lookup. Without DATAJUD_API_KEY this fails
 * loudly with a clear code — it never invents case data.
 */
export async function lookupCase(numeroInput: string, fetchFn: FetchFn = fetch): Promise<CaseSnapshot> {
  const cnj = parseCnj(numeroInput);
  if (!cnj) throw new DataJudError("cnj-invalid", 400);
  const tribunal = tribunalFor(cnj.segment, cnj.tribunalCode);
  if (!tribunal) throw new DataJudError("tribunal-unsupported", 400);
  const apiKey = process.env.DATAJUD_API_KEY;
  if (!apiKey) throw new DataJudError("datajud-not-configured", 503);

  const base = (process.env.DATAJUD_BASE_URL ?? "https://api-publica.datajud.cnj.jus.br").replace(/\/$/, "");
  const timeoutMs = Number(process.env.DATAJUD_TIMEOUT_MS ?? 15000);
  let res: Response;
  try {
    res = await fetchFn(`${base}/api_publica_${tribunal.alias}/_search`, {
      method: "POST",
      headers: {
        Authorization: `APIKey ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: { match: { numeroProcesso: cnj.digits } },
        size: 5,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new DataJudError("datajud-unavailable", 502);
  }

  if (res.status === 401 || res.status === 403) throw new DataJudError("datajud-auth", 502);
  if (res.status === 404) throw new DataJudError("case-not-found", 404);
  if (res.status === 429) throw new DataJudError("datajud-rate", 429);
  if (!res.ok) throw new DataJudError("datajud-unavailable", 502);

  let payload: Json;
  try {
    payload = asRecord(await res.json());
  } catch {
    throw new DataJudError("datajud-unavailable", 502);
  }
  const hits = asArray(asRecord(payload["hits"])["hits"]);
  const sources = hits.map((h) => asRecord(asRecord(h)["_source"]));
  const exact = sources.find((s) => asText(s["numeroProcesso"]).replace(/\D/g, "") === cnj.digits)
    ?? sources[0];
  if (!exact || Object.keys(exact).length === 0) throw new DataJudError("case-not-found", 404);
  return parseDataJudHit(exact, cnj.digits, tribunal.alias, tribunal.nome);
}
