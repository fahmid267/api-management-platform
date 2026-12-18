import { tagSchema } from "@/lib/validation";
import { requireAuth } from "@/server/auth/session";
import { handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { deleteTag, updateTag } from "@/server/services/tag-service";

export async function PATCH(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = tagSchema.partial().parse(body);

    const tag = await updateTag({
      userId: session.userId,
      tagId: id,
      name: parsed.name,
      color: parsed.color,
    });

    return jsonSuccess({ tag });
  } catch (err) {
    return handleApiError(err, "Unable to update tag.");
  }
}

export async function DELETE(request, context) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const { id } = await context.params;

    const result = await deleteTag({
      userId: session.userId,
      tagId: id,
    });

    return jsonSuccess(result);
  } catch (err) {
    return handleApiError(err, "Unable to delete tag.");
  }
}
