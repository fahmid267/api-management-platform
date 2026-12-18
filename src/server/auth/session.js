import "server-only";
import { cookies } from "next/headers";
import { prisma } from "@/server/db/prisma";
import { isProduction } from "@/server/config/env";
import { generateOpaqueToken, hashOpaqueToken } from "@/server/security/crypto";

export const SESSION_COOKIE_NAME = isProduction() ? "__Host-amp_session" : "amp_session";
const SHORT_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMEMBER_ME_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const LAST_ACTIVE_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export function getSessionCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  };
}

export async function createSession({ userId, rememberMe = false, ipAddress = null, userAgent = null }) {
  const rawToken = generateOpaqueToken(32);
  const sessionTokenHash = hashOpaqueToken(rawToken);
  const ttlMs = rememberMe ? REMEMBER_ME_TTL_MS : SHORT_SESSION_TTL_MS;
  const expiresAt = new Date(Date.now() + ttlMs);

  const session = await prisma.session.create({
    data: {
      userId,
      sessionTokenHash,
      rememberMe: Boolean(rememberMe),
      ipAddress: ipAddress ? String(ipAddress).slice(0, 64) : null,
      userAgent: userAgent ? String(userAgent).slice(0, 256) : null,
      expiresAt,
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, getSessionCookieOptions(expiresAt));

  return { session, expiresAt };
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...getSessionCookieOptions(new Date(0)),
    maxAge: 0,
  });
}

export async function getSessionFromToken(rawToken) {
  if (!rawToken || typeof rawToken !== "string") {
    return null;
  }

  let sessionTokenHash;
  try {
    sessionTokenHash = hashOpaqueToken(rawToken);
  } catch {
    return null;
  }

  const session = await prisma.session.findUnique({
    where: { sessionTokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          emailVerified: true,
          securityNotifications: true,
          tokenVersion: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.revokedAt !== null) return null;
  if (session.expiresAt <= new Date()) return null;
  if (!session.user || !session.user.emailVerified) return null;

  // Throttle lastActiveAt DB writes to avoid unnecessary churn
  if (Date.now() - session.lastActiveAt.getTime() > LAST_ACTIVE_TOUCH_INTERVAL_MS) {
    prisma.session
      .update({
        where: { id: session.id },
        data: { lastActiveAt: new Date() },
      })
      .catch(() => {});
  }

  return session;
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getSessionFromToken(rawToken);
}

export async function requireAuth() {
  const session = await getCurrentSession();
  if (!session) {
    const error = new Error("Authentication required.");
    error.status = 401;
    error.code = "UNAUTHORIZED";
    throw error;
  }
  return session;
}

export async function revokeSessionById({ sessionId, userId }) {
  return prisma.session.updateMany({
    where: {
      id: sessionId,
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
}

export async function revokeAllUserSessions(userId, exceptSessionId = null) {
  return prisma.session.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: {
      revokedAt: new Date(),
    },
  });
}
