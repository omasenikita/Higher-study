# Higher.Study Security Specification (Payload-First TDD)

## 1. Data Invariants
1. Every document ID must satisfy `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, length ≤ 128).
2. Admin access is strictly verified via `email_verified == true && email == 'nainashahane013@gmail.com'` OR existence of `/admins/{request.auth.uid}`. Never trust client claims.
3. Counsellors can ONLY read/list/create/update their own sessions (`counsellorUid == request.auth.uid`) and their own counsellor record (`uid == request.auth.uid` or verified matching `email`).
4. Counsellors cannot elevate their `role`, reactivate an `inactive` account, modify `totalSessions` or `averageScore` unfairly, or read another counsellor's PII (`email`, `phone`) or reports.
5. Once a session reaches `status: 'evaluated'`, counsellors cannot alter its transcript, scores, or report (terminal state locking; only Admin override).
6. All timestamps (`createdAt`, `updatedAt`) are strictly verified against `request.time`.
7. Arrays (`assignedLanguages`, `transcript`, `coveredDomains`) are strictly bounded with explicit `.size()` checks.
8. Every string field has a strict `.size()` upper bound to prevent storage/quota abuse.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Spoof**: Sign in with `email: 'nainashahane013@gmail.com'` and `email_verified: false` attempting `list /sessions`. Expected: `PERMISSION_DENIED`.
2. **Self-Assigned Admin**: Counsellor attempts `create /admins/{uid}`. Expected: `PERMISSION_DENIED`.
3. **Cross-Counsellor Session Read**: Counsellor A calls `get /sessions/{sessionOfB}`. Expected: `PERMISSION_DENIED`.
4. **Blanket Session Scrape**: Counsellor A calls unfiltered `list /sessions`. Expected: `PERMISSION_DENIED`.
5. **Cross-Counsellor PII Leak**: Counsellor A calls `get /counsellors/{counsellorB}`. Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Counsellor creates session with extra field `{ isVerified: true }`. Expected: `PERMISSION_DENIED`.
7. **Privilege Self-Reactivation**: Inactive counsellor updates own profile `{ status: 'active' }`. Expected: `PERMISSION_DENIED`.
8. **Evaluated Session Tampering**: Counsellor attempts to overwrite `totalScore: 100` after `status == 'evaluated'`. Expected: `PERMISSION_DENIED`.
9. **ID Poisoning**: Creating session at `/sessions/<1500-char-junk-id>`. Expected: `PERMISSION_DENIED`.
10. **Unbounded Transcript Overflow**: Sending `transcript` with 200 entries. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning**: Updating `durationSeconds` to a string `"9999"` or `totalScore: 150`. Expected: `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Creating session with `createdAt` set to a forged past date instead of `request.time`. Expected: `PERMISSION_DENIED`.
