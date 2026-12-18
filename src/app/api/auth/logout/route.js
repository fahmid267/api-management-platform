import { getRequestMeta, handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { clearSessionCookie, getCurrentSession, revokeSessionById } from "@/server/auth/session";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit/audit-log";

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const session = await getCurrentSession();
    const { ipAddress, userAgent } = getRequestMeta(request);

    if (session) {
      await revokeSessionById({ sessionId: session.id, userId: session.userId });
      await recordAuditEvent({
        userId: session.userId,
        action: AUDIT_ACTIONS.LOGOUT,
        ipAddress,
        userAgent,
        metadata: { sessionId: session.id },
      });
    }

    await clearSessionCookie();
    return jsonSuccess({ loggedOut: true });
  } catch (err) {
    return handleApiError(err, "Unable to sign out.");
  }
}
