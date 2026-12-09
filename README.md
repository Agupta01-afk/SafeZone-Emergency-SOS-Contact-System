# SafeZone — Emergency SOS Contact System

SafeZone is a responsive React, Vite, Tailwind CSS, Express, and SQLite safety dashboard built for college students living away from home to manage emergency contacts, save SOS message drafts, and review personal safety preferences—with no external database or third-party project required.

## Features

- **Built-In Student Authentication (`/login`, `/register`, `/profile`)**: Instant email/password registration, sign-in, session persistence via secure `HttpOnly` cookies, password changes in Profile, and protected dashboard routes.
- **SOS Home Dashboard (`/`)**: Student welcome banner, circular Emergency SOS trigger with confirmation modal, quick-call `tel:` shortcuts, live emergency contact & saved draft counts, profile completion status, and safety setup summary.
- **Emergency Contacts (`/contacts`)**: Full CRUD (`contacts` table scoped by authenticated user) with priority filtering (`High`, `Medium`, `Low`), search, validation, and duplicate detection.
- **SOS Message Preview (`/sos-preview`)**: Generate and edit emergency message drafts with situation details, user-initiated browser Geolocation API or manual location entry, live timestamp, saved SOS draft history (`sos_drafts` table) with copy/load/delete, and explicit copy/SMS/call actions. SafeZone never sends messages or contacts emergency services automatically.
- **Profile & Account (`/profile`)**: View account details, update `display_name`, change password, and sign out securely.
- **Safety Setup (`/setup`)**: Configure safety preferences, default emergency contacts, optional campus/phone info, and contact priorities (`safety_settings` table).
- **Help & Support (`/help`)**: Safety workflow guide and emergency communication disclaimers.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Data is stored automatically in `data/safezone.db` (SQLite) without needing any external API keys or project setup.

### Build, Production Start, Lint, and Unit Tests

```bash
npm run build
NODE_ENV=production npm start
npm run lint
npx tsx --test src/utils/safezoneLogic.test.ts
```
