import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import { runMigrations } from './server/migrations.ts';
import {
  deliverEmail,
  deliverSms,
  getMockOutbox,
  getProviderCapabilities,
  isMockProvidersEnabled,
  resetMockHarness,
} from './server/providers.ts';
import {
  applySecurityHeaders,
  buildCookieHeader,
  consumeRateLimit,
  generateRecoveryKey,
  getClientIp,
  getPublicAppUrl,
  hashSecret,
  hashToken,
  normalizeRecoveryKey,
  parseCookies,
  recordAuditLog,
  verifyCsrfProtection,
  verifySecret,
} from './server/security.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'safezone_session';
const ADMIN_COOKIE_NAME = 'safezone_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 30 * 60 * 1000;
const CANCEL_WINDOW_MS = 5000;

const SUPPORTED_COUNTRIES = new Set<CountryCode>([
  'IN',
  'US',
  'CA',
  'GB',
  'AU',
  'SG',
  'AE',
  'DE',
  'FR',
  'JP',
]);

interface AuthUser {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

// ============================================================================
// Database initialization & migrations (SQLite via Node built-in node:sqlite)
// ============================================================================
const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'safezone.db');
const db = new DatabaseSync(dbPath);
runMigrations(db);

// Periodic cleanup of expired tokens & rate-limit entries
function purgeExpiredRecords(): void {
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM rate_limits WHERE reset_at < ?').run(now);
  db.prepare('DELETE FROM password_reset_tokens WHERE expires_at < ?').run(now);
  db.prepare('DELETE FROM email_change_requests WHERE expires_at < ?').run(now);
}
purgeExpiredRecords();
const cleanupTimer = setInterval(purgeExpiredRecords, 15 * 60 * 1000);
cleanupTimer.unref();

// ============================================================================
// Validation & Session Helpers
// ============================================================================
function isValidEmail(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function validatePasswordPolicy(password: string): string | null {
  if (!password || password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

function normalizeCountryPhone(
  rawPhone: string,
  rawCountry: unknown
): { valid: boolean; e164: string; countryCode: CountryCode; error?: string } {
  const countryCandidate =
    typeof rawCountry === 'string' ? rawCountry.trim().toUpperCase() : 'IN';
  const countryCode = (
    SUPPORTED_COUNTRIES.has(countryCandidate as CountryCode) ? countryCandidate : 'IN'
  ) as CountryCode;
  const trimmed = rawPhone.trim();
  if (!trimmed || !/^[+\d\s().-]+$/.test(trimmed)) {
    return {
      valid: false,
      e164: '',
      countryCode,
      error: 'Enter a valid phone number for the selected country.',
    };
  }
  const parsed = parsePhoneNumberFromString(trimmed, countryCode);
  if (!parsed || !parsed.isValid()) {
    return {
      valid: false,
      e164: '',
      countryCode,
      error: `Enter a valid phone number for ${countryCode}.`,
    };
  }
  return { valid: true, e164: parsed.number, countryCode };
}

function isValidPriority(value: unknown): value is 'High' | 'Medium' | 'Low' {
  return value === 'High' || value === 'Medium' || value === 'Low';
}

function isValidNotificationPref(
  value: unknown
): value is 'sms' | 'email' | 'both' | 'manual_only' {
  return (
    value === 'sms' ||
    value === 'email' ||
    value === 'both' ||
    value === 'manual_only'
  );
}

function createSessionForUser(req: Request, res: Response, userId: string): void {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const createdAt = new Date().toISOString();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expiresAt, createdAt);

  res.setHeader(
    'Set-Cookie',
    buildCookieHeader(
      req,
      SESSION_COOKIE_NAME,
      token,
      Math.floor(SESSION_TTL_MS / 1000)
    )
  );
}

function clearSession(req: Request, res: Response): void {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  res.setHeader('Set-Cookie', buildCookieHeader(req, SESSION_COOKIE_NAME, '', 0));
}

function getAuthenticatedSession(req: Request, res: Response): AuthUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const tokenHash = hashToken(token);
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.created_at, u.last_sign_in_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        id: string;
        email: string;
        created_at: string;
        last_sign_in_at: string | null;
        expires_at: number;
      }
    | undefined;

  if (!row || row.expires_at < Date.now()) {
    if (row) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    res.setHeader('Set-Cookie', buildCookieHeader(req, SESSION_COOKIE_NAME, '', 0));
    return null;
  }

  // Sliding session renewal when less than half TTL remains
  if (row.expires_at - Date.now() < SESSION_TTL_MS / 2) {
    const nextExpiry = Date.now() + SESSION_TTL_MS;
    db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(
      nextExpiry,
      tokenHash
    );
    res.setHeader(
      'Set-Cookie',
      buildCookieHeader(
        req,
        SESSION_COOKIE_NAME,
        token,
        Math.floor(SESSION_TTL_MS / 1000)
      )
    );
  }

  return {
    id: row.id,
    email: row.email,
    created_at: row.created_at,
    last_sign_in_at: row.last_sign_in_at,
  };
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const user = getAuthenticatedSession(req, res);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

// ============================================================================
// Admin Recovery Session Helpers
// ============================================================================
const ADMIN_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const adminSessionTokens = new Map<string, number>();

function getAdminSecretFromEnv(): string {
  return process.env.ADMIN_RECOVERY_SECRET?.trim() || '';
}

function getClaimedAdminHash(): string | null {
  const row = db
    .prepare('SELECT passcode_hash FROM admin_credentials WHERE id = 1')
    .get() as { passcode_hash: string } | undefined;
  return row?.passcode_hash ?? null;
}

function isAdminSessionValid(req: Request): boolean {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[ADMIN_COOKIE_NAME];
  if (!rawToken) return false;
  const tokenHash = hashToken(rawToken);
  const exp = adminSessionTokens.get(tokenHash);
  if (!exp || exp < Date.now()) {
    adminSessionTokens.delete(tokenHash);
    return false;
  }
  return true;
}

function issueAdminCookie(req: Request, res: Response): void {
  const token = crypto.randomBytes(32).toString('base64url');
  adminSessionTokens.set(hashToken(token), Date.now() + ADMIN_SESSION_TTL_MS);
  res.setHeader(
    'Set-Cookie',
    buildCookieHeader(
      req,
      ADMIN_COOKIE_NAME,
      token,
      Math.floor(ADMIN_SESSION_TTL_MS / 1000)
    )
  );
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminSessionValid(req)) {
    res.status(401).json({ error: 'Administrator session required.' });
    return;
  }
  next();
}

