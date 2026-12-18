import { requireAuth } from "@/server/auth/session";
import { handleApiError, jsonSuccess } from "@/server/http/response";
import { listActiveSessions } from "@/server/services/account-service";

export async function GET() {
  try {
    const session = await requireAuth();
    const sessions = await listActiveSessions({
      userId: session.userId,
      currentSessionId: session.id,
    });
    return jsonSuccess({ sessions });
  } catch (err) {
    return handleApiError(err, "Unable to load active sessions.");
  }
}
