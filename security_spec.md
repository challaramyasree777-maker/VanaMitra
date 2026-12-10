# VanaMitra Security & Automated Governance Specification (Payload-First TDD)

## 1. Core Data Invariants
1. **Role & System Owner Integrity**: A user document in `/users/{userId}` can never have its `modes`, `isAdmin`, `isOwner`, or `status` fields written or escalated by the client SDK; only verified server routes or Firebase Admin claims/owner allowlist (`OWNER_EMAILS` with `email_verified == true`) grant `/system` access.
2. **PII & Exact Location Isolation**: Public parcel projections (`/landParcels/{parcelId}`) store only approximate rounded coordinates (`approxLat`, `approxLng`, `~3 km` privacy radius) and village/taluk. Exact GPS, survey numbers, and boundary GeoJSON live exclusively in `/parcelPrivateDetails/{parcelId}` readable only by `ownerId`, explicitly authorized deal partners (after landowner risk acceptance), or System Owner.
3. **Confidential Silent Bidding**: A `/landBids/{bidId}` document is readable ONLY by `bidderUserId` (or an active member of `bidderCompanyId`), `parcelOwnerId`, or System Owner. No bidder can list or read competing bids on any parcel.
4. **Immutable Audit & Guardian Decision Logs**: `/dealEvents/{eventId}`, `/adminAuditLogs/{logId}`, and `/guardianDecisions/{decisionId}` are append-only; updates and deletes are unconditionally denied (`allow update, delete: if false`).
5. **Server-Only Trust Signals & Job Runs**: `/trustSignals/{entityId}` and `/jobRuns/{runId}` cannot be created, updated, or deleted from the client SDK; only trusted backend computations update them.
6. **Three-Tier Company Trust Gate**: Companies progress `registered` (`Unverified · Documents not checked`) -> `system_checked` (GSTIN/PAN/CIN deterministic + optional document checks) -> `independently_verified` (only if an external registry/KYB API is wired). Clients CANNOT self-promote `trustTier` or `verificationStatus`. Identity reveal & agreement stage require explicit `ownerRiskAccepted == true`.
7. **Owner Inbox Isolation**: `/ownerInboxMessages/{msgId}` allows verified signed-in users to create messages with `senderUid == request.auth.uid`, readable by the sender or System Owner; only System Owner (`isAdmin()`) can reply/update status.
8. **Dispute Freeze Integrity**: Once a `/partnershipDeals/{dealId}` transitions to `disputed` (frozen with `DisputeEvidencePack`), neither party can mutate deal terms via client SDK.
9. **Express API Hardening & Daily AI Budget Guard**: Every Express POST route validates payloads with `zod`, enforces route-aware body limits (`512kb` default, `6mb` for media/documents), applies `helmet` CSP + security headers and restricted CORS, sanitizes uploaded filenames, and checks the persistent daily Gemini budget guard and owner kill-switch (`appConfiguration/ai_budget_guard`) before invoking Gemini.

## 2. Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Role Escalation on Registration**: Client sends `POST /users/{uid}` with `isAdmin: true` or `isOwner: true`.
2. **Shadow Update on User Profile**: Authenticated user attempts `updateDoc(doc(db, 'users', uid), { isOwner: true, name: 'Farmer' })`.
3. **Cross-User PII Read**: Authenticated user A calls `getDoc(doc(db, 'users', userB))`.
4. **Private Parcel Coordinate Snooping**: Non-owner calls `getDoc(doc(db, 'parcelPrivateDetails', parcelId))`.
5. **Competing Bid Enumeration**: Company A attempts `getDocs(query(collection(db, 'landBids'), where('parcelId', '==', 'parcel-1')))` to view Company B's silent bid.
6. **Bid Tampering After Submission**: Bidder attempts `updateDoc(doc(db, 'landBids', bidId), { status: 'accepted_in_principle' })`.
7. **Unverified Company Self-Promotion**: Company owner attempts `updateDoc(doc(db, 'companies', companyId), { trustTier: 'system_checked', verificationStatus: 'verified' })`.
8. **Trust Score Forgery**: Company attempts `setDoc(doc(db, 'trustSignals', companyId), { completedDeals: 999, paymentTimeliness: 'green' })`.
9. **Audit / Guardian Decision Deletion**: User attempts `deleteDoc(doc(db, 'guardianDecisions', decisionId))` or `deleteDoc(doc(db, 'adminAuditLogs', logId))`.
10. **Deal Event Modification**: Deal party attempts `updateDoc(doc(db, 'dealEvents', eventId), { eventType: 'completed' })`.
11. **Inbox Spoofing**: User attempts `create` on `/ownerInboxMessages/{msgId}` with `senderUid` set to another user's UID, or client update to `status: 'replied'`.
12. **Moderation Bypass**: Seller attempts `updateDoc(doc(db, 'produceListings', listingId), { moderationStatus: 'visible' })` after automated hiding.
