/**
 * Stateless OTP / download tokens — WebCrypto port of the former
 * `app/lib/otp.ts` (which used `node:crypto`, unavailable in a Worker).
 *
 * No database: we email the visitor a 6-digit code and hand the client a
 * *signed* token embedding an HMAC of that code (never the code itself). On
 * verify we recompute the HMAC from the submitted code and constant-time
 * compare. A separate short-lived check authorises the static PDF download.
 *
 * All HMAC operations are async here (crypto.subtle), so the callers await them.
 */

const encoder = new TextEncoder();

async function hmacHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function base64urlEncode(str: string): string {
  const bytes = encoder.encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlDecode(b64url: string): string {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4;
  if (pad) b64 += '='.repeat(4 - pad);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/** Constant-time compare of two equal-purpose hex strings. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sign(secret: string, payload: Record<string, unknown>): Promise<string> {
  const body = base64urlEncode(JSON.stringify(payload));
  return `${body}.${await hmacHex(secret, body)}`;
}

export async function verifyToken<T = Record<string, unknown>>(
  secret: string,
  token: string,
): Promise<T | null> {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!sig) return null;
  const expected = await hmacHex(secret, body);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    return JSON.parse(base64urlDecode(body)) as T;
  } catch {
    return null;
  }
}

/** Binds the one-time code to the specific email + itinerary. */
export async function otpHash(
  secret: string,
  otp: string,
  email: string,
  slug: string,
): Promise<string> {
  return hmacHex(secret, `otp:${otp}:${email.toLowerCase().trim()}:${slug}`);
}

export function generateOtp(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, '0');
}
