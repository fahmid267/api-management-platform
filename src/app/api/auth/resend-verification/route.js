import { resendVerificationSchema } from "@/lib/validation";
import { handleApiError, jsonError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { resendVerificationCode } from "@/server/services/auth-service";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const body = await request.json();
    const parsed = resendVerificationSchema.parse(body);
    const ip = getClientIp(request);

    const rate = await checkRateLimit({
      key: `auth:resend:${ip}:${parsed.email}`,
      limit: 3,
      windowMs: 5 * 60 * 1000,
    });
    if (!rate.allowed) {
      return jsonError(
        "Please wait a few minutes before requesting another verification code.",
        429,
        "RATE_LIMITED"
      );
    }

    const result = await resendVerificationCode({ email: parsed.email });
    return jsonSuccess({
      sent: result.sent,
      expiresAt: result.expiresAt,
      message: "If an unverified account exists for that email, a new verification code was sent.",
    });
  } catch (err) {
    return handleApiError(err, "Unable to resend verification code.");
  }
}
