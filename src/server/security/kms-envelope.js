import "server-only";
import crypto from "node:crypto";
import { KMSClient, EncryptCommand, DecryptCommand } from "@aws-sdk/client-kms";
import { getKmsConfig, isProduction } from "@/server/config/env";
import { CREDENTIAL_SECRET_FIELDS } from "@/server/security/sanitize";

export const ENCRYPTION_VERSION = 1;
const AES_ALGORITHM = "aes-256-gcm";
const DEK_BYTES = 32; // 256-bit
const IV_BYTES = 12; // 96-bit recommended nonce for AES-GCM
const AUTH_TAG_BYTES = 16;

function buildFieldAad({ encryptionVersion, userId, credentialId, fieldName }) {
  return Buffer.from(
    JSON.stringify({
      v: encryptionVersion,
      u: userId,
      c: credentialId,
      f: fieldName,
    }),
    "utf8"
  );
}

function buildKmsContext({ userId, credentialId }) {
  return {
    userId: String(userId),
    credentialId: String(credentialId),
    purpose: "credential-dek",
  };
}

function parseLocalMasterKey(rawKey) {
  if (!rawKey) return null;
  const trimmed = rawKey.trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(trimmed)
    ? Buffer.from(trimmed, "hex")
    : Buffer.from(trimmed, "base64");
  if (buf.length !== 32) {
    throw new Error("KMS_LOCAL_MASTER_KEY must decode to exactly 32 bytes.");
  }
  return buf;
}

