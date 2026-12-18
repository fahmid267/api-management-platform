import "server-only";
import { prisma } from "@/server/db/prisma";
import { redactSensitiveKeys } from "@/server/security/sanitize";

export const AUDIT_ACTIONS = {
  EMAIL_VERIFIED: "EMAIL_VERIFIED",
  LOGIN_SUCCESS: "LOGIN_SUCCESS",
  LOGIN_FAILED: "LOGIN_FAILED",
  LOGOUT: "LOGOUT",
  SESSION_REVOKED: "SESSION_REVOKED",
  ALL_SESSIONS_REVOKED: "ALL_SESSIONS_REVOKED",
  PASSWORD_CHANGED: "PASSWORD_CHANGED",
  PASSWORD_RESET: "PASSWORD_RESET",
  CREDENTIAL_CREATED: "CREDENTIAL_CREATED",
  CREDENTIAL_UPDATED: "CREDENTIAL_UPDATED",
  CREDENTIAL_DELETED: "CREDENTIAL_DELETED",
  CREDENTIAL_REVEALED: "CREDENTIAL_REVEALED",
  CREDENTIAL_COPIED: "CREDENTIAL_COPIED",
  ACCOUNT_UPDATED: "ACCOUNT_UPDATED",
  ACCOUNT_DELETED: "ACCOUNT_DELETED",
};

export async function recordAuditEvent({
  userId,
  credentialId = null,
  action,
  ipAddress = null,
  userAgent = null,
  metadata = null,
}) {
  if (!userId || !action) return null;

  const safeMetadata = metadata ? redactSensitiveKeys(metadata) : undefined;

  try {
    return await prisma.auditLog.create({
      data: {
        userId,
        credentialId,
        action,
        ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
        userAgent: userAgent ? String(userAgent).slice(0, 256) : null,
        metadata: safeMetadata,
      },
    });
  } catch (err) {
    // Audit write failure should not expose sensitive values in logs
    console.error("[audit] Failed to record audit event:", action, err?.code || "UNKNOWN");
    return null;
  }
}
