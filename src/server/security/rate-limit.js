import "server-only";
import { prisma } from "@/server/db/prisma";

const memoryBuckets = new Map();

function checkMemoryRateLimit(key, limit, windowMs) {
  const now = Date.now();
  const existing = memoryBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    memoryBuckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: Math.max(0, limit - 1), resetAt: new Date(resetAt) };
  }

  existing.count += 1;
  const allowed = existing.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - existing.count),
    resetAt: new Date(existing.resetAt),
  };
}

export function resetInMemoryRateLimits() {
  memoryBuckets.clear();
}

/**
 * Fixed-window rate limiter backed by PostgreSQL RateLimitBucket table
 * with deterministic fallback for unit test environments.
 */
export async function checkRateLimit({ key, limit, windowMs, useMemoryOnly = false }) {
  if (useMemoryOnly || process.env.VITEST) {
    return checkMemoryRateLimit(key, limit, windowMs);
  }

  const now = new Date();
  const nextReset = new Date(now.getTime() + windowMs);

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.rateLimitBucket.findUnique({ where: { key } });

      if (!existing || existing.resetAt <= now) {
        const upserted = await tx.rateLimitBucket.upsert({
          where: { key },
          create: { key, count: 1, resetAt: nextReset },
          update: { count: 1, resetAt: nextReset },
        });
        return {
          allowed: true,
          remaining: Math.max(0, limit - 1),
          resetAt: upserted.resetAt,
        };
      }

      const updated = await tx.rateLimitBucket.update({
        where: { key },
        data: { count: { increment: 1 } },
      });

      return {
        allowed: updated.count <= limit,
        remaining: Math.max(0, limit - updated.count),
        resetAt: updated.resetAt,
      };
    });

    return result;
  } catch {
    // Fallback to in-memory limiter if DB bucket cannot be reached
    return checkMemoryRateLimit(key, limit, windowMs);
  }
}

export function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim().slice(0, 64);
  }
  return "unknown";
}
