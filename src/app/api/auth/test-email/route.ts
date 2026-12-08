import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

/**
 * Diagnostic endpoint to verify SMTP configuration.
 * Requires the `x-test-secret` header to match TEST_EMAIL_SECRET env var.
 *
 * Usage:
 *   curl -X POST https://yourdomain.com/api/auth/test-email \
 *     -H "Content-Type: application/json" \
 *     -H "x-test-secret: <TEST_EMAIL_SECRET>" \
 *     -d '{"to": "you@example.com"}'
 */
export async function POST(req: NextRequest) {
  // Guard: only callable with the correct secret
  const secret = process.env.TEST_EMAIL_SECRET;
  if (!secret || req.headers.get('x-test-secret') !== secret) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;

  // Report configuration state
  const config = {
    GMAIL_USER: gmailUser ? `set (${gmailUser})` : 'NOT SET',
    GMAIL_APP_PASSWORD: gmailPass ? 'set (hidden)' : 'NOT SET',
  };

  if (!gmailUser || !gmailPass) {
    return NextResponse.json(
      { ok: false, config, error: 'Missing GMAIL_USER or GMAIL_APP_PASSWORD environment variables.' },
      { status: 503 },
    );
  }

  // Attempt to verify SMTP connection
  let verifyError: string | null = null;
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: gmailUser, pass: gmailPass },
    });
    await transporter.verify();
  } catch (err: any) {
    verifyError = err?.message ?? String(err);
  }

  if (verifyError) {
    return NextResponse.json({ ok: false, config, error: `SMTP verification failed: ${verifyError}` }, { status: 502 });
  }

  // Optionally send a real test email
  const body = await req.json().catch(() => ({}));
  const to: string | undefined = body?.to;

  if (to) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });
      await transporter.sendMail({
        from: `"Amanah" <${gmailUser}>`,
        to,
        subject: 'Amanah — SMTP test email',
        text: 'This is a test email from the Amanah diagnostic endpoint. SMTP is working correctly.',
      });
      return NextResponse.json({ ok: true, config, sent: true, to });
    } catch (err: any) {
      return NextResponse.json(
        { ok: false, config, error: `Send failed: ${err?.message ?? String(err)}` },
        { status: 502 },
      );
    }
  }

  return NextResponse.json({
    ok: true,
    config,
    sent: false,
    note: 'SMTP connection verified. Pass "to" in the body to send a test email.',
  });
}
