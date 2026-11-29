import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

/**
 * A uniformly random numeric code, zero-padded to `length`.
 *
 * `randomInt` is rejection-sampled, so there is no modulo bias; and it is
 * the OS CSPRNG, never `Math.random`, which is predictable.
 */
export function generateCode(length: number, rand: (max: number) => number = (max) => randomInt(0, max)): string {
  return rand(10 ** length).toString().padStart(length, "0");
}

/**
 * What is stored in place of the code: an HMAC keyed with a server secret
 * ("pepper") and bound to the challenge id.
 *
 * A plain hash of a six-digit code is brute-forced in milliseconds, so a
 * database leak would hand out every live code. With a secret key outside
 * the database the stored value is useless on its own. Binding the id stops
 * one challenge's hash being replayed against another.
 */
export function hashCode(pepper: string, challengeId: string, code: string): string {
  return createHmac("sha256", pepper).update(`${challengeId}:${code}`).digest("hex");
}

/** Constant-time comparison of a candidate code against the stored hash. */
export function codeMatches(storedHash: string, pepper: string, challengeId: string, candidate: string): boolean {
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashCode(pepper, challengeId, candidate), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export type ChallengeState = "usable" | "expired" | "consumed" | "locked";

export interface ChallengeFacts {
  expiresAt: Date;
  consumedAt: Date | null;
  attempts: number;
}

/**
 * Whether a challenge may still be guessed at. `locked` means its guesses
 * are used up: the owner must ask for a new code, so an attacker gets five
 * tries per code and not unlimited tries against one.
 */
export function challengeState(c: ChallengeFacts, now: Date, maxAttempts: number): ChallengeState {
  if (c.consumedAt) return "consumed";
  if (c.expiresAt.getTime() <= now.getTime()) return "expired";
  if (c.attempts >= maxAttempts) return "locked";
  return "usable";
}

/** Seconds left before another code may be requested, or 0. */
export function resendWaitSeconds(lastCreatedAt: Date | null, now: Date, cooldownSeconds: number): number {
  if (!lastCreatedAt) return 0;
  const elapsed = (now.getTime() - lastCreatedAt.getTime()) / 1000;
  return Math.max(0, Math.ceil(cooldownSeconds - elapsed));
}

/**
 * Seconds until the hourly allowance frees up a slot, or 0 if one is free.
 * `recentCreatedAt` is every challenge created in the last hour, oldest first.
 */
export function hourlyWaitSeconds(recentCreatedAt: Date[], now: Date, maxPerHour: number): number {
  return windowWaitSeconds(recentCreatedAt, now, maxPerHour, 3_600_000);
}

/**
 * Seconds until a sliding window frees a slot, or 0 if one is free.
 * `createdAt` is every challenge created inside the window, oldest first.
 */
export function windowWaitSeconds(createdAt: Date[], now: Date, max: number, windowMs: number): number {
  if (createdAt.length < max) return 0;
  // The slot that frees first is the one `max` places from the end.
  const blocking = createdAt[createdAt.length - max];
  return Math.max(1, Math.ceil((blocking.getTime() + windowMs - now.getTime()) / 1000));
}

/**
 * Seconds until the platform-wide SMS budget frees a slot, or 0 if there is room.
 *
 * Every code sent costs money, and the per-number and per-address limits cannot
 * stop someone who rotates both. This is the backstop: a ceiling the owner picks,
 * so the worst case an attacker can cost is a known number. `createdAt` is every
 * challenge created in the last 24 hours across all numbers, oldest first.
 * A limit of 0 disables that window.
 */
export function smsBudgetWaitSeconds(
  createdAt: Date[],
  now: Date,
  limits: { perHour: number; perDay: number },
): number {
  const hourAgo = now.getTime() - 3_600_000;
  const inHour = createdAt.filter((d) => d.getTime() > hourAgo);
  const hourly = limits.perHour > 0 ? windowWaitSeconds(inHour, now, limits.perHour, 3_600_000) : 0;
  const daily = limits.perDay > 0 ? windowWaitSeconds(createdAt, now, limits.perDay, 86_400_000) : 0;
  return Math.max(hourly, daily);
}
