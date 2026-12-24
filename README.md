# PoolPay

Automated committee (ROSCA / BC) ledger and WhatsApp receipt-verification bot built for Pakistani homemakers, office admins, and shopkeepers running 10–30 member monthly savings pools.

When a member sends a screenshot of a Raast, JazzCash, Easypaisa, or bank transfer, PoolPay extracts the amount, payment rail, sender, date, and reference TID using multimodal OCR, checks for mismatches and duplicate transaction IDs, updates a live read-only ledger link, and prepares monthly late-payer reminders in English or Roman Urdu.

## Core Features

- **Live Committee Ledger**: Track monthly pool value, collected funds, pending/flagged counts, and the active cycle payout recipient with instant search and status filtering (`All`, `Paid`, `Pending`, `Flagged`).
- **WhatsApp Bot Simulator with Real OCR**: Test real transfer screenshots (or generate realistic Raast, JazzCash, Easypaisa, wrong-amount, and duplicate-TID PNGs in the browser) through the server-side `POST /api/verify-receipt` Gemini Vision pipeline.
- **Shareable Read-Only Member Link (`?ledger=<shareCode>`)**: Every committee mirrors a sanitized, phone-masked snapshot to Firestore so group members can verify payments and payout turns without downloading an app or signing in.
- **5th-of-Month Reminders (English & Roman Urdu)**: Configure the monthly reminder day, message tone (`Polite` or `Firm`), and language (`English` or `Roman Urdu`), then dispatch formatted @mention nudges with the live ledger URL.
- **Payout Rotation & Disbursements**: Reorder upcoming turns, mark lump-sum payouts as disbursed with transfer references, and review illustrative payout-month savings placement examples.
- **Multi-Committee & Pricing Structure**: Manage multiple pools under one Google account. Groups with fewer than 10 members run on the Free tier; pools with 10+ members map to the flat PKR 500/month Pro tier.

## Architecture Overview

```text
Browser Client (React 19 + Vite + Tailwind v4)
  ├── Organizer Workspace (Google Sign-In required)
  │     ├── Ledger Overview
  │     ├── WhatsApp Bot Simulator + OCR Extraction Inspector
  │     ├── Payout Rotation & Disbursements
  │     ├── Nudges & Rules (English / Roman Urdu)
  │     └── Committees & Plans
  └── Public Ledger View (?ledger=<shareCode>, read-only, no login)
          │                                       │
          ▼                                       ▼
Firebase Firestore & Auth              Express Server (server.ts)
  ├── committees/{committeeId}           ├── POST /api/verify-receipt
  │     ├── members/{memberId}           │     (Gemini Vision structured OCR)
  │     ├── payments/{paymentId}         └── GET  /api/health
  │     └── messages/{messageId}
  └── publicLedgers/{shareCode}
        (masked, read-only mirror)
```

For full data flow details, Firestore schemas, and design tokens, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide icons
- **Backend**: Express 4 running with `tsx` (serves `/api/*` and mounts Vite middleware in development)
- **Receipt OCR**: `@google/genai` server-side via `ai.interactions.create` (`gemini-helium`, structured JSON output, `store: false`)
- **Database & Auth**: Firebase Firestore (Enterprise edition) + Google Sign-In via Firebase Auth
- **Rules Linting**: ESLint + `@firebase/eslint-plugin-security-rules`

## Local Setup

### Prerequisites

- Node.js 22+
- A Gemini API key (`GEMINI_API_KEY`)
- A Firebase project configured in `firebase-applet-config.json` with Google Sign-In and Firestore enabled

### Installation

```bash
npm install
cp .env.example .env
```

Set `GEMINI_API_KEY` (and optional `APP_URL`) in `.env`. Never commit `.env` or expose `GEMINI_API_KEY` in client code.

### Running the App

```bash
# Development (Express API + Vite middleware on port 3000)
npm run dev

# Production build
npm run build

# Start production server
NODE_ENV=production npm start
```

### Verification Commands

```bash
# TypeScript check
npm run lint

# Firestore security rules lint
npx eslint firestore.rules

# Production client bundle
npm run build
```

## API Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns server status and whether `GEMINI_API_KEY` is configured (`{ status, ocrConfigured }`). |
| `POST` | `/api/verify-receipt` | Accepts `{ imageBase64, mimeType, expectedAmountPkr, existingTransactionIds, memberName }` and returns structured OCR extraction, deterministic duplicate/mismatch flags, and `verificationStatus` (`verified` \| `flagged` \| `rejected`). |

## Project Structure

```text
├── server.ts                       # Express backend + Gemini OCR proxy + Vite mount
├── firebase-blueprint.json         # Schema IR for Firestore entities and paths
├── firestore.rules                 # Deployed hardened Firestore security rules
├── security_spec.md                # Security invariants & adversarial test matrix
├── eslint.config.js                # ESLint config for Firestore rules
├── index.html                      # HTML entry + Google Fonts (Plus Jakarta Sans, JetBrains Mono)
└── src/
    ├── App.tsx                     # Root shell, auth gate, routing (?ledger=...), view state
    ├── index.css                   # Tailwind v4 theme tokens (warm ledger palette)
    ├── types/poolpay.ts            # TypeScript interfaces synced with blueprint
    ├── lib/
    │   ├── firebase.ts             # Firebase SDK init, connection check, error helper
    │   ├── firestoreService.ts     # CRUD, sample seeding, public ledger mirroring
    │   ├── format.ts               # PKR formatting, phone masking, share code helpers
    │   ├── sampleReceipts.ts       # Canvas PNG generator for live OCR testing
    │   └── whatsappTemplates.ts    # English & Roman Urdu WhatsApp message builders
    └── components/
        ├── LedgerOverview.tsx      # KPI strip, filterable table, inspection modal
        ├── WhatsAppSimulator.tsx   # Interactive group chat + OCR Extraction Inspector
        ├── PayoutRotation.tsx      # Turn calendar, swaps, disbursement logging
        ├── NudgeRules.tsx          # Monthly schedule, tone/language config, preview
        ├── CommitteesAndPlans.tsx  # Switcher, create wizard, Free vs Pro tier table
        ├── PublicLedgerView.tsx    # Read-only zero-login view for WhatsApp members
        ├── ShareModal.tsx          # Copyable live URL and WhatsApp announcement
        └── ErrorBoundary.tsx       # Graceful error boundary with Firestore error parsing
```

## Security & Privacy

- Receipt images are analyzed transiently with `store: false` and are **not** stored as base64 blobs in Firestore.
- Full phone numbers reside exclusively in organizer-owned subcollections; public shared snapshots store masked phone numbers only.
- `/publicLedgers/{shareCode}` permits single-document `get` by exact share code and explicitly denies `list` queries to prevent scraping.
- See [SECURITY.md](./SECURITY.md) before deploying to production.

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System architecture, data model, OCR verification flow, and design system.
- [SECURITY.md](./SECURITY.md) — Threat model, Firestore rule invariants, and responsible disclosure.
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Development workflow, checks, and contribution guidelines.
- [security_spec.md](./security_spec.md) — Firestore security invariants and adversarial payload matrix.

## Roadmap

- Live Meta WhatsApp Business Cloud API webhook adapter alongside the in-app simulator.
- Automated scheduled Cloud Function/cron trigger for monthly 5th-of-month reminders.
- Exportable CSV/PDF cycle settlement reports for organizers.
- Multi-organizer co-admin role support.

## License

Apache-2.0
