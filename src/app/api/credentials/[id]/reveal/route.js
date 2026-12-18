import { revealCredentialSchema } from "@/lib/validation";
import { requireAuth } from "@/server/auth/session";
import {
  getRequestMeta,
  handleApiError,
  jsonError,
  jsonSuccess,
  verifySameOrigin,
} from "@/server/http/response";
import { checkRateLimit } from "@/server/security/rate-limit";
import { revealCredentialField } from "@/server/services/credential-service";

export async function POST(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;

    const rate = await checkRateLimit({
      key: `cred:reveal:${session.userId}`,
      limit: 60,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) {
      return jsonError("Reveal rate limit exceeded. Please wait a moment.", 429, "RATE_LIMITED");
    }

    const body = await request.json();
    const parsed = revealCredentialSchema.parse(body);
    const { ipAddress, userAgent } = getRequestMeta(request);

    const revealed = await revealCredentialField({
      userId: session.userId,
      credentialId: id,
      fieldName: parsed.fieldName,
      intent: parsed.intent,
      ipAddress,
      userAgent,
    });

    return jsonSuccess(revealed);
  } catch (err) {
    return handleApiError(err, "Unable to decrypt requested credential field.");
  }
}
