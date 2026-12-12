import type { Context, Hono } from "hono";
import { all, nowIso, one, run, type PaymentRow, type SubscriptionRow, type UserRow } from "./db.js";
import {
  createMercadoPagoCheckout, createStripeCheckout, fetchMercadoPagoPayment,
  verifyMercadoPagoSignature, verifyStripeSignature,
} from "./providers.js";
import { planById } from "../shared/core.js";

export interface BillingDeps {
  requireUser: (c: Context) => UserRow | null;
  err: (c: Context, code: string, status: 400 | 401 | 403 | 404 | 409 | 429 | 502 | 503) => Response;
  rateLimited: (c: Context, bucket: string, limit: number) => boolean;
  jsonBody: (c: Context) => Promise<Record<string, unknown>>;
  str: (v: unknown) => string;
}

export function registerBilling(app: Hono, deps: BillingDeps): void {
  const { requireUser, err, rateLimited, jsonBody, str } = deps;
  app.get("/api/billing", (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    const subs = all<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE user_id = ? ORDER BY id DESC", user.id);
    const payments = all<PaymentRow>(
      "SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC", user.id);
    return c.json({
      plan: user.plan,
      providers: {
        stripe: Boolean(process.env.STRIPE_SECRET_KEY),
        mercadopago: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN),
      },
      subscriptions: subs.map((s) => ({
        id: s.id, plan: s.plan, status: s.status, provider: s.provider,
        installments: s.installments, totalCents: s.total_cents, paidCents: s.paid_cents,
        createdAt: s.created_at,
      })),
      payments: payments.map((p) => ({
        id: p.id, subscriptionId: p.subscription_id, amountCents: p.amount_cents,
        status: p.status, provider: p.provider, providerRef: p.provider_ref,
        createdAt: p.created_at, paidAt: p.paid_at,
      })),
    });
  });

  app.post("/api/billing/checkout", async (c) => {
    const user = requireUser(c);
    if (!user) return err(c, "unauthorized", 401);
    if (rateLimited(c, "checkout", 20)) return err(c, "rate-limited", 429);
    const body = await jsonBody(c);
    const plan = planById(str(body["plan"]));
    if (plan.id === "free") return err(c, "plan-invalid", 400);
    const provider = str(body["provider"]) === "stripe" ? "stripe" : "mercadopago";
    const installments = Math.min(12, Math.max(1, Math.round(Number(body["installments"] ?? 1)) || 1));
    const configured = provider === "stripe"
      ? Boolean(process.env.STRIPE_SECRET_KEY)
      : Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN);
    if (!configured) return err(c, "provider-not-configured", 503);

    let sub = one<SubscriptionRow>(
      "SELECT * FROM subscriptions WHERE user_id = ? AND plan = ? AND status IN ('pending', 'partial') ORDER BY id DESC LIMIT 1",
      user.id, plan.id);
    if (!sub) {
      const id = run(`INSERT INTO subscriptions (user_id, plan, status, provider, installments, total_cents, created_at)
        VALUES (?, ?, 'pending', ?, ?, ?, ?)`, user.id, plan.id, provider, installments, plan.priceCents, nowIso());
      sub = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", id) as SubscriptionRow;
    }
    const remaining = sub.total_cents - sub.paid_cents;
    const requested = Math.round(Number(body["amountCents"] ?? remaining));
    const amountCents = Math.min(remaining, Math.max(100, requested || remaining));
    run("UPDATE subscriptions SET provider = ?, installments = ? WHERE id = ?", provider, installments, sub.id);
    const paymentId = run(`INSERT INTO payments (subscription_id, user_id, amount_cents, status, provider, created_at)
      VALUES (?, ?, ?, 'pending', ?, ?)`, sub.id, user.id, amountCents, provider, nowIso());
    try {
      const input = {
        planName: plan.id, amountCents, installments,
        email: user.email, reference: String(sub.id),
      };
      const result = provider === "stripe"
        ? await createStripeCheckout(input)
        : await createMercadoPagoCheckout(input);
      run("UPDATE payments SET provider_ref = ? WHERE id = ?", result.ref, paymentId);
      return c.json({ url: result.url, subscriptionId: sub.id, amountCents, remainingCents: remaining - amountCents });
    } catch {
      run("UPDATE payments SET status = 'failed' WHERE id = ?", paymentId);
      return err(c, "provider-error", 502);
    }
  });

  function applyPayment(subscriptionId: number, amountCents: number, provider: string): void {
    const sub = one<SubscriptionRow>("SELECT * FROM subscriptions WHERE id = ?", subscriptionId);
    if (!sub || sub.status === "paid") return;
    const paid = Math.min(sub.total_cents, sub.paid_cents + amountCents);
    const status = paid >= sub.total_cents ? "paid" : "partial";
    run("UPDATE subscriptions SET paid_cents = ?, status = ? WHERE id = ?", paid, status, sub.id);
    const pending = one<PaymentRow>(
      "SELECT * FROM payments WHERE subscription_id = ? AND provider = ? AND status = 'pending' ORDER BY id DESC LIMIT 1",
      sub.id, provider);
    if (pending) {
      run("UPDATE payments SET status = 'paid', amount_cents = ?, paid_at = ? WHERE id = ?",
        amountCents, nowIso(), pending.id);
    } else {
      run(`INSERT INTO payments (subscription_id, user_id, amount_cents, status, provider, created_at, paid_at)
        VALUES (?, ?, ?, 'paid', ?, ?, ?)`, sub.id, sub.user_id, amountCents, provider, nowIso(), nowIso());
    }
    if (status === "paid") run("UPDATE users SET plan = ? WHERE id = ?", sub.plan, sub.user_id);
  }

  app.post("/api/webhooks/stripe", async (c) => {
    const payload = await c.req.text();
    const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
    if (!verifyStripeSignature(payload, c.req.header("stripe-signature"), secret)) {
      return err(c, "signature-invalid", 400);
    }
    const event = JSON.parse(payload) as {
      type?: string;
      data?: { object?: { client_reference_id?: string; amount_total?: number; payment_status?: string } };
    };
    if (event.type === "checkout.session.completed" && event.data?.object?.payment_status === "paid") {
      applyPayment(Number(event.data.object.client_reference_id), event.data.object.amount_total ?? 0, "stripe");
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
          applyPayment(Number(payment.externalReference), payment.amountCents, "mercadopago");
        }
      } catch {
        return err(c, "provider-error", 502);
      }
    }
    return c.json({ received: true });
  });
}
