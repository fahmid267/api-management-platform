import { z } from "zod";
import { requireAuth } from "@/server/auth/session";
import { handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { toggleCredentialFavorite } from "@/server/services/credential-service";

const favoriteBodySchema = z.object({
  isFavorite: z.boolean().optional(),
});

export async function PATCH(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;
    const rawBody = await request.text();
    const parsed = rawBody ? favoriteBodySchema.parse(JSON.parse(rawBody)) : {};

    const credential = await toggleCredentialFavorite({
      userId: session.userId,
      credentialId: id,
      isFavorite: parsed.isFavorite,
    });

    return jsonSuccess({ credential });
  } catch (err) {
    return handleApiError(err, "Unable to update favorite status.");
  }
}
