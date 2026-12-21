import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockSend } = vi.hoisted(() => ({
  mockSend: vi.fn(),
}));

vi.mock("resend", () => ({
  Resend: vi.fn(function ResendMock() {
    this.emails = { send: mockSend };
  }),
}));

const { sendVerificationCodeEmail } = await import("@/server/email/resend");

const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  apiKey: process.env.RESEND_API_KEY,
  from: process.env.EMAIL_FROM,
};

describe("verification email delivery", () => {
  beforeEach(() => {
    process.env.NODE_ENV = "production";
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "Keynest <noreply@example.com>";
    mockSend.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    mockSend.mockReset();
    for (const [key, value] of Object.entries({
      NODE_ENV: originalEnv.nodeEnv,
      RESEND_API_KEY: originalEnv.apiKey,
      EMAIL_FROM: originalEnv.from,
    })) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("requires an explicit sender address in production", async () => {
    process.env.EMAIL_FROM = "";

    await expect(
      sendVerificationCodeEmail({ to: "user@example.com", code: "123456" })
    ).rejects.toMatchObject({
      status: 503,
      code: "EMAIL_NOT_CONFIGURED",
    });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it("returns an actionable error when Resend rejects delivery", async () => {
    mockSend.mockResolvedValue({
      error: {
        name: "validation_error",
        statusCode: 422,
        message: "provider detail",
      },
    });

    await expect(
      sendVerificationCodeEmail({ to: "user@example.com", code: "123456" })
    ).rejects.toMatchObject({
      status: 503,
      code: "EMAIL_DELIVERY_FAILED",
      message: expect.stringContaining("verified sender address"),
    });
  });

  it("returns an actionable error when the Resend request fails", async () => {
    mockSend.mockRejectedValue(new Error("provider detail"));

    await expect(
      sendVerificationCodeEmail({ to: "user@example.com", code: "123456" })
    ).rejects.toMatchObject({
      status: 503,
      code: "EMAIL_DELIVERY_FAILED",
      message: expect.stringContaining("verified sender address"),
    });
  });
});
