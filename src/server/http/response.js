import "server-only";
import { NextResponse } from "next/server";
import { getAppUrl } from "@/server/config/env";

export function jsonSuccess(data, status = 200, headers = {}) {
  return NextResponse.json(
    {
      ok: true,
      data,
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
        ...headers,
      },
    }
  );
}

export function jsonError(message, status = 400, code = "BAD_REQUEST", details = undefined) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    },
    {
      status,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        Pragma: "no-cache",
      },
    }
  );
}

export function handleApiError(err, fallbackMessage = "An unexpected error occurred.") {
  if (err?.status && err?.code) {
    return jsonError(err.message, err.status, err.code);
  }

  if (err?.name === "ZodError") {
    const fieldErrors = {};
    for (const issue of err.issues || []) {
      const pathKey = issue.path?.join(".") || "_root";
      if (!fieldErrors[pathKey]) {
        fieldErrors[pathKey] = issue.message;
      }
    }
    return jsonError("Validation failed.", 400, "VALIDATION_ERROR", fieldErrors);
  }

  if (err?.name === "PrismaClientInitializationError" || err?.code === "P1001") {
    return jsonError(
      "Database connection failed. Ensure PostgreSQL is running and DATABASE_URL is configured in .env.",
      503,
      "DATABASE_UNAVAILABLE"
    );
  }

  if (err?.code === "P2021" || err?.code === "P2022") {
    return jsonError(
      "Database schema is not migrated. Run `npx prisma migrate deploy`.",
      503,
      "DATABASE_NOT_MIGRATED"
    );
  }

  if (err?.message?.includes("Environment variable not found: DATABASE_URL")) {
    return jsonError(
      "DATABASE_URL is missing. Copy .env.example to .env and configure PostgreSQL.",
      503,
      "DATABASE_NOT_CONFIGURED"
    );
  }

  if (
    err?.message?.includes("Credential encryption is not configured") ||
    err?.message?.includes("CREDENTIAL_MASTER_KEY")
  ) {
    return jsonError(
      "Credential encryption is not configured correctly. Set CREDENTIAL_MASTER_KEY to a persistent 32-byte hex key.",
      503,
      "CREDENTIAL_ENCRYPTION_NOT_CONFIGURED"
    );
  }

  // Never leak internal error details or secrets in API responses
  console.error("[api] Unhandled error:", err?.code || err?.name || "ERROR");
  return jsonError(fallbackMessage, 500, "INTERNAL_ERROR");
}

/**
 * Validates same-origin CSRF protection for state-changing requests.
 */
export function verifySameOrigin(request) {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite === "cross-site") {
    const err = new Error("Cross-site request blocked.");
    err.status = 403;
    err.code = "CSRF_FORBIDDEN";
    throw err;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return;
  }

  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const appHost = (() => {
    try {
      return new URL(getAppUrl()).host;
    } catch {
      return null;
    }
  })();

  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    const err = new Error("Invalid request origin.");
    err.status = 403;
    err.code = "CSRF_FORBIDDEN";
    throw err;
  }

  if (originHost !== host && (!appHost || originHost !== appHost)) {
    const err = new Error("Origin mismatch.");
    err.status = 403;
    err.code = "CSRF_FORBIDDEN";
    throw err;
  }
}

export function getRequestMeta(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ipAddress = forwarded
    ? forwarded.split(",")[0].trim().slice(0, 64)
    : request.headers.get("x-real-ip")?.trim().slice(0, 64) || null;
  const userAgent = request.headers.get("user-agent")?.slice(0, 256) || null;
  return { ipAddress, userAgent };
}
