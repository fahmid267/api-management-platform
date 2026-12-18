import { registerSchema } from "@/lib/validation";
import { getRequestMeta, handleApiError, jsonError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { registerUser } from "@/server/services/auth-service";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const ip = getClientIp(request);
    const rate = await checkRateLimit({
      key: `auth:register:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return jsonError("Too many registration attempts. Please try again later.", 429, "RATE_LIMITED");
    }

    const body = await request.json();
    const parsed = registerSchema.parse(body);
    const { ipAddress, userAgent } = getRequestMeta(request);
    const result = await registerUser({
      email: parsed.email,
      password: parsed.password,
      ipAddress,
      userAgent,
    });

    return jsonSuccess(
      {
        email: result.email,
        expiresAt: result.expiresAt,
        message: "Account created. Enter the 6-digit verification code sent to your email.",
      },
      201
    );
  } catch (err) {
    return handleApiError(err, "Unable to complete registration.");
  }
}
