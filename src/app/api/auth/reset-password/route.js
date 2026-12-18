import { resetPasswordSchema } from "@/lib/validation";
import { getRequestMeta, handleApiError, jsonError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { resetPassword } from "@/server/services/auth-service";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const ip = getClientIp(request);
    const rate = await checkRateLimit({
      key: `auth:reset:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return jsonError("Too many password reset attempts. Please try again later.", 429, "RATE_LIMITED");
    }

    const body = await request.json();
    const parsed = resetPasswordSchema.parse(body);
    const { ipAddress, userAgent } = getRequestMeta(request);

    await resetPassword({
      token: parsed.token,
      newPassword: parsed.password,
      ipAddress,
      userAgent,
    });

    return jsonSuccess({
      reset: true,
      message: "Password updated successfully. Please sign in with your new password.",
    });
  } catch (err) {
    return handleApiError(err, "Unable to reset password.");
  }
}
