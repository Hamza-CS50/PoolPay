# Contributing to PoolPay

Thank you for helping improve PoolPay.

## Local Development

```bash
npm install
cp .env.example .env
# Add GEMINI_API_KEY in .env
npm run dev
```

The server listens on `http://localhost:3000`, serving Express API routes alongside Vite.

## Required Checks Before Opening a PR

Run all three checks and confirm they pass with zero errors:

```bash
npm run lint
npx eslint firestore.rules
npm run build
```

## Guidelines

### Code & Data Integrity
- Keep `src/types/poolpay.ts`, `firebase-blueprint.json`, and `firestore.rules` in sync whenever adding or changing document fields.
- Never store raw base64 screenshots or unmasked PII inside `/publicLedgers/{shareCode}`.
- Route all Firestore errors through `handleFirestoreError` from `src/lib/firebase.ts`.
- Keep all Gemini SDK calls inside `server.ts`; never import `@google/genai` inside `src/`.

### Design Consistency
- Stick to the warm ledger palette (`#F7F5F0` canvas, `#1C1917` ink, `#047857` accent, `#E5E0D5` 1px hairline borders).
- Use strictly two font families: `Plus Jakarta Sans` and `JetBrains Mono` (`tabular-nums` on all PKR figures, dates, and reference TIDs).
- Avoid nested bordered cards, drop shadows, pill badges on static metadata, decorative pulsing dots, and marketing buzzwords.
- Always pair status colors with explicit text labels or icons.

### Pull Requests
- Keep changes focused on a single feature or fix.
- Update relevant documentation (`README.md`, `ARCHITECTURE.md`, `SECURITY.md`) when altering endpoints, schemas, or setup steps.
- Never commit `.env` files, API keys, or real personal transfer screenshots.
