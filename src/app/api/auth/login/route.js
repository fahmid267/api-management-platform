import { loginSchema } from "@/lib/validation";
import { getRequestMeta, handleApiError, jsonError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { checkRateLimit, getClientIp } from "@/server/security/rate-limit";
import { loginUser } from "@/server/services/auth-service";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const body = await request.json();
    const parsed = loginSchema.parse(body);
    const ip = getClientIp(request);

    const [ipRate, accountRate] = await Promise.all([
      checkRateLimit({
        key: `auth:login:ip:${ip}`,
        limit: 20,
        windowMs: 15 * 60 * 1000,
      }),
      checkRateLimit({
        key: `auth:login:acct:${ip}:${parsed.email}`,
        limit: 8,
        windowMs: 15 * 60 * 1000,
      }),
    ]);

    if (!ipRate.allowed || !accountRate.allowed) {
      return jsonError(
        "Too many sign-in attempts. Please wait 15 minutes and try again.",
        429,
        "RATE_LIMITED"
      );
    }

    const { ipAddress, userAgent } = getRequestMeta(request);
    const result = await loginUser({
      email: parsed.email,
      password: parsed.password,
      rememberMe: parsed.rememberMe,
      ipAddress,
      userAgent,
    });

    return jsonSuccess(result);
  } catch (err) {
    return handleApiError(err, "Sign-in failed.");
  }
}
