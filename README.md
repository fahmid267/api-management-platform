# Keynest

A security-first, full-stack Next.js (App Router, JavaScript) SaaS application for developers to centrally store, organize, search, reveal, update, and manage API keys, OAuth client secrets, and access tokens.

## Security Architecture

- **Envelope Encryption (AWS KMS + AES-256-GCM)**:
  - Each credential record generates a unique random 256-bit Data Encryption Key (DEK).
  - Each sensitive field (`apiKey`, `clientId`, `clientSecret`, `accessToken`, `refreshToken`, `additionalSecret`) is encrypted on the server with AES-256-GCM using a unique 96-bit nonce (`iv`) and Additional Authenticated Data (AAD) binding `{ v, u: userId, c: credentialId, f: fieldName }`.
  - The DEK is wrapped using AWS KMS (`EncryptCommand` / `DecryptCommand`) with `EncryptionContext: { userId, credentialId, purpose: "credential-dek" }`.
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
- **Encryption**: AWS Key Management Service (`@aws-sdk/client-kms`) + Node.js `crypto` (`aes-256-gcm`)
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
| `AWS_REGION` | Yes | AWS region containing your KMS key (e.g., `us-east-1`) |
| `AWS_ACCESS_KEY_ID` | Yes* | IAM user/role access key with KMS `Encrypt`/`Decrypt` permissions |
| `AWS_SECRET_ACCESS_KEY` | Yes* | IAM user/role secret key |
| `AWS_KMS_KEY_ID` | Yes | KMS Key ID, Key ARN, or Alias ARN (e.g., `arn:aws:kms:us-east-1:123456789012:key/...`) |
| `KMS_LOCAL_MASTER_KEY` | Dev only | Optional 32-byte hex/base64 local key-wrapping fallback **only** for non-production offline dev when `AWS_KMS_KEY_ID` is empty |

\*In AWS environments using IAM roles/OIDC, static access keys are not required if the runtime provides credentials.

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

## AWS KMS Configuration

1. Create a **Symmetric (`SYMMETRIC_DEFAULT`)** Customer Managed Key (CMK) in AWS KMS in your target `AWS_REGION`.
2. Create a narrowly scoped IAM policy granting **only** `kms:Encrypt` and `kms:Decrypt` on that specific CMK ARN:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["kms:Encrypt", "kms:Decrypt"],
      "Resource": "arn:aws:kms:us-east-1:123456789012:key/YOUR-KEY-ID"
    }
  ]
}
```

3. Set `AWS_KMS_KEY_ID`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`.

---

## Local Development

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Testing & Verification

Run the automated test suite (encryption/KMS integration, authentication & recovery, credential CRUD, cross-user isolation, rate limiting, and plaintext leakage checks):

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
4. Add all required environment variables (`APP_URL`, `AUTH_SECRET`, `OTP_HMAC_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_KMS_KEY_ID`). Do **not** set `KMS_LOCAL_MASTER_KEY` in production.
5. Run `npx prisma migrate deploy` against your production database before or during deployment.
6. Verify HTTPS is enforced (Vercel provides HTTPS automatically) and review `next.config.mjs` security headers.

---

## Backup & Permanent Deletion Notes

When a user deletes a credential or account, PostgreSQL immediately removes the encrypted credential row (`encryptedFields` and `encryptedDataKey`). However, automated database snapshots and point-in-time recovery (PITR) backups retain encrypted ciphertext until your database provider's backup retention window expires. If immediate cryptographic erasure is required for compliance, schedule CMK rotation or account-level key retirement policies in AWS KMS.
