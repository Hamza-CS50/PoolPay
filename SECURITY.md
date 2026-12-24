# Security Policy

## Security Controls

PoolPay enforces defense-in-depth across client, server, and database layers:

- **Server-Only API Credentials**: `GEMINI_API_KEY` is read solely inside `server.ts` via `process.env.GEMINI_API_KEY` and is never bundled into the browser client.
- **Transient Receipt OCR**: Calls to Gemini Vision set `store: false` so uploaded screenshots are not retained server-side. Raw image base64 payloads are never written to Firestore.
- **Verified Organizer Auth**: All Firestore writes require `request.auth != null` and `request.auth.token.email_verified == true`. Ownership (`ownerId == request.auth.uid`) is immutable after creation.
- **PII Isolation**: Full member phone numbers (`fullPhone`) exist only inside `/committees/{committeeId}/members/{memberId}`, readable solely by the committee owner. Shareable `/publicLedgers/{shareCode}` snapshots omit `fullPhone` and expose only masked numbers (`+92 ••• 1234`).
- **No Share-Code Enumeration**: `/publicLedgers/{shareCode}` permits single-document `get` by exact valid `shareCode` and sets `allow list: if false;`.
- **Schema & Size Enforcement**: Every Firestore write validates exact allowed/required keys (`hasAll` / `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string/array size limits, regex-hardened document IDs, and server-enforced timestamps (`request.time`).
- **Automated Rules Linting**: `firestore.rules` is checked via `@firebase/eslint-plugin-security-rules` (`npx eslint firestore.rules`).

See [security_spec.md](./security_spec.md) for the data invariants and adversarial payload matrix.

## Before Broad Production Deployment

1. Review `firestore.rules` carefully and tighten any collection bounds or rate-limiting rules for your organization.
2. Add server-side request authentication and rate limiting on `POST /api/verify-receipt` if exposing the server publicly beyond trusted environments.
3. Configure proper environment secrets in your hosting platform rather than storing keys in source control.
4. Confirm Firebase App Check and billing budget alerts are enabled on your Firebase / Google Cloud project.

## Reporting a Vulnerability

If you discover a security issue, please do not open a public issue with exploit details. Report it privately to the repository maintainer with steps to reproduce, affected path or endpoint, and potential impact.
