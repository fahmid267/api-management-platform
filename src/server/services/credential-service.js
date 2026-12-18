import "server-only";
import crypto from "node:crypto";
import { prisma } from "@/server/db/prisma";
import { envelopeEncryption } from "@/server/security/kms-envelope";
import {
  CREDENTIAL_SECRET_FIELDS,
  maskSecretPreview,
  sanitizeText,
} from "@/server/security/sanitize";
import { resolvePlatformSlug } from "@/lib/platforms";
import { AUDIT_ACTIONS, recordAuditEvent } from "@/server/audit/audit-log";

function createServiceError(message, status, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

export function serializeCredentialMetadata(record) {
  return {
    id: record.id,
    platformName: record.platformName,
    platformSlug: record.platformSlug,
    credentialName: record.credentialName,
    credentialType: record.credentialType,
    description: record.description || "",
    maskedPreview: record.maskedPreview || "••••••••••••••••",
    presentFields: Array.isArray(record.presentFields) ? record.presentFields : [],
    isFavorite: Boolean(record.isFavorite),
    expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    isExpired: Boolean(record.expiresAt && record.expiresAt.getTime() < Date.now()),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    tags: Array.isArray(record.tags)
      ? record.tags.map((ct) => ({
          id: ct.tag.id,
          name: ct.tag.name,
          color: ct.tag.color,
        }))
      : [],
  };
}

function pickPrimarySecretPreview(fields) {
  for (const fieldName of CREDENTIAL_SECRET_FIELDS) {
    if (typeof fields[fieldName] === "string" && fields[fieldName].trim().length > 0) {
      return maskSecretPreview(fields[fieldName]);
    }
  }
  return "••••••••••••••••";
}

function parseExpiresAt(rawValue) {
  if (!rawValue) return null;
  const parsed = new Date(rawValue);
  if (Number.isNaN(parsed.getTime())) {
    throw createServiceError("Invalid expiration date.", 400, "INVALID_EXPIRATION_DATE");
  }
  return parsed;
}

async function resolveUserTags(tx, userId, tagNames = []) {
  const uniqueNames = [
    ...new Set(
      (tagNames || [])
        .map((n) => sanitizeText(n, 40))
        .filter((n) => n.length > 0)
    ),
  ];

  const tags = [];
  for (const name of uniqueNames) {
    const tag = await tx.tag.upsert({
      where: { userId_name: { userId, name } },
      create: { userId, name },
      update: {},
    });
    tags.push(tag);
  }
  return tags;
}

export async function createCredential({ userId, input, ipAddress, userAgent }) {
  const credentialId = crypto.randomUUID();
  const platformName = sanitizeText(input.platformName, 100);
  const platformSlug = resolvePlatformSlug(platformName);
  const credentialName = sanitizeText(input.credentialName, 120);
  const description = input.description ? sanitizeText(input.description, 1000) : null;
  const expiresAt = parseExpiresAt(input.expiresAt);

  const secretFields = {};
  for (const fieldName of CREDENTIAL_SECRET_FIELDS) {
    const raw = input[fieldName];
    if (typeof raw === "string" && raw.trim().length > 0) {
      secretFields[fieldName] = raw.trim();
    }
  }

  const encryptedPayload = await envelopeEncryption.encryptCredentialFields({
    userId,
    credentialId,
    fields: secretFields,
  });

  const maskedPreview = pickPrimarySecretPreview(secretFields);

  const created = await prisma.$transaction(async (tx) => {
    const tags = await resolveUserTags(tx, userId, input.tags);

    return tx.credential.create({
      data: {
        id: credentialId,
        userId,
        platformName,
        platformSlug,
        credentialName,
        credentialType: input.credentialType || "API_KEY",
        description,
        maskedPreview,
        presentFields: encryptedPayload.presentFields,
        encryptedFields: encryptedPayload.encryptedFields,
        encryptedDataKey: encryptedPayload.encryptedDataKey,
        encryptionVersion: encryptedPayload.encryptionVersion,
        kmsKeyId: encryptedPayload.kmsKeyId,
        isFavorite: Boolean(input.isFavorite),
        expiresAt,
        tags: {
          create: tags.map((tag) => ({ tagId: tag.id })),
        },
      },
      include: {
        tags: { include: { tag: true } },
      },
    });
  });

  await recordAuditEvent({
    userId,
    credentialId: created.id,
    action: AUDIT_ACTIONS.CREDENTIAL_CREATED,
    ipAddress,
    userAgent,
    metadata: {
      platformName: created.platformName,
      credentialName: created.credentialName,
      credentialType: created.credentialType,
      presentFields: created.presentFields,
    },
  });

  return serializeCredentialMetadata(created);
}

export async function listCredentials({
  userId,
  query = "",
  platform = "",
  favorites = false,
  recent = false,
  credentialType = "",
  tag = "",
  page = 1,
  pageSize = 12,
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safePageSize = Math.min(50, Math.max(1, Number(pageSize) || 12));
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const where = {
    userId,
    ...(favorites ? { isFavorite: true } : {}),
    ...(recent ? { updatedAt: { gte: sevenDaysAgo } } : {}),
    ...(platform ? { platformName: { equals: platform, mode: "insensitive" } } : {}),
    ...(credentialType ? { credentialType } : {}),
    ...(tag
      ? {
          tags: {
            some: {
              tag: {
                name: { equals: tag, mode: "insensitive" },
              },
            },
          },
        }
      : {}),
    ...(query
      ? {
          OR: [
            { platformName: { contains: query, mode: "insensitive" } },
            { credentialName: { contains: query, mode: "insensitive" } },
            { description: { contains: query, mode: "insensitive" } },
            {
              tags: {
                some: {
                  tag: {
                    name: { contains: query, mode: "insensitive" },
                  },
                },
              },
            },
          ],
        }
      : {}),
  };

  const [
    totalFiltered,
    records,
    totalCredentials,
    favoriteCount,
    recentlyUpdatedCount,
    platformGroups,
    userTags,
  ] = await Promise.all([
    prisma.credential.count({ where }),
    prisma.credential.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (safePage - 1) * safePageSize,
      take: safePageSize,
      select: {
        id: true,
        platformName: true,
        platformSlug: true,
        credentialName: true,
        credentialType: true,
        description: true,
        maskedPreview: true,
        presentFields: true,
        isFavorite: true,
        expiresAt: true,
        createdAt: true,
        updatedAt: true,
        tags: {
          include: {
            tag: true,
          },
        },
      },
    }),
    prisma.credential.count({ where: { userId } }),
    prisma.credential.count({ where: { userId, isFavorite: true } }),
    prisma.credential.count({ where: { userId, updatedAt: { gte: sevenDaysAgo } } }),
    prisma.credential.groupBy({
      by: ["platformName"],
      where: { userId },
      _count: { platformName: true },
      orderBy: { platformName: "asc" },
    }),
    prisma.tag.findMany({
      where: { userId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        color: true,
        _count: { select: { credentials: true } },
      },
    }),
  ]);

  return {
    items: records.map(serializeCredentialMetadata),
    pagination: {
      page: safePage,
      pageSize: safePageSize,
      total: totalFiltered,
      totalPages: Math.max(1, Math.ceil(totalFiltered / safePageSize)),
    },
    stats: {
      totalCredentials,
      totalPlatforms: platformGroups.length,
      favoriteCount,
      recentlyUpdatedCount,
    },
    facets: {
      platforms: platformGroups.map((p) => ({
        name: p.platformName,
        count: p._count.platformName,
      })),
      tags: userTags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
        count: t._count.credentials,
      })),
    },
  };
}

