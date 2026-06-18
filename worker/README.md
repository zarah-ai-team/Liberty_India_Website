# Liberty India — Forms Worker

A small Cloudflare Worker that receives the static site's form POSTs and sends
mail via [Resend](https://resend.com). It replaces the Next.js API routes that
could no longer run once the site became a static export.

## Endpoints

| Method & path | Replaces | Body | Sends |
|---|---|---|---|
| `POST /contact` | `/api/contact` | `{ name, email, phone, purpose, message, agree, company }` | One enquiry email to `CONTACT_TO` |
| `POST /inquiry` | `/api/inquiry` | `{ name, email, phone, month, travellers, message, itinerary:{slug,title}, company }` | Company lead to `INQUIRY_TO` + customer auto-reply |
| `POST /itinerary-otp` | `/api/itinerary-otp` | `{ step:'request', email, slug, title }` / `{ step:'verify', token, otp }` | 6-digit code email; on verify, a "downloaded" notice + `{ downloadUrl }` |

`company` is a honeypot — leave it empty; if filled, the request is silently
accepted and no mail is sent.

Responses: `{ ok: true }` (200), `{ errors: { field } }` (422),
`{ error: string }` (4xx/5xx). CORS is restricted to `liberty-india.com`,
`www.liberty-india.com`, and `localhost:3000` — defined in `src/index.ts`
(`CORS_ALLOWED_ORIGINS`).

## Local development

```bash
npm install
# Optional local secrets for `wrangler dev` (NOT committed):
printf 'RESEND_API_KEY=re_xxx\nOTP_SECRET=dev-secret\n' > .dev.vars
npm run dev          # serves on http://localhost:8787
```

Without `RESEND_API_KEY`, mail is only logged and `/itinerary-otp` returns the
code as `devOtp` so the flow is fully testable locally.

Quick check:

```bash
curl -i -X POST http://localhost:8787/contact \
  -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
  -d '{"name":"Test User","email":"t@example.com","phone":"9811116747","purpose":"premium-leisure","agree":true}'
```

## Deploy

```bash
npm install
npx wrangler deploy
```

Then set the secrets (never commit these):

```bash
npx wrangler secret put RESEND_API_KEY   # Resend API key
npx wrangler secret put OTP_SECRET        # e.g. `openssl rand -hex 32`
```

`CONTACT_FROM`, `CONTACT_TO`, and `INQUIRY_TO` are non-secret `[vars]` in
`wrangler.toml` — edit them there (keep `CONTACT_FROM` on a Resend-verified
domain, e.g. `liberty-india.com`).

## Wire the site to this Worker

Copy the deployed URL (e.g. `https://liberty-india-forms.<subdomain>.workers.dev`)
into the site's `.env`:

```
NEXT_PUBLIC_CONTACT_ENDPOINT=https://liberty-india-forms.<subdomain>.workers.dev
```

then rebuild the site (`npm run build`) so it's inlined into the static bundle.
The frontend posts to `${NEXT_PUBLIC_CONTACT_ENDPOINT}/contact`, `/inquiry`, and
`/itinerary-otp`.
