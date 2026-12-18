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
const { GET: listCredsRoute, POST: createCredRoute } = await import("@/app/api/credentials/route");
const {
  GET: getCredRoute,
  PATCH: updateCredRoute,
  DELETE: deleteCredRoute,
} = await import("@/app/api/credentials/[id]/route");
const { POST: revealCredRoute } = await import("@/app/api/credentials/[id]/reveal/route");
const { PATCH: favoriteCredRoute } = await import("@/app/api/credentials/[id]/favorite/route");
const { resetInMemoryRateLimits } = await import("@/server/security/rate-limit");
const { SESSION_COOKIE_NAME } = await import("@/server/auth/session");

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

async function createAndSignInUser(email) {
  await registerRoute(
    makeReq("http://localhost:3000/api/auth/register", "POST", {
      email,
      password: "VaultPassword123",
      confirmPassword: "VaultPassword123",
    })
  );
  const otp = sentEmails[sentEmails.length - 1].code;
  await verifyRoute(
    makeReq("http://localhost:3000/api/auth/verify-email", "POST", { email, code: otp })
  );
  await loginRoute(
    makeReq("http://localhost:3000/api/auth/login", "POST", {
      email,
      password: "VaultPassword123",
    })
  );
  return cookieJar.get(SESSION_COOKIE_NAME);
}

describe("Credential CRUD, Encryption Leakage Prevention & Cross-User Isolation", () => {
  beforeEach(() => {
    mockPrisma.reset();
    sentEmails.length = 0;
    cookieJar.clear();
    resetInMemoryRateLimits();
  });

  it("blocks unauthenticated requests to credential endpoints", async () => {
    const listRes = await listCredsRoute(makeReq("http://localhost:3000/api/credentials", "GET"));
    expect(listRes.status).toBe(401);

    const createRes = await createCredRoute(
      makeReq("http://localhost:3000/api/credentials", "POST", {
        platformName: "OpenAI",
        credentialName: "Prod Key",
        apiKey: "sk-unauth-1234567890",
      })
    );
    expect(createRes.status).toBe(401);
  });

  it("creates, lists without plaintext, reveals single field, copies, updates, favorites, filters, and deletes", async () => {
    await createAndSignInUser("alice@example.com");

    const secretApiKey = "sk-alice-production-key-987654321";
    const secretClientSecret = "cs_alice_oauth_secret_abc";

    const createRes = await createCredRoute(
      makeReq("http://localhost:3000/api/credentials", "POST", {
        platformName: "OpenAI",
        credentialName: "Production Key",
        credentialType: "API_KEY",
        apiKey: secretApiKey,
        clientSecret: secretClientSecret,
        description: "Primary LLM inference key",
        tags: ["Production", "AI"],
        isFavorite: false,
      })
    );
    expect(createRes.status).toBe(201);
    const createJson = await createRes.json();
    expect(JSON.stringify(createJson)).not.toContain(secretApiKey);
    expect(JSON.stringify(createJson)).not.toContain(secretClientSecret);
    const credId = createJson.data.credential.id;

    // List credentials returns masked preview only, never plaintext or ciphertext
    const listRes = await listCredsRoute(
      makeReq("http://localhost:3000/api/credentials?q=Production", "GET")
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.data.items).toHaveLength(1);
    expect(listJson.data.stats.totalCredentials).toBe(1);
    expect(listJson.data.stats.totalPlatforms).toBe(1);
    expect(JSON.stringify(listJson)).not.toContain(secretApiKey);
    expect(JSON.stringify(listJson)).not.toContain(secretClientSecret);

    // Search must NOT match plaintext secret contents
    const secretSearchRes = await listCredsRoute(
      makeReq("http://localhost:3000/api/credentials?q=987654321", "GET")
    );
    expect((await secretSearchRes.json()).data.items).toHaveLength(0);

    // Reveal returns ONLY the requested field
    const revealRes = await revealCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}/reveal`, "POST", {
        fieldName: "apiKey",
        intent: "reveal",
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(revealRes.status).toBe(200);
    const revealJson = await revealRes.json();
    expect(revealJson.data.fieldName).toBe("apiKey");
    expect(revealJson.data.value).toBe(secretApiKey);
    expect(JSON.stringify(revealJson)).not.toContain(secretClientSecret);

    // Copy records CREDENTIAL_COPIED audit event without storing plaintext
    const copyRes = await revealCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}/reveal`, "POST", {
        fieldName: "clientSecret",
        intent: "copy",
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(copyRes.status).toBe(200);
    expect((await copyRes.json()).data.value).toBe(secretClientSecret);

    // Edit: keep apiKey unchanged, remove clientSecret, add accessToken
    const patchRes = await updateCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}`, "PATCH", {
        credentialName: "Production Key v2",
        fieldUpdates: {
          apiKey: { action: "keep" },
          clientSecret: { action: "remove" },
          accessToken: { action: "replace", value: "tok-updated-access-777" },
        },
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.data.credential.presentFields).toEqual(["apiKey", "accessToken"]);

    // Verify unchanged apiKey still decrypts identically
    const revealAfterEdit = await revealCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}/reveal`, "POST", {
        fieldName: "apiKey",
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect((await revealAfterEdit.json()).data.value).toBe(secretApiKey);

    // Favorite toggle & filter
    const favRes = await favoriteCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}/favorite`, "PATCH", {
        isFavorite: true,
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect((await favRes.json()).data.credential.isFavorite).toBe(true);

    const favListRes = await listCredsRoute(
      makeReq("http://localhost:3000/api/credentials?favorites=true", "GET")
    );
    expect((await favListRes.json()).data.items).toHaveLength(1);

    // Delete credential
    const delRes = await deleteCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}`, "DELETE"),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(delRes.status).toBe(200);

    // Audit logs must NEVER contain plaintext secrets
    const allAuditJson = JSON.stringify(mockPrisma.__db.auditLogs);
    expect(allAuditJson).not.toContain(secretApiKey);
    expect(allAuditJson).not.toContain(secretClientSecret);
    expect(allAuditJson).not.toContain("tok-updated-access-777");
  });

  it("prevents cross-user credential access (User B cannot view, reveal, edit, favorite, or delete User A credentials)", async () => {
    const aliceToken = await createAndSignInUser("alice2@example.com");
    const createRes = await createCredRoute(
      makeReq("http://localhost:3000/api/credentials", "POST", {
        platformName: "Stripe",
        credentialName: "Live Billing",
        apiKey: "sk_live_alice_only_5555555",
      })
    );
    const credId = (await createRes.json()).data.credential.id;

    // Sign in as Bob
    const bobToken = await createAndSignInUser("bob@example.com");
    expect(bobToken).not.toBe(aliceToken);

    const getAsBob = await getCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}`, "GET"),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(getAsBob.status).toBe(404);

    const revealAsBob = await revealCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}/reveal`, "POST", {
        fieldName: "apiKey",
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(revealAsBob.status).toBe(404);

    const patchAsBob = await updateCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}`, "PATCH", {
        credentialName: "Hijacked",
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(patchAsBob.status).toBe(404);

    const favAsBob = await favoriteCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}/favorite`, "PATCH", {
        isFavorite: true,
      }),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(favAsBob.status).toBe(404);

    const deleteAsBob = await deleteCredRoute(
      makeReq(`http://localhost:3000/api/credentials/${credId}`, "DELETE"),
      { params: Promise.resolve({ id: credId }) }
    );
    expect(deleteAsBob.status).toBe(404);
  });
});