export async function getCredentialById({ userId, credentialId }) {
  const credential = await prisma.credential.findFirst({
    where: { id: credentialId, userId },
    select: {
      id: true,
      platformName: true,
      platformSlug: true,
      credentialName: true,
      credentialType: true,
      description: true,
      maskedPreview: true,
      presentFields: true,
      isFavorite: true,
      expiresAt: true,
      createdAt: true,
      updatedAt: true,
      tags: { include: { tag: true } },
    },
  });

  if (!credential) {
    throw createServiceError("Credential not found.", 404, "CREDENTIAL_NOT_FOUND");
  }

  return serializeCredentialMetadata(credential);
}

export async function updateCredential({ userId, credentialId, input, ipAddress, userAgent }) {
  const existing = await prisma.credential.findFirst({
    where: { id: credentialId, userId },
    include: { tags: { include: { tag: true } } },
  });

  if (!existing) {
    throw createServiceError("Credential not found.", 404, "CREDENTIAL_NOT_FOUND");
  }

  const fieldUpdates = input.fieldUpdates || {};
  const hasSecretChange = Object.values(fieldUpdates).some(
    (entry) => entry && (entry.action === "replace" || entry.action === "remove")
  );

  let nextEncryption = null;
  let nextMaskedPreview = existing.maskedPreview;

  if (hasSecretChange) {
    for (const [fieldName, actionObj] of Object.entries(fieldUpdates)) {
      if (actionObj?.action === "replace" && (!actionObj.value || !actionObj.value.trim())) {
        throw createServiceError(
          `Replacement value for ${fieldName} cannot be empty.`,
          400,
          "EMPTY_REPLACEMENT_SECRET"
        );
      }
    }

    try {
      nextEncryption = await envelopeEncryption.rotateAndUpdateCredentialFields({
        userId,
        credentialId,
        existingEncryptedFields: existing.encryptedFields,
        existingEncryptedDataKey: existing.encryptedDataKey,
        existingEncryptionVersion: existing.encryptionVersion,
        existingKmsKeyId: existing.kmsKeyId,
        fieldUpdates: Object.fromEntries(
          Object.entries(fieldUpdates).map(([k, v]) => [
            k,
            v?.action === "replace" ? { action: "replace", value: v.value.trim() } : v,
          ])
        ),
      });
    } catch (err) {
      if (err?.message?.includes("At least one sensitive credential field")) {
        throw createServiceError(
          "A credential must retain at least one sensitive field.",
          400,
          "NO_SECRET_FIELDS_REMAINING"
        );
      }
      throw err;
    }

    if (fieldUpdates.apiKey?.action === "replace") {
      nextMaskedPreview = maskSecretPreview(fieldUpdates.apiKey.value.trim());
    } else if (fieldUpdates.apiKey?.action === "remove") {
      const fallbackField = nextEncryption.presentFields[0];
      if (fallbackField && fieldUpdates[fallbackField]?.action === "replace") {
        nextMaskedPreview = maskSecretPreview(fieldUpdates[fallbackField].value.trim());
      } else {
        nextMaskedPreview = "••••••••••••••••";
      }
    }
  }

  const nextPlatformName =
    input.platformName !== undefined ? sanitizeText(input.platformName, 100) : existing.platformName;
  const nextPlatformSlug = resolvePlatformSlug(nextPlatformName);

  const updated = await prisma.$transaction(async (tx) => {
    if (Array.isArray(input.tags)) {
      const tags = await resolveUserTags(tx, userId, input.tags);
      await tx.credentialTag.deleteMany({ where: { credentialId } });
      if (tags.length > 0) {
        await tx.credentialTag.createMany({
          data: tags.map((tag) => ({ credentialId, tagId: tag.id })),
        });
      }
    }

    return tx.credential.update({
      where: { id: credentialId },
      data: {
        platformName: nextPlatformName,
        platformSlug: nextPlatformSlug,
        ...(input.credentialName !== undefined
          ? { credentialName: sanitizeText(input.credentialName, 120) }
          : {}),
        ...(input.credentialType !== undefined ? { credentialType: input.credentialType } : {}),
        ...(input.description !== undefined
          ? { description: input.description ? sanitizeText(input.description, 1000) : null }
          : {}),
        ...(input.expiresAt !== undefined
          ? { expiresAt: input.expiresAt ? parseExpiresAt(input.expiresAt) : null }
          : {}),
        ...(input.isFavorite !== undefined ? { isFavorite: Boolean(input.isFavorite) } : {}),
        ...(nextEncryption
          ? {
              encryptedFields: nextEncryption.encryptedFields,
              encryptedDataKey: nextEncryption.encryptedDataKey,
              encryptionVersion: nextEncryption.encryptionVersion,
              kmsKeyId: nextEncryption.kmsKeyId,
              presentFields: nextEncryption.presentFields,
              maskedPreview: nextMaskedPreview,
            }
          : {}),
      },
      include: { tags: { include: { tag: true } } },
    });
  });

  const changedSecrets = Object.entries(fieldUpdates)
    .filter(([, v]) => v && v.action !== "keep")
    .map(([k, v]) => `${k}:${v.action}`);

  await recordAuditEvent({
    userId,
    credentialId,
    action: AUDIT_ACTIONS.CREDENTIAL_UPDATED,
    ipAddress,
    userAgent,
    metadata: {
      platformName: updated.platformName,
      credentialName: updated.credentialName,
      changedSecrets,
    },
  });

  return serializeCredentialMetadata(updated);
}

