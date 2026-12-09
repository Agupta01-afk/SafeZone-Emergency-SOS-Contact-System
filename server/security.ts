import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { NextFunction, Request, Response } from 'express';

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64, SCRYPT_OPTIONS).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(secret, salt, 64, SCRYPT_OPTIONS);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateRecoveryKey(): string {
  const bytes = crypto.randomBytes(24);
  let chars = '';
  for (let i = 0; i < 24; i += 1) {
    chars += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
  }
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}-${chars.slice(16, 20)}-${chars.slice(20, 24)}`;
}

export function normalizeRecoveryKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function parseCookies(headerValue: string | undefined): Record<string, string> {
  if (!headerValue) return {};
  const result: Record<string, string> = {};
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure;
}

export function buildCookieHeader(
  req: Request,
  name: string,
  value: string,
  maxAgeSeconds: number
): string {
  const encoded = encodeURIComponent(value);
  const parts = [`${name}=${encoded}`, 'HttpOnly', 'Path=/', `Max-Age=${maxAgeSeconds}`];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function getPublicAppUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (
    configured &&
    configured !== 'MY_APP_URL' &&
    /^https?:\/\//i.test(configured)
  ) {
    return configured.replace(/\/+$/, '');
  }
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  const rawHost =
    (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  const host = rawHost ? rawHost.split(',')[0].trim() : 'localhost:3000';
  return `${proto}://${host}`;
}

export function applySecurityHeaders(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self)');
  next();
}

export function verifyCsrfProtection(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  if (req.headers['x-requested-with'] === 'SafeZone-SPA') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host =
    (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        next();
        return;
      }
    } catch {
      // Fall through to 403
    }
  }

  res.status(403).json({ error: 'Invalid request origin.' });
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

export function consumeRateLimit(
  db: DatabaseSync,
  key: string,
  maxHits: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const row = db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
    .get(key) as { count: number; reset_at: number } | undefined;

  if (!row || row.reset_at <= now) {
    const resetAt = now + windowMs;
    db.prepare(
      'INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at'
    ).run(key, resetAt);
    return {
      allowed: true,
      remaining: Math.max(0, maxHits - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (row.count >= maxHits) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((row.reset_at - now) / 1000)),
    };
  }

  const nextCount = row.count + 1;
  db.prepare('UPDATE rate_limits SET count = ? WHERE key = ?').run(nextCount, key);
  return {
    allowed: true,
    remaining: Math.max(0, maxHits - nextCount),
    retryAfterSeconds: Math.max(1, Math.ceil((row.reset_at - now) / 1000)),
  };
}

export function recordAuditLog(
  db: DatabaseSync,
  userId: string | null,
  action: string,
  metadata: Record<string, string | number | boolean | null> = {}
): void {
  db.prepare(
    'INSERT INTO audit_logs (id, user_id, action, metadata, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    userId,
    action,
    JSON.stringify(metadata),
    new Date().toISOString()
  );
}
