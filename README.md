# Keynest

A security-first, full-stack Next.js (App Router, JavaScript) SaaS application for developers to centrally store, organize, search, reveal, update, and manage API keys, OAuth client secrets, and access tokens.

## Security Architecture

- **Envelope Encryption (AES-256-GCM)**:
  - Each credential record generates a unique random 256-bit Data Encryption Key (DEK).
  - Each sensitive field (`apiKey`, `clientId`, `clientSecret`, `accessToken`, `refreshToken`, `additionalSecret`) is encrypted on the server with AES-256-GCM using a unique 96-bit nonce (`iv`) and Additional Authenticated Data (AAD) binding `{ v, u: userId, c: credentialId, f: fieldName }`.
  - The DEK is wrapped with a server-side 256-bit master key using AES-256-GCM and `EncryptionContext: { userId, credentialId, purpose: "credential-dek" }`.
  - Editing any sensitive field rotates the record to a fresh 256-bit DEK and fresh nonces.
  - Plaintext DEKs are zeroized in memory immediately after encryption/decryption.
- **Zero Plaintext Persistence or Indexing**:
  - Sensitive credential values are never stored in plaintext in PostgreSQL, never indexed or searched, never returned in list/get metadata endpoints, and never written to audit logs or application logs.
  - Dashboard and list views return metadata and non-reversible masked previews only.
  - `POST /api/credentials/[id]/reveal` decrypts only the single requested field on demand after verifying ownership and rate limits.
- **Authentication & Sessions**:
  - Password hashing with **Argon2id** (`@node-rs/argon2`).
  - Email verification using cryptographically random 6-digit codes hashed with HMAC-SHA256 (10-minute expiry, single-use, max 5 attempts, invalidated on resend).
  - Database-backed opaque sessions stored in `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookies.
  - Expiring, single-use password reset tokens that invalidate all active sessions on completion.
  - Same-origin CSRF validation, PostgreSQL-backed rate limiting, and strict HTTP security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `HSTS` in production).

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router, JavaScript), Tailwind CSS v4, Lucide React, React Hook Form, Zod
- **Backend**: Next.js Route Handlers (Node.js) + modular `src/server/` domain services
- **Database & ORM**: PostgreSQL + Prisma ORM v6
- **Email**: Resend
- **Encryption**: Node.js `crypto` (`aes-256-gcm`)
- **Testing**: Vitest

---

## Project Setup

```bash
cd keynest
npm install
cp .env.example .env
```

---

## Required Environment Variables

Configure `.env` (or Vercel Environment Variables) using `.env.example`:

| Variable | Required | Description |
| --- | --- | --- |
| `APP_URL` | Yes | Public base URL of the app (e.g., `http://localhost:3000` or `https://your-app.vercel.app`) |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Random 32+ byte secret (`openssl rand -hex 32`) for session/token HMACs |
| `OTP_HMAC_SECRET` | Recommended | Separate 32+ byte secret (`openssl rand -hex 32`) for email verification code HMACs |
| `RESEND_API_KEY` | Yes | Resend API key for verification codes, password resets, and security alerts |
| `EMAIL_FROM` | Yes | Verified sender address in Resend (e.g., `KeyVault <noreply@yourdomain.com>`) |
| `CREDENTIAL_MASTER_KEY` | Yes | Random 32-byte hex key (`openssl rand -hex 32`) used to wrap per-credential data keys |

Keep the same `CREDENTIAL_MASTER_KEY` across restarts and deployments. Losing or changing it makes credentials encrypted with the previous key unrecoverable. Store it as a secret in your deployment environment and never commit it.

---

## Database Setup & Prisma Migrations

### Option A: Local PostgreSQL via Docker

```bash
docker compose up -d
```

This starts PostgreSQL 16 on `localhost:5432` with database `keynest`.

### Apply Migrations & Generate Client

```bash
npx prisma generate
npx prisma migrate deploy
```

For schema changes during active development:

```bash
npx prisma migrate dev --name describe_change
```

---

## Email Provider Configuration (Resend)

1. Create an account at Resend and verify your sending domain.
2. Generate an API key with sending permissions and set `RESEND_API_KEY`.
3. Set `EMAIL_FROM` to an address on your verified domain.
4. Without `RESEND_API_KEY`, registration, resend verification, and password reset endpoints will fail explicitly rather than logging verification codes.

---

## Local Development

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Testing & Verification

Run the automated test suite (encryption, authentication & recovery, credential CRUD, cross-user isolation, rate limiting, and plaintext leakage checks):

```bash
npm test
```

Run ESLint and a production build check:

```bash
npm run lint
npm run build
```

---

## Deployment on Vercel

1. Push the `keynest` repository to GitHub/GitLab/Bitbucket.
2. Import the project into Vercel (root directory: `keynest`).
3. Provision a managed PostgreSQL database (e.g., Neon, Supabase, or Vercel Postgres) and set `DATABASE_URL`.
4. Add all required environment variables (`APP_URL`, `AUTH_SECRET`, `OTP_HMAC_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `CREDENTIAL_MASTER_KEY`).
5. The configured Vercel build runs `prisma migrate deploy` before generating Prisma Client and building the app. Redeploy after setting `DATABASE_URL` to migrate an existing deployment. You can also run `npx prisma migrate deploy` manually against the production database before deployment.
6. Verify HTTPS is enforced (Vercel provides HTTPS automatically) and review `next.config.mjs` security headers.

---

## Backup & Permanent Deletion Notes

When a user deletes a credential or account, PostgreSQL immediately removes the encrypted credential row (`encryptedFields` and `encryptedDataKey`). However, automated database snapshots and point-in-time recovery (PITR) backups retain encrypted ciphertext until your database provider's backup retention window expires.
