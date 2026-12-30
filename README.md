# Samoyik (`সাময়িক`) — Temporary File & Text Vault

A responsive Next.js application for storing temporary files and plain-text notes backed by **Cloudflare R2**, **MongoDB**, and **SMTP email OTP** for the Admin Console. Ready to deploy directly to **Vercel**.

## Features

- **No landing page** — `/` opens straight to the split **Register / Sign In** portal explaining how the service works.
- **Instant user signup** — unique username (case-insensitive) + **minimum 3 characters (any characters, never trimmed)**. Clicking Register immediately logs the user in and enters `/vault`.
- **Files & Text stored in Cloudflare R2** —
  - Multi-file drag-and-drop with live progress bars.
  - Direct browser → R2 uploads via presigned PUT URLs (bypasses Vercel's 4.5 MB body limit).
  - Automatic server-proxied fallback for files `<= 4 MB` if R2 bucket CORS is not yet configured.
  - Save raw text/code notes with optional filenames, inline preview & copy, and expiry durations (`1h`, `24h`, `7d`, `30d`, `No expiry`).
  - Downloads stream via short-lived presigned R2 GET URLs with `Content-Disposition: attachment`.
- **Guaranteed R2 deletion** — whenever a user or admin removes an item (or deletes a user, bulk deletes, or purges expired items), objects are deleted from Cloudflare R2 **before** database rows are removed.
- **Admin Console (`/admin`) with SMTP OTP login** —
  - Authorized emails (`ADMIN_EMAILS`) receive a 6-digit one-time code via SMTP (hashed with HMAC-SHA256, 10-min expiry, rate-limited, max 5 attempts).
  - Full edit privileges over **users** (create, rename, reset password, suspend/activate, delete with R2 cascade).
  - Full edit privileges over **all items** (upload for any user, rename, reassign owner, change expiry, edit text content directly synced to R2, bulk delete, purge expired).

## Environment Variables

Copy `.env.example` to `.env.local` for local development, and configure the same variables in your **Vercel Project Settings**:

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string (MongoDB Atlas or self-hosted) |
| `MONGODB_DB` | No | Optional database name override (defaults to URI pathname, or `samoyik`) |
| `SESSION_SECRET` | Yes | Long random secret for HMAC hashing (e.g. `openssl rand -hex 32`) |
| `R2_ACCOUNT_ID` | Yes* | Cloudflare account ID (*or set `R2_ENDPOINT` directly) |
| `R2_ACCESS_KEY_ID` | Yes | R2 API token Access Key ID (Object Read & Write) |
| `R2_SECRET_ACCESS_KEY` | Yes | R2 API token Secret Access Key |
| `R2_BUCKET_NAME` | Yes | Target Cloudflare R2 bucket name |
| `R2_ENDPOINT` | No | Optional custom S3 endpoint override |
| `ADMIN_EMAILS` | Yes | Comma-separated allowlist of admin emails (e.g. `you@domain.com`) |
| `SMTP_HOST` | Yes | SMTP server host (e.g. `smtp.gmail.com`, `smtp.resend.com`) |
| `SMTP_PORT` | Yes | SMTP port (`587` for STARTTLS, `465` for SSL) |
| `SMTP_SECURE` | No | `true` for port `465`, `false` for `587` |
| `SMTP_USER` | Yes | SMTP username |
| `SMTP_PASS` | Yes | SMTP password / App Password |
| `SMTP_FROM` | Yes | Sender address (e.g. `"Samoyik Admin <no-reply@domain.com>"`) |
| `CRON_SECRET` | No | Optional bearer secret protecting `GET /api/cron/cleanup` |

> **MongoDB indexes**: Collections and indexes are created automatically on the first request via an idempotent `ensureIndexes()` helper. No TTL index is placed on `items` so expired objects are always deleted from Cloudflare R2 **before** their MongoDB documents are removed.

## Cloudflare R2 Setup & CORS

1. Create an R2 bucket (keep it **private** — downloads and uploads use short-lived presigned URLs).
2. Create an R2 API Token with **Object Read & Write** permissions scoped to that bucket.
3. Add a **CORS policy** in your bucket settings so browsers can upload large files directly to R2:

```json
[
  {
    "AllowedOrigins": [
      "https://your-production-domain.vercel.app",
      "http://localhost:3000"
    ],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Content-Length", "ETag"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

*(Even before CORS is added, files `<= 4 MB` and all text notes still upload automatically via the built-in server fallback.)*

## SMTP Examples

- **Gmail**: Host `smtp.gmail.com`, Port `587`, Secure `false`, User `you@gmail.com`, Pass = 16-char Google App Password.
- **Resend**: Host `smtp.resend.com`, Port `465`, Secure `true`, User `resend`, Pass = `re_...` API key.
- **Brevo**: Host `smtp-relay.brevo.com`, Port `587`, Secure `false`.

## Deploying to Vercel

1. Push this repo to GitHub and import it into Vercel.
2. Add `MONGODB_URI`, `SESSION_SECRET`, `R2_*`, `ADMIN_EMAILS`, and `SMTP_*` in **Project Settings → Environment Variables**.
3. Deploy!
4. *(Optional)* Configure a **Vercel Schedule** calling `GET /api/cron/cleanup` (with `Authorization: Bearer <CRON_SECRET>`) to periodically purge expired objects from R2 in the background. Expired items are also lazily purged when users open their vault and can be purged on demand from `/admin`.

## Local Scripts

```bash
npm run dev        # Start local Next.js dev server
npm run test       # Run unit tests
npm run typecheck  # Type-check with TypeScript
npm run lint       # Run ESLint
npm run build      # Production build
```
