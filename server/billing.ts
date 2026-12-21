import type { Hono } from "hono";
import {
  all, nowIso, one, run,
  type CompanyRow, type PaymentRow, type SubscriptionRow,
} from "./db.js";
import type { ServerDeps } from "./auth.js";
import {
  createMercadoPagoCheckout, createStripeCheckout, fetchMercadoPagoPayment,
  verifyMercadoPagoSignature, verifyStripeSignature,
} from "./providers.js";
import { planById } from "../shared/core.js";

export function registerBilling(app: Hono, deps: ServerDeps): void {
  const { requireUser, err, rateLimited, jsonBody, str } = deps;

  app.get("/api/billing", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const subs = all<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC", user.id);
    const payments = all<PaymentRow>(
      "SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC", user.id);
    const subById = new Map(subs.map((s) => [s.id, s]));
    const activeCaseCount = one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM cases WHERE owner_id = ? AND archived = 0", user.id)?.n ?? 0;

    return c.json({
      plan: user.plan,
      caseLimit: planById(user.plan).caseLimit,
      activeCaseCount,
      providers: {
        stripe: Boolean(process.env.STRIPE_SECRET_KEY),
        mercadopago: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN),
      },
      subscriptions: subs.map((s) => ({
        id: s.id,
        plan: s.plan,
        status: s.status,
        provider: s.provider,
        installments: s.installments,
        totalCents: s.total_cents,
        paidCents: s.paid_cents,
        remainingCents: Math.max(0, s.total_cents - s.paid_cents),
        createdAt: s.created_at,
        canceledAt: s.canceled_at,
      })),
      payments: payments.map((p) => {
        const sub = subById.get(p.subscription_id);
        return {
          id: p.id,
          subscriptionId: p.subscription_id,
          plan: sub?.plan ?? "",
          installments: sub?.installments ?? 1,
          subscriptionStatus: sub?.status ?? "",
          totalCents: sub?.total_cents ?? p.amount_cents,
          paidCents: sub?.paid_cents ?? (p.status === "paid" ? p.amount_cents : 0),
          remainingCents: sub ? Math.max(0, sub.total_cents - sub.paid_cents) : 0,
          amountCents: p.amount_cents,
          status: p.status,
          provider: p.provider,
          providerRef: p.provider_ref,
          createdAt: p.created_at,
          paidAt: p.paid_at,
        };
      }),
    });
  });

  app.post("/api/billing/checkout", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "checkout", 30)) return err(c, "rate-limited", 429);
    const body = await jsonBody(c);
    const plan = planById(str(body["plan"]));
    if (plan.id === "free") return err(c, "plan-invalid", 400);
    const provider = str(body["provider"]) === "stripe" ? "stripe" : "mercadopago";
    const installments = Math.min(12, Math.max(1, Math.round(Number(body["installments"] ?? 1)) || 1));

    const existingOpen = one<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE user_id = ? AND plan = ? AND status IN ('pending', 'partial') ORDER BY id DESC LIMIT 1",
      user.id, plan.id);
    const previewRemaining = existingOpen
      ? existingOpen.total_cents - existingOpen.paid_cents
      : plan.priceCents;

    let amountCents = previewRemaining;
    if (body["amountCents"] !== undefined && body["amountCents"] !== null && body["amountCents"] !== "") {
      const requested = Math.round(Number(body["amountCents"]));
      if (!Number.isFinite(requested) || requested < 100 || requested > previewRemaining) {
        return err(c, "amount-invalid", 400);
      }
      amountCents = requested;
    }

    const configured = provider === "stripe"
      ? Boolean(process.env.STRIPE_SECRET_KEY)
      : Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN);
    if (!configured) return err(c, "provider-not-configured", 503);

    let sub = existingOpen;
    if (!sub) {
      const id = run(`INSERT INTO subscriptions (user_id, plan, status, provider, installments, total_cents, created_at)
        VALUES (?, ?, 'pending', ?, ?, ?, ?)`, user.id, plan.id, provider, installments, plan.priceCents, nowIso());
      sub = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", id) as SubscriptionRow;
    }
    const remaining = sub.total_cents - sub.paid_cents;
    run("UPDATE subscriptions SET provider = ?, installments = ? WHERE id = ?", provider, installments, sub.id);
    const paymentId = run(`INSERT INTO payments (subscription_id, user_id, amount_cents, status, provider, created_at)
      VALUES (?, ?, ?, 'pending', ?, ?)`, sub.id, user.id, amountCents, provider, nowIso());
    try {
      const input = {
        planName: plan.id,
        amountCents,
        installments,
        email: user.email,
        reference: String(sub.id),
      };
      const result = provider === "stripe"
        ? await createStripeCheckout(input)
        : await createMercadoPagoCheckout(input);
      run("UPDATE payments SET provider_ref = ? WHERE id = ?", result.ref, paymentId);
      return c.json({
        url: result.url,
        subscriptionId: sub.id,
        paymentId,
        amountCents,
        remainingCents: remaining - amountCents,
      });
    } catch {
      run("UPDATE payments SET status = 'failed' WHERE id = ?", paymentId);
      return err(c, "provider-error", 502);
    }
  });

  app.post("/api/billing/subscriptions/:id/cancel", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const sub = one<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE id = ? AND user_id = ?", id, user.id);
    if (!sub) return err(c, "not-found", 404);
    if (sub.status !== "pending" && sub.status !== "partial") {
      return err(c, "subscription-not-cancelable", 409);
    }
    const now = nowIso();
    // Preserves paid_cents and all 'paid' payment rows/receipts intact; cancels only open balance.
    run("UPDATE subscriptions SET status = 'canceled', canceled_at = ? WHERE id = ?", now, sub.id);
    run("UPDATE payments SET status = 'canceled' WHERE subscription_id = ? AND status = 'pending'", sub.id);
    const updated = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", sub.id) as SubscriptionRow;
    return c.json({
      subscription: {
        id: updated.id,
        plan: updated.plan,
        status: updated.status,
        provider: updated.provider,
        installments: updated.installments,
        totalCents: updated.total_cents,
        paidCents: updated.paid_cents,
        remainingCents: Math.max(0, updated.total_cents - updated.paid_cents),
        createdAt: updated.created_at,
        canceledAt: updated.canceled_at,
      },
    });
  });

  app.get("/api/billing/payments/:id/receipt", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const id = Number(c.req.param("id"));
    const payment = one<PaymentRow>(
      "SELECT * FROM payments WHERE id = ? AND user_id = ?", id, user.id);
    if (!payment) return err(c, "not-found", 404);
    const sub = one<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE id = ? AND user_id = ?", payment.subscription_id, user.id);
    const company = one<CompanyRow>(
      "SELECT * FROM companies WHERE owner_id = ? ORDER BY id LIMIT 1", user.id);
    const totalCents = sub?.total_cents ?? payment.amount_cents;
    const paidCents = sub?.paid_cents ?? (payment.status === "paid" ? payment.amount_cents : 0);
    return c.json({
      receipt: {
        id: payment.id,
        receiptNumber: `NB-${String(payment.id).padStart(6, "0")}`,
        issuedAt: payment.paid_at ?? payment.created_at,
        officeName: company?.name ?? user.name,
        officeDocument: company?.document ?? "",
        userName: user.name,
        userEmail: user.email,
        subscriptionId: payment.subscription_id,
        plan: sub?.plan ?? user.plan,
        installments: sub?.installments ?? 1,
        subscriptionStatus: sub?.status ?? payment.status,
        provider: payment.provider,
        providerRef: payment.provider_ref,
        paymentStatus: payment.status,
        amountCents: payment.amount_cents,
        totalCents,
        paidCents,
        remainingCents: Math.max(0, totalCents - paidCents),
      },
    });
  });

  function applyPayment(subscriptionId: number, amountCents: number, provider: string, eventKey: string, providerRef = ""): boolean {
    if (eventKey) {
      const duplicate = one<{ id: number }>(
        "SELECT id FROM payments WHERE event_key = ? AND status = 'paid'", eventKey);
      if (duplicate) return false;
    }
    const sub = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", subscriptionId);
    if (!sub || sub.status === "paid" || sub.status === "canceled" || amountCents <= 0) return false;

    const paid = Math.min(sub.total_cents, sub.paid_cents + amountCents);
    const status = paid >= sub.total_cents ? "paid" : "partial";
    const now = nowIso();
    run("UPDATE subscriptions SET paid_cents = ?, status = ? WHERE id = ?", paid, status, sub.id);

    const pending = providerRef
      ? one<PaymentRow>(
          "SELECT * FROM payments WHERE subscription_id = ? AND provider = ? AND status = 'pending' AND (provider_ref = ? OR provider_ref = '') ORDER BY id DESC LIMIT 1",
          sub.id, provider, providerRef)
      : one<PaymentRow>(
          "SELECT * FROM payments WHERE subscription_id = ? AND provider = ? AND status = 'pending' ORDER BY id DESC LIMIT 1",
          sub.id, provider);

    if (pending) {
      run(
        "UPDATE payments SET status = 'paid', amount_cents = ?, paid_at = ?, event_key = ?, provider_ref = CASE WHEN provider_ref = '' THEN ? ELSE provider_ref END WHERE id = ?",
        amountCents, now, eventKey, providerRef, pending.id,
      );
    } else {
      run(
        `INSERT INTO payments (subscription_id, user_id, amount_cents, status, provider, provider_ref, event_key, created_at, paid_at)
         VALUES (?, ?, ?, 'paid', ?, ?, ?, ?, ?)`,
        sub.id, sub.user_id, amountCents, provider, providerRef, eventKey, now, now,
      );
    }
    if (status === "paid") run("UPDATE users SET plan = ? WHERE id = ?", sub.plan, sub.user_id);
    return true;
  }

  app.post("/api/webhooks/stripe", async (c) => {
    const payload = await c.req.text();
    const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
    const sigHeader = c.req.header("stripe-signature");
    if (!verifyStripeSignature(payload, sigHeader, secret)) {
      return err(c, "signature-invalid", 400);
    }
    const event = JSON.parse(payload) as {
      id?: string;
      type?: string;
      data?: {
        object?: {
          id?: string;
          client_reference_id?: string;
          amount_total?: number;
          payment_status?: string;
        };
      };
    };
    const obj = event.data?.object;
    if (event.type === "checkout.session.completed" && obj?.payment_status === "paid") {
      const subId = Number(obj.client_reference_id);
      const rawKey = event.id ?? obj.id ?? `${subId}:${obj.amount_total ?? 0}:${payload.length}`;
      const applied = applyPayment(subId, obj.amount_total ?? 0, "stripe", `stripe:${rawKey}`, obj.id ?? "");
      return c.json({ received: true, duplicate: !applied });
    }
    return c.json({ received: true });
  });

  app.post("/api/webhooks/mercadopago", async (c) => {
    const body = await jsonBody(c);
    const data = (body["data"] ?? {}) as Record<string, unknown>;
    const dataId = str(data["id"]) || c.req.query("data.id") || "";
    const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET ?? "";
    if (!verifyMercadoPagoSignature(c.req.header("x-signature"), c.req.header("x-request-id"), dataId, secret)) {
      return err(c, "signature-invalid", 400);
    }
    if (dataId) {
      try {
        const payment = await fetchMercadoPagoPayment(dataId);
        if (payment.status === "approved") {
          const applied = applyPayment(
            Number(payment.externalReference),
            payment.amountCents,
            "mercadopago",
            `mercadopago:${dataId}`,
            dataId,
          );
          return c.json({ received: true, duplicate: !applied });
        }
      } catch {
        return err(c, "provider-error", 502);
      }
    }
    return c.json({ received: true });
  });
}
