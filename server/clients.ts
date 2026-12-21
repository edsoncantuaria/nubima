import type { Context, Hono } from "hono";
import { all, nowIso, one, run, sniffImage, type ClientRow } from "./db.js";
import type { ServerDeps } from "./auth.js";

export function publicClient(row: ClientRow, caseCount = 0) {
  return {
    id: row.id,
    name: row.name,
    contact: row.contact,
    document: row.document,
    notes: row.notes,
    hasPhoto: Boolean(row.photo),
    caseCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function readClientInput(c: Context, deps: ServerDeps) {
  const contentType = c.req.header("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await c.req.formData();
    const name = deps.str(form.get("name"));
    const contact = deps.str(form.get("contact")).slice(0, 200);
    const document = deps.str(form.get("document")).slice(0, 60);
    const notes = deps.str(form.get("notes")).slice(0, 2000);
    const removePhoto = form.get("removePhoto") === "1";
    const file = form.get("photo");
    let photo: Uint8Array | null = null;
    let photoMime: string | null = null;
    let photoInvalid = false;
    if (file instanceof File && file.size > 0) {
      photo = new Uint8Array(await file.arrayBuffer());
      photoMime = sniffImage(photo);
      if (!photoMime) photoInvalid = true;
    }
    return { name, contact, document, notes, removePhoto, photo, photoMime, photoInvalid };
  }
  const body = await deps.jsonBody(c);
  return {
    name: deps.str(body["name"]),
    contact: deps.str(body["contact"]).slice(0, 200),
    document: deps.str(body["document"]).slice(0, 60),
    notes: deps.str(body["notes"]).slice(0, 2000),
    removePhoto: Boolean(body["removePhoto"]),
    photo: null,
    photoMime: null,
    photoInvalid: false,
  };
}

export function registerClients(app: Hono, deps: ServerDeps): void {
  const { requireUser, err } = deps;

  app.get("/api/clients", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const rows = all<ClientRow & { case_count: number }>(
      `SELECT cl.*, (SELECT COUNT(*) FROM cases ca WHERE ca.client_id = cl.id AND ca.owner_id = cl.owner_id) AS case_count
       FROM clients cl WHERE cl.owner_id = ? ORDER BY cl.name COLLATE NOCASE ASC, cl.id DESC`,
      user.id,
    );
    return c.json({ clients: rows.map((r) => publicClient(r, r.case_count)) });
  });

  app.post("/api/clients", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const input = await readClientInput(c, deps);
    if (input.name.length < 2) return err(c, "client-name-required", 400);
    if (input.photoInvalid) return err(c, "photo-invalid", 400);
    const now = nowIso();
    const id = run(
      `INSERT INTO clients (owner_id, name, contact, document, notes, photo_mime, photo, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      user.id, input.name, input.contact, input.document, input.notes,
      input.photoMime, input.photo, now, now,
    );
    const created = one<ClientRow>("SELECT * FROM clients WHERE id = ?", id) as ClientRow;
    return c.json({ client: publicClient(created, 0) }, 201);
  });

  app.put("/api/clients/:id", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const existing = one<ClientRow>("SELECT * FROM clients WHERE id = ? AND owner_id = ?", id, user.id);
    if (!existing) return err(c, "not-found", 404);
    const input = await readClientInput(c, deps);
    if (input.name.length < 2) return err(c, "client-name-required", 400);
    if (input.photoInvalid) return err(c, "photo-invalid", 400);
    const now = nowIso();
    if (input.photo) {
      run(
        `UPDATE clients SET name = ?, contact = ?, document = ?, notes = ?, photo_mime = ?, photo = ?, updated_at = ?
         WHERE id = ?`,
        input.name, input.contact, input.document, input.notes, input.photoMime, input.photo, now, id,
      );
    } else if (input.removePhoto) {
      run(
        `UPDATE clients SET name = ?, contact = ?, document = ?, notes = ?, photo_mime = NULL, photo = NULL, updated_at = ?
         WHERE id = ?`,
        input.name, input.contact, input.document, input.notes, now, id,
      );
    } else {
      run(
        "UPDATE clients SET name = ?, contact = ?, document = ?, notes = ?, updated_at = ? WHERE id = ?",
        input.name, input.contact, input.document, input.notes, now, id,
      );
    }
    const updated = one<ClientRow>("SELECT * FROM clients WHERE id = ?", id) as ClientRow;
    const count = one<{ n: number }>("SELECT COUNT(*) AS n FROM cases WHERE client_id = ? AND owner_id = ?", id, user.id)?.n ?? 0;
    return c.json({ client: publicClient(updated, count) });
  });

  app.delete("/api/clients/:id", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const existing = one<ClientRow>("SELECT * FROM clients WHERE id = ? AND owner_id = ?", id, user.id);
    if (!existing) return err(c, "not-found", 404);
    run("UPDATE cases SET client_id = NULL, updated_at = ? WHERE client_id = ? AND owner_id = ?", nowIso(), id, user.id);
    run("DELETE FROM clients WHERE id = ?", id);
    return c.json({ ok: true });
  });

  app.get("/api/clients/:id/photo", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const row = one<ClientRow>(
      "SELECT * FROM clients WHERE id = ? AND owner_id = ?", Number(c.req.param("id")), user.id);
    if (!row?.photo || !row.photo_mime) return err(c, "not-found", 404);
    return new Response(new Uint8Array(row.photo), {
      headers: { "Content-Type": row.photo_mime, "Cache-Control": "private, no-cache" },
    });
  });
}
