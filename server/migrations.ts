import type { DatabaseSync } from 'node:sqlite';

interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseSync) => void;
}

function getColumnNames(db: DatabaseSync, tableName: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{
    name: string;
  }>;
  return new Set(rows.map((r) => r.name));
}

function ensureColumn(
  db: DatabaseSync,
  tableName: string,
  columnName: string,
  columnDefinition: string
): void {
  const cols = getColumnNames(db, tableName);
  if (!cols.has(columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
  }
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: '001_initial_schema',
    up: (db) => {
      db.exec(`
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
    },
  },
  {
    version: 2,
    name: '002_production_hardening',
    up: (db) => {
      ensureColumn(db, 'users', 'recovery_key_hash', 'TEXT');
      ensureColumn(db, 'users', 'recovery_key_updated_at', 'TEXT');

      ensureColumn(
        db,
        'contacts',
        'relationship',
        "TEXT NOT NULL DEFAULT 'Emergency Contact'"
      );
      ensureColumn(db, 'contacts', 'country_code', "TEXT NOT NULL DEFAULT 'IN'");
      ensureColumn(db, 'contacts', 'email', "TEXT NOT NULL DEFAULT ''");
      ensureColumn(
        db,
        'contacts',
        'notification_preference',
        "TEXT NOT NULL DEFAULT 'sms'"
      );
      ensureColumn(db, 'contacts', 'sort_order', 'INTEGER NOT NULL DEFAULT 0');

      db.exec(`
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token_hash TEXT UNIQUE NOT NULL,
          source TEXT NOT NULL CHECK (source IN ('email', 'recovery_key', 'admin')),
          expires_at INTEGER NOT NULL,
          used_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS email_change_requests (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          new_email TEXT NOT NULL,
          token_hash TEXT UNIQUE NOT NULL,
          expires_at INTEGER NOT NULL,
          verified_at TEXT,
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS admin_credentials (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          passcode_hash TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sos_alerts (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          idempotency_key TEXT NOT NULL,
          mode TEXT NOT NULL CHECK (mode IN ('live', 'test')),
          status TEXT NOT NULL CHECK (
            status IN (
              'scheduled',
              'cancelled',
              'dispatching',
              'completed',
              'partial_failure',
              'failed',
              'unavailable'
            )
          ),
          message TEXT NOT NULL,
          location_included INTEGER NOT NULL DEFAULT 0,
          location_summary TEXT NOT NULL DEFAULT '',
          cancel_deadline INTEGER NOT NULL,
          created_at TEXT NOT NULL,
          dispatched_at TEXT,
          UNIQUE(user_id, idempotency_key)
        );

        CREATE TABLE IF NOT EXISTS sos_alert_deliveries (
          id TEXT PRIMARY KEY,
          alert_id TEXT NOT NULL REFERENCES sos_alerts(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          contact_id TEXT,
          recipient_name TEXT NOT NULL,
          recipient_relationship TEXT NOT NULL DEFAULT '',
          recipient_target TEXT NOT NULL,
          channel TEXT NOT NULL CHECK (channel IN ('sms', 'email')),
          status TEXT NOT NULL CHECK (
            status IN (
              'pending',
              'delivered',
              'failed',
              'unavailable',
              'simulated',
              'cancelled'
            )
          ),
          provider TEXT,
          provider_message_id TEXT,
          attempts INTEGER NOT NULL DEFAULT 0,
          error_message TEXT,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS rate_limits (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          reset_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT,
          action TEXT NOT NULL,
          metadata TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_reset_tokens_user_id ON password_reset_tokens(user_id);
        CREATE INDEX IF NOT EXISTS idx_email_change_user_id ON email_change_requests(user_id);
        CREATE INDEX IF NOT EXISTS idx_sos_alerts_user_created ON sos_alerts(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_sos_deliveries_alert_id ON sos_alert_deliveries(alert_id);
        CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON rate_limits(reset_at);
        CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id, created_at DESC);
      `);
    },
  },
];

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db
    .prepare('SELECT version FROM schema_migrations')
    .all() as Array<{ version: number }>;
  const applied = new Set(appliedRows.map((row) => row.version));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue;
    }

    db.exec('BEGIN');
    try {
      migration.up(db);
      db.prepare(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
      ).run(migration.version, migration.name, new Date().toISOString());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}
