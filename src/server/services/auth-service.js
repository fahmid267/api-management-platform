import "server-only";
import { prisma } from "@/server/db/prisma";
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashOpaqueToken,
  hashOtpCode,
  hashPassword,
  verifyOtpCode,
  verifyPassword,
} from "@/server/security/crypto";
import { normalizeEmail } from "@/server/security/sanitize";
import {
  sendPasswordResetEmail,
  sendSecurityNotificationEmail,
  sendVerificationCodeEmail,
} from "@/server/email/resend";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit/audit-log";
import { createSession, revokeAllUserSessions } from "@/server/auth/session";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
// Valid Argon2id dummy hash so non-existent account logins take comparable CPU time
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

function createServiceError(message, status, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export async function registerUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, emailVerified: true },
  });

  if (existing && existing.emailVerified) {
    throw createServiceError(
      "An account with this email address already exists.",
      409,
      "EMAIL_ALREADY_REGISTERED"
    );
  }

  const passwordHash = await hashPassword(password);
  const code = generateNumericOtp(6);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  const user = await prisma.$transaction(async (tx) => {
    let targetUser;
    if (existing) {
      targetUser = await tx.user.update({
        where: { id: existing.id },
        data: { passwordHash },
        select: { id: true, email: true, emailVerified: true },
      });
      await tx.emailVerification.updateMany({
        where: { userId: targetUser.id, consumedAt: null },
        data: { consumedAt: new Date() },
      });
    } else {
      targetUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          emailVerified: false,
        },
        select: { id: true, email: true, emailVerified: true },
      });
    }

    await tx.emailVerification.create({
      data: {
        userId: targetUser.id,
        codeHash: hashOtpCode(code, targetUser.id),
        expiresAt,
        attempts: 0,
      },
    });

    return targetUser;
  });

  await sendVerificationCodeEmail({ to: user.email, code });

  return {
    email: user.email,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function verifyEmailCode({ email, code, ipAddress, userAgent }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, emailVerified: true },
  });

  if (!user) {
    throw createServiceError("Invalid or expired verification code.", 400, "INVALID_VERIFICATION_CODE");
  }

  if (user.emailVerified) {
    throw createServiceError("Email address is already verified. Please sign in.", 400, "ALREADY_VERIFIED");
  }

  const verification = await prisma.emailVerification.findFirst({
    where: {
      userId: user.id,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!verification) {
    throw createServiceError(
      "No active verification code found. Please request a new code.",
      400,
      "VERIFICATION_NOT_FOUND"
    );
  }

  if (verification.expiresAt <= new Date()) {
    await prisma.emailVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });
    throw createServiceError(
      "Verification code has expired. Please request a new code.",
      400,
      "VERIFICATION_EXPIRED"
    );
  }

  if (verification.attempts >= OTP_MAX_ATTEMPTS) {
    await prisma.emailVerification.update({
      where: { id: verification.id },
      data: { consumedAt: new Date() },
    });
    throw createServiceError(
      "Maximum verification attempts exceeded. Please request a new code.",
      429,
      "VERIFICATION_ATTEMPTS_EXCEEDED"
    );
  }

  const isMatch = verifyOtpCode(code, user.id, verification.codeHash);
  if (!isMatch) {
    const updated = await prisma.emailVerification.update({
      where: { id: verification.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - updated.attempts);
    if (remaining === 0) {
      await prisma.emailVerification.update({
        where: { id: verification.id },
        data: { consumedAt: new Date() },
      });
      throw createServiceError(
        "Maximum verification attempts exceeded. Please request a new code.",
        429,
        "VERIFICATION_ATTEMPTS_EXCEEDED"
      );
    }
    throw createServiceError(
      `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      400,
      "INVALID_VERIFICATION_CODE"
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        emailVerifiedAt: new Date(),
      },
    });
    await tx.emailVerification.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  });

  await recordAuditEvent({
    userId: user.id,
    action: AUDIT_ACTIONS.EMAIL_VERIFIED,
    ipAddress,
    userAgent,
  });

  return { verified: true };
}

export async function resendVerificationCode({ email }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, emailVerified: true },
  });

  if (!user || user.emailVerified) {
    // Generic success response to prevent account enumeration
    return {
      sent: true,
      expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(),
    };
  }

  const code = generateNumericOtp(6);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.emailVerification.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await tx.emailVerification.create({
      data: {
        userId: user.id,
        codeHash: hashOtpCode(code, user.id),
        expiresAt,
        attempts: 0,
      },
    });
  });

  await sendVerificationCodeEmail({ to: user.email, code });

  return {
    sent: true,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function loginUser({ email, password, rememberMe, ipAddress, userAgent }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      emailVerified: true,
      securityNotifications: true,
    },
  });

  if (!user) {
    // Perform dummy Argon2id check to reduce timing differences
    await verifyPassword(DUMMY_PASSWORD_HASH, password).catch(() => false);
    throw createServiceError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    await recordAuditEvent({
      userId: user.id,
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      ipAddress,
      userAgent,
      metadata: { reason: "invalid_password" },
    });
    throw createServiceError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  if (!user.emailVerified) {
    await recordAuditEvent({
      userId: user.id,
      action: AUDIT_ACTIONS.LOGIN_FAILED,
      ipAddress,
      userAgent,
      metadata: { reason: "email_unverified" },
    });
    const err = createServiceError(
      "Please verify your email address before signing in.",
      403,
      "EMAIL_NOT_VERIFIED"
    );
    throw err;
  }

  const { session, expiresAt } = await createSession({
    userId: user.id,
    rememberMe: Boolean(rememberMe),
    ipAddress,
    userAgent,
  });

  await recordAuditEvent({
    userId: user.id,
    action: AUDIT_ACTIONS.LOGIN_SUCCESS,
    ipAddress,
    userAgent,
    metadata: { sessionId: session.id, rememberMe: Boolean(rememberMe) },
  });

  if (user.securityNotifications) {
    await sendSecurityNotificationEmail({
      to: user.email,
      eventTitle: "New sign-in to your account",
      eventDetails: `A new session was created from IP address ${ipAddress || "unknown"}.`,
    });
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
    },
    expiresAt: expiresAt.toISOString(),
  };
}

export async function requestPasswordReset({ email }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, emailVerified: true },
  });

  if (!user || !user.emailVerified) {
    return { sent: true };
  }

  const resetToken = generateOpaqueToken(32);
  const tokenHash = hashOpaqueToken(resetToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await prisma.$transaction(async (tx) => {
    await tx.passwordReset.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });

    await tx.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });
  });

  await sendPasswordResetEmail({ to: user.email, resetToken });
  return { sent: true };
}

export async function resetPassword({ token, newPassword, ipAddress, userAgent }) {
  const tokenHash = hashOpaqueToken(token);
  const resetRecord = await prisma.passwordReset.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: { id: true, email: true, securityNotifications: true },
      },
    },
  });

  if (!resetRecord || resetRecord.consumedAt !== null || resetRecord.expiresAt <= new Date()) {
    throw createServiceError(
      "This password reset link is invalid or has expired.",
      400,
      "INVALID_RESET_TOKEN"
    );
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.passwordReset.update({
      where: { id: resetRecord.id },
      data: { consumedAt: new Date() },
    });

    await tx.user.update({
      where: { id: resetRecord.userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    await tx.session.updateMany({
      where: { userId: resetRecord.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });

  await recordAuditEvent({
    userId: resetRecord.userId,
    action: AUDIT_ACTIONS.PASSWORD_RESET,
    ipAddress,
    userAgent,
  });

  if (resetRecord.user.securityNotifications) {
    await sendSecurityNotificationEmail({
      to: resetRecord.user.email,
      eventTitle: "Your password was reset",
      eventDetails:
        "Your account password was changed via password recovery and all existing sessions have been signed out.",
    });
  }

  return { reset: true };
}

export async function changeUserPassword({
  userId,
  currentSessionId,
  currentPassword,
  newPassword,
  ipAddress,
  userAgent,
}) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, passwordHash: true, securityNotifications: true },
  });

  if (!user) {
    throw createServiceError("Account not found.", 404, "NOT_FOUND");
  }

  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) {
    throw createServiceError("Current password is incorrect.", 400, "INVALID_CURRENT_PASSWORD");
  }

  const newHash = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash: newHash,
        tokenVersion: { increment: 1 },
      },
    });
    // Revoke all other sessions
    await tx.session.updateMany({
      where: { userId, revokedAt: null, id: { not: currentSessionId } },
      data: { revokedAt: new Date() },
    });
  });

  await recordAuditEvent({
    userId,
    action: AUDIT_ACTIONS.PASSWORD_CHANGED,
    ipAddress,
    userAgent,
  });

  if (user.securityNotifications) {
    await sendSecurityNotificationEmail({
      to: user.email,
      eventTitle: "Your password was changed",
      eventDetails:
        "Your account password was updated from Account Settings and all other active sessions were revoked.",
    });
  }

  await revokeAllUserSessions(userId, currentSessionId);
  return { changed: true };
}
