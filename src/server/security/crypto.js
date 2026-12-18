import "server-only";
import crypto from "node:crypto";
import { hash as argon2Hash, verify as argon2Verify, Algorithm } from "@node-rs/argon2";
import { getAuthSecret, getOtpHmacSecret } from "@/server/config/env";

const ARGON2_OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456, // 19 MiB (OWASP baseline)
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};

export async function hashPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("Password must be at least 8 characters.");
  }
  return argon2Hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash, candidatePassword) {
  if (!passwordHash || typeof candidatePassword !== "string") {
    return false;
  }
  try {
    return await argon2Verify(passwordHash, candidatePassword, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

export function generateNumericOtp(digits = 6) {
  const max = 10 ** digits;
  const value = crypto.randomInt(0, max);
  return String(value).padStart(digits, "0");
}

export function hashOtpCode(code, userId) {
  const secret = getOtpHmacSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(`otp:${userId}:${String(code).trim()}`)
    .digest("hex");
}

export function verifyOtpCode(code, userId, expectedHash) {
  if (!code || !userId || !expectedHash) return false;
  const actualHash = hashOtpCode(code, userId);
  const actualBuf = Buffer.from(actualHash, "hex");
  const expectedBuf = Buffer.from(expectedHash, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashOpaqueToken(token) {
  if (!token || typeof token !== "string") {
    throw new Error("Invalid token");
  }
  const secret = getAuthSecret();
  return crypto.createHmac("sha256", secret).update(`token:${token}`).digest("hex");
}
