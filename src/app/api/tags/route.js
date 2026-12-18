import { tagSchema } from "@/lib/validation";
import { requireAuth } from "@/server/auth/session";
import { handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { createTag, listTags } from "@/server/services/tag-service";

export async function GET() {
  try {
    const session = await requireAuth();
    const tags = await listTags({ userId: session.userId });
    return jsonSuccess({ tags });
  } catch (err) {
    return handleApiError(err, "Unable to load tags.");
  }
}

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const body = await request.json();
    const parsed = tagSchema.parse(body);

    const tag = await createTag({
      userId: session.userId,
      name: parsed.name,
      color: parsed.color,
    });

    return jsonSuccess({ tag }, 201);
  } catch (err) {
    return handleApiError(err, "Unable to create tag.");
  }
}
