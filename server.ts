import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'safezone_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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
// Database initialization (SQLite via Node built-in node:sqlite)
// ============================================================================
const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'safezone.db');

const db = new DatabaseSync(dbPath);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_sign_in_at TEXT
  );

  CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    priority TEXT NOT NULL CHECK (priority IN ('High', 'Medium', 'Low')),
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sos_drafts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    location_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS safety_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    phone TEXT NOT NULL DEFAULT '',
    campus_info TEXT NOT NULL DEFAULT '',
    use_initials_avatar INTEGER NOT NULL DEFAULT 0,
    include_timestamp_in_draft INTEGER NOT NULL DEFAULT 1,
    auto_select_high_priority INTEGER NOT NULL DEFAULT 1,
    location_sharing_preference TEXT NOT NULL DEFAULT 'manual'
      CHECK (location_sharing_preference IN ('manual', 'prompt_browser')),
    message_template_tone TEXT NOT NULL DEFAULT 'standard'
      CHECK (message_template_tone IN ('standard', 'concise')),
    draft_confirmation_alerts INTEGER NOT NULL DEFAULT 1,
    default_contact_ids TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_contacts_user_id ON contacts(user_id);
  CREATE INDEX IF NOT EXISTS idx_sos_drafts_user_id ON sos_drafts(user_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
`);

// ============================================================================
// Security & Validation Helpers
// ============================================================================
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(headerValue: string | undefined): Record<string, string> {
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

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return req.secure;
}

function buildSessionCookie(req: Request, token: string, maxAgeSeconds: number): string {
  const encoded = encodeURIComponent(token);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encoded}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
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
    buildSessionCookie(req, token, Math.floor(SESSION_TTL_MS / 1000))
  );
}

function clearSession(req: Request, res: Response): void {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }
  res.setHeader('Set-Cookie', buildSessionCookie(req, '', 0));
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function normalizePhoneDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function isValidPhone(value: string): boolean {
  const digits = normalizePhoneDigits(value);
  return digits.length >= 7 && digits.length <= 15;
}

function isValidPriority(value: unknown): value is 'High' | 'Medium' | 'Low' {
  return value === 'High' || value === 'Medium' || value === 'Low';
}

function verifyCsrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  if (req.headers['x-requested-with'] === 'SafeZone-SPA') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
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

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT u.id, u.email, u.created_at, u.last_sign_in_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(hashToken(token)) as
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
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
    res.setHeader('Set-Cookie', buildSessionCookie(req, '', 0));
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  req.authUser = {
    id: row.id,
    email: row.email,
    created_at: row.created_at,
    last_sign_in_at: row.last_sign_in_at,
  };
  next();
}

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

// ============================================================================
// Express App & API Routes
// ============================================================================
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', verifyCsrfProtection);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Current authenticated session
  app.get('/api/auth/session', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) {
      res.json({ user: null });
      return;
    }

    const row = db
      .prepare(
        `SELECT u.id, u.email, u.created_at, u.last_sign_in_at, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(hashToken(token)) as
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
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
      }
      res.setHeader('Set-Cookie', buildSessionCookie(req, '', 0));
      res.json({ user: null });
      return;
    }

    res.json({
      user: {
        id: row.id,
        email: row.email,
        created_at: row.created_at,
        last_sign_in_at: row.last_sign_in_at,
      },
    });
  });

  // Register (creates user, profile, default safety_settings, and active session immediately)
  app.post('/api/auth/register', (req, res) => {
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
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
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
    const passwordHash = hashPassword(password);

    db.prepare(
      'INSERT INTO users (id, email, password_hash, created_at, last_sign_in_at) VALUES (?, ?, ?, ?, ?)'
    ).run(userId, email, passwordHash, now, now);

    db.prepare('INSERT INTO profiles (user_id, display_name) VALUES (?, ?)').run(
      userId,
      name
    );

    db.prepare(
      'INSERT INTO safety_settings (user_id, updated_at) VALUES (?, ?)'
    ).run(userId, now);

    createSessionForUser(req, res, userId);

    res.status(201).json({
      user: {
        id: userId,
        email,
        created_at: now,
        last_sign_in_at: now,
      },
    });
  });

  // Sign in
  app.post('/api/auth/login', (req, res) => {
    const email =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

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

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE users SET last_sign_in_at = ? WHERE id = ?').run(
      now,
      userRow.id
    );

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
    if (newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(userId) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);
    res.json({ ok: true });
  });

  // Load entire authenticated student workspace
  app.get('/api/workspace', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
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

    const contacts = db
      .prepare(
        'SELECT id, user_id, name, phone, priority FROM contacts WHERE user_id = ? ORDER BY created_at DESC'
      )
      .all(authUser.id);

    const drafts = db
      .prepare(
        'SELECT id, user_id, message, location_text, created_at FROM sos_drafts WHERE user_id = ? ORDER BY created_at DESC'
      )
      .all(authUser.id);

    const settings = loadSafetySettingsRow(authUser.id);

    res.json({
      profile: {
        user_id: authUser.id,
        display_name: displayName,
        email: authUser.email,
        phone: settings.phone,
        campus_info: settings.campus_info,
        use_initials_avatar: settings.use_initials_avatar,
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
    });
  });

  // Update display name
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

    res.json({ display_name: displayName });
  });

  // Contacts CRUD (strictly scoped to authenticated user)
  app.post('/api/contacts', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const priority = req.body?.priority;

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Contact name must be between 2 and 100 characters.' });
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Enter a valid phone number (7 to 15 digits).' });
      return;
    }
    if (!isValidPriority(priority)) {
      res.status(400).json({ error: 'Priority must be High, Medium, or Low.' });
      return;
    }

    const existingContacts = db
      .prepare('SELECT id, name, phone FROM contacts WHERE user_id = ?')
      .all(userId) as Array<{ id: string; name: string; phone: string }>;

    const incomingDigits = normalizePhoneDigits(phone);
    const duplicate = existingContacts.find(
      (c) =>
        normalizePhoneDigits(c.phone) === incomingDigits ||
        c.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({
        error: `An emergency contact matching "${duplicate.name}" (${duplicate.phone}) already exists.`,
      });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO contacts (id, user_id, name, phone, priority, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, userId, name, phone, priority, now);

    res.status(201).json({ id, user_id: userId, name, phone, priority });
  });

  app.put('/api/contacts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const contactId = req.params.id;
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const priority = req.body?.priority;

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Contact name must be between 2 and 100 characters.' });
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Enter a valid phone number (7 to 15 digits).' });
      return;
    }
    if (!isValidPriority(priority)) {
      res.status(400).json({ error: 'Priority must be High, Medium, or Low.' });
      return;
    }

    const owned = db
      .prepare('SELECT id FROM contacts WHERE id = ? AND user_id = ?')
      .get(contactId, userId);
    if (!owned) {
      res.status(404).json({ error: 'Emergency contact not found.' });
      return;
    }

    const existingContacts = db
      .prepare('SELECT id, name, phone FROM contacts WHERE user_id = ? AND id != ?')
      .all(userId, contactId) as Array<{ id: string; name: string; phone: string }>;

    const incomingDigits = normalizePhoneDigits(phone);
    const duplicate = existingContacts.find(
      (c) =>
        normalizePhoneDigits(c.phone) === incomingDigits ||
        c.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({
        error: `Another emergency contact matching "${duplicate.name}" (${duplicate.phone}) already exists.`,
      });
      return;
    }

    db.prepare(
      'UPDATE contacts SET name = ?, phone = ?, priority = ? WHERE id = ? AND user_id = ?'
    ).run(name, phone, priority, contactId, userId);

    res.json({ id: contactId, user_id: userId, name, phone, priority });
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
    if (phone && !isValidPhone(phone)) {
      res.status(400).json({ error: 'Enter a valid phone number (7 to 15 digits).' });
      return;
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
    const defaultContactIds = rawContactIds
      .filter((item): item is string => typeof item === 'string')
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
