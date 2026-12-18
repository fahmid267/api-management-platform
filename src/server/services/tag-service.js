import "server-only";
import { prisma } from "@/server/db/prisma";
import { sanitizeText } from "@/server/security/sanitize";

function createServiceError(message, status, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export async function listTags({ userId }) {
  const tags = await prisma.tag.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      color: true,
      createdAt: true,
      _count: { select: { credentials: true } },
    },
  });

  return tags.map((t) => ({
    id: t.id,
    name: t.name,
    color: t.color,
    createdAt: t.createdAt.toISOString(),
    credentialCount: t._count.credentials,
  }));
}

export async function createTag({ userId, name, color = null }) {
  const cleanName = sanitizeText(name, 40);
  if (!cleanName) {
    throw createServiceError("Tag name is required.", 400, "INVALID_TAG_NAME");
  }

  const existing = await prisma.tag.findUnique({
    where: { userId_name: { userId, name: cleanName } },
  });

  if (existing) {
    throw createServiceError("A tag with this name already exists.", 409, "DUPLICATE_TAG");
  }

  const tag = await prisma.tag.create({
    data: {
      userId,
      name: cleanName,
      color: color ? sanitizeText(color, 24) : null,
    },
  });

  return {
    id: tag.id,
    name: tag.name,
    color: tag.color,
    createdAt: tag.createdAt.toISOString(),
    credentialCount: 0,
  };
}

export async function updateTag({ userId, tagId, name, color }) {
  const existing = await prisma.tag.findFirst({
    where: { id: tagId, userId },
  });
  if (!existing) {
    throw createServiceError("Tag not found.", 404, "TAG_NOT_FOUND");
  }

  const cleanName = name !== undefined ? sanitizeText(name, 40) : existing.name;
  if (!cleanName) {
    throw createServiceError("Tag name cannot be empty.", 400, "INVALID_TAG_NAME");
  }

  if (cleanName !== existing.name) {
    const duplicate = await prisma.tag.findUnique({
      where: { userId_name: { userId, name: cleanName } },
    });
    if (duplicate) {
      throw createServiceError("Another tag with this name already exists.", 409, "DUPLICATE_TAG");
    }
  }

  const updated = await prisma.tag.update({
    where: { id: tagId },
    data: {
      name: cleanName,
      ...(color !== undefined ? { color: color ? sanitizeText(color, 24) : null } : {}),
    },
    include: {
      _count: { select: { credentials: true } },
    },
  });

  return {
    id: updated.id,
    name: updated.name,
    color: updated.color,
    createdAt: updated.createdAt.toISOString(),
    credentialCount: updated._count.credentials,
  };
}

export async function deleteTag({ userId, tagId }) {
  const existing = await prisma.tag.findFirst({
    where: { id: tagId, userId },
    select: { id: true },
  });
  if (!existing) {
    throw createServiceError("Tag not found.", 404, "TAG_NOT_FOUND");
  }

  await prisma.tag.delete({
    where: { id: tagId },
  });

  return { deleted: true, id: tagId };
}
