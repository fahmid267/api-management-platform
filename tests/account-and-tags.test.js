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
    return { id: "verify_1" };
  },
  sendPasswordResetEmail: async () => ({ id: "reset_1" }),
  sendSecurityNotificationEmail: async () => ({ id: "sec_1" }),
}));

const { POST: registerRoute } = await import("@/app/api/auth/register/route");
const { POST: verifyRoute } = await import("@/app/api/auth/verify-email/route");
const { POST: loginRoute } = await import("@/app/api/auth/login/route");
const { GET: getAccountRoute, PATCH: patchAccountRoute, DELETE: deleteAccountRoute } = await import(
  "@/app/api/account/route"
);
const { GET: listSessionsRoute } = await import("@/app/api/account/sessions/route");
const { DELETE: revokeSessionRoute } = await import("@/app/api/account/sessions/[id]/route");
const { GET: listTagsRoute, POST: createTagRoute } = await import("@/app/api/tags/route");
const { PATCH: updateTagRoute, DELETE: deleteTagRoute } = await import("@/app/api/tags/[id]/route");
const { resetInMemoryRateLimits } = await import("@/server/security/rate-limit");

function makeReq(url, method, body) {
  return new Request(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      host: "localhost:3000",
      origin: "http://localhost:3000",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("Account Settings, Session Management & Tag APIs", () => {
  beforeEach(async () => {
    mockPrisma.reset();
    sentEmails.length = 0;
    cookieJar.clear();
    resetInMemoryRateLimits();

    await registerRoute(
      makeReq("http://localhost:3000/api/auth/register", "POST", {
        email: "settings@example.com",
        password: "VaultPassword123",
        confirmPassword: "VaultPassword123",
      })
    );
    await verifyRoute(
      makeReq("http://localhost:3000/api/auth/verify-email", "POST", {
        email: "settings@example.com",
        code: sentEmails[0].code,
      })
    );
    await loginRoute(
      makeReq("http://localhost:3000/api/auth/login", "POST", {
        email: "settings@example.com",
        password: "VaultPassword123",
      })
    );
  });

  it("manages tags CRUD cleanly", async () => {
    const createRes = await createTagRoute(
      makeReq("http://localhost:3000/api/tags", "POST", { name: "Production" })
    );
    expect(createRes.status).toBe(201);
    const tagId = (await createRes.json()).data.tag.id;

    const listRes = await listTagsRoute(makeReq("http://localhost:3000/api/tags", "GET"));
    expect((await listRes.json()).data.tags).toHaveLength(1);

    const patchRes = await updateTagRoute(
      makeReq(`http://localhost:3000/api/tags/${tagId}`, "PATCH", { name: "Prod-US" }),
      { params: Promise.resolve({ id: tagId }) }
    );
    expect(patchRes.status).toBe(200);
    expect((await patchRes.json()).data.tag.name).toBe("Prod-US");

    const delRes = await deleteTagRoute(
      makeReq(`http://localhost:3000/api/tags/${tagId}`, "DELETE"),
      { params: Promise.resolve({ id: tagId }) }
    );
    expect(delRes.status).toBe(200);
  });

  it("updates account profile, changes password, revokes sessions, and deletes account", async () => {
    const getRes = await getAccountRoute(makeReq("http://localhost:3000/api/account", "GET"));
    expect(getRes.status).toBe(200);
    expect((await getRes.json()).data.user.email).toBe("settings@example.com");

    const patchRes = await patchAccountRoute(
      makeReq("http://localhost:3000/api/account", "PATCH", {
        name: "Fahmid Dev",
        currentPassword: "VaultPassword123",
        newPassword: "NewVaultPassword456",
        confirmNewPassword: "NewVaultPassword456",
      })
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.data.user.name).toBe("Fahmid Dev");
    expect(patchJson.data.passwordChanged).toBe(true);

    const sessRes = await listSessionsRoute(
      makeReq("http://localhost:3000/api/account/sessions", "GET")
    );
    const sessions = (await sessRes.json()).data.sessions;
    expect(sessions).toHaveLength(1);
    expect(sessions[0].isCurrent).toBe(true);

    const revokeAllRes = await revokeSessionRoute(
      makeReq("http://localhost:3000/api/account/sessions/all", "DELETE"),
      { params: Promise.resolve({ id: "all" }) }
    );
    expect(revokeAllRes.status).toBe(200);
    expect((await revokeAllRes.json()).data.signedOutCurrent).toBe(true);

    // Re-login with new password and delete account
    await loginRoute(
      makeReq("http://localhost:3000/api/auth/login", "POST", {
        email: "settings@example.com",
        password: "NewVaultPassword456",
      })
    );

    const delAcctRes = await deleteAccountRoute(
      makeReq("http://localhost:3000/api/account", "DELETE", {
        password: "NewVaultPassword456",
        confirmation: "DELETE",
      })
    );
    expect(delAcctRes.status).toBe(200);
    expect(mockPrisma.__db.users).toHaveLength(0);
  });
});