export async function toggleCredentialFavorite({ userId, credentialId, isFavorite }) {
  const existing = await prisma.credential.findFirst({
    where: { id: credentialId, userId },
    select: { id: true, isFavorite: true },
  });

  if (!existing) {
    throw createServiceError("Credential not found.", 404, "CREDENTIAL_NOT_FOUND");
  }

  const nextFavorite = isFavorite !== undefined ? Boolean(isFavorite) : !existing.isFavorite;

  const updated = await prisma.credential.update({
    where: { id: credentialId },
    data: { isFavorite: nextFavorite },
    include: { tags: { include: { tag: true } } },
  });

  return serializeCredentialMetadata(updated);
}

export async function deleteCredential({ userId, credentialId, ipAddress, userAgent }) {
  const existing = await prisma.credential.findFirst({
    where: { id: credentialId, userId },
    select: { id: true, platformName: true, credentialName: true },
  });

  if (!existing) {
    throw createServiceError("Credential not found.", 404, "CREDENTIAL_NOT_FOUND");
  }

  await prisma.credential.delete({
    where: { id: credentialId },
  });

  await recordAuditEvent({
    userId,
    credentialId: null,
    action: AUDIT_ACTIONS.CREDENTIAL_DELETED,
    ipAddress,
    userAgent,
    metadata: {
      deletedCredentialId: existing.id,
      platformName: existing.platformName,
      credentialName: existing.credentialName,
    },
  });

  return { deleted: true, id: existing.id };
}

