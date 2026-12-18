import { createCredentialSchema } from "@/lib/validation";
import { requireAuth } from "@/server/auth/session";
import { getRequestMeta, handleApiError, jsonSuccess, verifySameOrigin } from "@/server/http/response";
import { createCredential, listCredentials } from "@/server/services/credential-service";

export async function GET(request) {
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(request.url);

    const data = await listCredentials({
      userId: session.userId,
      query: searchParams.get("q")?.trim() || "",
      platform: searchParams.get("platform")?.trim() || "",
      favorites: searchParams.get("favorites") === "true",
      recent: searchParams.get("recent") === "true",
      credentialType: searchParams.get("type")?.trim() || "",
      tag: searchParams.get("tag")?.trim() || "",
      page: Number(searchParams.get("page") || "1"),
      pageSize: Number(searchParams.get("pageSize") || "12"),
    });

    return jsonSuccess(data);
  } catch (err) {
    return handleApiError(err, "Unable to load credentials.");
  }
}

export async function POST(request) {
  try {
    verifySameOrigin(request);
    const session = await requireAuth();
    const body = await request.json();
    const parsed = createCredentialSchema.parse(body);
    const { ipAddress, userAgent } = getRequestMeta(request);

    const credential = await createCredential({
      userId: session.userId,
      input: parsed,
      ipAddress,
      userAgent,
    });

    return jsonSuccess({ credential }, 201);
  } catch (err) {
    return handleApiError(err, "Unable to create credential.");
  }
}
