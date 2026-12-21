import type { Context, Hono } from "hono";
import {
  all, nowIso, one, run,
  type AlertRow, type CaseRow, type ClientRow, type CompanyRow, type DeadlineRow,
  type PaymentRow, type SubscriptionRow, type UserRow,
} from "./db.js";
import { DataJudError, lookupCase } from "./datajud.js";
import { sendMovementAlert, smtpConfigured } from "./providers.js";
import { publicCompany, publicUser, type ServerDeps } from "./auth.js";
import { publicClient } from "./clients.js";
import {
  csvEscape, newMovements, planById, TAGS,
  type CaseSnapshot, type Movement, type Party,
} from "../shared/core.js";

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

export function serializeCase(row: CaseRow) {
  const client = row.client_id
    ? one<ClientRow>("SELECT * FROM clients WHERE id = ? AND owner_id = ?", row.client_id, row.owner_id)
    : undefined;
  const nextDeadline = one<{ id: number; title: string; due_date: string }>(
    "SELECT id, title, due_date FROM deadlines WHERE case_id = ? AND owner_id = ? AND status = 'open' ORDER BY due_date ASC, id ASC LIMIT 1",
    row.id, row.owner_id,
  );
  return {
    id: row.id,
    clientId: client?.id ?? null,
    clientName: client?.name ?? "",
    clientHasPhoto: Boolean(client?.photo),
    nextDeadline: nextDeadline
      ? { id: nextDeadline.id, title: nextDeadline.title, dueDate: nextDeadline.due_date }
      : null,
    numero: row.numero,
    numeroFormatado: row.numero_formatado,
    tribunalAlias: row.tribunal_alias,
    tribunalNome: row.tribunal_nome,
    classe: row.classe,
    assuntos: JSON.parse(row.assuntos_json) as string[],
    orgaoJulgador: row.orgao,
    dataAjuizamento: row.ajuizamento,
    grau: row.grau,
    formato: row.formato,
    sistema: row.sistema,
    nivelSigilo: row.sigilo,
    partes: JSON.parse(row.partes_json) as Party[],
    movimentos: JSON.parse(row.movimentos_json) as Movement[],
    ultimaMovimentacao: row.ultima_movimentacao,
    ultimaData: row.ultima_data,
    novidades: row.novidades,
    tag: row.tag,
    note: row.note,
    archived: row.archived === 1,
    lastCheckedAt: row.last_checked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function refreshStoredCase(user: UserRow, row: CaseRow): Promise<{ row: CaseRow; fresh: Movement[] }> {
  const snapshot = await lookupCase(row.numero);
  const previous = JSON.parse(row.movimentos_json) as Movement[];
  const fresh = newMovements(previous, snapshot.movimentos);
  const p = snapshotParams(snapshot);
  const now = nowIso();
  run(`UPDATE cases SET classe = ?, assuntos_json = ?, orgao = ?, ajuizamento = ?, grau = ?,
       formato = ?, sistema = ?, sigilo = ?, partes_json = ?, movimentos_json = ?,
       ultima_movimentacao = ?, ultima_data = ?, novidades = novidades + ?,
       last_checked_at = ?, updated_at = ? WHERE id = ?`,
    p.classe, p.assuntos, p.orgao, p.ajuizamento, p.grau, p.formato, p.sistema, p.sigilo,
    p.partes, p.movimentos, p.ultima, p.ultimaData, fresh.length, now, now, row.id);
  if (fresh.length > 0) {
    const message = `${row.numero_formatado}: ${(fresh[0] as Movement).name}`;
    const alertId = run(
      "INSERT INTO alerts (owner_id, case_id, message, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
      user.id, row.id, message, now);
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

export function registerCasesAndAlerts(app: Hono, deps: ServerDeps): void {
  const { requireUser, err, rateLimited, jsonBody, str } = deps;

  const dataJudFailure = (c: Context, e: unknown) => {
    if (e instanceof DataJudError) {
      return err(c, e.code, e.status as 400 | 404 | 429 | 502 | 503);
    }
    return err(c, "datajud-unavailable", 502);
  };

  const ownCase = (c: Context, user: UserRow): CaseRow | undefined =>
    one<CaseRow>("SELECT * FROM cases WHERE id = ? AND owner_id = ?", Number(c.req.param("id")), user.id);

  app.post("/api/cases/search", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "search", 80)) return err(c, "rate-limited", 429);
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
    if (rateLimited(c, "search", 80)) return err(c, "rate-limited", 429);
    const body = await jsonBody(c);

    let clientId: number | null = null;
    if (body["clientId"] !== undefined && body["clientId"] !== null && body["clientId"] !== "") {
      const cid = Number(body["clientId"]);
      const cl = one<ClientRow>("SELECT * FROM clients WHERE id = ? AND owner_id = ?", cid, user.id);
      if (!cl) return err(c, "not-found", 404);
      clientId = cl.id;
    }
    const tag = typeof body["tag"] === "string" ? body["tag"] : "";
    if (tag !== "" && !(TAGS as readonly string[]).includes(tag)) return err(c, "tag-invalid", 400);
    const note = typeof body["note"] === "string" ? body["note"].slice(0, 4000) : "";

    let snapshot: CaseSnapshot;
    try {
      snapshot = await lookupCase(str(body["numero"]));
    } catch (e) {
      return dataJudFailure(c, e);
    }
    const existing = one<CaseRow>(
      "SELECT * FROM cases WHERE owner_id = ? AND numero = ?", user.id, snapshot.numero);
    if (existing) {
      if (clientId !== null) {
        run("UPDATE cases SET client_id = ?, updated_at = ? WHERE id = ?", clientId, nowIso(), existing.id);
      }
      const { row } = await refreshStoredCase(user, existing).catch(() => ({
        row: one<CaseRow>("SELECT * FROM cases WHERE id = ?", existing.id) as CaseRow,
      }));
      return c.json({ case: serializeCase(row), alreadySaved: true });
    }

    const limit = planById(user.plan).caseLimit;
    const count = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM cases WHERE owner_id = ? AND archived = 0", user.id)?.n ?? 0;
    if (limit > 0 && count >= limit) return err(c, "plan-limit", 403);

    const company = one<CompanyRow>("SELECT * FROM companies WHERE owner_id = ? ORDER BY id LIMIT 1", user.id);
    const p = snapshotParams(snapshot);
    const now = nowIso();
    const id = run(`INSERT INTO cases (owner_id, company_id, client_id, numero, numero_formatado, tribunal_alias,
        tribunal_nome, classe, assuntos_json, orgao, ajuizamento, grau, formato, sistema, sigilo,
        partes_json, movimentos_json, ultima_movimentacao, ultima_data, tag, note, last_checked_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      user.id, company?.id ?? null, clientId, snapshot.numero, snapshot.numeroFormatado, snapshot.tribunalAlias,
      snapshot.tribunalNome, p.classe, p.assuntos, p.orgao, p.ajuizamento, p.grau, p.formato,
      p.sistema, p.sigilo, p.partes, p.movimentos, p.ultima, p.ultimaData, tag, note, now, now, now);
    const row = one<CaseRow>("SELECT * FROM cases WHERE id = ?", id) as CaseRow;
    return c.json({ case: serializeCase(row) }, 201);
  });

  app.get("/api/cases", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (c.req.query("all") === "1") {
      const rows = all<CaseRow>(
        "SELECT * FROM cases WHERE owner_id = ? ORDER BY archived ASC, ultima_data DESC, id DESC",
        user.id);
      return c.json({ cases: rows.map(serializeCase) });
    }
    const archived = c.req.query("archived") === "1" ? 1 : 0;
    const rows = all<CaseRow>(
      "SELECT * FROM cases WHERE owner_id = ? AND archived = ? ORDER BY ultima_data DESC, id DESC",
      user.id, archived);
    return c.json({ cases: rows.map(serializeCase) });
  });

  app.get("/api/cases/export.csv", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const rows = all<CaseRow>("SELECT * FROM cases WHERE owner_id = ? ORDER BY ultima_data DESC", user.id);
    const header = "numero;tribunal;classe;orgao;ajuizamento;cliente;proximo_prazo;ultima_movimentacao;ultima_data;etiqueta;arquivado";
    const lines = rows.map((r) => {
      const s = serializeCase(r);
      return [
        s.numeroFormatado, s.tribunalNome, s.classe, s.orgaoJulgador, s.dataAjuizamento,
        s.clientName, s.nextDeadline ? `${s.nextDeadline.dueDate} (${s.nextDeadline.title})` : "",
        s.ultimaMovimentacao, s.ultimaData, s.tag, s.archived ? "sim" : "nao",
      ].map(csvEscape).join(";");
    });
    return new Response(`\uFEFF${header}\n${lines.join("\n")}\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nubima-processos.csv"',
      },
    });
  });

  app.get("/api/cases/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const row = ownCase(c, user);
    if (!row) return err(c, "not-found", 404);
    if (row.novidades > 0) run("UPDATE cases SET novidades = 0 WHERE id = ?", row.id);
    return c.json({ case: serializeCase({ ...row, novidades: 0 }) });
  });

  app.post("/api/cases/:id/refresh", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "search", 80)) return err(c, "rate-limited", 429);
    const row = ownCase(c, user);
    if (!row) return err(c, "not-found", 404);
    try {
      const { row: updated, fresh } = await refreshStoredCase(user, row);
      return c.json({ case: serializeCase(updated), newMovements: fresh.length });
    } catch (e) {
      return dataJudFailure(c, e);
    }
  });

  app.post("/api/cases/refresh-all", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "refresh-all", 15)) return err(c, "rate-limited", 429);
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

    if (row.archived === 1 && archived === 0) {
      const limit = planById(user.plan).caseLimit;
      const activeCount = one<{ n: number }>(
        "SELECT COUNT(*) AS n FROM cases WHERE owner_id = ? AND archived = 0", user.id)?.n ?? 0;
      if (limit > 0 && activeCount >= limit) return err(c, "plan-limit", 403);
    }

    let clientId = row.client_id;
    if ("clientId" in body) {
      if (body["clientId"] === null || body["clientId"] === "") {
        clientId = null;
      } else {
        const cl = one<ClientRow>(
          "SELECT * FROM clients WHERE id = ? AND owner_id = ?", Number(body["clientId"]), user.id);
        if (!cl) return err(c, "not-found", 404);
        clientId = cl.id;
      }
    }

    run("UPDATE cases SET note = ?, tag = ?, archived = ?, client_id = ?, updated_at = ? WHERE id = ?",
      note, tag, archived, clientId, nowIso(), row.id);
    const updated = one<CaseRow>("SELECT * FROM cases WHERE id = ?", row.id) as CaseRow;
    return c.json({ case: serializeCase(updated) });
  });

  app.delete("/api/cases/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const row = ownCase(c, user);
    if (!row) return err(c, "not-found", 404);
    run("DELETE FROM deadlines WHERE case_id = ?", row.id);
    run("DELETE FROM alerts WHERE case_id = ?", row.id);
    run("DELETE FROM cases WHERE id = ?", row.id);
    return c.json({ ok: true });
  });

  app.get("/api/alerts", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const rows = all<AlertRow>(
      "SELECT * FROM alerts WHERE owner_id = ? ORDER BY id DESC LIMIT 60", user.id);
    return c.json({
      alerts: rows.map((a) => ({
        id: a.id, caseId: a.case_id, message: a.message, status: a.status,
        createdAt: a.created_at, sentAt: a.sent_at, resolvedAt: a.resolved_at,
        resolved: Boolean(a.resolved_at),
      })),
      smtpConfigured: smtpConfigured(),
    });
  });

  app.patch("/api/alerts/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const alert = one<AlertRow>("SELECT * FROM alerts WHERE id = ? AND owner_id = ?", id, user.id);
    if (!alert) return err(c, "not-found", 404);
    const body = await jsonBody(c);
    const resolved = Boolean(body["resolved"]);
    const resolvedAt = resolved ? (alert.resolved_at ?? nowIso()) : null;
    run("UPDATE alerts SET resolved_at = ? WHERE id = ?", resolvedAt, id);
    if (resolved) {
      run("UPDATE cases SET novidades = 0 WHERE id = ? AND owner_id = ?", alert.case_id, user.id);
    }
    return c.json({
      alert: {
        id: alert.id, caseId: alert.case_id, message: alert.message, status: alert.status,
        createdAt: alert.created_at, sentAt: alert.sent_at, resolvedAt, resolved,
      },
    });
  });

  app.get("/api/account/export.json", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const company = one<CompanyRow>("SELECT * FROM companies WHERE owner_id = ? ORDER BY id LIMIT 1", user.id);
    const clients = all<ClientRow>("SELECT * FROM clients WHERE owner_id = ? ORDER BY id ASC", user.id);
    const cases = all<CaseRow>("SELECT * FROM cases WHERE owner_id = ? ORDER BY id ASC", user.id);
    const deadlines = all<DeadlineRow>("SELECT * FROM deadlines WHERE owner_id = ? ORDER BY due_date ASC", user.id);
    const alerts = all<AlertRow>("SELECT * FROM alerts WHERE owner_id = ? ORDER BY id DESC", user.id);
    const subs = all<SubscriptionRow>("SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC", user.id);
    const payments = all<PaymentRow>("SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC", user.id);

    const payload = {
      app: "nubima",
      exportedAt: nowIso(),
      user: publicUser(user),
      company: company ? publicCompany(company) : null,
      clients: clients.map((cl) => publicClient(cl, cases.filter((ca) => ca.client_id === cl.id).length)),
      cases: cases.map(serializeCase),
      deadlines: deadlines.map((d) => ({
        id: d.id, caseId: d.case_id, alertId: d.alert_id, title: d.title, dueDate: d.due_date,
        kind: d.kind, status: d.status, notes: d.notes, completedAt: d.completed_at,
        canceledAt: d.canceled_at, createdAt: d.created_at, updatedAt: d.updated_at,
      })),
      alerts: alerts.map((a) => ({
        id: a.id, caseId: a.case_id, message: a.message, status: a.status,
        createdAt: a.created_at, sentAt: a.sent_at, resolvedAt: a.resolved_at,
      })),
      billing: {
        subscriptions: subs.map((s) => ({
          id: s.id, plan: s.plan, status: s.status, provider: s.provider,
          installments: s.installments, totalCents: s.total_cents, paidCents: s.paid_cents,
          remainingCents: Math.max(0, s.total_cents - s.paid_cents),
          createdAt: s.created_at, canceledAt: s.canceled_at,
        })),
        payments: payments.map((p) => ({
          id: p.id, subscriptionId: p.subscription_id, amountCents: p.amount_cents,
          status: p.status, provider: p.provider, providerRef: p.provider_ref,
          createdAt: p.created_at, paidAt: p.paid_at,
        })),
      },
    };

    return new Response(`${JSON.stringify(payload, null, 2)}\n`, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nubima-backup.json"',
      },
    });
  });
}
