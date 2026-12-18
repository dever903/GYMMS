import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { recordMailLog, recordProblem } from '../lib/superadmin-store';

export function generateOtpCode(): string {
  const num = crypto.randomInt(100000, 1000000);
  return num.toString();
}

export function hashOtp(code: string): string {
  return crypto.createHash('sha256').update(code).digest('hex');
}

export function verifyOtpHash(code: string, expectedHash: string): boolean {
  const actualHash = Buffer.from(hashOtp(code), 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualHash.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualHash, expectedBuf);
}

export interface TransactionalEmailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
  senderName?: string;
  replyTo?: string;
}

/**
 * Sends a high-deliverability transactional email with multipart HTML + plain-text,
 * explicit sender/replyTo, and transactional headers (never spam trigger words).
 */
function extractEmailAddress(raw: string): string {
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim();
}

export async function sendTransactionalEmail(options: TransactionalEmailOptions): Promise<boolean> {
  const pureFrom = extractEmailAddress(env.SMTP_FROM);
  const pureReplyTo = extractEmailAddress(options.replyTo ?? env.SMTP_REPLY_TO ?? pureFrom);
  const fromAddress = options.senderName
    ? `"${options.senderName.replace(/"/g, '')}" <${pureFrom}>`
    : `"GYM OS" <${pureFrom}>`;

  if (env.BREVO_API_KEY) {
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        headers: {
          'api-key': env.BREVO_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            name: options.senderName || 'GYM OS',
            email: pureFrom,
          },
          to: [{ email: options.to }],
          replyTo: { email: pureReplyTo },
          subject: options.subject,
          textContent: options.text,
          htmlContent: options.html,
          headers: {
            'X-Auto-Response-Suppress': 'OOF, AutoReply',
          },
        }),
      });
      if (!res.ok) {
        const errText = await res.text();
        console.warn(`[TransactionalEmail] Brevo delivery failed (${res.status}): ${errText}`);
        console.info(`[TransactionalEmail Fallback] To: ${options.to} | Subject: ${options.subject}\n${options.text}`);
        recordMailLog({
          gymId: null,
          gymName: options.senderName ?? null,
          recipient: options.to,
          subject: options.subject,
          type: 'OTP',
          status: 'FAILED',
          providerMessageId: null,
          errorReason: errText.slice(0, 200),
          triggerSource: 'brevo',
        });
        recordProblem({
          severity: 'high',
          category: 'email',
          title: `Brevo email/OTP failed (${res.status})`,
          details: `Recipient: ${options.to} | Sender: ${pureFrom} | Error: ${errText.slice(0, 220)}`,
        });
        return false;
      }
      recordMailLog({
        gymId: null,
        gymName: options.senderName ?? null,
        recipient: options.to,
        subject: options.subject,
        type: 'OTP',
        status: 'SENT',
        providerMessageId: null,
        errorReason: null,
        triggerSource: 'brevo',
      });
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn('[TransactionalEmail] Brevo network error:', msg);
      console.info(`[TransactionalEmail Fallback] To: ${options.to} | Subject: ${options.subject}\n${options.text}`);
      recordProblem({
        severity: 'high',
        category: 'email',
        title: 'Brevo network error',
        details: `Recipient: ${options.to} | Sender: ${pureFrom} | Error: ${msg.slice(0, 220)}`,
      });
      return false;
    }
  }

  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT ?? 587,
        secure: (env.SMTP_PORT ?? 587) === 465,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 12000,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      });

      await transporter.sendMail({
        from: fromAddress,
        to: options.to,
        replyTo: pureReplyTo,
        subject: options.subject,
        text: options.text,
        html: options.html,
        headers: {
          'X-Auto-Response-Suppress': 'OOF, AutoReply',
          'X-Entity-Ref-ID': crypto.randomUUID(),
        },
      });
      return true;
    } catch (err) {
      console.warn('[TransactionalEmail] SMTP error:', err);
      console.info(`[TransactionalEmail Fallback] To: ${options.to} | Subject: ${options.subject}\n${options.text}`);
      return false;
    }
  }

  // Dev/test fallback when SMTP/Brevo is not configured
  console.info(`[TransactionalEmail] To: ${options.to} | Subject: ${options.subject}\n${options.text}`);
  if (env.NODE_ENV === 'production') {
    recordProblem({
      severity: 'high',
      category: 'email',
      title: 'Email/OTP provider not configured',
      details: `BREVO_API_KEY / SMTP missing on server; could not send OTP to ${options.to}.`,
    });
  }
  return false;
}

export async function sendOtpEmail(
  email: string,
  otpCode: string,
  gymName?: string,
  purpose: 'VERIFY_EMAIL' | 'PASSWORD_RESET' = 'VERIFY_EMAIL'
): Promise<boolean> {
  const brand = gymName || 'GYM OS';
  const isReset = purpose === 'PASSWORD_RESET';
  const subject = isReset
    ? `${brand}: Your password reset verification code`
    : `${brand}: Verify your email address`;

  const actionText = isReset
    ? 'Use the verification code below to reset your password:'
    : 'Use the verification code below to complete your account setup:';

  const text = [
    `${brand} Account Security`,
    '',
    actionText,
    '',
    `Verification Code: ${otpCode}`,
    '',
    `This code is valid for ${env.OTP_EXPIRES_MINUTES} minutes. If you did not request this, you can safely ignore this message.`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
    <tr><td>
      <p style="margin:0 0 12px;font-size:14px;font-weight:600;color:#2563eb;">${brand}</p>
      <h1 style="margin:0 0 12px;font-size:18px;font-weight:600;color:#0f172a;">${isReset ? 'Password Reset Code' : 'Verify Your Email'}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#475569;">${actionText}</p>
      <div style="background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:16px;text-align:center;margin:0 0 20px;">
        <span style="font-size:28px;font-weight:700;letter-spacing:6px;color:#0f172a;font-variant-numeric:tabular-nums;">${otpCode}</span>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">Valid for ${env.OTP_EXPIRES_MINUTES} minutes. If you did not request this code, no action is needed.</p>
    </td></tr>
  </table>
</body>
</html>`;

  return sendTransactionalEmail({
    to: email,
    subject,
    text,
    html,
    senderName: brand,
  });
}