// ============================================================================
// Data Loading & Alert Mapping Helpers
// ============================================================================
function loadSafetySettingsRow(userId: string) {
  const row = db
    .prepare(
      `SELECT phone, campus_info, use_initials_avatar, include_timestamp_in_draft,
              auto_select_high_priority, location_sharing_preference,
              message_template_tone, draft_confirmation_alerts, default_contact_ids
       FROM safety_settings
       WHERE user_id = ?`
    )
    .get(userId) as
    | {
        phone: string;
        campus_info: string;
        use_initials_avatar: number;
        include_timestamp_in_draft: number;
        auto_select_high_priority: number;
        location_sharing_preference: string;
        message_template_tone: string;
        draft_confirmation_alerts: number;
        default_contact_ids: string;
      }
    | undefined;

  if (!row) {
    return {
      phone: '',
      campus_info: '',
      use_initials_avatar: false,
      include_timestamp_in_draft: true,
      auto_select_high_priority: true,
      location_sharing_preference: 'manual' as const,
      message_template_tone: 'standard' as const,
      draft_confirmation_alerts: true,
      default_contact_ids: [] as string[],
    };
  }

  let parsedContactIds: string[] = [];
  try {
    const parsed = JSON.parse(row.default_contact_ids);
    if (Array.isArray(parsed)) {
      parsedContactIds = parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    parsedContactIds = [];
  }

  return {
    phone: row.phone ?? '',
    campus_info: row.campus_info ?? '',
    use_initials_avatar: Boolean(row.use_initials_avatar),
    include_timestamp_in_draft: Boolean(row.include_timestamp_in_draft),
    auto_select_high_priority: Boolean(row.auto_select_high_priority),
    location_sharing_preference:
      row.location_sharing_preference === 'prompt_browser'
        ? ('prompt_browser' as const)
        : ('manual' as const),
    message_template_tone:
      row.message_template_tone === 'concise'
        ? ('concise' as const)
        : ('standard' as const),
    draft_confirmation_alerts: Boolean(row.draft_confirmation_alerts),
    default_contact_ids: parsedContactIds,
  };
}

function loadAlertWithDeliveries(alertId: string, userId: string) {
  const alertRow = db
    .prepare(
      `SELECT id, user_id, idempotency_key, mode, status, message,
              location_included, location_summary, cancel_deadline, created_at, dispatched_at
       FROM sos_alerts
       WHERE id = ? AND user_id = ?`
    )
    .get(alertId, userId) as
    | {
        id: string;
        user_id: string;
        idempotency_key: string;
        mode: 'live' | 'test';
        status: string;
        message: string;
        location_included: number;
        location_summary: string;
        cancel_deadline: number;
        created_at: string;
        dispatched_at: string | null;
      }
    | undefined;

  if (!alertRow) return null;

  const deliveries = db
    .prepare(
      `SELECT id, alert_id, contact_id, recipient_name, recipient_relationship,
              recipient_target, channel, status, provider, provider_message_id,
              attempts, error_message, updated_at
       FROM sos_alert_deliveries
       WHERE alert_id = ? AND user_id = ?
       ORDER BY rowid ASC`
    )
    .all(alertId, userId);

  return {
    ...alertRow,
    location_included: Boolean(alertRow.location_included),
    deliveries,
  };
}

function loadRecentAlerts(userId: string) {
  const alertRows = db
    .prepare(
      `SELECT id, user_id, idempotency_key, mode, status, message,
              location_included, location_summary, cancel_deadline, created_at, dispatched_at
       FROM sos_alerts
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all(userId) as Array<{
    id: string;
    user_id: string;
    idempotency_key: string;
    mode: 'live' | 'test';
    status: string;
    message: string;
    location_included: number;
    location_summary: string;
    cancel_deadline: number;
    created_at: string;
    dispatched_at: string | null;
  }>;

  const deliveryStmt = db.prepare(
    `SELECT id, alert_id, contact_id, recipient_name, recipient_relationship,
            recipient_target, channel, status, provider, provider_message_id,
            attempts, error_message, updated_at
     FROM sos_alert_deliveries
     WHERE alert_id = ? AND user_id = ?
     ORDER BY rowid ASC`
  );

  return alertRows.map((row) => ({
    ...row,
    location_included: Boolean(row.location_included),
    deliveries: deliveryStmt.all(row.id, userId),
  }));
}

function summarizeAlertStatus(
  deliveries: Array<{ status: string }>
): 'completed' | 'partial_failure' | 'failed' | 'unavailable' {
  if (deliveries.length === 0) return 'unavailable';
  const successCount = deliveries.filter(
    (d) => d.status === 'delivered' || d.status === 'simulated'
  ).length;
  const failedCount = deliveries.filter((d) => d.status === 'failed').length;
  const unavailableCount = deliveries.filter((d) => d.status === 'unavailable').length;

  if (successCount === deliveries.length) return 'completed';
  if (successCount > 0) return 'partial_failure';
  if (failedCount > 0) return 'failed';
  if (unavailableCount === deliveries.length) return 'unavailable';
  return 'failed';
}

// ============================================================================
// Express App & API Routes
// ============================================================================
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', verifyCsrfProtection);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public capabilities (non-sensitive booleans & provider types only)
  app.get('/api/sos/capabilities', (_req, res) => {
    res.json(getProviderCapabilities());
  });

  app.get('/api/auth/recovery-status', (_req, res) => {
    const caps = getProviderCapabilities();
    res.json({
      emailConfigured: caps.emailConfigured,
      emailProvider: caps.emailProvider,
      recoveryKeySupported: true,
      adminRecoveryAvailable: true,
    });
  });

  // Current authenticated session (with sliding renewal)
  app.get('/api/auth/session', (req, res) => {
    const user = getAuthenticatedSession(req, res);
    res.json({ user });
  });

  // Explicit session renewal
  app.post('/api/auth/refresh', requireAuth, (req: AuthenticatedRequest, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const currentToken = cookies[SESSION_COOKIE_NAME];
    if (currentToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(
        hashToken(currentToken)
      );
    }
    createSessionForUser(req, res, req.authUser!.id);
    res.json({ user: req.authUser });
  });

  // Register (creates user, profile, safety_settings, one-time recovery key, and session)
  app.post('/api/auth/register', (req, res) => {
    const ip = getClientIp(req);
    const rate = consumeRateLimit(db, `register:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many registration attempts. Please try again in ${rate.retryAfterSeconds} seconds.`,
      });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const passwordErr = validatePasswordPolicy(password);
    if (passwordErr) {
      res.status(400).json({ error: passwordErr });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      res
        .status(409)
        .json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashSecret(password);
    const recoveryKey = generateRecoveryKey();
    const recoveryKeyHash = hashSecret(normalizeRecoveryKey(recoveryKey));

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO users (
          id, email, password_hash, recovery_key_hash, recovery_key_updated_at, created_at, last_sign_in_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(userId, email, passwordHash, recoveryKeyHash, now, now, now);

      db.prepare('INSERT INTO profiles (user_id, display_name) VALUES (?, ?)').run(
        userId,
        name
      );

      db.prepare(
        'INSERT INTO safety_settings (user_id, updated_at) VALUES (?, ?)'
      ).run(userId, now);

      recordAuditLog(db, userId, 'account.registered');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    createSessionForUser(req, res, userId);

    res.status(201).json({
      user: {
        id: userId,
        email,
        created_at: now,
        last_sign_in_at: now,
      },
      recoveryKey,
    });
  });

  // Sign in
  app.post('/api/auth/login', (req, res) => {
    const ip = getClientIp(req);
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const ipRate = consumeRateLimit(db, `login:ip:${ip}`, 20, 15 * 60 * 1000);
    const acctRate = consumeRateLimit(
      db,
      `login:acct:${email || 'unknown'}`,
      10,
      15 * 60 * 1000
    );
    if (!ipRate.allowed || !acctRate.allowed) {
      const retry = Math.max(ipRate.retryAfterSeconds, acctRate.retryAfterSeconds);
      res.setHeader('Retry-After', String(retry));
      res.status(429).json({
        error: `Too many sign-in attempts. Please wait ${retry} seconds before trying again.`,
      });
      return;
    }

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const userRow = db
      .prepare(
        'SELECT id, email, password_hash, created_at FROM users WHERE email = ?'
      )
      .get(email) as
      | { id: string; email: string; password_hash: string; created_at: string }
      | undefined;

    if (!userRow || !verifySecret(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE users SET last_sign_in_at = ? WHERE id = ?').run(
      now,
      userRow.id
    );
    recordAuditLog(db, userRow.id, 'account.signed_in');

    createSessionForUser(req, res, userRow.id);

    res.json({
      user: {
        id: userRow.id,
        email: userRow.email,
        created_at: userRow.created_at,
        last_sign_in_at: now,
      },
    });
  });

  // Sign out
  app.post('/api/auth/logout', (req, res) => {
    clearSession(req, res);
    res.json({ ok: true });
  });

  // Change password (requires active session + current password verification)
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword) {
      res.status(400).json({ error: 'Current password is required.' });
      return;
    }
    const passwordErr = validatePasswordPolicy(newPassword);
    if (passwordErr) {
      res.status(400).json({ error: passwordErr });
      return;
    }

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;

    if (!row || !verifySecret(currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = hashSecret(newPassword);
    const cookies = parseCookies(req.headers.cookie);
    const currentToken = cookies[SESSION_COOKIE_NAME];
    const currentTokenHash = currentToken ? hashToken(currentToken) : '';

    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);
    if (currentTokenHash) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(
        userId,
        currentTokenHash
      );
    }
    recordAuditLog(db, userId, 'account.password_changed');
    res.json({ ok: true });
  });

  // Regenerate personal one-time account recovery key
  app.post(
    '/api/auth/recovery-key/regenerate',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const userId = req.authUser!.id;
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';

      if (!currentPassword) {
        res.status(400).json({ error: 'Current password is required to generate a recovery key.' });
        return;
      }

      const row = db
        .prepare('SELECT password_hash FROM users WHERE id = ?')
        .get(userId) as { password_hash: string } | undefined;

      if (!row || !verifySecret(currentPassword, row.password_hash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const recoveryKey = generateRecoveryKey();
      const recoveryKeyHash = hashSecret(normalizeRecoveryKey(recoveryKey));
      const now = new Date().toISOString();

      db.prepare(
        'UPDATE users SET recovery_key_hash = ?, recovery_key_updated_at = ? WHERE id = ?'
      ).run(recoveryKeyHash, now, userId);
      recordAuditLog(db, userId, 'account.recovery_key_rotated');

      res.json({ recoveryKey, updatedAt: now });
    }
  );

  // Forgot password via configured email provider (honest when unconfigured)
  app.post('/api/auth/forgot-password', async (req, res) => {
    const ip = getClientIp(req);
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    const rate = consumeRateLimit(
      db,
      `forgot:${ip}:${email || 'none'}`,
      8,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many recovery attempts. Please wait ${rate.retryAfterSeconds} seconds.`,
      });
      return;
    }

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }

    const caps = getProviderCapabilities();
    if (!caps.emailConfigured) {
      res.status(503).json({
        sent: false,
        emailConfigured: false,
        error:
          'Transactional email delivery is not configured on this server (no RESEND_API_KEY or SMTP_HOST set). No reset email was sent. Use your Personal Recovery Key or ask an administrator via Administrator Recovery instead.',
      });
      return;
    }

    const userRow = db
      .prepare('SELECT id, email FROM users WHERE email = ?')
      .get(email) as { id: string; email: string } | undefined;

    if (userRow) {
      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = hashToken(rawToken);
      const expiresAt = Date.now() + RESET_TOKEN_TTL_MS;
      const now = new Date().toISOString();

      db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userRow.id);
      db.prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, source, expires_at, created_at)
         VALUES (?, ?, ?, 'email', ?, ?)`
      ).run(crypto.randomUUID(), userRow.id, tokenHash, expiresAt, now);

      const resetUrl = `${getPublicAppUrl(req)}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const outcome = await deliverEmail({
        to: userRow.email,
        subject: 'SafeZone Password Reset Request',
        text: `You requested a SafeZone password reset.\n\nOpen this single-use link within 30 minutes to choose a new password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this message.`,
      });

      recordAuditLog(db, userRow.id, 'account.reset_email_attempted', {
        status: outcome.status,
      });

      if (outcome.status !== 'delivered') {
        res.status(502).json({
          sent: false,
          emailConfigured: true,
          error:
            outcome.errorMessage ||
            'Email provider failed to send the reset message. Try again or use your Recovery Key / Administrator Recovery.',
        });
        return;
      }
    }

    res.json({
      sent: true,
      emailConfigured: true,
      message:
        'If a SafeZone account exists for that email address, a single-use password reset link has been sent.',
    });
  });

  // Recover account password using Personal Recovery Key (rotates key & preserves all user data)
  app.post('/api/auth/recover-with-key', (req, res) => {
    const ip = getClientIp(req);
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const recoveryKey =
      typeof req.body?.recoveryKey === 'string' ? req.body.recoveryKey : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const rate = consumeRateLimit(
      db,
      `recoverkey:${ip}:${email || 'none'}`,
      8,
      15 * 60 * 1000
    );
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many recovery attempts. Please wait ${rate.retryAfterSeconds} seconds.`,
      });
      return;
    }

    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const normalizedKey = normalizeRecoveryKey(recoveryKey);
    if (normalizedKey.length < 16) {
      res.status(400).json({ error: 'Enter your full 24-character recovery key.' });
      return;
    }
    const passwordErr = validatePasswordPolicy(newPassword);
    if (passwordErr) {
      res.status(400).json({ error: passwordErr });
      return;
    }

    const userRow = db
      .prepare(
        'SELECT id, email, recovery_key_hash FROM users WHERE email = ?'
      )
      .get(email) as
      | { id: string; email: string; recovery_key_hash: string | null }
      | undefined;

    if (
      !userRow ||
      !userRow.recovery_key_hash ||
      !verifySecret(normalizedKey, userRow.recovery_key_hash)
    ) {
      res.status(401).json({
        error: 'Email address or recovery key is invalid.',
      });
      return;
    }

    const nextPasswordHash = hashSecret(newPassword);
    const nextRecoveryKey = generateRecoveryKey();
    const nextRecoveryKeyHash = hashSecret(normalizeRecoveryKey(nextRecoveryKey));
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE users
         SET password_hash = ?, recovery_key_hash = ?, recovery_key_updated_at = ?
         WHERE id = ?`
      ).run(nextPasswordHash, nextRecoveryKeyHash, now, userRow.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userRow.id);
      db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userRow.id);
      recordAuditLog(db, userRow.id, 'account.recovered_via_key');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({
      ok: true,
      nextRecoveryKey,
      message:
        'Password reset complete and all existing sessions signed out. Save your new replacement recovery key before signing in.',
    });
  });

  // Validate password reset token (non-destructive check)
  app.get('/api/auth/reset-token/validate', (req, res) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken) {
      res.json({ valid: false });
      return;
    }

    const row = db
      .prepare(
        'SELECT expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?'
      )
      .get(hashToken(rawToken)) as
      | { expires_at: number; used_at: string | null }
      | undefined;

    const valid = Boolean(row && !row.used_at && row.expires_at >= Date.now());
    res.json({ valid });
  });

  // Complete password reset via single-use token (preserves all account data)
  app.post('/api/auth/reset-password', (req, res) => {
    const ip = getClientIp(req);
    const rate = consumeRateLimit(db, `resetpw:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many password reset attempts. Try again in ${rate.retryAfterSeconds} seconds.`,
      });
      return;
    }

    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!rawToken) {
      res.status(400).json({ error: 'Reset token is missing.' });
      return;
    }
    const passwordErr = validatePasswordPolicy(newPassword);
    if (passwordErr) {
      res.status(400).json({ error: passwordErr });
      return;
    }

    const tokenHash = hashToken(rawToken);
    const row = db
      .prepare(
        'SELECT id, user_id, source, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?'
      )
      .get(tokenHash) as
      | {
          id: string;
          user_id: string;
          source: string;
          expires_at: number;
          used_at: string | null;
        }
      | undefined;

    if (!row || row.used_at || row.expires_at < Date.now()) {
      res.status(400).json({
        error: 'This password reset link is invalid or has expired. Request a new one.',
      });
      return;
    }

    const now = new Date().toISOString();
    const nextHash = hashSecret(newPassword);

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
        nextHash,
        row.user_id
      );
      db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(
        now,
        row.id
      );
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
      recordAuditLog(db, row.user_id, 'account.password_reset_completed', {
        source: row.source,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true });
  });

  // ============================================================================
  // Administrator Recovery Path (/api/admin/*)
  // ============================================================================
  app.get('/api/admin/status', (req, res) => {
    const envConfigured = Boolean(getAdminSecretFromEnv());
    const claimed = Boolean(getClaimedAdminHash());
    res.json({
      envConfigured,
      claimed,
      authenticated: isAdminSessionValid(req),
    });
  });

  app.post('/api/admin/setup', (req, res) => {
    if (getAdminSecretFromEnv()) {
      res.status(403).json({
        error: 'Administrator passcode is managed by server environment configuration.',
      });
      return;
    }
    if (getClaimedAdminHash()) {
      res.status(409).json({
        error: 'Administrator passcode has already been claimed. Sign in instead.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const policyErr = validatePasswordPolicy(passcode);
    if (policyErr || passcode.length < 10) {
      res.status(400).json({
        error: 'Administrator passcode must be at least 10 characters and include letters and numbers.',
      });
      return;
    }

    const hash = hashSecret(passcode);
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO admin_credentials (id, passcode_hash, updated_at) VALUES (1, ?, ?)'
    ).run(hash, now);
    recordAuditLog(db, null, 'admin.passcode_claimed');
    issueAdminCookie(req, res);

    res.status(201).json({ ok: true });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = getClientIp(req);
    const rate = consumeRateLimit(db, `adminlogin:${ip}`, 8, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Too many administrator sign-in attempts. Wait ${rate.retryAfterSeconds} seconds.`,
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const envSecret = getAdminSecretFromEnv();
    const claimedHash = getClaimedAdminHash();

    if (!envSecret && !claimedHash) {
      res.status(400).json({
        error: 'No administrator passcode is configured yet. Complete initial setup first.',
      });
      return;
    }

    let valid = false;
    if (envSecret) {
      const envBuf = Buffer.from(envSecret);
      const inputBuf = Buffer.from(passcode);
      valid = envBuf.length === inputBuf.length && crypto.timingSafeEqual(envBuf, inputBuf);
    } else if (claimedHash) {
      valid = verifySecret(passcode, claimedHash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    issueAdminCookie(req, res);
    recordAuditLog(db, null, 'admin.signed_in');
    res.json({ ok: true });
  });

  app.post('/api/admin/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[ADMIN_COOKIE_NAME];
    if (rawToken) {
      adminSessionTokens.delete(hashToken(rawToken));
    }
    res.setHeader('Set-Cookie', buildCookieHeader(req, ADMIN_COOKIE_NAME, '', 0));
    res.json({ ok: true });
  });

  // Minimal account directory for administrator password recovery (zero contacts/drafts/location exposed)
  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const users = db
      .prepare(
        `SELECT u.id, u.email, COALESCE(p.display_name, '') AS display_name, u.created_at, u.last_sign_in_at
         FROM users u
         LEFT JOIN profiles p ON p.user_id = u.id
         ORDER BY u.created_at DESC
         LIMIT 100`
      )
      .all();
    res.json({ users });
  });

  app.post('/api/admin/recovery-link', requireAdmin, (req, res) => {
    const userIdInput = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const emailInput =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    const userRow = (userIdInput
      ? db.prepare('SELECT id, email FROM users WHERE id = ?').get(userIdInput)
      : db.prepare('SELECT id, email FROM users WHERE email = ?').get(emailInput)) as
      | { id: string; email: string }
      | undefined;

    if (!userRow) {
      res.status(404).json({ error: 'No student account found for that email or user ID.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = Date.now() + RESET_TOKEN_TTL_MS;
    const now = new Date().toISOString();

    db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(userRow.id);
    db.prepare(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, source, expires_at, created_at)
       VALUES (?, ?, ?, 'admin', ?, ?)`
    ).run(crypto.randomUUID(), userRow.id, tokenHash, expiresAt, now);

    recordAuditLog(db, userRow.id, 'admin.issued_recovery_link');

    const resetPath = `/reset-password?token=${encodeURIComponent(rawToken)}`;
    res.json({
      email: userRow.email,
      resetPath,
      resetUrl: `${getPublicAppUrl(req)}${resetPath}`,
      expiresAt,
    });
  });

  // ============================================================================
  // Authenticated Student Workspace, Profile, Email Change, Export & Deletion
  // ============================================================================
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const userMeta = db
      .prepare('SELECT recovery_key_hash, recovery_key_updated_at FROM users WHERE id = ?')
      .get(authUser.id) as
      | { recovery_key_hash: string | null; recovery_key_updated_at: string | null }
      | undefined;

    const profileRow = db
      .prepare('SELECT user_id, display_name FROM profiles WHERE user_id = ?')
      .get(authUser.id) as { user_id: string; display_name: string } | undefined;

    const displayName =
      profileRow?.display_name || authUser.email.split('@')[0] || 'Student';

    if (!profileRow) {
      db.prepare('INSERT INTO profiles (user_id, display_name) VALUES (?, ?)').run(
        authUser.id,
        displayName
      );
    }

    const pendingEmailRow = db
      .prepare(
        `SELECT new_email, expires_at
         FROM email_change_requests
         WHERE user_id = ? AND verified_at IS NULL AND expires_at > ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(authUser.id, Date.now()) as
      | { new_email: string; expires_at: number }
      | undefined;

    const contacts = db
      .prepare(
        `SELECT id, user_id, name, relationship, country_code, phone, email,
                notification_preference, priority, sort_order
         FROM contacts
         WHERE user_id = ?
         ORDER BY sort_order ASC, created_at DESC`
      )
      .all(authUser.id);

    const drafts = db
      .prepare(
        'SELECT id, user_id, message, location_text, created_at FROM sos_drafts WHERE user_id = ? ORDER BY created_at DESC'
      )
      .all(authUser.id);

    const settings = loadSafetySettingsRow(authUser.id);
    const alerts = loadRecentAlerts(authUser.id);
    const capabilities = getProviderCapabilities();

    res.json({
      profile: {
        user_id: authUser.id,
        display_name: displayName,
        email: authUser.email,
        phone: settings.phone,
        campus_info: settings.campus_info,
        use_initials_avatar: settings.use_initials_avatar,
        has_recovery_key: Boolean(userMeta?.recovery_key_hash),
        recovery_key_updated_at: userMeta?.recovery_key_updated_at ?? null,
        pending_email: pendingEmailRow?.new_email ?? null,
        pending_email_expires_at: pendingEmailRow?.expires_at ?? null,
        created_at: authUser.created_at,
        last_sign_in_at: authUser.last_sign_in_at ?? undefined,
      },
      preferences: {
        include_timestamp_in_draft: settings.include_timestamp_in_draft,
        auto_select_high_priority: settings.auto_select_high_priority,
        location_sharing_preference: settings.location_sharing_preference,
        message_template_tone: settings.message_template_tone,
        draft_confirmation_alerts: settings.draft_confirmation_alerts,
        default_contact_ids: settings.default_contact_ids,
      },
      contacts,
      drafts,
      alerts,
      capabilities,
    });
  });

  app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const displayName =
      typeof req.body?.display_name === 'string' ? req.body.display_name.trim() : '';

    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Display name must be between 2 and 100 characters.' });
      return;
    }

    db.prepare(
      'INSERT INTO profiles (user_id, display_name) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET display_name = excluded.display_name'
    ).run(userId, displayName);
    recordAuditLog(db, userId, 'profile.display_name_updated');

    res.json({ display_name: displayName });
  });

  // Request email address change (requires current password + configured email provider to verify new address)
  app.post(
    '/api/profile/email-change',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const userId = req.authUser!.id;
      const newEmail =
        typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
      const currentPassword =
        typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';

      if (!currentPassword) {
        res.status(400).json({ error: 'Current password is required to change your email.' });
        return;
      }
      if (!isValidEmail(newEmail)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      if (newEmail === req.authUser!.email.toLowerCase()) {
        res.status(400).json({ error: 'That email is already active on your account.' });
        return;
      }

      const userRow = db
        .prepare('SELECT password_hash FROM users WHERE id = ?')
        .get(userId) as { password_hash: string } | undefined;

      if (!userRow || !verifySecret(currentPassword, userRow.password_hash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const taken = db
        .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
        .get(newEmail, userId);
      if (taken) {
        res.status(409).json({ error: 'That email address is already registered to another account.' });
        return;
      }

      const caps = getProviderCapabilities();
      if (!caps.emailConfigured) {
        res.status(503).json({
          error:
            'Email verification requires a configured email provider (RESEND_API_KEY or SMTP_HOST). Your current email remains unchanged.',
        });
        return;
      }

      const code = String(crypto.randomInt(100000, 1000000));
      const tokenHash = hashToken(code);
      const expiresAt = Date.now() + EMAIL_VERIFY_TTL_MS;
      const now = new Date().toISOString();

      db.prepare('DELETE FROM email_change_requests WHERE user_id = ?').run(userId);
      db.prepare(
        `INSERT INTO email_change_requests (id, user_id, new_email, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), userId, newEmail, tokenHash, expiresAt, now);

      const outcome = await deliverEmail({
        to: newEmail,
        subject: 'Verify your new SafeZone email address',
        text: `Your SafeZone email verification code is: ${code}\n\nEnter this 6-digit code in your Profile page within 30 minutes to activate ${newEmail}. Your old email stays active until verification completes.`,
      });

      if (outcome.status !== 'delivered') {
        db.prepare('DELETE FROM email_change_requests WHERE user_id = ?').run(userId);
        res.status(502).json({
          error:
            outcome.errorMessage ||
            'Could not deliver the verification email. Your active email was not changed.',
        });
        return;
      }

      recordAuditLog(db, userId, 'profile.email_change_requested');
      res.json({ pending_email: newEmail, expires_at: expiresAt });
    }
  );

  app.post('/api/profile/verify-email', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

    if (!/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Enter the 6-digit verification code sent to your new email.' });
      return;
    }

    const reqRow = db
      .prepare(
        `SELECT id, new_email, token_hash, expires_at
         FROM email_change_requests
         WHERE user_id = ? AND verified_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(userId) as
      | { id: string; new_email: string; token_hash: string; expires_at: number }
      | undefined;

    if (!reqRow || reqRow.expires_at < Date.now()) {
      res.status(400).json({ error: 'Verification request expired or not found. Request a new code.' });
      return;
    }

    if (hashToken(code) !== reqRow.token_hash) {
      res.status(400).json({ error: 'Verification code is incorrect.' });
      return;
    }

    const taken = db
      .prepare('SELECT id FROM users WHERE email = ? AND id != ?')
      .get(reqRow.new_email, userId);
    if (taken) {
      res.status(409).json({ error: 'That email address is no longer available.' });
      return;
    }

    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(reqRow.new_email, userId);
      db.prepare('UPDATE email_change_requests SET verified_at = ? WHERE id = ?').run(
        now,
        reqRow.id
      );
      recordAuditLog(db, userId, 'profile.email_verified');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ email: reqRow.new_email });
  });

  app.delete('/api/profile/email-change', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    db.prepare('DELETE FROM email_change_requests WHERE user_id = ?').run(userId);
    res.json({ ok: true });
  });

  // Export account data as downloadable JSON (excludes password/recovery/token hashes)
  app.get('/api/account/export', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const profileRow = db
      .prepare('SELECT user_id, display_name FROM profiles WHERE user_id = ?')
      .get(authUser.id) as { user_id: string; display_name: string } | undefined;
    const settings = loadSafetySettingsRow(authUser.id);
    const contacts = db
      .prepare(
        `SELECT id, name, relationship, country_code, phone, email,
                notification_preference, priority, sort_order, created_at
         FROM contacts WHERE user_id = ? ORDER BY sort_order ASC`
      )
      .all(authUser.id);
    const drafts = db
      .prepare(
        'SELECT id, message, location_text, created_at FROM sos_drafts WHERE user_id = ? ORDER BY created_at DESC'
      )
      .all(authUser.id);
    const alerts = loadRecentAlerts(authUser.id);
    const auditEvents = db
      .prepare(
        'SELECT id, action, metadata, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
      )
      .all(authUser.id);

    recordAuditLog(db, authUser.id, 'account.exported');

    const payload = {
      exported_at: new Date().toISOString(),
      account: {
        id: authUser.id,
        email: authUser.email,
        display_name: profileRow?.display_name ?? '',
        created_at: authUser.created_at,
        last_sign_in_at: authUser.last_sign_in_at,
      },
      safety_settings: settings,
      emergency_contacts: contacts,
      sos_drafts: drafts,
      sos_alerts: alerts,
      audit_events: auditEvents,
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="safezone-account-export.json"'
    );
    res.send(JSON.stringify(payload, null, 2));
  });

  // Permanently delete account & cascade all personal data
  app.delete('/api/account', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const confirmation =
      typeof req.body?.confirmation === 'string' ? req.body.confirmation.trim() : '';

    if (confirmation !== 'DELETE') {
      res.status(400).json({ error: 'Type DELETE to confirm permanent account removal.' });
      return;
    }
    if (!currentPassword) {
      res.status(400).json({ error: 'Current password is required to delete your account.' });
      return;
    }

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;

    if (!row || !verifySecret(currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    clearSession(req, res);
    res.json({ ok: true });
  });

  // ============================================================================
  // Emergency Contacts CRUD + Recipient Ordering (strictly scoped to user)
  // ============================================================================
  app.post('/api/contacts', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const relationship =
      typeof req.body?.relationship === 'string' ? req.body.relationship.trim() : '';
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const priority = req.body?.priority;
    const notificationPref = isValidNotificationPref(req.body?.notification_preference)
      ? req.body.notification_preference
      : 'sms';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Contact name must be between 2 and 100 characters.' });
      return;
    }
    if (relationship.length < 2 || relationship.length > 60) {
      res.status(400).json({ error: 'Relationship must be between 2 and 60 characters.' });
      return;
    }

    const normalized = normalizeCountryPhone(rawPhone, req.body?.country_code);
    if (!normalized.valid) {
      res.status(400).json({ error: normalized.error });
      return;
    }

    if (email && !isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address or leave blank.' });
      return;
    }
    if ((notificationPref === 'email' || notificationPref === 'both') && !email) {
      res.status(400).json({ error: 'Email address is required for email notifications.' });
      return;
    }
    if (!isValidPriority(priority)) {
      res.status(400).json({ error: 'Priority must be High, Medium, or Low.' });
      return;
    }

    const existingContacts = db
      .prepare('SELECT id, name, phone, email FROM contacts WHERE user_id = ?')
      .all(userId) as Array<{ id: string; name: string; phone: string; email: string }>;

    const duplicate = existingContacts.find(
      (c) =>
        c.phone === normalized.e164 ||
        c.name.trim().toLowerCase() === name.toLowerCase() ||
        (email && c.email && c.email.trim().toLowerCase() === email)
    );
    if (duplicate) {
      res.status(409).json({
        error: 'A contact with that name, phone number, or email already exists.',
      });
      return;
    }

    const maxOrderRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM contacts WHERE user_id = ?')
      .get(userId) as { max_order: number };
    const nextOrder = Number(maxOrderRow?.max_order ?? -1) + 1;

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO contacts (
        id, user_id, name, relationship, country_code, phone, email,
        notification_preference, priority, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      userId,
      name,
      relationship,
      normalized.countryCode,
      normalized.e164,
      email,
      notificationPref,
      priority,
      nextOrder,
      now
    );

    recordAuditLog(db, userId, 'contact.created');

    res.status(201).json({
      id,
      user_id: userId,
      name,
      relationship,
      country_code: normalized.countryCode,
      phone: normalized.e164,
      email,
      notification_preference: notificationPref,
      priority,
      sort_order: nextOrder,
    });
  });

  // Reorder recipients (must come BEFORE /api/contacts/:id)
  app.put('/api/contacts/reorder', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const orderedIds: string[] = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];

    const ownedRows = db
      .prepare('SELECT id FROM contacts WHERE user_id = ?')
      .all(userId) as Array<{ id: string }>;
    const ownedSet = new Set(ownedRows.map((r) => r.id));

    const validOrder: string[] = orderedIds.filter((id) => ownedSet.has(id));
    for (const row of ownedRows) {
      if (!validOrder.includes(row.id)) validOrder.push(row.id);
    }

    db.exec('BEGIN');
    try {
      const updateStmt = db.prepare(
        'UPDATE contacts SET sort_order = ? WHERE id = ? AND user_id = ?'
      );
      validOrder.forEach((contactId, idx) => {
        updateStmt.run(idx, contactId, userId);
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ orderedIds: validOrder });
  });

  app.put('/api/contacts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const contactId = req.params.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const relationship =
      typeof req.body?.relationship === 'string'
        ? req.body.relationship.trim()
        : 'Emergency Contact';
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const priority = req.body?.priority;
    const notificationPref = isValidNotificationPref(req.body?.notification_preference)
      ? req.body.notification_preference
      : 'sms';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Contact name must be between 2 and 100 characters.' });
      return;
    }
    if (relationship.length < 2 || relationship.length > 60) {
      res.status(400).json({ error: 'Relationship must be between 2 and 60 characters.' });
      return;
    }

    const normalized = normalizeCountryPhone(rawPhone, req.body?.country_code);
    if (!normalized.valid) {
      res.status(400).json({ error: normalized.error });
      return;
    }

    if (email && !isValidEmail(email)) {
      res.status(400).json({ error: 'Enter a valid email address or leave blank.' });
      return;
    }
    if ((notificationPref === 'email' || notificationPref === 'both') && !email) {
      res.status(400).json({ error: 'Email address is required for email notifications.' });
      return;
    }
    if (!isValidPriority(priority)) {
      res.status(400).json({ error: 'Priority must be High, Medium, or Low.' });
      return;
    }

    const owned = db
      .prepare('SELECT id, sort_order FROM contacts WHERE id = ? AND user_id = ?')
      .get(contactId, userId) as { id: string; sort_order: number } | undefined;
    if (!owned) {
      res.status(404).json({ error: 'Emergency contact not found.' });
      return;
    }

    const existingContacts = db
      .prepare('SELECT id, name, phone, email FROM contacts WHERE user_id = ? AND id != ?')
      .all(userId, contactId) as Array<{
      id: string;
      name: string;
      phone: string;
      email: string;
    }>;

    const duplicate = existingContacts.find(
      (c) =>
        c.phone === normalized.e164 ||
        c.name.trim().toLowerCase() === name.toLowerCase() ||
        (email && c.email && c.email.trim().toLowerCase() === email)
    );
    if (duplicate) {
      res.status(409).json({
        error: 'Another emergency contact already uses that name, phone number, or email.',
      });
      return;
    }

    db.prepare(
      `UPDATE contacts
       SET name = ?, relationship = ?, country_code = ?, phone = ?, email = ?,
           notification_preference = ?, priority = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      name,
      relationship,
      normalized.countryCode,
      normalized.e164,
      email,
      notificationPref,
      priority,
      contactId,
      userId
    );

    recordAuditLog(db, userId, 'contact.updated');

    res.json({
      id: contactId,
      user_id: userId,
      name,
      relationship,
      country_code: normalized.countryCode,
      phone: normalized.e164,
      email,
      notification_preference: notificationPref,
      priority,
      sort_order: owned.sort_order ?? 0,
    });
  });

  app.delete('/api/contacts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const contactId = req.params.id;
    const result = db
      .prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?')
      .run(contactId, userId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Emergency contact not found.' });
      return;
    }

    const settings = loadSafetySettingsRow(userId);
    if (settings.default_contact_ids.includes(contactId)) {
      const nextDefaults = settings.default_contact_ids.filter((id) => id !== contactId);
      db.prepare(
        'UPDATE safety_settings SET default_contact_ids = ?, updated_at = ? WHERE user_id = ?'
      ).run(JSON.stringify(nextDefaults), new Date().toISOString(), userId);
    }

    recordAuditLog(db, userId, 'contact.deleted');
    res.json({ ok: true });
  });

  // ============================================================================
  // SOS Alert Flow (Idempotent creation -> Cancel window -> Provider dispatch -> Retry)
  // ============================================================================
  app.post('/api/sos/alerts', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const idempotencyHeader = req.headers['idempotency-key'];
    const idempotencyKey =
      (typeof idempotencyHeader === 'string' && idempotencyHeader.trim()) ||
      (typeof req.body?.idempotency_key === 'string' && req.body.idempotency_key.trim()) ||
      '';

    if (!idempotencyKey || idempotencyKey.length > 120) {
      res.status(400).json({ error: 'Valid Idempotency-Key is required.' });
      return;
    }

    const existingAlert = db
      .prepare('SELECT id FROM sos_alerts WHERE user_id = ? AND idempotency_key = ?')
      .get(userId, idempotencyKey) as { id: string } | undefined;

    if (existingAlert) {
      const loaded = loadAlertWithDeliveries(existingAlert.id, userId);
      res.json(loaded);
      return;
    }

    const mode: 'live' | 'test' = req.body?.mode === 'test' ? 'test' : 'live';
    if (mode === 'live') {
      const rate = consumeRateLimit(db, `sos:live:${userId}`, 6, 15 * 60 * 1000);
      if (!rate.allowed) {
        res.setHeader('Retry-After', String(rate.retryAfterSeconds));
        res.status(429).json({
          error: `SOS live send rate limit reached. Wait ${rate.retryAfterSeconds} seconds or use Isolated Test Mode.`,
        });
        return;
      }
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const locationIncluded = Boolean(req.body?.location_included);
    const locationSummary =
      locationIncluded && typeof req.body?.location_summary === 'string'
        ? req.body.location_summary.trim().slice(0, 500)
        : '';

    const recipientIds: string[] = Array.isArray(req.body?.recipient_ids)
      ? Array.from(
          new Set(
            req.body.recipient_ids.filter(
              (id: unknown): id is string => typeof id === 'string' && Boolean(id.trim())
            )
          )
        )
      : [];

    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'SOS message must be between 1 and 2000 characters.' });
      return;
    }
    if (recipientIds.length === 0) {
      res.status(400).json({ error: 'Select at least one emergency contact before confirming SOS.' });
      return;
    }

    // Verify ownership of all selected contacts
    const ownedContacts = db
      .prepare(
        `SELECT id, name, relationship, phone, email, notification_preference
         FROM contacts
         WHERE user_id = ?
         ORDER BY sort_order ASC`
      )
      .all(userId) as Array<{
      id: string;
      name: string;
      relationship: string;
      phone: string;
      email: string;
      notification_preference: 'sms' | 'email' | 'both' | 'manual_only';
    }>;

    const contactMap = new Map(ownedContacts.map((c) => [c.id, c]));
    const selectedContacts = recipientIds
      .map((id) => contactMap.get(id))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    if (selectedContacts.length === 0) {
      res.status(404).json({ error: 'Selected emergency contacts were not found.' });
      return;
    }

    const alertId = crypto.randomUUID();
    const now = new Date().toISOString();
    const cancelDeadline = Date.now() + CANCEL_WINDOW_MS;

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO sos_alerts (
          id, user_id, idempotency_key, mode, status, message,
          location_included, location_summary, cancel_deadline, created_at
        ) VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?, ?, ?)`
      ).run(
        alertId,
        userId,
        idempotencyKey,
        mode,
        message,
        locationIncluded ? 1 : 0,
        locationSummary,
        cancelDeadline,
        now
      );

      const insertDelivery = db.prepare(
        `INSERT INTO sos_alert_deliveries (
          id, alert_id, user_id, contact_id, recipient_name, recipient_relationship,
          recipient_target, channel, status, attempts, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)`
      );

      for (const contact of selectedContacts) {
        const channels: Array<{ channel: 'sms' | 'email'; target: string }> = [];
        if (
          contact.notification_preference === 'sms' ||
          contact.notification_preference === 'both' ||
          contact.notification_preference === 'manual_only'
        ) {
          channels.push({ channel: 'sms', target: contact.phone });
        }
        if (
          (contact.notification_preference === 'email' ||
            contact.notification_preference === 'both') &&
          contact.email
        ) {
          channels.push({ channel: 'email', target: contact.email });
        }

        for (const ch of channels) {
          insertDelivery.run(
            crypto.randomUUID(),
            alertId,
            userId,
            contact.id,
            contact.name,
            contact.relationship || 'Emergency Contact',
            ch.target,
            ch.channel,
            now
          );
        }
      }

      recordAuditLog(db, userId, 'sos.alert_scheduled', {
        mode,
        recipients: selectedContacts.length,
        location_included: locationIncluded,
      });
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.status(201).json(loadAlertWithDeliveries(alertId, userId));
  });

  app.post('/api/sos/alerts/:id/cancel', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const alertId = req.params.id;
    const now = new Date().toISOString();

    const result = db
      .prepare(
        `UPDATE sos_alerts
         SET status = 'cancelled'
         WHERE id = ? AND user_id = ? AND status = 'scheduled'`
      )
      .run(alertId, userId);

    if (result.changes === 0) {
      const existing = loadAlertWithDeliveries(alertId, userId);
      if (!existing) {
        res.status(404).json({ error: 'SOS alert not found.' });
        return;
      }
      res.status(409).json({
        error: `Cannot cancel alert in status "${existing.status}".`,
        alert: existing,
      });
      return;
    }

    db.prepare(
      `UPDATE sos_alert_deliveries
       SET status = 'cancelled', updated_at = ?
       WHERE alert_id = ? AND user_id = ? AND status = 'pending'`
    ).run(now, alertId, userId);

    recordAuditLog(db, userId, 'sos.alert_cancelled');
    res.json(loadAlertWithDeliveries(alertId, userId));
  });

  app.post(
    '/api/sos/alerts/:id/dispatch',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const userId = req.authUser!.id;
      const alertId = req.params.id;

      // Atomic transition scheduled -> dispatching ensures duplicate requests never double-send
      const lock = db
        .prepare(
          `UPDATE sos_alerts
           SET status = 'dispatching'
           WHERE id = ? AND user_id = ? AND status = 'scheduled'`
        )
        .run(alertId, userId);

      if (lock.changes === 0) {
        const existing = loadAlertWithDeliveries(alertId, userId);
        if (!existing) {
          res.status(404).json({ error: 'SOS alert not found.' });
          return;
        }
        res.json(existing);
        return;
      }

      const alertRow = db
        .prepare('SELECT mode, message FROM sos_alerts WHERE id = ? AND user_id = ?')
        .get(alertId, userId) as { mode: 'live' | 'test'; message: string };

      const deliveries = db
        .prepare(
          `SELECT id, recipient_target, channel
           FROM sos_alert_deliveries
           WHERE alert_id = ? AND user_id = ? AND status = 'pending'`
        )
        .all(alertId, userId) as Array<{
        id: string;
        recipient_target: string;
        channel: 'sms' | 'email';
      }>;

      const updateDelivery = db.prepare(
        `UPDATE sos_alert_deliveries
         SET status = ?, provider = ?, provider_message_id = ?, attempts = attempts + ?,
             error_message = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      );

      for (const item of deliveries) {
        const timestamp = new Date().toISOString();
        if (alertRow.mode === 'test') {
          updateDelivery.run(
            'simulated',
            'isolated_test_mode',
            `sim_${crypto.randomUUID().slice(0, 12)}`,
            1,
            null,
            timestamp,
            item.id,
            userId
          );
          continue;
        }

        const outcome =
          item.channel === 'email'
            ? await deliverEmail({
                to: item.recipient_target,
                subject: 'SafeZone Emergency SOS Alert',
                text: alertRow.message,
              })
            : await deliverSms({
                to: item.recipient_target,
                body: alertRow.message,
              });

        updateDelivery.run(
          outcome.status,
          outcome.provider,
          outcome.providerMessageId,
          outcome.attempts,
          outcome.errorMessage,
          new Date().toISOString(),
          item.id,
          userId
        );
      }

      const updatedDeliveries = db
        .prepare('SELECT status FROM sos_alert_deliveries WHERE alert_id = ? AND user_id = ?')
        .all(alertId, userId) as Array<{ status: string }>;

      const finalStatus = summarizeAlertStatus(updatedDeliveries);
      const dispatchedAt = new Date().toISOString();

      db.prepare(
        'UPDATE sos_alerts SET status = ?, dispatched_at = ? WHERE id = ? AND user_id = ?'
      ).run(finalStatus, dispatchedAt, alertId, userId);

      recordAuditLog(db, userId, 'sos.alert_dispatched', {
        mode: alertRow.mode,
        status: finalStatus,
      });

      res.json(loadAlertWithDeliveries(alertId, userId));
    }
  );

  app.post(
    '/api/sos/alerts/:id/retry',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const userId = req.authUser!.id;
      const alertId = req.params.id;

      const alertRow = db
        .prepare(
          'SELECT id, mode, status, message FROM sos_alerts WHERE id = ? AND user_id = ?'
        )
        .get(alertId, userId) as
        | { id: string; mode: 'live' | 'test'; status: string; message: string }
        | undefined;

      if (!alertRow) {
        res.status(404).json({ error: 'SOS alert not found.' });
        return;
      }
      if (alertRow.mode === 'test') {
        res.status(400).json({ error: 'Retry applies only to live delivery attempts.' });
        return;
      }

      const retryable = db
        .prepare(
          `SELECT id, recipient_target, channel
           FROM sos_alert_deliveries
           WHERE alert_id = ? AND user_id = ? AND status IN ('failed', 'unavailable')`
        )
        .all(alertId, userId) as Array<{
        id: string;
        recipient_target: string;
        channel: 'sms' | 'email';
      }>;

      if (retryable.length === 0) {
        res.json(loadAlertWithDeliveries(alertId, userId));
        return;
      }

      const updateDelivery = db.prepare(
        `UPDATE sos_alert_deliveries
         SET status = ?, provider = ?, provider_message_id = ?, attempts = attempts + ?,
             error_message = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`
      );

      for (const item of retryable) {
        const outcome =
          item.channel === 'email'
            ? await deliverEmail({
                to: item.recipient_target,
                subject: 'SafeZone Emergency SOS Alert (Retry)',
                text: alertRow.message,
              })
            : await deliverSms({
                to: item.recipient_target,
                body: alertRow.message,
              });

        updateDelivery.run(
          outcome.status,
          outcome.provider,
          outcome.providerMessageId,
          outcome.attempts,
          outcome.errorMessage,
          new Date().toISOString(),
          item.id,
          userId
        );
      }

      const allDeliveries = db
        .prepare('SELECT status FROM sos_alert_deliveries WHERE alert_id = ? AND user_id = ?')
        .all(alertId, userId) as Array<{ status: string }>;
      const finalStatus = summarizeAlertStatus(allDeliveries);

      db.prepare('UPDATE sos_alerts SET status = ? WHERE id = ? AND user_id = ?').run(
        finalStatus,
        alertId,
        userId
      );
      recordAuditLog(db, userId, 'sos.alert_retried', { status: finalStatus });

      res.json(loadAlertWithDeliveries(alertId, userId));
    }
  );

  app.delete('/api/sos/alerts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const result = db
      .prepare('DELETE FROM sos_alerts WHERE id = ? AND user_id = ?')
      .run(req.params.id, userId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'SOS alert record not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Redact stored location data from past alerts & drafts for privacy minimization
  app.post('/api/sos/clear-locations', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    db.exec('BEGIN');
    try {
      db.prepare(
        "UPDATE sos_alerts SET location_included = 0, location_summary = '' WHERE user_id = ?"
      ).run(userId);
      db.prepare("UPDATE sos_drafts SET location_text = '' WHERE user_id = ?").run(userId);
      recordAuditLog(db, userId, 'privacy.locations_cleared');
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.json({ ok: true });
  });

  // SOS Drafts CRUD (strictly scoped to authenticated user)
  app.post('/api/sos-drafts', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const locationText =
      typeof req.body?.location_text === 'string' ? req.body.location_text.trim() : '';

    if (!message || message.length > 2000) {
      res.status(400).json({ error: 'SOS message must be between 1 and 2000 characters.' });
      return;
    }
    if (locationText.length > 500) {
      res.status(400).json({ error: 'Location text must be under 500 characters.' });
      return;
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare(
      'INSERT INTO sos_drafts (id, user_id, message, location_text, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, userId, message, locationText, createdAt);

    res.status(201).json({
      id,
      user_id: userId,
      message,
      location_text: locationText,
      created_at: createdAt,
    });
  });

  app.delete('/api/sos-drafts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const draftId = req.params.id;
    const result = db
      .prepare('DELETE FROM sos_drafts WHERE id = ? AND user_id = ?')
      .run(draftId, userId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'SOS draft not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Safety Setup preferences & profile details
  app.put('/api/safety-settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const displayName =
      typeof req.body?.display_name === 'string' ? req.body.display_name.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const campusInfo =
      typeof req.body?.campus_info === 'string' ? req.body.campus_info.trim() : '';

    if (displayName.length < 2 || displayName.length > 100) {
      res.status(400).json({ error: 'Display name must be between 2 and 100 characters.' });
      return;
    }
    if (phone) {
      const normalized = normalizeCountryPhone(phone, 'IN');
      if (!normalized.valid) {
        res.status(400).json({ error: normalized.error });
        return;
      }
    }
    if (campusInfo.length > 200) {
      res.status(400).json({ error: 'Campus details must be under 200 characters.' });
      return;
    }

    const useInitialsAvatar = Boolean(req.body?.use_initials_avatar) ? 1 : 0;
    const includeTimestampInDraft =
      req.body?.include_timestamp_in_draft !== false ? 1 : 0;
    const autoSelectHighPriority =
      req.body?.auto_select_high_priority !== false ? 1 : 0;
    const locationSharingPreference =
      req.body?.location_sharing_preference === 'prompt_browser'
        ? 'prompt_browser'
        : 'manual';
    const messageTemplateTone =
      req.body?.message_template_tone === 'concise' ? 'concise' : 'standard';
    const draftConfirmationAlerts =
      req.body?.draft_confirmation_alerts !== false ? 1 : 0;

    const rawContactIds: unknown[] = Array.isArray(req.body?.default_contact_ids)
      ? req.body.default_contact_ids
      : [];
    const ownedContacts = new Set(
      (
        db
          .prepare('SELECT id FROM contacts WHERE user_id = ?')
          .all(userId) as Array<{ id: string }>
      ).map((c) => c.id)
    );
    const defaultContactIds = rawContactIds
      .filter((item): item is string => typeof item === 'string' && ownedContacts.has(item))
      .slice(0, 100);

    const now = new Date().toISOString();

    db.prepare(
      'INSERT INTO profiles (user_id, display_name) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET display_name = excluded.display_name'
    ).run(userId, displayName);

    db.prepare(
      `INSERT INTO safety_settings (
        user_id, phone, campus_info, use_initials_avatar,
        include_timestamp_in_draft, auto_select_high_priority,
        location_sharing_preference, message_template_tone,
        draft_confirmation_alerts, default_contact_ids, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        phone = excluded.phone,
        campus_info = excluded.campus_info,
        use_initials_avatar = excluded.use_initials_avatar,
        include_timestamp_in_draft = excluded.include_timestamp_in_draft,
        auto_select_high_priority = excluded.auto_select_high_priority,
        location_sharing_preference = excluded.location_sharing_preference,
        message_template_tone = excluded.message_template_tone,
        draft_confirmation_alerts = excluded.draft_confirmation_alerts,
        default_contact_ids = excluded.default_contact_ids,
        updated_at = excluded.updated_at`
    ).run(
      userId,
      phone,
      campusInfo,
      useInitialsAvatar,
      includeTimestampInDraft,
      autoSelectHighPriority,
      locationSharingPreference,
      messageTemplateTone,
      draftConfirmationAlerts,
      JSON.stringify(defaultContactIds),
      now
    );

    res.json({ ok: true, display_name: displayName });
  });

  // Isolated Test Harness Inspection (ONLY active when SAFEZONE_MOCK_PROVIDERS=true)
  app.get('/api/test/mock-outbox', (_req, res) => {
    if (!isMockProvidersEnabled()) {
      res.status(404).json({ error: 'Not found.' });
      return;
    }
    res.json({ outbox: getMockOutbox() });
  });

  app.post('/api/test/mock-outbox/reset', (req, res) => {
    if (!isMockProvidersEnabled()) {
      res.status(404).json({ error: 'Not found.' });
      return;
    }
    resetMockHarness({
      failTargets: Array.isArray(req.body?.failTargets) ? req.body.failTargets : [],
      transientOnceTargets: Array.isArray(req.body?.transientOnceTargets)
        ? req.body.transientOnceTargets
        : [],
    });
    res.json({ ok: true });
  });

  // Catch unknown API routes before Vite / SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SafeZone server listening on http://localhost:${PORT}`);
  });
}

void startServer();
