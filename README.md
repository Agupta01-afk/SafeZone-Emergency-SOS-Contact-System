# SafeZone — Emergency SOS Contact System

SafeZone is a full-stack React, Vite, Tailwind CSS, Express, and SQLite emergency contact and SOS alert platform designed for college students living away from home. All user accounts, emergency contacts, safety preferences, password recovery tokens, and SOS alert delivery logs are stored in a local SQLite database (`data/safezone.db`) with strict per-user ownership checks.

## Features

- **Account Security & Recovery (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/admin-recovery`)**:
  - Salted `scrypt` password hashing, SHA-256 session/token hashing, `HttpOnly` session cookies, CSRF origin/header validation, and SQLite-backed rate limiting.
  - Three working recovery paths that preserve all account data:
    1. **Transactional Email Reset** (when `RESEND_API_KEY` or `SMTP_HOST` is configured on the server; shows an honest unconfigured notice otherwise).
    2. **Personal Recovery Key** (single-use 24-character key generated at registration, scrypt-hashed, rotatable in Profile).
    3. **Administrator Recovery Console** (`/admin-recovery`, authenticates with `ADMIN_RECOVERY_SECRET` or a first-run claimed administrator passcode to issue single-use 30-minute reset links without exposing user contacts, drafts, or location history).
- **Emergency Contacts (`/contacts`)**:
  - Add, edit, reorder (`sort_order`), search, filter by priority, and confirm deletion.
  - Stores name, relationship, country code, E.164 phone validation (`libphonenumber-js`), optional email, notification preference (`sms`, `email`, `both`, `manual_only`), and priority, with duplicate detection.
- **SOS Alert & Message Center (`/sos-preview`)**:
  - Upfront disclosure of server delivery capabilities (`SMS`, `Email`, no push notifications, and no automated 911/112 connection).
  - **Live Delivery Mode** and **Isolated Test Mode** (simulation only; clearly labeled and never contacts real people).
  - Optional location sharing with upfront permission notice before calling browser Geolocation, plus manual landmark entry or location omission.
  - Deliberate review modal -> **5-second cancel window** -> idempotent server dispatch -> per-recipient status (`delivered`, `simulated`, `failed`, `unavailable`, `cancelled`), automatic transient retries, **Retry Failed**, and manual `tel:`, `sms:`, `wa.me`, and clipboard fallbacks.
- **Profile, Export & Privacy (`/profile`, `/privacy`, `/help`)**:
  - Update display name, change email with current-password check + 6-digit email verification code, change password with current-password verification, export all user data as JSON, clear stored location snapshots, or permanently delete your account.

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. SafeZone automatically initializes and runs numbered SQLite migrations (`schema_migrations`) in `data/safezone.db` on server startup.

### Server Environment Variables (Optional)

Configure these on the server (see `.env.example`; never prefix secret variables with `VITE_`):

- `APP_URL`: Public base URL used inside password reset links.
- `ADMIN_RECOVERY_SECRET`: Passcode for `/admin-recovery` (recommended for production).
- **Email Provider** (Resend or SMTP, used for password resets, email change verification codes, and Email SOS alerts):
  - Resend: `RESEND_API_KEY`, `EMAIL_FROM`
  - SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- **SMS Provider** (Twilio, used for server-side SMS SOS alerts):
  - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
- `SAFEZONE_MOCK_PROVIDERS`: Set to `true` **only** in automated tests/staging to capture simulated external provider deliveries in `/api/testing/mock-outbox` without sending real SMS or emails.

## Build, Verification & Testing

```bash
# Run unit tests (phone normalization, password policy, validation, SOS formatting)
npx tsx --test src/utils/safezoneLogic.test.ts

# Typecheck & lint
npm run lint

# Build frontend & start production server
npm run build
NODE_ENV=production npm start
```
