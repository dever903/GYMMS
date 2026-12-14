import crypto from 'node:crypto';
import { env } from '../config/env';

/**
 * Verifies a Razorpay webhook signature using HMAC-SHA256.
 * Never trust frontend payment status alone; always verify webhook or payment signature server-side.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string | Buffer,
  signature: string,
  secret: string | undefined = env.RAZORPAY_WEBHOOK_SECRET
): boolean {
  if (!secret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

/**
 * Verifies a Razorpay Checkout payment signature: hmac_sha256(orderId + "|" + paymentId, keySecret).
 */
export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string | undefined = env.RAZORPAY_KEY_SECRET
): boolean {
  if (!secret || !signature) return false;
  const payload = `${orderId}|${paymentId}`;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const signatureBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== signatureBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

export interface RazorpayOrderResult {
  configured: boolean;
  orderId: string;
  amountPaise: number;
  currency: string;
  receipt: string;
  keyId?: string;
}

/**
 * Creates a Razorpay order via Razorpay Orders API when credentials are configured,
 * or returns a clear scaffold response indicating external credentials are needed.
 */
export async function createRazorpayOrder(
  amountInr: number,
  receipt: string
): Promise<RazorpayOrderResult> {
  const amountPaise = Math.round(amountInr * 100);

  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    return {
      configured: false,
      orderId: `order_scaffold_${Date.now()}`,
      amountPaise,
      currency: 'INR',
      receipt,
    };
  }

  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Razorpay order creation failed: ${response.status} ${errText}`);
  }

  const data = (await response.json()) as { id: string; amount: number; currency: string; receipt: string };
  return {
    configured: true,
    orderId: data.id,
    amountPaise: data.amount,
    currency: data.currency,
    receipt: data.receipt,
    keyId: env.RAZORPAY_KEY_ID,
  };
}
