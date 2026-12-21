import { createHmac, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

export function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

async function sendMail(to: string, subject: string, text: string): Promise<void> {
  if (!smtpConfigured()) throw new Error("smtp-not-configured");
  const port = Number(process.env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: process.env.SMTP_FROM, to, subject, text });
}

export async function sendResetEmail(email: string, link: string): Promise<void> {
  await sendMail(
    email,
    "Nubima — redefinir senha / reset password / restablecer contraseña",
    `Link para definir nova senha no Nubima (válido por 1 hora):\n${link}\n\n` +
      `Link to set a new password on Nubima (valid for 1 hour):\n${link}\n\n` +
      `Enlace para definir una nueva contraseña en Nubima (válido por 1 hora):\n${link}`,
  );
}

export async function sendMovementAlert(email: string, numeroFormatado: string, movementName: string): Promise<void> {
  const appUrl = process.env.APP_URL ?? "http://localhost:8787";
  await sendMail(
    email,
    `Nubima — movimentação nova no processo ${numeroFormatado}`,
    `O processo ${numeroFormatado} registrou movimentação nova: ${movementName}.\n` +
      `Consulte a pauta atualizada no Nubima: ${appUrl}\n\n` +
      `Case ${numeroFormatado} recorded a new movement: ${movementName}. Check the updated docket on Nubima: ${appUrl}\n\n` +
      `El proceso ${numeroFormatado} registró una actuación nueva: ${movementName}. Consulte la pauta actualizada en Nubima: ${appUrl}`,
  );
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function verifyStripeSignature(payload: string, header: string | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=", 2) as [string, string]));
  const t = parts["t"];
  const v1 = parts["v1"];
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return safeEqual(expected, v1);
}

export function verifyMercadoPagoSignature(
  header: string | undefined, requestId: string | undefined, dataId: string, secret: string,
): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;
  const manifest = `id:${dataId};request-id:${requestId ?? ""};ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqual(expected, v1);
}

export interface CheckoutInput {
  planName: string;
  amountCents: number;
  installments: number;
  email: string;
  reference: string;
}

export interface CheckoutResult { url: string; ref: string }

export async function createStripeCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("provider-not-configured");
  const appUrl = process.env.APP_URL ?? "http://localhost:8787";
  const apiBase = (process.env.STRIPE_API_BASE ?? "https://api.stripe.com").replace(/\/$/, "");
  const form = new URLSearchParams({
    mode: "payment",
    success_url: `${appUrl}/?billing=ok`,
    cancel_url: `${appUrl}/?billing=cancel`,
    customer_email: input.email,
    client_reference_id: input.reference,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": String(input.amountCents),
    "line_items[0][price_data][product_data][name]": `Nubima ${input.planName}`,
    "payment_method_types[0]": "card",
  });
  if (input.installments > 1) {
    form.set("payment_method_options[card][installments][enabled]", "true");
    form.set("payment_method_options[card][installments][plan][count]", String(input.installments));
    form.set("payment_method_options[card][installments][plan][interval]", "month");
    form.set("payment_method_options[card][installments][plan][type]", "fixed_count");
  }
  const res = await fetch(`${apiBase}/v1/checkout/sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const data = (await res.json()) as { id?: string; url?: string; error?: { message?: string } };
  if (!res.ok || !data.url) throw new Error(data.error?.message ?? "stripe-error");
  return { url: data.url, ref: data.id ?? "" };
}

export async function createMercadoPagoCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) throw new Error("provider-not-configured");
  const appUrl = process.env.APP_URL ?? "http://localhost:8787";
  const apiBase = (process.env.MERCADO_PAGO_API_BASE ?? "https://api.mercadopago.com").replace(/\/$/, "");
  const res = await fetch(`${apiBase}/checkout/preferences`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ title: `Nubima ${input.planName}`, quantity: 1, currency_id: "BRL", unit_price: input.amountCents / 100 }],
      payer: { email: input.email },
      external_reference: input.reference,
      payment_methods: { installments: input.installments },
      back_urls: { success: `${appUrl}/?billing=ok`, failure: `${appUrl}/?billing=cancel`, pending: `${appUrl}/?billing=pending` },
      auto_return: "approved",
      notification_url: `${appUrl}/api/webhooks/mercadopago`,
    }),
  });
  const data = (await res.json()) as { id?: string; init_point?: string; message?: string };
  if (!res.ok || !data.init_point) throw new Error(data.message ?? "mercadopago-error");
  return { url: data.init_point, ref: data.id ?? "" };
}

export async function fetchMercadoPagoPayment(id: string): Promise<{ status: string; externalReference: string; amountCents: number }> {
  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) throw new Error("provider-not-configured");
  const apiBase = (process.env.MERCADO_PAGO_API_BASE ?? "https://api.mercadopago.com").replace(/\/$/, "");
  const res = await fetch(`${apiBase}/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await res.json()) as { status?: string; external_reference?: string; transaction_amount?: number };
  if (!res.ok) throw new Error("mercadopago-error");
  return {
    status: data.status ?? "",
    externalReference: data.external_reference ?? "",
    amountCents: Math.round((data.transaction_amount ?? 0) * 100),
  };
}
