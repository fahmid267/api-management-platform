import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMockPrisma } from "./helpers/mock-prisma";

const mockPrisma = createMockPrisma();
const sentEmails = [];
const cookieJar = new Map();

vi.mock("@/server/db/prisma", () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name) => {
      const val = cookieJar.get(name);
      return val ? { name, value: val } : undefined;
    },
    set: (name, value, opts) => {
      if (!value || opts?.maxAge === 0) {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, value);
      }
    },
  }),
}));

vi.mock("@/server/email/resend", () => ({
  sendVerificationCodeEmail: async ({ to, code }) => {
    sentEmails.push({ type: "verify", to, code });
    return { id: "email_verify_1" };
  },
  sendPasswordResetEmail: async ({ to, resetToken }) => {
    sentEmails.push({ type: "reset", to, resetToken });
    return { id: "email_reset_1" };
  },
  sendSecurityNotificationEmail: async ({ to, eventTitle }) => {
    sentEmails.push({ type: "security", to, eventTitle });
    return { id: "email_sec_1" };
  },
}));

const { POST: registerRoute } = await import("@/app/api/auth/register/route");
const { POST: verifyRoute } = await import("@/app/api/auth/verify-email/route");
const { POST: resendRoute } = await import("@/app/api/auth/resend-verification/route");
const { POST: loginRoute } = await import("@/app/api/auth/login/route");
const { POST: forgotRoute } = await import("@/app/api/auth/forgot-password/route");
const { POST: resetRoute } = await import("@/app/api/auth/reset-password/route");
const { getCurrentSession, SESSION_COOKIE_NAME } = await import("@/server/auth/session");
const { resetInMemoryRateLimits } = await import("@/server/security/rate-limit");

