/**
 * Liberty India forms Worker.
 *
 * Ports the former Next.js route handlers (deleted when the site moved to a
 * static export) to a Cloudflare Worker:
 *   POST /contact         ← Footer contact form           (was /api/contact)
 *   POST /inquiry         ← "Speak to an Expert" forms     (was /api/inquiry)
 *   POST /itinerary-otp    ← itinerary download OTP gate    (was /api/itinerary-otp)
 *
 * Mail is sent via the Resend REST API using the same from/to/template as
 * before. Response shapes are unchanged so the existing frontend UX works:
 *   { ok: true }            (200)
 *   { errors: { field } }   (422)
 *   { error: string }       (4xx/5xx)
 * Without RESEND_API_KEY mail is logged and the request still "succeeds"
 * (same dev behaviour as the old routes); the OTP step also returns `devOtp`.
 */

import { sign, verifyToken, otpHash, generateOtp } from './otp';

export interface Env {
  RESEND_API_KEY?: string;
  CONTACT_FROM?: string;
  CONTACT_TO?: string;
  INQUIRY_TO?: string;
  OTP_SECRET?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL = 10 * 60 * 1000; // 10 minutes
const OTP_SECRET_FALLBACK = 'liberty-india-dev-otp-secret-change-me-in-prod';
const DEFAULT_FROM = 'Liberty India <onboarding@resend.dev>';

// ─── CORS: single source of truth for allowed browser origins ───────────────
// The ONLY origins permitted to call this Worker from a browser: the production
// site, its www variant, and localhost for dev testing. Edit here, nowhere else.
const CORS_ALLOWED_ORIGINS = [
  'https://liberty-india.com',
  'https://www.liberty-india.com',
  'http://localhost:3000',
];

type Json = (data: unknown, status?: number) => Response;

interface OtpPayload {
  e: string; // email
  s: string; // slug
  t: string; // title
  x: number; // expiry (ms)
  h: string; // otp hash
}

// ─── CORS ─────────────────────────────────────────────────────────────────

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (CORS_ALLOWED_ORIGINS.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

// ─── Resend ───────────────────────────────────────────────────────────────

interface ResendPayload {
  from: string;
  to: string[];
  subject: string;
  html: string;
  reply_to?: string;
}

/** Sends via Resend. Returns ok=true (skipped) when no key is set (dev). */
async function sendResend(env: Env, payload: ResendPayload): Promise<{ ok: boolean }> {
  const apiKey = env.RESEND_API_KEY;
  if (!apiKey) {
    console.info('[worker] RESEND_API_KEY not set — would send:', payload.to.join(', '), '|', payload.subject);
    return { ok: true };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error('[worker] Resend error:', res.status, await res.text());
    return { ok: false };
  }
  return { ok: true };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ─── Handlers ───────────────────────────────────────────────────────────────

async function handleContact(body: Record<string, unknown>, env: Env, json: Json): Promise<Response> {
  // Honeypot: real users never fill the hidden field. Pretend success, send nothing.
  if (String(body.company ?? '').trim() !== '') return json({ ok: true });

  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const purpose = String(body.purpose ?? '').trim();
  const message = String(body.message ?? '').trim();

  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = 'Please enter your name.';
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email address.';
  if (phone.replace(/\D/g, '').length < 7) errors.phone = 'Please enter a valid phone number.';
  if (!purpose) errors.purpose = 'Please select a purpose.';
  if (body.agree !== true) errors.agree = 'Please accept the terms to continue.';
  if (Object.keys(errors).length > 0) return json({ errors }, 422);

  const to = env.CONTACT_TO ?? 'India@liberty-india.com';
  const from = env.CONTACT_FROM ?? DEFAULT_FROM;

  const html = `
    <h2>New enquiry from liberty-india.com</h2>
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
    <p><strong>Purpose:</strong> ${escapeHtml(purpose)}</p>
    <p><strong>Message:</strong></p>
    <p>${escapeHtml(message || '—').replace(/\n/g, '<br/>')}</p>
  `;

  const sent = await sendResend(env, {
    from,
    to: [to],
    reply_to: email,
    subject: `New enquiry: ${purpose} — ${name}`,
    html,
  });
  if (!sent.ok) {
    return json({ error: 'We could not send your message. Please try again or email us directly.' }, 502);
  }
  return json({ ok: true });
}

async function handleInquiry(
  body: Record<string, unknown>,
  env: Env,
  json: Json,
  ctx: ExecutionContext,
): Promise<Response> {
  if (String(body.company ?? '').trim() !== '') return json({ ok: true });

  const name = String(body.name ?? '').trim();
  const email = String(body.email ?? '').trim();
  const phone = String(body.phone ?? '').trim();
  const month = String(body.month ?? '').trim();
  const travellers = body.travellers != null ? String(body.travellers).trim() : '';
  const message = String(body.message ?? '').trim();
  const itinerary = (body.itinerary ?? {}) as { slug?: string; title?: string };
  const itinerarySlug = String(itinerary.slug ?? '').trim();
  const itineraryTitle = String(itinerary.title ?? '').trim();

  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = 'Please enter your name.';
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email address.';
  if (phone.replace(/\D/g, '').length < 7) errors.phone = 'Please enter a valid phone number.';
  if (Object.keys(errors).length > 0) return json({ errors }, 422);

  const to = env.INQUIRY_TO ?? env.CONTACT_TO ?? 'India@liberty-india.com';
  const from = env.CONTACT_FROM ?? DEFAULT_FROM;
  const subjectTitle = itineraryTitle || 'Itinerary inquiry';

  const companyHtml = `
    <h2>New itinerary inquiry from liberty-india.com</h2>
    <p><strong>Itinerary:</strong> ${escapeHtml(itineraryTitle || '—')}${
      itinerarySlug ? ` <em>(${escapeHtml(itinerarySlug)})</em>` : ''
    }</p>
    <hr/>
    <p><strong>Name:</strong> ${escapeHtml(name)}</p>
    <p><strong>Email:</strong> ${escapeHtml(email)}</p>
    <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
    <p><strong>Preferred travel month:</strong> ${escapeHtml(month || '—')}</p>
    <p><strong>Travellers:</strong> ${escapeHtml(travellers || '—')}</p>
    <p><strong>Message:</strong></p>
    <p>${escapeHtml(message || '—').replace(/\n/g, '<br/>')}</p>
  `;

  const customerHtml = `
    <div style="font-family: Georgia, serif; color: #424242; max-width: 560px; line-height: 1.6;">
      <h2 style="color: #141313; font-weight: 600;">Thank you for your inquiry, ${escapeHtml(
        name.split(' ')[0] || name,
      )}.</h2>
      <p>We've received your enquiry${
        itineraryTitle ? ` about <strong>${escapeHtml(itineraryTitle)}</strong>` : ''
      }.</p>
      <p>A Liberty India travel specialist will personally review your request and reach out within <strong>24 hours</strong> to start shaping your journey.</p>
      <p>If anything urgent comes up before then, you can reply to this email or write to us at <a href="mailto:${escapeHtml(
        to,
      )}" style="color: #E07B39;">${escapeHtml(to)}</a>.</p>
      <p style="margin-top: 28px;">Warmly,<br/>The Liberty India team</p>
    </div>
  `;

  // 1. Company lead — must succeed.
  const companySent = await sendResend(env, {
    from,
    to: [to],
    reply_to: email,
    subject: `New itinerary inquiry: ${subjectTitle} — ${name}`,
    html: companyHtml,
  });
  if (!companySent.ok) {
    return json({ error: 'We could not send your inquiry. Please try again or email us directly.' }, 502);
  }

  // 2. Customer auto-reply — best-effort; don't fail the request, and keep it
  //    alive past the response with waitUntil.
  ctx.waitUntil(
    sendResend(env, {
      from,
      to: [email],
      subject: 'We received your inquiry — Liberty India',
      html: customerHtml,
    }).then((r) => {
      if (!r.ok) console.error('[worker] inquiry customer auto-reply failed');
    }),
  );

  return json({ ok: true });
}

async function handleOtp(
  body: Record<string, unknown>,
  env: Env,
  json: Json,
): Promise<Response> {
  const secret = env.OTP_SECRET || OTP_SECRET_FALLBACK;
  const from = env.CONTACT_FROM ?? DEFAULT_FROM;

  if (body.step === 'request') {
    const email = String(body.email ?? '').trim();
    const slug = String(body.slug ?? '').trim();
    const title = String(body.title ?? 'your itinerary').trim();

    if (!EMAIL_RE.test(email)) {
      return json({ errors: { email: 'Please enter a valid email address.' } }, 422);
    }
    if (!slug) return json({ error: 'Missing itinerary.' }, 400);

    const otp = generateOtp();
    const token = await sign(secret, {
      e: email.toLowerCase(),
      s: slug,
      t: title,
      x: Date.now() + OTP_TTL,
      h: await otpHash(secret, otp, email, slug),
    } satisfies OtpPayload);

    const html = `
      <div style="font-family: Georgia, serif; color: #424242; max-width: 520px; line-height: 1.6;">
        <h2 style="color: #141313; font-weight: 600;">Your download verification code</h2>
        <p>Use this code to download <strong>${escapeHtml(title)}</strong>:</p>
        <p style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #E07B39; margin: 20px 0;">${otp}</p>
        <p style="font-size: 13px; color: #6b6b6b;">This code expires in 10 minutes. If you didn't request it, you can ignore this email.</p>
        <p style="margin-top: 24px;">Warmly,<br/>The Liberty India team</p>
      </div>`;

    await sendResend(env, { from, to: [email], subject: 'Your Liberty India download code', html });

    const devOtp = env.RESEND_API_KEY ? undefined : otp;
    return json({ ok: true, token, ...(devOtp ? { devOtp } : {}) });
  }

  if (body.step === 'verify') {
    const token = String(body.token ?? '');
    const otp = String(body.otp ?? '').trim();

    const payload = await verifyToken<OtpPayload>(secret, token);
    if (!payload) {
      return json({ error: 'Session expired. Please request a new code.' }, 400);
    }
    if (typeof payload.x !== 'number' || payload.x < Date.now()) {
      return json({ error: 'Your code has expired. Please request a new one.' }, 400);
    }
    if (!/^\d{6}$/.test(otp) || (await otpHash(secret, otp, payload.e, payload.s)) !== payload.h) {
      return json({ errors: { otp: 'Incorrect code. Please try again.' } }, 422);
    }

    // Notify Liberty India who downloaded which journey.
    const to = env.INQUIRY_TO ?? env.CONTACT_TO ?? 'India@liberty-india.com';
    await sendResend(env, {
      from,
      to: [to],
      reply_to: payload.e,
      subject: `Itinerary downloaded: ${payload.t}`,
      html: `
        <div style="font-family: Georgia, serif; color: #424242; max-width: 560px; line-height: 1.6;">
          <h2 style="color: #141313; font-weight: 600;">An itinerary was downloaded</h2>
          <p><strong>Journey:</strong> ${escapeHtml(payload.t)} <em>(${escapeHtml(payload.s)})</em></p>
          <p><strong>Downloaded by:</strong> <a href="mailto:${escapeHtml(payload.e)}" style="color:#E07B39;">${escapeHtml(payload.e)}</a></p>
        </div>`,
    });

    // The PDF is now a static file shipped with the site (built at deploy time).
    // Hand back its same-origin path; the client triggers the download.
    return json({ ok: true, downloadUrl: `/downloads/${payload.s}.pdf` });
  }

  return json({ error: 'Unknown step.' }, 400);
}

// ─── Entry point ─────────────────────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const cors = corsHeaders(request);
    const json: Json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json', ...cors },
      });

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'POST') {
      return json({ error: 'Method not allowed.' }, 405);
    }

    const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/';

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return json({ error: 'Invalid request.' }, 400);
    }

    try {
      if (path === '/contact') return await handleContact(body, env, json);
      if (path === '/inquiry') return await handleInquiry(body, env, json, ctx);
      if (path === '/itinerary-otp') return await handleOtp(body, env, json);
      return json({ error: 'Not found.' }, 404);
    } catch (err) {
      console.error('[worker] Unexpected error:', err);
      return json({ error: 'Something went wrong. Please try again later.' }, 500);
    }
  },
};
