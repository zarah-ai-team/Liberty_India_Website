# Liberty India — Forms Worker

A small Cloudflare Worker that receives the static site's form POSTs and sends
mail via [Resend](https://resend.com). It replaces the Next.js API routes that
could no longer run once the site became a static export.

## Endpoints

| Method & path | Replaces | Body | Sends |
|---|---|---|---|
| `POST /contact` | `/api/contact` | `{ name, email, phone, purpose, message, agree, company }` | One enquiry email to `CONTACT_TO` |
| `POST /inquiry` | `/api/inquiry` | `{ name, email, phone, month, travellers, message, itinerary:{slug,title}, company }` | Company lead to `INQUIRY_TO` + customer auto-reply |
| `POST /itinerary-download` | `/api/itinerary-otp` (old OTP gate) | `{ email, slug, title, company }` | A "downloaded" lead notice to `INQUIRY_TO`; returns `{ downloadUrl }`. Mail is best-effort — the download always proceeds. |

`company` is a honeypot — leave it empty; if filled, the request is silently
accepted and no mail is sent.

Responses: `{ ok: true }` (200), `{ errors: { field } }` (422),
`{ error: string }` (4xx/5xx). CORS is restricted to `liberty-india.com`,
`www.liberty-india.com`, and `localhost:3000` — defined in `src/index.ts`
(`CORS_ALLOWED_ORIGINS`).

## Local development

```bash
npm install
# Optional local secret for `wrangler dev` (NOT committed):
printf 'RESEND_API_KEY=re_xxx\n' > .dev.vars
npm run dev          # serves on http://localhost:8787
```

Without `RESEND_API_KEY`, mail is only logged (the forms still return success);
`/itinerary-download` still returns the static PDF path so downloads work.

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

Then set the secret (never commit it):

```bash
npx wrangler secret put RESEND_API_KEY   # Resend API key
```

`CONTACT_FROM`, `CONTACT_TO`, and `INQUIRY_TO` are non-secret `[vars]` in
`wrangler.toml` — edit them there (keep `CONTACT_FROM` on a Resend-verified
domain, e.g. `liberty-india.com`).

## Verify it's configured (do this after every deploy)

Open the deployed URL in a browser — `GET /` (or `/health`) returns a
**no-secrets** config report:

```
{ "ok": true, "emailConfigured": true,
  "from": "Liberty India <no-reply@liberty-india.com>", ... , "warnings": [] }
```

- `emailConfigured: false` → `RESEND_API_KEY` is **not set**. The forms will still
  return success but **send no email** (this is the usual "contact form works but
  no mail arrives" cause). Run `wrangler secret put RESEND_API_KEY` and redeploy.
- Non-empty `warnings[]` lists exactly what's missing.

> Even with `emailConfigured: true`, real delivery also needs the **Resend domain
> to be Verified** (green) in the Resend dashboard — adding the DNS records is not
> enough on its own; Resend must confirm them. Until then Resend rejects sends
> from `@liberty-india.com` and the forms return a 502.

## Wire the site to this Worker

Copy the deployed URL (e.g. `https://liberty-india-forms.<subdomain>.workers.dev`)
into the site's `.env`:

```
NEXT_PUBLIC_CONTACT_ENDPOINT=https://liberty-india-forms.<subdomain>.workers.dev
```

then rebuild the site (`npm run build`) so it's inlined into the static bundle.
The frontend posts to `${NEXT_PUBLIC_CONTACT_ENDPOINT}/contact`, `/inquiry`, and
`/itinerary-download`.
