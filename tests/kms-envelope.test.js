import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { EncryptCommand, DecryptCommand } from "@aws-sdk/client-kms";
import { createEnvelopeEncryptionService } from "@/server/security/kms-envelope";
import { maskSecretPreview, redactSensitiveKeys } from "@/server/security/sanitize";

function createMockKmsClient(expectedKeyId = "arn:aws:kms:us-east-1:111122223333:key/test-key") {
  const masterKey = crypto.randomBytes(32);

  return {
    async send(command) {
      if (command instanceof EncryptCommand) {
        const { KeyId, Plaintext, EncryptionContext } = command.input;
        if (KeyId !== expectedKeyId) {
          throw new Error("Invalid KMS KeyId");
        }
        const iv = crypto.randomBytes(12);
        const aad = Buffer.from(JSON.stringify(EncryptionContext || {}), "utf8");
        const cipher = crypto.createCipheriv("aes-256-gcm", masterKey, iv);
        cipher.setAAD(aad);
        const ct = Buffer.concat([cipher.update(Buffer.from(Plaintext)), cipher.final()]);
        const tag = cipher.getAuthTag();
        return {
          KeyId: expectedKeyId,
          CiphertextBlob: Buffer.from(
            JSON.stringify({ iv: iv.toString("base64"), tag: tag.toString("base64"), ct: ct.toString("base64") }),
            "utf8"
          ),
        };
      }

      if (command instanceof DecryptCommand) {
        const { CiphertextBlob, EncryptionContext } = command.input;
        const payload = JSON.parse(Buffer.from(CiphertextBlob).toString("utf8"));
        const aad = Buffer.from(JSON.stringify(EncryptionContext || {}), "utf8");
        const decipher = crypto.createDecipheriv(
          "aes-256-gcm",
          masterKey,
          Buffer.from(payload.iv, "base64")
        );
        decipher.setAAD(aad);
        decipher.setAuthTag(Buffer.from(payload.tag, "base64"));
        const pt = Buffer.concat([
          decipher.update(Buffer.from(payload.ct, "base64")),
          decipher.final(),
        ]);
        return { Plaintext: pt, KeyId: expectedKeyId };
      }

      throw new Error("Unsupported KMS command");
    },
  };
}

