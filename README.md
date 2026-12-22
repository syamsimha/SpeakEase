# SpeakEase — Your Voice, Your Way

**SpeakEase** is an offline-first, accessible Augmentative and Alternative Communication (AAC) web application designed for people with speech and communication disabilities, paired with an optional caregiver emergency escalation backend.

---

## Overview

SpeakEase enables users with limited digital literacy or speech difficulties to communicate everyday needs quickly using:
- **Symbol-based and text-based communication boards** across 10 core categories (+ caregiver-defined custom categories).
- **One-Tap Communication** with prominent message display and browser **Text-to-Speech (`SpeechSynthesis`)** plus visible text fallback when audio is unavailable.
- **Deterministic Sentence Builder** with English and Telugu phrase templates, token reordering, and manual editing.
- **Favorites, My Phrases, and Recent Communication** persisted locally in **IndexedDB** (`speakease-db` v2).
- **Caregiver Customization** for bilingual (English & Telugu) custom items, custom categories, and hiding/reordering default board items.
- **Emergency Communication & 4-Member Caregiver Network** with GPS/manual location sharing, offline emergency phrases, and optional server-side escalation (Exotel + MSG91 + Firebase) when configured.

---

## Architecture

```text
SpeakEase/
├── src/                        # React 19 + TypeScript + Tailwind CSS v4 frontend
│   ├── components/             # Reusable UI, EmergencyModal, SpeechBanner, CaregiverNetworkSection, SetupWizard
│   ├── context/                # AppContext & useApp (state, IndexedDB sync, accessibility attributes)
│   ├── data/                   # 10 default categories, board items, default phrases, EN/TE translations
│   ├── hooks/                  # useOnlineStatus, useSpeech
│   ├── layouts/                # MainLayout (skip link, header, responsive top/bottom nav)
│   ├── pages/                  # Welcome, Home, Board, SentenceBuilder, Favorites, Phrases, Caregiver, EmergencyDashboard, AdminIntegrations, Settings
│   ├── services/               # IndexedDB storage (idb), SpeechSynthesis, deterministic sentence builder, integration/emergency API clients
│   └── test/                   # Vitest + React Testing Library test suite
├── api/                        # Vercel Serverless Functions (health, public-config, admin-config, emergency-escalate, emergency-alert, exotel-webhook)
├── server/                     # Server-only modules (AES-256-GCM secretStore, adminAuth, escalationEngine, exotelService, msg91Service, firebaseAdminRest, auditLog)
├── public/                     # PWA manifest, Service Worker (sw.js), SVG & PNG icons (192x192, 512x512)
├── firebase.json               # Firestore rules & indexes config
├── firestore.rules             # Cloud Firestore security rules
├── firestore.indexes.json      # Cloud Firestore composite indexes
└── vercel.json                 # Vercel SPA rewrites
```

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router v7, Lucide React
- **Local Persistence & Offline:** IndexedDB (`idb`), custom Service Worker (`public/sw.js`), Web App Manifest
- **Speech:** Browser Web Speech API (`SpeechSynthesis`) with visible-text fallback
- **Backend (Optional / Emergency Escalation):** Vercel Serverless Functions (`api/*`), Node.js `crypto` (HMAC-SHA256 admin sessions & AES-256-GCM local secret store)
- **External Integrations (Optional, Server-Only):** Firebase (Auth & Cloud Firestore), Exotel (outbound calling & webhook), MSG91 (Indian DLT SMS), Google Maps (optional; GPS links work without a key)
- **Testing & Linting:** Vitest, React Testing Library, `fake-indexeddb`, ESLint

---

## Prerequisites

- **Node.js** `>= 20` (verified on `v24.20.0`)
- **npm** `>= 10` (verified on `11.19.0`)
- **Optional accounts** (only needed if enabling live emergency calling/SMS/cloud sync):
  - Firebase project (Authentication + Cloud Firestore)
  - Exotel account (SID, API Key/Token, verified ExoPhone)
  - MSG91 account (Auth Key, DLT Sender ID, Template ID)
  - Vercel account for serverless deployment

---

## Installation & Local Execution

1. **Install dependencies:**
   ```bash
   npm ci
   ```
   *(If `node_modules` is already up to date, you can skip reinstalling.)*

2. **Configure environment variables:**
   Copy `.env.example` to `.env` (already gitignored):
   ```bash
   cp .env.example .env
   ```
   Leave optional integration values blank if you only want offline AAC + local simulation mode.