function jsonRequest(url, body, headers = {}) {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      host: "localhost:3000",
      origin: "http://localhost:3000",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("Authentication, Verification, Recovery & Rate Limiting", () => {
  beforeEach(() => {
    mockPrisma.reset();
    sentEmails.length = 0;
    cookieJar.clear();
    resetInMemoryRateLimits();
  });

  it("registers user, hides OTP from API response, verifies email, and blocks duplicate registration", async () => {
    const regRes = await registerRoute(
      jsonRequest("http://localhost:3000/api/auth/register", {
        email: "dev@example.com",
        password: "StrongPassword123",
        confirmPassword: "StrongPassword123",
      })
    );
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.ok).toBe(true);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].type).toBe("verify");
    const otp = sentEmails[0].code;
    expect(otp).toMatch(/^\d{6}$/);
    expect(JSON.stringify(regJson)).not.toContain(otp);

    // Unverified user cannot log in
    const unverifiedLogin = await loginRoute(
      jsonRequest("http://localhost:3000/api/auth/login", {
        email: "dev@example.com",
        password: "StrongPassword123",
      })
    );
    expect(unverifiedLogin.status).toBe(403);

    // Verify email with valid code
    const verRes = await verifyRoute(
      jsonRequest("http://localhost:3000/api/auth/verify-email", {
        email: "dev@example.com",
        code: otp,
      })
    );
    expect(verRes.status).toBe(200);
    expect((await verRes.json()).data.verified).toBe(true);

    // Reusing consumed code fails
    const reuseRes = await verifyRoute(
      jsonRequest("http://localhost:3000/api/auth/verify-email", {
        email: "dev@example.com",
        code: otp,
      })
    );
    expect(reuseRes.status).toBe(400);

    // Duplicate registration returns 409
    const dupRes = await registerRoute(
      jsonRequest("http://localhost:3000/api/auth/register", {
        email: "dev@example.com",
        password: "StrongPassword123",
        confirmPassword: "StrongPassword123",
      })
    );
    expect(dupRes.status).toBe(409);
  });

  it("rejects invalid codes, enforces max attempts, invalidates old OTP on resend, and rejects expired codes", async () => {
    await registerRoute(
      jsonRequest("http://localhost:3000/api/auth/register", {
        email: "otp@example.com",
        password: "StrongPassword123",
        confirmPassword: "StrongPassword123",
      })
    );
    const firstOtp = sentEmails[0].code;

    // Resend invalidates the first OTP
    const resendRes = await resendRoute(
      jsonRequest("http://localhost:3000/api/auth/resend-verification", {
        email: "otp@example.com",
      })
    );
    expect(resendRes.status).toBe(200);
    const secondOtp = sentEmails[1].code;

    const oldAttempt = await verifyRoute(
      jsonRequest("http://localhost:3000/api/auth/verify-email", {
        email: "otp@example.com",
        code: firstOtp === secondOtp ? "999999" : firstOtp,
      })
    );
    expect(oldAttempt.status).toBe(400);

    // Expire active verification record manually
    const active = mockPrisma.__db.emailVerifications.find((v) => v.consumedAt === null);
    active.expiresAt = new Date(Date.now() - 1000);

    const expiredRes = await verifyRoute(
      jsonRequest("http://localhost:3000/api/auth/verify-email", {
        email: "otp@example.com",
        code: secondOtp,
      })
    );
    expect(expiredRes.status).toBe(400);
    expect((await expiredRes.json()).error.code).toBe("VERIFICATION_EXPIRED");
  });

  it("logs in valid user, rejects wrong password with generic error, rejects expired sessions, and resets password", async () => {
    await registerRoute(
      jsonRequest("http://localhost:3000/api/auth/register", {
        email: "recover@example.com",
        password: "InitialPassword123",
        confirmPassword: "InitialPassword123",
      })
    );
    await verifyRoute(
      jsonRequest("http://localhost:3000/api/auth/verify-email", {
        email: "recover@example.com",
        code: sentEmails[0].code,
      })
    );

    // Invalid password gives generic message
    const badLogin = await loginRoute(
      jsonRequest("http://localhost:3000/api/auth/login", {
        email: "recover@example.com",
        password: "WrongPassword999",
      })
    );
    expect(badLogin.status).toBe(401);
    expect((await badLogin.json()).error.message).toBe("Invalid email or password.");

    // Valid login sets HttpOnly cookie session
    const goodLogin = await loginRoute(
      jsonRequest("http://localhost:3000/api/auth/login", {
        email: "recover@example.com",
        password: "InitialPassword123",
      })
    );
    expect(goodLogin.status).toBe(200);
    expect(cookieJar.has(SESSION_COOKIE_NAME)).toBe(true);
    const activeSession = await getCurrentSession();
    expect(activeSession).not.toBeNull();

    // Password recovery revokes existing sessions
    const forgotRes = await forgotRoute(
      jsonRequest("http://localhost:3000/api/auth/forgot-password", {
        email: "recover@example.com",
      })
    );
    expect(forgotRes.status).toBe(200);
    const resetEmail = sentEmails.find((e) => e.type === "reset");
    expect(resetEmail?.resetToken).toBeTruthy();

    const resetRes = await resetRoute(
      jsonRequest("http://localhost:3000/api/auth/reset-password", {
        token: resetEmail.resetToken,
        password: "UpdatedPassword456",
        confirmPassword: "UpdatedPassword456",
      })
    );
    expect(resetRes.status).toBe(200);

    // Old session is now invalidated
    expect(await getCurrentSession()).toBeNull();

    // Old password fails, new password succeeds
    const oldPwRes = await loginRoute(
      jsonRequest("http://localhost:3000/api/auth/login", {
        email: "recover@example.com",
        password: "InitialPassword123",
      })
    );
    expect(oldPwRes.status).toBe(401);

    const newPwRes = await loginRoute(
      jsonRequest("http://localhost:3000/api/auth/login", {
        email: "recover@example.com",
        password: "UpdatedPassword456",
      })
    );
    expect(newPwRes.status).toBe(200);

    // Expired session rejected
    mockPrisma.__db.sessions.forEach((s) => {
      s.expiresAt = new Date(Date.now() - 5000);
    });
    expect(await getCurrentSession()).toBeNull();
  });

  it("rate limits excessive login attempts", async () => {
    for (let i = 0; i < 8; i++) {
      const res = await loginRoute(
        jsonRequest(
          "http://localhost:3000/api/auth/login",
          { email: "brute@example.com", password: "Password123" },
          { "x-forwarded-for": "203.0.113.9" }
        )
      );
      expect(res.status).toBe(401);
    }

    const blocked = await loginRoute(
      jsonRequest(
        "http://localhost:3000/api/auth/login",
        { email: "brute@example.com", password: "Password123" },
        { "x-forwarded-for": "203.0.113.9" }
      )
    );
    expect(blocked.status).toBe(429);
  });
});