function wrapDekLocally(dekBuffer, masterKeyBuffer, encryptionContext) {
  const iv = crypto.randomBytes(IV_BYTES);
  const aad = Buffer.from(JSON.stringify(encryptionContext), "utf8");
  const cipher = crypto.createCipheriv(AES_ALGORITHM, masterKeyBuffer, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([cipher.update(dekBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.from(
    JSON.stringify({
      mode: "local-dev-kms",
      iv: iv.toString("base64"),
      tag: authTag.toString("base64"),
      ct: ciphertext.toString("base64"),
    }),
    "utf8"
  ).toString("base64");
}

function unwrapDekLocally(wrappedBase64, masterKeyBuffer, encryptionContext) {
  const payload = JSON.parse(Buffer.from(wrappedBase64, "base64").toString("utf8"));
  if (payload?.mode !== "local-dev-kms") {
    throw new Error("Invalid local wrapped DEK payload.");
  }
  const iv = Buffer.from(payload.iv, "base64");
  const tag = Buffer.from(payload.tag, "base64");
  const ct = Buffer.from(payload.ct, "base64");
  const aad = Buffer.from(JSON.stringify(encryptionContext), "utf8");

  const decipher = crypto.createDecipheriv(AES_ALGORITHM, masterKeyBuffer, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

function encryptSingleFieldWithDek({ dek, plaintext, userId, credentialId, fieldName, encryptionVersion }) {
  const iv = crypto.randomBytes(IV_BYTES);
  const aad = buildFieldAad({ encryptionVersion, userId, credentialId, fieldName });
  const cipher = crypto.createCipheriv(AES_ALGORITHM, dek, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([
    cipher.update(Buffer.from(plaintext, "utf8")),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    v: encryptionVersion,
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

function decryptSingleFieldWithDek({ dek, record, userId, credentialId, fieldName, encryptionVersion }) {
  if (!record || typeof record !== "object") {
    throw new Error(`Missing encrypted record for field: ${fieldName}`);
  }
  const iv = Buffer.from(record.iv, "base64");
  const authTag = Buffer.from(record.authTag, "base64");
  const ciphertext = Buffer.from(record.ciphertext, "base64");
  const version = record.v ?? encryptionVersion;
  const aad = buildFieldAad({
    encryptionVersion: version,
    userId,
    credentialId,
    fieldName,
  });

  const decipher = crypto.createDecipheriv(AES_ALGORITHM, dek, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  decipher.setAAD(aad);
  decipher.setAuthTag(authTag);

  const plaintextBuf = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintextBuf.toString("utf8");
}

let cachedKmsClient = null;
function getDefaultKmsClient(region) {
  if (!cachedKmsClient) {
    cachedKmsClient = new KMSClient({ region });
  }
  return cachedKmsClient;
}

export function createEnvelopeEncryptionService(options = {}) {
  async function wrapDataKey(dek, context) {
    const config = getKmsConfig();
    const keyId = options.keyId ?? config.keyId;
    const localMasterKey = options.localMasterKey ?? config.localMasterKey;

    if (keyId) {
      const kmsClient = options.kmsClient ?? getDefaultKmsClient(options.region ?? config.region);
      const command = new EncryptCommand({
        KeyId: keyId,
        Plaintext: dek,
        EncryptionContext: context,
      });
      const response = await kmsClient.send(command);
      if (!response?.CiphertextBlob) {
        throw new Error("AWS KMS did not return a wrapped data encryption key.");
      }
      return {
        encryptedDataKey: Buffer.from(response.CiphertextBlob).toString("base64"),
        kmsKeyId: response.KeyId || keyId,
      };
    }

    if (!isProduction() && localMasterKey) {
      const masterBuf = parseLocalMasterKey(localMasterKey);
      try {
        return {
          encryptedDataKey: wrapDekLocally(dek, masterBuf, context),
          kmsKeyId: "local-dev-kms",
        };
      } finally {
        masterBuf.fill(0);
      }
    }

    throw new Error(
      "AWS_KMS_KEY_ID is not configured. Configure AWS KMS credentials and AWS_KMS_KEY_ID before encrypting credentials."
    );
  }

  async function unwrapDataKey(encryptedDataKey, context, storedKmsKeyId) {
    const config = getKmsConfig();
    const keyId = options.keyId ?? config.keyId;
    const localMasterKey = options.localMasterKey ?? config.localMasterKey;

    if (storedKmsKeyId === "local-dev-kms" && !isProduction() && localMasterKey) {
      const masterBuf = parseLocalMasterKey(localMasterKey);
      try {
        return unwrapDekLocally(encryptedDataKey, masterBuf, context);
      } finally {
        masterBuf.fill(0);
      }
    }

    if (!keyId && !options.kmsClient) {
      if (!isProduction() && localMasterKey) {
        const masterBuf = parseLocalMasterKey(localMasterKey);
        try {
          return unwrapDekLocally(encryptedDataKey, masterBuf, context);
        } finally {
          masterBuf.fill(0);
        }
      }
      throw new Error("AWS_KMS_KEY_ID is not configured.");
    }

    const kmsClient = options.kmsClient ?? getDefaultKmsClient(options.region ?? config.region);
    const command = new DecryptCommand({
      CiphertextBlob: Buffer.from(encryptedDataKey, "base64"),
      EncryptionContext: context,
      ...(keyId ? { KeyId: keyId } : {}),
    });
    const response = await kmsClient.send(command);
    if (!response?.Plaintext) {
      throw new Error("AWS KMS failed to unwrap the data encryption key.");
    }
    const dek = Buffer.from(response.Plaintext);
    if (dek.length !== DEK_BYTES) {
      dek.fill(0);
      throw new Error("Unwrapped data encryption key has invalid length.");
    }
    return dek;
  }

  async function encryptCredentialFields({ userId, credentialId, fields }) {
    const dek = crypto.randomBytes(DEK_BYTES);
    const context = buildKmsContext({ userId, credentialId });

    try {
      const encryptedFields = {};
      const presentFields = [];

      for (const fieldName of CREDENTIAL_SECRET_FIELDS) {
        const value = fields?.[fieldName];
        if (typeof value === "string" && value.length > 0) {
          encryptedFields[fieldName] = encryptSingleFieldWithDek({
            dek,
            plaintext: value,
            userId,
            credentialId,
            fieldName,
            encryptionVersion: ENCRYPTION_VERSION,
          });
          presentFields.push(fieldName);
        }
      }

      if (presentFields.length === 0) {
        throw new Error("At least one sensitive credential field must be provided.");
      }

      const { encryptedDataKey, kmsKeyId } = await wrapDataKey(dek, context);

      return {
        encryptedFields,
        encryptedDataKey,
        encryptionVersion: ENCRYPTION_VERSION,
        kmsKeyId,
        presentFields,
      };
    } finally {
      dek.fill(0);
    }
  }

  async function decryptCredentialField({
    userId,
    credentialId,
    fieldName,
    encryptedFields,
    encryptedDataKey,
    encryptionVersion = ENCRYPTION_VERSION,
    kmsKeyId,
  }) {
    if (!CREDENTIAL_SECRET_FIELDS.includes(fieldName)) {
      throw new Error(`Unsupported credential field: ${fieldName}`);
    }
    if (!encryptedFields || !encryptedFields[fieldName]) {
      throw new Error(`Field ${fieldName} is not present on this credential.`);
    }

    const context = buildKmsContext({ userId, credentialId });
    const dek = await unwrapDataKey(encryptedDataKey, context, kmsKeyId);

    try {
      return decryptSingleFieldWithDek({
        dek,
        record: encryptedFields[fieldName],
        userId,
        credentialId,
        fieldName,
        encryptionVersion,
      });
    } finally {
      dek.fill(0);
    }
  }

  /**
   * Decrypts retained fields under the old DEK and immediately re-encrypts
   * retained + updated fields under a brand-new 256-bit DEK and fresh nonces.
   */
  async function rotateAndUpdateCredentialFields({
    userId,
    credentialId,
    existingEncryptedFields,
    existingEncryptedDataKey,
    existingEncryptionVersion = ENCRYPTION_VERSION,
    existingKmsKeyId,
    fieldUpdates,
  }) {
    const context = buildKmsContext({ userId, credentialId });
    const oldDek = await unwrapDataKey(
      existingEncryptedDataKey,
      context,
      existingKmsKeyId
    );
    const nextPlaintextMap = {};

    try {
      for (const fieldName of CREDENTIAL_SECRET_FIELDS) {
        const update = fieldUpdates?.[fieldName];
        if (update && update.action === "remove") {
          continue;
        }
        if (update && update.action === "replace") {
          if (typeof update.value === "string" && update.value.length > 0) {
            nextPlaintextMap[fieldName] = update.value;
          }
          continue;
        }
        // Keep unchanged existing encrypted field
        if (existingEncryptedFields?.[fieldName]) {
          nextPlaintextMap[fieldName] = decryptSingleFieldWithDek({
            dek: oldDek,
            record: existingEncryptedFields[fieldName],
            userId,
            credentialId,
            fieldName,
            encryptionVersion: existingEncryptionVersion,
          });
        }
      }
    } finally {
      oldDek.fill(0);
    }

    try {
      return await encryptCredentialFields({
        userId,
        credentialId,
        fields: nextPlaintextMap,
      });
    } finally {
      for (const key of Object.keys(nextPlaintextMap)) {
        nextPlaintextMap[key] = "";
      }
    }
  }

  return {
    encryptCredentialFields,
    decryptCredentialField,
    rotateAndUpdateCredentialFields,
  };
}

export const envelopeEncryption = createEnvelopeEncryptionService();
