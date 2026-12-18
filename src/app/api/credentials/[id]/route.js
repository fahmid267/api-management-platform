import { updateCredentialSchema } from "@/lib/validation";
import { requireAuth } from "@/server/auth/session";
import { getRequestMeta, handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import {
  deleteCredential,
  getCredentialById,
  updateCredential,
} from "@/server/services/credential-service";

export async function GET(_request, context) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const credential = await getCredentialById({
      userId: session.userId,
      credentialId: id,
    });
    return jsonSuccess({ credential });
  } catch (err) {
    return handleApiError(err, "Unable to load credential.");
  }
}

export async function PATCH(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateCredentialSchema.parse(body);
    const { ipAddress, userAgent } = getRequestMeta(request);

    const credential = await updateCredential({
      userId: session.userId,
      credentialId: id,
      input: parsed,
      ipAddress,
      userAgent,
    });

    return jsonSuccess({ credential });
  } catch (err) {
    return handleApiError(err, "Unable to update credential.");
  }
}

export async function DELETE(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;
    const { ipAddress, userAgent } = getRequestMeta(request);

    const result = await deleteCredential({
      userId: session.userId,
      credentialId: id,
      ipAddress,
      userAgent,
    });

    return jsonSuccess(result);
  } catch (err) {
    return handleApiError(err, "Unable to delete credential.");
  }
}