export async function revealCredentialField({
  userId,
  credentialId,
  fieldName,
  intent = "reveal",
  ipAddress,
  userAgent,
}) {
  const credential = await prisma.credential.findFirst({
    where: { id: credentialId, userId },
    select: {
      id: true,
      userId: true,
      platformName: true,
      credentialName: true,
      encryptedFields: true,
      encryptedDataKey: true,
      encryptionVersion: true,
      kmsKeyId: true,
      presentFields: true,
    },
  });

  if (!credential) {
    throw createServiceError("Credential not found.", 404, "CREDENTIAL_NOT_FOUND");
  }

  if (!credential.presentFields.includes(fieldName)) {
    throw createServiceError(
      `Field ${fieldName} is not stored on this credential.`,
      404,
      "FIELD_NOT_FOUND"
    );
  }

  const value = await envelopeEncryption.decryptCredentialField({
    userId,
    credentialId,
    fieldName,
    encryptedFields: credential.encryptedFields,
    encryptedDataKey: credential.encryptedDataKey,
    encryptionVersion: credential.encryptionVersion,
    kmsKeyId: credential.kmsKeyId,
  });

  await recordAuditEvent({
    userId,
    credentialId,
    action:
      intent === "copy" ? AUDIT_ACTIONS.CREDENTIAL_COPIED : AUDIT_ACTIONS.CREDENTIAL_REVEALED,
    ipAddress,
    userAgent,
    metadata: {
      fieldName,
      platformName: credential.platformName,
      credentialName: credential.credentialName,
    },
  });

  return {
    fieldName,
    value,
  };
}
