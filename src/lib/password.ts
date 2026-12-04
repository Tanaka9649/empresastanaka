import "server-only";
import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";

const ITER = 210_000;

/** Hash de senha PBKDF2-SHA256: pbkdf2$iter$salt$hash (base64) */
export function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, ITER, 32, "sha256");
  return `pbkdf2$${ITER}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [kind, iter, salt, hash] = stored.split("$");
  if (kind !== "pbkdf2" || !iter || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const got = pbkdf2Sync(password, Buffer.from(salt, "base64"), Number(iter), expected.length, "sha256");
  return got.length === expected.length && timingSafeEqual(got, expected);
}
