import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .regex(/[a-z]/, "Password must include at least one lowercase letter.")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
  .regex(/[0-9]/, "Password must include at least one number.");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address.")
  .max(254, "Email address is too long.");

export const registerSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const verifyEmailSchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Verification code must be 6 digits."),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(128),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, "Invalid reset token.").max(256),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const credentialTypeEnum = z.enum([
  "API_KEY",
  "OAUTH_CLIENT",
  "ACCESS_TOKEN",
  "MULTI_FIELD",
  "OTHER",
]);

export const secretFieldNameEnum = z.enum([
  "apiKey",
  "clientId",
  "clientSecret",
  "accessToken",
  "refreshToken",
  "additionalSecret",
]);

const optionalSecretInput = z
  .string()
  .max(8192, "Secret value exceeds maximum length.")
  .optional()
  .or(z.literal(""));

export const createCredentialSchema = z
  .object({
    platformName: z
      .string()
      .trim()
      .min(1, "Platform name is required.")
      .max(100, "Platform name must be 100 characters or fewer."),
    credentialName: z
      .string()
      .trim()
      .min(1, "Credential name is required.")
      .max(120, "Credential name must be 120 characters or fewer."),
    credentialType: credentialTypeEnum.optional().default("API_KEY"),
    requireApiKey: z.boolean().optional().default(true),
    apiKey: optionalSecretInput,
    clientId: optionalSecretInput,
    clientSecret: optionalSecretInput,
    accessToken: optionalSecretInput,
    refreshToken: optionalSecretInput,
    additionalSecret: optionalSecretInput,
    description: z
      .string()
      .trim()
      .max(1000, "Description must be 1000 characters or fewer.")
      .optional()
      .or(z.literal("")),
    tags: z
      .array(z.string().trim().min(1).max(40))
      .max(15, "Maximum 15 tags per credential.")
      .optional()
      .default([]),
    expiresAt: z.string().optional().nullable().or(z.literal("")),
    isFavorite: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const hasApiKey = Boolean(data.apiKey && data.apiKey.trim().length > 0);
    if (data.requireApiKey && !hasApiKey) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["apiKey"],
        message: "API Key is required unless saving another credential type without an API key.",
      });
    }

    const anyPresent = [
      data.apiKey,
      data.clientId,
      data.clientSecret,
      data.accessToken,
      data.refreshToken,
      data.additionalSecret,
    ].some((val) => typeof val === "string" && val.trim().length > 0);

    if (!anyPresent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["apiKey"],
        message: "Provide at least one sensitive credential value (e.g. API Key, Client Secret, or Token).",
      });
    }
  });

const fieldUpdateActionSchema = z.object({
  action: z.enum(["keep", "replace", "remove"]),
  value: z.string().max(8192).optional(),
});

export const updateCredentialSchema = z.object({
  platformName: z
    .string()
    .trim()
    .min(1, "Platform name cannot be empty.")
    .max(100)
    .optional(),
  credentialName: z
    .string()
    .trim()
    .min(1, "Credential name cannot be empty.")
    .max(120)
    .optional(),
  credentialType: credentialTypeEnum.optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  expiresAt: z.string().nullable().optional(),
  isFavorite: z.boolean().optional(),
  fieldUpdates: z
    .object({
      apiKey: fieldUpdateActionSchema.optional(),
      clientId: fieldUpdateActionSchema.optional(),
      clientSecret: fieldUpdateActionSchema.optional(),
      accessToken: fieldUpdateActionSchema.optional(),
      refreshToken: fieldUpdateActionSchema.optional(),
      additionalSecret: fieldUpdateActionSchema.optional(),
    })
    .optional(),
});

export const revealCredentialSchema = z.object({
  fieldName: secretFieldNameEnum,
  intent: z.enum(["reveal", "copy"]).optional().default("reveal"),
});

export const tagSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tag name is required.")
    .max(40, "Tag name must be 40 characters or fewer."),
  color: z.string().trim().max(24).optional().nullable(),
});

export const accountUpdateSchema = z.object({
  name: z.string().trim().max(80, "Display name is too long.").optional().nullable(),
  securityNotifications: z.boolean().optional(),
  currentPassword: z.string().optional(),
  newPassword: passwordSchema.optional(),
  confirmNewPassword: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.newPassword) {
    if (!data.currentPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["currentPassword"],
        message: "Current password is required to set a new password.",
      });
    }
    if (data.newPassword !== data.confirmNewPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmNewPassword"],
        message: "New passwords do not match.",
      });
    }
  }
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Password confirmation is required."),
  confirmation: z.literal("DELETE", {
    errorMap: () => ({ message: 'Type "DELETE" to confirm account deletion.' }),
  }),
});
