# IronPulse — Workout Management & Progress Analytics

Full-stack workout planning, live gym logging, and strength progression analytics platform built with **Next.js 16 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Recharts**, **Drizzle ORM**, and **PostgreSQL** (**Neon** in production / **PGlite** for zero-config local development).

## Core Capabilities

- **Workout Plan Builder & Versioning (`/plans`)**: Create unlimited splits (Full Body, Upper/Lower, PPL, Custom) with training/rest days, rep ranges, optional per-set targets, plan duplication, and immutable plan versioning (`v1`, `v2`, ...) so edits never alter completed workout history.
- **Central Exercise Library (`/exercises`)**: Search and filter by muscle group, equipment, movement pattern, and favorites. Includes muscle-head emphasis descriptors, custom exercise creation, and individual exercise progression charts (`/exercises/[id]`).
- **Live Workout Execution (`/workout`)**: Snapshot-isolated workout sessions with empty starting inputs, previous-session comparison, autosave, idempotent retries, non-blocking rest timer with audio chime, and automatic Personal Record detection.
- **Workout History (`/history`)**: Chronological session viewer with filters, inline historical set editing (with audit timestamps and PR recalculation), and side-by-side session comparison.
- **Analytics & Reports (`/analytics`)**: Daily, Weekly, Monthly, Yearly, and Custom date-range aggregations for training volume, session frequency, Epley estimated 1RM, and transparent direct vs. indirect muscle-group sets.
- **Personal Records (`/records`) & Body Measurements (`/measurements`)**: Deterministic PR tracking across 5 record types plus bodyweight and circumference trends.

## Initial Seed Data

On first boot, the database automatically initializes tables, muscle-group taxonomy, 26 core exercises, and a demo account (`demo@ironpulse.app` / `Workout123!`) pre-loaded with the **4-Day Upper/Lower — Strength + Size** plan and 4 weeks of training data.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000` and click **One-Click Demo Workspace** (or register a new account).

- **Local PostgreSQL (Zero Config)**: When `DATABASE_URL` is unset, IronPulse runs embedded PostgreSQL via `@electric-sql/pglite` persisted in `.pglite-data/`.
- **Neon PostgreSQL**: Copy `.env.example` to `.env.local` and set `DATABASE_URL` to your Neon connection string.

## Deploying to Vercel + Neon

1. Create a Neon PostgreSQL database and copy its connection string.
2. Push this repository to GitHub and import it into Vercel.
3. Add Vercel Environment Variables:
   - `DATABASE_URL` = your Neon connection string
   - `JWT_ACCESS_SECRET` = strong random secret
   - `JWT_REFRESH_SECRET` = strong random secret
4. Deploy — tables and reference seed data initialize automatically on first request, or push schema directly with `npm run db:push`.

## Testing

```bash
npm run typecheck
npm test
npm run build
```

## Android APK (Mobile App)

IronPulse includes a **Capacitor Android project (`android/`)** and a pre-built **`IronPulse-app.apk`** in the project root.

### Installing & Using on Your Android Phone

1. Copy **`IronPulse-app.apk`** to your Android phone and install it (enable *"Install from unknown sources"* if prompted).
2. On first launch, enter your backend URL:
   - **Deployed on Vercel (Recommended for gym / cellular use)**: Enter your `https://your-app.vercel.app` URL.
   - **Local Wi-Fi Testing (Home PC)**: Start the server bound to your LAN interface (`npm run dev:mobile` or `npm run start:mobile`) and enter `http://<YOUR-PC-IP>:3000` (e.g. `http://192.168.1.22:3000`).
3. The app checks `/api/v1/health`, saves your URL, and auto-launches directly into IronPulse on future opens.

### Rebuilding the APK

```bash
npm run cap:sync
cd android
./gradlew assembleDebug
```
The compiled APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.
