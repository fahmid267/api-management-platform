import { verifyEmailSchema } from "@/lib/validation";
import { getRequestMeta, handleApiError, jsonError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { verifyEmailCode } from "@/server/services/auth-service";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const body = await request.json();
    const parsed = verifyEmailSchema.parse(body);
    const ip = getClientIp(request);

    const rate = await checkRateLimit({
      key: `auth:verify:${ip}:${parsed.email}`,
      limit: 12,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return jsonError("Too many verification attempts. Please wait and try again.", 429, "RATE_LIMITED");
    }

    const { ipAddress, userAgent } = getRequestMeta(request);
    const result = await verifyEmailCode({
      email: parsed.email,
      code: parsed.code,
      ipAddress,
      userAgent,
    });

    return jsonSuccess({
      verified: result.verified,
      message: "Email verified successfully. You can now sign in.",
    });
  } catch (err) {
    return handleApiError(err, "Unable to verify email code.");
  }
}
