# PoolPay Firestore Security Specification

## 1. Data Invariants
- Every committee belongs strictly to its authenticated, email-verified organizer (`ownerId == request.auth.uid`).
- Subcollection documents (`members`, `payments`, `messages`) carry immutable `ownerId` and `committeeId` matching their parent committee owned by the caller.
- Full member phone numbers (`fullPhone`) are strictly confined to `/committees/{committeeId}/members/{memberId}` and readable only by the organizer.
- Publicly shareable ledgers (`/publicLedgers/{shareCode}`) support `get` by exact unguessable `shareCode` only (no `list` queries) and contain masked roster summaries without PII.
- All timestamps (`createdAt`, `updatedAt`) are enforced server-side against `request.time`; `createdAt` and ownership fields are immutable after creation.

## 2. Adversarial Test Matrix ("Dirty Dozen")
1. **Cross-tenant Committee Read**: User B attempts `get` on User A's committee -> `PERMISSION_DENIED`.
2. **Owner Spoofing on Create**: User A sets `ownerId: "user_b"` on a new committee -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Create/update includes unexpected field `isVerifiedAdmin: true` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: Auth token has `email_verified: false` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Document ID contains spaces or >128 characters -> `PERMISSION_DENIED`.
6. **Public Ledger Scraping**: Unauthenticated or signed-in user attempts `list` on `/publicLedgers` -> `PERMISSION_DENIED`.
7. **Committee List Without Owner Filter**: Query attempts unscoped `list` on `/committees` -> `PERMISSION_DENIED`.
8. **Orphan Subcollection Write**: Create member referencing non-existent or foreign `committeeId` -> `PERMISSION_DENIED`.
9. **Immutable Field Tamper**: Update changes `createdAt`, `ownerId`, or `committeeId` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Create sends client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: Update sends `monthlyAmount: -500` or 1MB `summary` string -> `PERMISSION_DENIED`.
12. **Unbounded Array Attack**: Write sends `flags` array with 15 entries or `rosterSummary` with 100 entries -> `PERMISSION_DENIED`.
