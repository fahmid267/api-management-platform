import "server-only";

const SENSITIVE_KEY_PATTERN =
  /^(api[-_]?key|client[-_]?id|client[-_]?secret|access[-_]?token|refresh[-_]?token|additional[-_]?secret|password|confirm[-_]?password|new[-_]?password|current[-_]?password|token|secret|code|otp|plaintext|dek|encryptedDataKey|encryptedFields|sessionToken|passwordHash)$/i;

export const CREDENTIAL_SECRET_FIELDS = [
  "apiKey",
  "clientId",
  "clientSecret",
  "accessToken",
  "refreshToken",
  "additionalSecret",
];

/**
 * Recursively redacts sensitive keys from objects before logging or writing audit metadata.
 */
export function redactSensitiveKeys(value, depth = 0) {
  if (depth > 6) return "[REDACTED_DEPTH]";
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveKeys(item, depth + 1));
  }

  const sanitized = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = "[REDACTED]";
    } else {
      sanitized[key] = redactSensitiveKeys(val, depth + 1);
    }
  }
  return sanitized;
}

/**
 * Creates a non-reversible masked preview for display in credential tables/cards.
 * Preserves at most a 3-character recognizable prefix (e.g., "sk-") only when the
 * secret is at least 14 characters long; never exposes trailing characters.
 */
export function maskSecretPreview(secretValue) {
  if (typeof secretValue !== "string" || secretValue.length === 0) {
    return null;
  }

  const trimmed = secretValue.trim();
  if (trimmed.length >= 14) {
    const prefixMatch = trimmed.match(/^([a-zA-Z]{2,3}[-_])/);
    if (prefixMatch) {
      return `${prefixMatch[1]}••••••••••••••••`;
    }
  }

  return "••••••••••••••••";
}

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function sanitizeText(value, maxLength = 500) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, maxLength);
}