describe("Envelope Encryption", () => {
  const keyId = "arn:aws:kms:us-east-1:111122223333:key/test-key";

  it("wraps data keys with the configured master key without using AWS", async () => {
    const masterKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const service = createEnvelopeEncryptionService({ localMasterKey: masterKey });
    const encrypted = await service.encryptCredentialFields({
      userId: "user_1",
      credentialId: "cred_local",
      fields: { apiKey: "local-encrypted-secret" },
    });

    expect(encrypted.kmsKeyId).toBe("local-master-key");
    await expect(
      service.decryptCredentialField({
        userId: "user_1",
        credentialId: "cred_local",
        fieldName: "apiKey",
        ...encrypted,
      })
    ).resolves.toBe("local-encrypted-secret");
  });

  it("supports the configured master key in production", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
      const masterKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      const service = createEnvelopeEncryptionService({ localMasterKey: masterKey });
      const encrypted = await service.encryptCredentialFields({
        userId: "user_1",
        credentialId: "cred_production",
        fields: { apiKey: "production-encrypted-secret" },
      });

      expect(encrypted.kmsKeyId).toBe("local-master-key");
      await expect(
        service.decryptCredentialField({
          userId: "user_1",
          credentialId: "cred_production",
          fieldName: "apiKey",
          ...encrypted,
        })
      ).resolves.toBe("production-encrypted-secret");
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
    }
  });

  it("encrypts sensitive fields with unique nonces and decrypts individual fields accurately", async () => {
    const kmsClient = createMockKmsClient(keyId);
    const service = createEnvelopeEncryptionService({ kmsClient, keyId });

    const encrypted = await service.encryptCredentialFields({
      userId: "user_1",
      credentialId: "cred_1",
      fields: {
        apiKey: "sk-live-secret-openai-1234567890",
        clientSecret: "cs_super_secret_value",
      },
    });

    expect(encrypted.presentFields).toEqual(["apiKey", "clientSecret"]);
    expect(encrypted.encryptedFields.apiKey.iv).not.toEqual(
      encrypted.encryptedFields.clientSecret.iv
    );
    expect(JSON.stringify(encrypted)).not.toContain("sk-live-secret-openai-1234567890");
    expect(JSON.stringify(encrypted)).not.toContain("cs_super_secret_value");

    const decryptedApiKey = await service.decryptCredentialField({
      userId: "user_1",
      credentialId: "cred_1",
      fieldName: "apiKey",
      ...encrypted,
    });
    expect(decryptedApiKey).toBe("sk-live-secret-openai-1234567890");

    const decryptedClientSecret = await service.decryptCredentialField({
      userId: "user_1",
      credentialId: "cred_1",
      fieldName: "clientSecret",
      ...encrypted,
    });
    expect(decryptedClientSecret).toBe("cs_super_secret_value");
  });

  it("rejects decryption when AES-GCM authTag or ciphertext is tampered with", async () => {
    const kmsClient = createMockKmsClient(keyId);
    const service = createEnvelopeEncryptionService({ kmsClient, keyId });

    const encrypted = await service.encryptCredentialFields({
      userId: "user_1",
      credentialId: "cred_1",
      fields: { apiKey: "sk-test-tamper-check-1234" },
    });

    const badTagPayload = structuredClone(encrypted);
    const tagBytes = Buffer.from(badTagPayload.encryptedFields.apiKey.authTag, "base64");
    tagBytes[0] ^= 0xff;
    badTagPayload.encryptedFields.apiKey.authTag = tagBytes.toString("base64");

    await expect(
      service.decryptCredentialField({
        userId: "user_1",
        credentialId: "cred_1",
        fieldName: "apiKey",
        ...badTagPayload,
      })
    ).rejects.toThrow();

    const badCipherPayload = structuredClone(encrypted);
    const ctBytes = Buffer.from(badCipherPayload.encryptedFields.apiKey.ciphertext, "base64");
    ctBytes[0] ^= 0xff;
    badCipherPayload.encryptedFields.apiKey.ciphertext = ctBytes.toString("base64");

    await expect(
      service.decryptCredentialField({
        userId: "user_1",
        credentialId: "cred_1",
        fieldName: "apiKey",
        ...badCipherPayload,
      })
    ).rejects.toThrow();
  });

  it("rejects decryption under wrong userId or credentialId (AAD & KMS context binding)", async () => {
    const kmsClient = createMockKmsClient(keyId);
    const service = createEnvelopeEncryptionService({ kmsClient, keyId });

    const encrypted = await service.encryptCredentialFields({
      userId: "user_owner",
      credentialId: "cred_owner",
      fields: { apiKey: "sk-owner-only-999999" },
    });

    await expect(
      service.decryptCredentialField({
        userId: "user_attacker",
        credentialId: "cred_owner",
        fieldName: "apiKey",
        ...encrypted,
      })
    ).rejects.toThrow();

    await expect(
      service.decryptCredentialField({
        userId: "user_owner",
        credentialId: "cred_other",
        fieldName: "apiKey",
        ...encrypted,
      })
    ).rejects.toThrow();
  });

  it("rotates DEK and nonces when updating or removing fields", async () => {
    const kmsClient = createMockKmsClient(keyId);
    const service = createEnvelopeEncryptionService({ kmsClient, keyId });

    const initial = await service.encryptCredentialFields({
      userId: "user_1",
      credentialId: "cred_rotate",
      fields: {
        apiKey: "sk-original-api-key-1111",
        clientSecret: "cs-original-secret-2222",
      },
    });

    const rotated = await service.rotateAndUpdateCredentialFields({
      userId: "user_1",
      credentialId: "cred_rotate",
      existingEncryptedFields: initial.encryptedFields,
      existingEncryptedDataKey: initial.encryptedDataKey,
      existingEncryptionVersion: initial.encryptionVersion,
      existingKmsKeyId: initial.kmsKeyId,
      fieldUpdates: {
        apiKey: { action: "keep" },
        clientSecret: { action: "remove" },
        accessToken: { action: "replace", value: "tok-new-access-3333" },
      },
    });

    expect(rotated.encryptedDataKey).not.toBe(initial.encryptedDataKey);
    expect(rotated.presentFields).toEqual(["apiKey", "accessToken"]);
    expect(rotated.encryptedFields.apiKey.iv).not.toBe(initial.encryptedFields.apiKey.iv);

    const apiKeyAfter = await service.decryptCredentialField({
      userId: "user_1",
      credentialId: "cred_rotate",
      fieldName: "apiKey",
      ...rotated,
    });
    expect(apiKeyAfter).toBe("sk-original-api-key-1111");

    const accessTokenAfter = await service.decryptCredentialField({
      userId: "user_1",
      credentialId: "cred_rotate",
      fieldName: "accessToken",
      ...rotated,
    });
    expect(accessTokenAfter).toBe("tok-new-access-3333");
  });

  it("never leaks secrets in masks or redacted metadata", () => {
    const preview = maskSecretPreview("sk-proj-secret1234567890");
    expect(preview).toBe("sk-••••••••••••••••");
    expect(preview).not.toContain("secret");
    expect(preview).not.toContain("7890");

    const redacted = redactSensitiveKeys({
      action: "CREDENTIAL_CREATED",
      apiKey: "sk-should-be-stripped",
      nested: { clientSecret: "secret-123", platformName: "OpenAI" },
    });
    expect(redacted.apiKey).toBe("[REDACTED]");
    expect(redacted.nested.clientSecret).toBe("[REDACTED]");
    expect(redacted.nested.platformName).toBe("OpenAI");
  });
});
