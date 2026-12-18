import { requireAuth } from "@/server/auth/session";
import { getRequestMeta, handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { revokeAccountSession } from "@/server/services/account-service";

export async function DELETE(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;
    const { ipAddress, userAgent } = getRequestMeta(request);

    const result = await revokeAccountSession({
      userId: session.userId,
      currentSessionId: session.id,
      targetSessionId: id,
      ipAddress,
      userAgent,
    });

    return jsonSuccess(result);
  } catch (err) {
    return handleApiError(err, "Unable to revoke session.");
  }
}
