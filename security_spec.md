# Security Specification — Petal

## Data Invariants
1. **Hardcoded Two-Email Gate**: Only verified Google accounts matching `ferdousij861@gmail.com` (owner) or `sworgokhan.design@gmail.com` (viewer) may read wellness data.
2. **Owner-Only Mutations**: Only verified `ferdousij861@gmail.com` may create, update, or delete `/cycles`, `/dailyLogs`, `/goals`, and `/insights`.
3. **Read-Only Viewer**: Verified `sworgokhan.design@gmail.com` can read all wellness collections but receives `PERMISSION_DENIED` on every write/delete.
4. **Locked Config Path**: `/config/{configId}` (including `/config/access`) denies all reads and writes for every user; no account can create or modify access settings from the app.
5. **No Blanket Reads or Email Spoofing**: Every email check mandates `request.auth.token.email_verified == true`.
6. **Immutable Ownership & Timestamps**: `ownerUid`, `createdAt`, and `date` cannot be altered on update; `createdAt`/`updatedAt` must equal `request.time`.
7. **Zero PII to AI**: The `/api/insights/analyze` endpoint accepts strictly numeric/categorical anonymized cycle metrics, verifies the caller's Firebase ID token, and allows only the two verified emails (`ALLOWED_OWNER_EMAIL` / `ALLOWED_VIEWER_EMAIL`, defaulting to the two hardcoded emails).

## Dirty Dozen Payloads (Must All Be Denied)
1. Unauthenticated `get /cycles/cyc_20261201`.
2. Third-party verified user `list /dailyLogs`.
3. Any user (including owner and viewer) `get` or `write /config/access`.
4. Viewer email `create /cycles/cyc_20261201`.
5. Viewer email `update /dailyLogs/2026-12-30` with `{ waterGlasses: 10, updatedAt: serverTimestamp() }`.
6. Viewer email `delete /goals/daily`.
7. Owner email with `email_verified: false` attempting `create /dailyLogs/2026-12-30`.
8. Shadow field injection on `/dailyLogs/2026-12-30` with extra `{ isAdmin: true }`.
9. Identity spoofing on `create /cycles/cyc_20261201` with `ownerUid: "someone-else"`.
10. Resource poisoning with oversized `note` (>500 chars) or invalid `dateId` (`"bad id!!"` with spaces/1.5KB string).
11. Timestamp forgery with client-provided `updatedAt` != `request.time`.
12. Value poisoning on `update /goals/daily` with `waterGlassesGoal: 999` or string `"8"`.
