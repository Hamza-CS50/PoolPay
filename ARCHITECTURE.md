# Architecture

This document outlines how PoolPay processes payment screenshots, persists committee records, serves zero-login member ledgers, and maintains its visual design system.

## High-Level Topology

PoolPay is a full-stack TypeScript application served from a single Express process (`server.ts`):

- **Development**: Express serves `/api/*` endpoints and mounts Vite in middleware mode on port `3000`.
- **Production**: Express serves `/api/*` and static assets compiled into `dist/`, with SPA fallback to `dist/index.html`.
- **Persistence & Identity**: The browser communicates directly with Firebase Firestore (using `firebase-applet-config.json` with an explicit `firestoreDatabaseId`) and Google Sign-In via Firebase Auth.
- **OCR Proxy**: All receipt images go through Express (`POST /api/verify-receipt`) so `GEMINI_API_KEY` remains strictly server-side.

## Receipt OCR Verification Flow

1. A user uploads a real PNG/JPG/WebP screenshot in `WhatsAppSimulator` or generates a test PNG via `src/lib/sampleReceipts.ts` (HTML Canvas).
2. The client sends a JSON payload to `POST /api/verify-receipt`:
   - `imageBase64` (data URL or raw base64, capped server-side)
   - `mimeType` (`image/png`, `image/jpeg`, or `image/webp`)
   - `expectedAmountPkr` (the committee's monthly contribution)
   - `existingTransactionIds` (non-rejected reference IDs already logged)
   - `memberName` (context label only)
3. The server invokes Gemini Vision (`gemini-helium`) via `@google/genai` `ai.interactions.create` with:
   - `store: false` (no server-side input retention)
   - `generation_config: { thinking_level: 'low' }`
   - Strict JSON Schema `response_format` enforcing typed fields (`isPaymentReceipt`, `provider`, `amountPkr`, `senderName`, `receiverName`, `transactionId`, `dateText`, `transferStatus`, `confidence`, `flags`, `summary`).
4. The server applies deterministic post-OCR verification checks:
   - Adds `non_receipt` if `isPaymentReceipt === false`
   - Adds `pending_status` / `failed_status` based on transfer state
   - Adds `missing_tid` if the reference ID is blank
   - Adds `duplicate_tid` if the normalized TID matches an existing entry
   - Adds `amount_mismatch` if `|amountPkr - expectedAmountPkr| >= 1`
   - Computes final `verificationStatus`: `rejected`, `flagged`, or `verified`
5. The client atomically writes the `PaymentRecord`, the member chat message, and the localized (`en` or `roman_ur`) bot reply message in a Firestore `writeBatch`, then refreshes the sanitized `publicLedgers/{shareCode}` mirror.

## Firestore Data Model

All collections match `firebase-blueprint.json` and `firestore.rules`.

### `/committees/{committeeId}`
Organizer-owned committee record holding `ownerId`, `name`, `description`, `currency` (`PKR`), `monthlyAmount`, `totalCycles`, `currentCycle`, `startDate`, `nudgeDay`, `nudgeLanguage` (`en` | `roman_ur`), `nudgeTone` (`polite` | `firm`), `shareCode`, `memberCount`, `planTier` (`free` | `pro`), `lastNudgeAt`, `createdAt`, and `updatedAt`.

### `/committees/{committeeId}/members/{memberId}`
Committee participant roster including organizer-only `fullPhone`, masked display phone (`maskedPhone`), `payoutTurn`, `payoutDisbursed`, `payoutReference`, `preferredRail`, and optional `avatarUrl`.

### `/committees/{committeeId}/payments/{paymentId}`
Structured OCR and manual contribution records tied to `memberId` and `cycleNumber`. Stores extracted metadata and warning `flags` (`<= 10` strings) — never raw receipt images.

### `/committees/{committeeId}/messages/{messageId}`
Simulated WhatsApp group conversation items (`member`, `bot`, or `organizer`) with optional linked payment metadata and language tag.

### `/publicLedgers/{shareCode}`
Compact, sanitized read-only mirror containing aggregate cycle totals and a masked `rosterSummary` array (`<= 50` entries). Allows unauthenticated `get` by exact `shareCode` only; `list` queries are forbidden.

## Query & Index Strategy

To avoid requiring manual composite indexes on freshly provisioned Firestore databases, queries filter on ownership (`where('ownerId', '==', uid)` and `committeeId` for subcollections) with explicit `limit(...)` bounds (`25` committees, `50` members, `120` payments, `80` messages) and sort deterministically on the client.

## Public Ledger Routing

On boot, `src/App.tsx` checks `window.location.search` for `?ledger=<shareCode>`. When present, it renders `PublicLedgerView` immediately without triggering Google Sign-In or touching private `/committees/*` collections.

## Design System

PoolPay uses a flat, daylight cash-ledger aesthetic:

- **Background surface**: Warm ledger paper (`#F7F5F0`)
- **Card surface**: Crisp white (`#FFFFFF`) bounded by 1px `#E5E0D5` hairline rules (no nested cards or drop-shadow clutter)
- **Ink**: Espresso charcoal (`#1C1917`) with muted stone secondary ink (`#57534E` / `#78716C`)
- **Accent**: Deep emerald (`#047857`, hover `#065F46`) for primary actions and verified states
- **Semantic states** (always paired with text labels and icons): Verified `#047857`, Pending `#B45309`, Flagged/Error `#B91C1C`
- **Typography** (strictly 2 families): `Plus Jakarta Sans` for headings and UI prose, `JetBrains Mono` (`tabular-nums`) for PKR amounts, reference IDs, and cycle dates
