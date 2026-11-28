import crypto from 'node:crypto';
import type { AdminAccount } from './authProvider.ts';

export interface SessionTokenPayload {
  sub: string;
  username: string;
  displayName: string;
  email: string;
  role: 'Campus Administrator';
  college: string;
  campus: string;
  rememberMe: boolean;
  iat: number;
  exp: number;
  jti: string;
}

const STANDARD_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const REMEMBERED_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Session signing secret read from process.env with a per-boot random fallback.
const SESSION_SIGNING_KEY: Buffer = process.env.SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
  : crypto.randomBytes(32);

// Revoked token IDs mapped to their expiration timestamp (epoch seconds) for automatic pruning.
const revokedTokenIds = new Map<string, number>();

function pruneRevokedTokens(): void {
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp <= nowSec) {
      revokedTokenIds.delete(jti);
    }
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64');
}

function signSegment(encodedPayload: string): string {
  return base64UrlEncode(
    crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encodedPayload).digest(),
  );
}

export function issueSessionToken(
  account: Omit<AdminAccount, 'passwordHash'>,
  rememberMe: boolean,
): { token: string; session: SessionTokenPayload } {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = rememberMe ? REMEMBERED_TTL_SECONDS : STANDARD_TTL_SECONDS;
  const payload: SessionTokenPayload = {
    sub: account.id,
    username: account.username,
    displayName: account.displayName,
    email: account.email,
    role: account.role,
    college: account.college,
    campus: account.campus,
    rememberMe,
    iat: nowSec,
    exp: nowSec + ttl,
    jti: crypto.randomUUID(),
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signSegment(encodedPayload);
  return {
    token: `${encodedPayload}.${signature}`,
    session: payload,
  };
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  const expectedSignature = signSegment(encodedPayload);
  const providedBuf = Buffer.from(providedSignature, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload).toString('utf8')) as Partial<
      SessionTokenPayload
    >;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.jti !== 'string'
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSec) {
      return null;
    }

    pruneRevokedTokens();
    if (revokedTokenIds.has(parsed.jti)) {
      return null;
    }

    return parsed as SessionTokenPayload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): boolean {
  const verified = verifySessionToken(token);
  if (!verified) {
    return false;
  }
  pruneRevokedTokens();
  revokedTokenIds.set(verified.jti, verified.exp);
  return true;
}

// Sliding-window rate limiter to defend against brute-force login & reset abuse.
interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateLimitBucket>();

function getRateLimitConfig(): { maxAttempts: number; windowMs: number } {
  const parsedMax = Number(process.env.AUTH_RATE_LIMIT_MAX);
  const parsedWindow = Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS);
  return {
    maxAttempts: Number.isFinite(parsedMax) && parsedMax >= 3 ? Math.floor(parsedMax) : 5,
    windowMs:
      Number.isFinite(parsedWindow) && parsedWindow >= 15_000
        ? Math.floor(parsedWindow)
        : 15 * 60 * 1000,
  };
}

function pruneRateBuckets(): void {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) {
      rateBuckets.delete(key);
    }
  }
}

export function checkRateLimit(key: string): { allowed: boolean; retryAfterSeconds: number } {
  pruneRateBuckets();
  const { maxAttempts } = getRateLimitConfig();
  const bucket = rateBuckets.get(key);
  if (!bucket) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.count >= maxAttempts) {
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - Date.now()) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordRateLimitHit(key: string): void {
  const now = Date.now();
  const { windowMs } = getRateLimitConfig();
  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  existing.count += 1;
}

export function clearRateLimit(key: string): void {
  rateBuckets.delete(key);
}

// Strict input validators
const USERNAME_PATTERN = /^[a-zA-Z0-9._@-]{3,64}$/;

export function validateUsernameInput(value: unknown): string | null {
  if (typeof value !== 'string') {
    return 'Admin username is required.';
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return 'Admin username is required.';
  }
  if (trimmed.length < 3 || trimmed.length > 64) {
    return 'Username must be between 3 and 64 characters.';
  }
  if (!USERNAME_PATTERN.test(trimmed)) {
    return 'Username may only contain letters, numbers, dots, underscores, hyphens, or @.';
  }
  return null;
}

export function validateLoginPasswordInput(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return 'Password is required.';
  }
  if (value.length > 128) {
    return 'Password exceeds the maximum allowed length.';
  }
  return null;
}

export function validateNewPasswordInput(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return 'Password is required.';
  }
  if (value.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (value.length > 128) {
    return 'Password must not exceed 128 characters.';
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}
