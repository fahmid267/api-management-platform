import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getAuthSecret, getOtpHmacSecret } from "@/server/config/env";

const originalEnv = {
  nodeEnv: process.env.NODE_ENV,
  authSecret: process.env.AUTH_SECRET,
  otpHmacSecret: process.env.OTP_HMAC_SECRET,
};

function restoreEnv(name, value) {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

describe("production authentication configuration", () => {
  beforeEach(() => {
    process.env.NODE_ENV = "production";
    delete process.env.AUTH_SECRET;
    delete process.env.OTP_HMAC_SECRET;
  });

  afterEach(() => {
    restoreEnv("NODE_ENV", originalEnv.nodeEnv);
    restoreEnv("AUTH_SECRET", originalEnv.authSecret);
    restoreEnv("OTP_HMAC_SECRET", originalEnv.otpHmacSecret);
  });

  it("reports a missing AUTH_SECRET as a configuration error", () => {
    expect(() => getAuthSecret()).toThrow(
      expect.objectContaining({
        status: 503,
        code: "AUTH_SECRET_NOT_CONFIGURED",
      })
    );
  });

  it("rejects authentication secrets shorter than 32 characters", () => {
    process.env.AUTH_SECRET = "too-short";
    expect(() => getAuthSecret()).toThrow(
      expect.objectContaining({
        status: 503,
        code: "AUTH_SECRET_INVALID",
      })
    );

    process.env.AUTH_SECRET = "auth-secret-that-is-long-enough-123";
    process.env.OTP_HMAC_SECRET = "too-short";
    expect(() => getOtpHmacSecret()).toThrow(
      expect.objectContaining({
        status: 503,
        code: "OTP_HMAC_SECRET_INVALID",
      })
    );
  });
});
