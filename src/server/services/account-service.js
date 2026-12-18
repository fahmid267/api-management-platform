import "server-only";
import { prisma } from "@/server/db/prisma";
import { verifyPassword } from "@/server/security/crypto";
import { sanitizeText } from "@/server/security/sanitize";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit/audit-log";
import { changeUserPassword } from "@/server/services/auth-service";
import { clearSessionCookie, revokeAllUserSessions, revokeSessionById } from "@/server/auth/session";

function createServiceError(message, status, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export async function getAccountOverview({ userId }) {
  const [user, loginHistory, credentialHistory] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        emailVerifiedAt: true,
        securityNotifications: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.auditLog.findMany({
      where: {
        userId,
        action: {
          in: [
            AUDIT_ACTIONS.LOGIN_SUCCESS,
            AUDIT_ACTIONS.LOGIN_FAILED,
            AUDIT_ACTIONS.LOGOUT,
            AUDIT_ACTIONS.SESSION_REVOKED,
            AUDIT_ACTIONS.ALL_SESSIONS_REVOKED,
            AUDIT_ACTIONS.PASSWORD_CHANGED,
            AUDIT_ACTIONS.PASSWORD_RESET,
          ],
        },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        action: true,
        ipAddress: true,
        userAgent: true,
        metadata: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      where: {
        userId,
        action: {
          in: [
            AUDIT_ACTIONS.CREDENTIAL_CREATED,
            AUDIT_ACTIONS.CREDENTIAL_UPDATED,
            AUDIT_ACTIONS.CREDENTIAL_DELETED,
            AUDIT_ACTIONS.CREDENTIAL_REVEALED,
            AUDIT_ACTIONS.CREDENTIAL_COPIED,
          ],
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        credentialId: true,
        action: true,
        ipAddress: true,
        metadata: true,
        createdAt: true,
      },
    }),
  ]);

  if (!user) {
    throw createServiceError("Account not found.", 404, "NOT_FOUND");
  }

  return {
    user,
    loginHistory,
    credentialHistory,
  };
}

export async function updateAccountSettings({
  userId,
  currentSessionId,
  input,
  ipAddress,
  userAgent,
}) {
  if (input.newPassword) {
    await changeUserPassword({
      userId,
      currentSessionId,
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
      ipAddress,
      userAgent,
    });
  }

  const updateData = {};
  if (input.name !== undefined) {
    updateData.name = input.name ? sanitizeText(input.name, 80) : null;
  }
  if (input.securityNotifications !== undefined) {
    updateData.securityNotifications = Boolean(input.securityNotifications);
  }

  let updatedUser;
  if (Object.keys(updateData).length > 0) {
    updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        securityNotifications: true,
        updatedAt: true,
      },
    });

    await recordAuditEvent({
      userId,
      action: AUDIT_ACTIONS.ACCOUNT_UPDATED,
      ipAddress,
      userAgent,
      metadata: { updatedFields: Object.keys(updateData) },
    });
  } else {
    updatedUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        securityNotifications: true,
        updatedAt: true,
      },
    });
  }

  return {
    user: updatedUser,
    passwordChanged: Boolean(input.newPassword),
  };
}

export async function deleteAccount({ userId, password }) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  });

  if (!user) {
    throw createServiceError("Account not found.", 404, "NOT_FOUND");
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    throw createServiceError("Incorrect password.", 403, "INVALID_PASSWORD");
  }

  await prisma.user.delete({
    where: { id: userId },
  });

  await clearSessionCookie();
  return { deleted: true };
}

export async function listActiveSessions({ userId, currentSessionId }) {
  const sessions = await prisma.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { lastActiveAt: "desc" },
    select: {
      id: true,
      userAgent: true,
      ipAddress: true,
      rememberMe: true,
      lastActiveAt: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  return sessions.map((s) => ({
    ...s,
    isCurrent: s.id === currentSessionId,
  }));
}

export async function revokeAccountSession({
  userId,
  currentSessionId,
  targetSessionId,
  ipAddress,
  userAgent,
}) {
  if (targetSessionId === "all" || targetSessionId === "other") {
    const keepCurrent = targetSessionId === "other" ? currentSessionId : null;
    await revokeAllUserSessions(userId, keepCurrent);

    await recordAuditEvent({
      userId,
      action: AUDIT_ACTIONS.ALL_SESSIONS_REVOKED,
      ipAddress,
      userAgent,
      metadata: { scope: targetSessionId },
    });

    if (targetSessionId === "all") {
      await clearSessionCookie();
    }
    return { revokedAll: true, signedOutCurrent: targetSessionId === "all" };
  }

  const result = await revokeSessionById({ sessionId: targetSessionId, userId });
  if (result.count === 0) {
    throw createServiceError("Session not found.", 404, "SESSION_NOT_FOUND");
  }

  await recordAuditEvent({
    userId,
    action: AUDIT_ACTIONS.SESSION_REVOKED,
    ipAddress,
    userAgent,
    metadata: { revokedSessionId: targetSessionId },
  });

  const signedOutCurrent = targetSessionId === currentSessionId;
  if (signedOutCurrent) {
    await clearSessionCookie();
  }

  return { revoked: true, signedOutCurrent };
}
