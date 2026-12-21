import type { Hono } from "hono";
import { all, nowIso, one, run, type CaseRow, type ClientRow, type DeadlineRow } from "./db.js";
import type { ServerDeps } from "./auth.js";
import { DEADLINE_KINDS, isValidYmd, todayYmd } from "../shared/core.js";

interface EnrichedDeadlineRow extends DeadlineRow {
  case_numero_formatado: string;
  tribunal_alias: string;
  case_classe: string;
  client_id: number | null;
  client_name: string | null;
}

export function publicDeadline(row: EnrichedDeadlineRow) {
  return {
    id: row.id,
    caseId: row.case_id,
    caseNumeroFormatado: row.case_numero_formatado,
    tribunalAlias: row.tribunal_alias,
    caseClasse: row.case_classe,
    clientId: row.client_id,
    clientName: row.client_name ?? "",
    alertId: row.alert_id,
    title: row.title,
    dueDate: row.due_date,
    kind: row.kind,
    status: row.status,
    notes: row.notes,
    completedAt: row.completed_at,
    canceledAt: row.canceled_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function loadEnrichedDeadline(id: number, ownerId: number): EnrichedDeadlineRow | undefined {
  return one<EnrichedDeadlineRow>(
    `SELECT d.*, ca.numero_formatado AS case_numero_formatado, ca.tribunal_alias, ca.classe AS case_classe,
            ca.client_id, cl.name AS client_name
     FROM deadlines d
     JOIN cases ca ON ca.id = d.case_id
     LEFT JOIN clients cl ON cl.id = ca.client_id
     WHERE d.id = ? AND d.owner_id = ?`,
    id, ownerId,
  );
}

export function registerDeadlines(app: Hono, deps: ServerDeps): void {
  const { requireUser, err, jsonBody, str } = deps;

  app.get("/api/deadlines", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const caseId = Number(c.req.query("caseId") ?? 0);
    const status = str(c.req.query("status") ?? "");
    const clauses = ["d.owner_id = ?"];
    const params: (number | string)[] = [user.id];
    if (caseId > 0) {
      clauses.push("d.case_id = ?");
      params.push(caseId);
    }
    if (status === "open" || status === "done" || status === "canceled") {
      clauses.push("d.status = ?");
      params.push(status);
    }
    const rows = all<EnrichedDeadlineRow>(
      `SELECT d.*, ca.numero_formatado AS case_numero_formatado, ca.tribunal_alias, ca.classe AS case_classe,
              ca.client_id, cl.name AS client_name
       FROM deadlines d
       JOIN cases ca ON ca.id = d.case_id
       LEFT JOIN clients cl ON cl.id = ca.client_id
       WHERE ${clauses.join(" AND ")}
       ORDER BY CASE d.status WHEN 'open' THEN 0 WHEN 'done' THEN 1 ELSE 2 END, d.due_date ASC, d.id ASC`,
      ...params,
    );
    void (null as ClientRow | null);
    return c.json({ deadlines: rows.map(publicDeadline) });
  });

  app.post("/api/deadlines", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const body = await jsonBody(c);
    const caseId = Number(body["caseId"] ?? 0);
    const targetCase = one<CaseRow>("SELECT * FROM cases WHERE id = ? AND owner_id = ?", caseId, user.id);
    if (!targetCase) return err(c, "not-found", 404);

    const title = str(body["title"]).slice(0, 240);
    if (title.length < 2) return err(c, "deadline-title-required", 400);

    const dueDate = str(body["dueDate"]);
    if (!isValidYmd(dueDate)) return err(c, "deadline-date-invalid", 400);
    if (dueDate < todayYmd()) return err(c, "deadline-past", 400);

    const rawKind = str(body["kind"]) || "prazo";
    const kind = (DEADLINE_KINDS as readonly string[]).includes(rawKind) ? rawKind : "prazo";
    const notes = str(body["notes"]).slice(0, 2000);
    const rawAlertId = body["alertId"] ? Number(body["alertId"]) : null;
    const validAlert = rawAlertId
      ? one<{ id: number }>("SELECT id FROM alerts WHERE id = ? AND owner_id = ?", rawAlertId, user.id)
      : undefined;

    const now = nowIso();
    const id = run(
      `INSERT INTO deadlines (owner_id, case_id, alert_id, title, due_date, kind, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
      user.id, targetCase.id, validAlert?.id ?? null, title, dueDate, kind, notes, now, now,
    );
    if (validAlert) {
      run("UPDATE alerts SET resolved_at = COALESCE(resolved_at, ?) WHERE id = ?", now, validAlert.id);
    }
    const created = loadEnrichedDeadline(id, user.id) as EnrichedDeadlineRow;
    return c.json({ deadline: publicDeadline(created) }, 201);
  });

  app.patch("/api/deadlines/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const existing = one<DeadlineRow>("SELECT * FROM deadlines WHERE id = ? AND owner_id = ?", id, user.id);
    if (!existing) return err(c, "not-found", 404);

    const body = await jsonBody(c);
    const title = typeof body["title"] === "string" ? body["title"].trim().slice(0, 240) : existing.title;
    if (title.length < 2) return err(c, "deadline-title-required", 400);

    let dueDate = existing.due_date;
    if (typeof body["dueDate"] === "string") {
      dueDate = body["dueDate"].trim();
      if (!isValidYmd(dueDate)) return err(c, "deadline-date-invalid", 400);
      if (dueDate !== existing.due_date && dueDate < todayYmd()) return err(c, "deadline-past", 400);
    }

    const rawKind = typeof body["kind"] === "string" ? body["kind"].trim() : existing.kind;
    const kind = (DEADLINE_KINDS as readonly string[]).includes(rawKind) ? rawKind : existing.kind;
    const notes = typeof body["notes"] === "string" ? body["notes"].trim().slice(0, 2000) : existing.notes;

    let status = existing.status;
    let completedAt = existing.completed_at;
    let canceledAt = existing.canceled_at;
    const now = nowIso();
    if (body["status"] === "open" || body["status"] === "done" || body["status"] === "canceled") {
      status = body["status"];
      completedAt = status === "done" ? (existing.completed_at ?? now) : null;
      canceledAt = status === "canceled" ? (existing.canceled_at ?? now) : null;
    }

    run(
      `UPDATE deadlines SET title = ?, due_date = ?, kind = ?, status = ?, notes = ?,
       completed_at = ?, canceled_at = ?, updated_at = ? WHERE id = ?`,
      title, dueDate, kind, status, notes, completedAt, canceledAt, now, id,
    );
    const updated = loadEnrichedDeadline(id, user.id) as EnrichedDeadlineRow;
    return c.json({ deadline: publicDeadline(updated) });
  });

  app.delete("/api/deadlines/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const existing = one<DeadlineRow>("SELECT * FROM deadlines WHERE id = ? AND owner_id = ?", id, user.id);
    if (!existing) return err(c, "not-found", 404);
    run("DELETE FROM deadlines WHERE id = ?", id);
    return c.json({ ok: true });
  });
}