3. **Start the local development server (includes `/api/*` middleware):**
   ```bash
   npm run dev
   ```

4. **Preview the production build locally (static + PWA):**
   ```bash
   npm run build
   npm run preview
   ```

---

## Environment Configuration

All sensitive credentials are **server-only** (never prefix secrets with `VITE_`). See `.env.example` for the full template:

| Variable | Purpose | Required For |
| :--- | :--- | :--- |
| `SPEAKEASE_MASTER_KEY` | 32-byte hex key for AES-256-GCM encrypted local secret store | Admin Integration Manager (`server/secretStore.ts`) |
| `SPEAKEASE_ADMIN_PASSWORD` | Minimum 8-char password for admin login (`/api/admin-config`) | Admin Integration Manager |
| `SPEAKEASE_ADMIN_EMAILS` / `SPEAKEASE_ADMIN_UIDS` | Optional comma-separated Firebase admin allowlist | Firebase Admin auth mode |
| `SPEAKEASE_PRODUCTION_MODE` | Set `true` only after live validations pass (`false` keeps escalation in safe test/simulation mode) | Live Exotel/MSG91 dispatch |
| `PUBLIC_APP_BASE_URL` | Public HTTPS URL for Exotel webhook callbacks | Exotel live callbacks |
| `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID` | Public Firebase Web config served via `/api/public-config` | Firebase Auth / Firestore |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Server-only Firebase service account JSON | Backend Firestore writes & audit logs |
| `EXOTEL_ACCOUNT_SID`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, `EXOTEL_CALLER_ID`, `EXOTEL_APP_URL`, `EXOTEL_SUBDOMAIN`, `EXOTEL_WEBHOOK_SECRET` | Exotel outbound calling & signed webhook verification | Automated sequential calling |
| `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_TEMPLATE_ID` | MSG91 DLT SMS dispatch | Automated SMS alerts |
| `GOOGLE_MAPS_API_KEY` | Optional Maps API key (standard GPS links work without a key) | Optional enhanced maps |

---

## Integration Setup (Optional)

### Firebase Setup
1. Create a Firebase project in the Firebase Console and enable **Authentication** and **Cloud Firestore**.
2. Deploy security rules and indexes using `firebase.json`, `firestore.rules`, and `firestore.indexes.json` (`firebase deploy --only firestore`).
3. Add `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID`, and server-only `FIREBASE_SERVICE_ACCOUNT_JSON` to `.env` (or Vercel Environment Variables).

### Exotel Setup
1. Obtain your `EXOTEL_ACCOUNT_SID`, `EXOTEL_API_KEY`, `EXOTEL_API_TOKEN`, and verified `EXOTEL_CALLER_ID` (ExoPhone) from the Exotel Dashboard.
2. Generate a webhook secret: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`.
3. Set `PUBLIC_APP_BASE_URL` to your HTTPS deployment URL so `/api/exotel-webhook` can receive signed call status callbacks.

### MSG91 Setup
1. Register your DLT Sender ID and emergency alert template in MSG91.
2. Set `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, and `MSG91_TEMPLATE_ID` in `.env` or Vercel.

---

## Testing, Linting & Production Build

```bash
# Run ESLint (0 errors, 0 warnings expected)
npm run lint

# Run Vitest unit & integration suite (40 tests across 8 files)
npm test

# TypeScript check + Vite production bundle
npm run build
```

---

## Vercel Deployment

1. Push your repository to GitHub (`.env` is excluded by `.gitignore`).
2. Import the repository in **Vercel** (`vercel.json` is preconfigured for SPA routing and `/api/*` serverless functions).
3. Add all required server-side environment variables in **Vercel Project Settings → Environment Variables**.
4. Deploy and verify `/api/health` and `/api/public-config`.

---

## Known Limitations

- **External Integrations Require Credentials:** Without Firebase, Exotel, and MSG91 credentials in `.env` / Vercel, the backend safely runs in unconfigured / `test-simulation` mode and does **not** place real calls or send real SMS.
- **Telugu Speech Synthesis:** Browser `SpeechSynthesis` for Telugu depends on a `te-IN` voice being installed on the user's OS/browser; when unavailable, SpeakEase displays a clear alert and keeps the written message visible.
- **Offline Scope:** Core AAC boards, Sentence Builder, Favorites, My Phrases, and offline emergency phrases work without internet via Service Worker + IndexedDB, whereas server-side emergency calling/SMS requires network connectivity.
