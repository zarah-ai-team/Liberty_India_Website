/**
 * Resolves the forms backend (Cloudflare Worker) base URL.
 *
 * The site ships as a static export with no API routes, so the footer contact
 * form, the two "Speak to an Expert" inquiry forms, and the itinerary-download
 * OTP flow all POST to a Cloudflare Worker instead. Its base URL is configured
 * at BUILD TIME via `NEXT_PUBLIC_CONTACT_ENDPOINT`.
 *
 * ⚠️ `NEXT_PUBLIC_*` is inlined into the static bundle at build time, so this
 * must be set BEFORE `npm run build` (paste the deployed Worker URL into `.env`,
 * then rebuild).
 *
 * If unset, we fall back to same-origin `/api/*` paths — handy for a
 * transitional `next dev` if the old routes are temporarily restored, but in
 * production the variable must point at the Worker.
 */
const BASE = (process.env.NEXT_PUBLIC_CONTACT_ENDPOINT ?? '').replace(/\/+$/, '');

function endpoint(path: `/${string}`): string {
  return BASE ? `${BASE}${path}` : `/api${path}`;
}

export const contactUrl = (): string => endpoint('/contact');
export const inquiryUrl = (): string => endpoint('/inquiry');
export const itineraryDownloadUrl = (): string => endpoint('/itinerary-download');
