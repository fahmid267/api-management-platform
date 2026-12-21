import "server-only";

function requireEnv(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function createConfigError(message, code) {
  const err = new Error(message);
  err.status = 503;
  err.code = code;
  return err;
}

export function isProduction() {
  return process.env.NODE_ENV === "production";
}

export function getAuthSecret() {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) {
    if (isProduction()) {
      throw createConfigError(
        "AUTH_SECRET is missing. Set it in the Vercel Production environment variables.",
        "AUTH_SECRET_NOT_CONFIGURED"
      );
    }
    // Non-production deterministic fallback only for local/test environments without .env
    return "dev-only-insecure-auth-secret-replace-in-production-32bytes";
  }
  if (secret.length < 32) {
    throw createConfigError(
      "AUTH_SECRET must be at least 32 characters long.",
      "AUTH_SECRET_INVALID"
    );
  }
  return secret;
}

export function getOtpHmacSecret() {
  const secret = process.env.OTP_HMAC_SECRET?.trim();
  if (secret) {
    if (secret.length < 32) {
      throw createConfigError(
        "OTP_HMAC_SECRET must be at least 32 characters long, or omit it to use AUTH_SECRET.",
        "OTP_HMAC_SECRET_INVALID"
      );
    }
    return secret;
  }
  return getAuthSecret();
}

export function getAppUrl() {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function getResendConfig() {
  const from = process.env.EMAIL_FROM?.trim();
  if (isProduction() && !from) {
    throw createConfigError(
      "EMAIL_FROM is required in production. Set it to a verified sender address.",
      "EMAIL_NOT_CONFIGURED"
    );
  }

  return {
    apiKey: process.env.RESEND_API_KEY?.trim() || "",
    from: from || "Keynest <noreply@example.com>",
  };
}

export function getKmsConfig() {
  return {
    region: process.env.AWS_REGION?.trim() || "us-east-1",
    keyId: process.env.AWS_KMS_KEY_ID?.trim() || "",
    localMasterKey:
      process.env.CREDENTIAL_MASTER_KEY?.trim() ||
      process.env.KMS_LOCAL_MASTER_KEY?.trim() ||
      "",
  };
}

export function assertProductionSecrets() {
  if (!isProduction()) return;
  requireEnv("DATABASE_URL");
  requireEnv("AUTH_SECRET");
  if (
    !process.env.CREDENTIAL_MASTER_KEY?.trim() &&
    !process.env.KMS_LOCAL_MASTER_KEY?.trim() &&
    !process.env.AWS_KMS_KEY_ID?.trim()
  ) {
    throw new Error(
      "Missing required environment variable: CREDENTIAL_MASTER_KEY (32-byte hex key)"
    );
  }
  requireEnv("RESEND_API_KEY");
}
