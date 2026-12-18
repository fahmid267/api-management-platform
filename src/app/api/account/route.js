import { accountUpdateSchema, deleteAccountSchema } from "@/lib/validation";
import { requireAuth } from "@/server/auth/session";
import { getRequestMeta, handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import {
  deleteAccount,
  getAccountOverview,
  updateAccountSettings,
} from "@/server/services/account-service";

export async function GET() {
  try {
    const session = await requireAuth();
    const overview = await getAccountOverview({ userId: session.userId });
    return jsonSuccess(overview);
  } catch (err) {
    return handleApiError(err, "Unable to load account settings.");
  }
}

export async function PATCH(request) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const body = await request.json();
    const parsed = accountUpdateSchema.parse(body);
    const { ipAddress, userAgent } = getRequestMeta(request);

    const result = await updateAccountSettings({
      userId: session.userId,
      currentSessionId: session.id,
      input: parsed,
      ipAddress,
      userAgent,
    });

    return jsonSuccess(result);
  } catch (err) {
    return handleApiError(err, "Unable to update account settings.");
  }
}

export async function DELETE(request) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const body = await request.json();
    const parsed = deleteAccountSchema.parse(body);

    const result = await deleteAccount({
      userId: session.userId,
      password: parsed.password,
    });

    return jsonSuccess(result);
  } catch (err) {
    return handleApiError(err, "Unable to delete account.");
  }
}
