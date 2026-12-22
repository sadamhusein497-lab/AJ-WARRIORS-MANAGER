# AJ WARRIOS Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: Unmatched Firestore paths deny all reads and writes.
2. **Admin Identity**: Verified email `sadam.husein497@guru.sma.belajar.id` or UID registered in `/admins/{uid}` (never client claims).
3. **Coach Identity**: Verified email registered in `/staff_roles/{emailKey}` with `status == 'Aktif'`. Coaches cannot delete main athlete records, modify club settings, or manage other coaches.
4. **Public Registration PII Isolation**: Unauthenticated parents can ONLY `create` records in `registrations`, `athlete_docs` (linked to `regId`), `number_registry` (`status == 'locked'`), and `jersey_orders` (`statusPesanan == 'Pesanan Baru'`). Public reads/lists of PII collections (`registrations`, `athletes`, `athlete_docs`, `jersey_orders`, `coaches`) are strictly forbidden.
5. **Non-PII Number Availability**: `number_registry` contains zero personal data (only `nomorPunggung`, `tahunLahir`, `status`, `refId`, `refType`, `lockedUntilMs`) so public registration dropdowns enforce the 3-year birth-year rule safely.
6. **Strict Schema & Size Enforcement**: Every entity validation helper enforces `keys().hasAll(...)`, `keys().hasOnly(...)`, primitive types, numeric bounds, and string `.size()` limits to prevent shadow fields and resource exhaustion.
7. **Deterministic Duplicate Prevention**:
   - `group_memberships/{groupId}_{athleteId}`
   - `attendance_records/{tanggal}_{groupId}_{athleteId}`
   - `tournament_participants/{tournamentId}_{athleteId}`
8. **Upload & Role Hardening**: Document IDs validated via `isValidId()` regex (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. "Dirty Dozen" Attack Payloads
1. Unauthenticated `list` on `/registrations` (PII scrape) -> `PERMISSION_DENIED`.
2. Unauthenticated `get` on `/athletes/ath_01` (PII leak) -> `PERMISSION_DENIED`.
3. Public registration with forged `status: 'Diterima'` -> `PERMISSION_DENIED`.
4. Public registration with shadow field `isAdmin: true` -> `PERMISSION_DENIED`.
5. Spoofed admin email with `email_verified: false` -> `PERMISSION_DENIED`.
6. Coach attempting `delete` on `/athletes/ath_01` -> `PERMISSION_DENIED`.
7. Coach attempting `update` on `/settings/club_config` -> `PERMISSION_DENIED`.
8. Non-admin creating `/admins/{uid}` to self-escalate -> `PERMISSION_DENIED`.
9. Public `create` on `/jersey_orders` with `statusPesanan: 'Selesai'` -> `PERMISSION_DENIED`.
10. Document ID poisoning (200-character ID with invalid symbols) -> `PERMISSION_DENIED`.
11. Unauthenticated `update` on `/number_registry/num_1` -> `PERMISSION_DENIED`.
12. Creating `/attendance_records` with invalid status `'Bolos'` or oversized string -> `PERMISSION_DENIED`.
