import { forgotPasswordSchema } from "@/lib/validation";
import { handleApiError, jsonError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { requestPasswordReset } from "@/server/services/auth-service";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const body = await request.json();
    const parsed = forgotPasswordSchema.parse(body);
    const ip = getClientIp(request);

    const rate = await checkRateLimit({
      key: `auth:forgot:${ip}:${parsed.email}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return jsonError("Too many password reset requests. Please try again later.", 429, "RATE_LIMITED");
    }

    await requestPasswordReset({ email: parsed.email });
    return jsonSuccess({
      sent: true,
      message: "If an account exists with that email, we have sent password reset instructions.",
    });
  } catch (err) {
    return handleApiError(err, "Unable to process password reset request.");
  }
}
