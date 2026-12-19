import { vi } from "vitest";

vi.mock("server-only", () => ({}));

process.env.AUTH_SECRET = "test-auth-secret-at-least-32-characters-long-12345";
process.env.OTP_HMAC_SECRET = "test-otp-hmac-secret-at-least-32-characters-long-678";
process.env.APP_URL = "http://localhost:3000";
process.env.RESEND_API_KEY = "re_test_key_12345";
process.env.EMAIL_FROM = "KeyVault <noreply@test.local>";
process.env.CREDENTIAL_MASTER_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
