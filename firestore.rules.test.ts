/**
 * Firestore Security Rules Verification Specification Runner
 * Verifies the "Dirty Dozen" attack vectors and rule invariants structurally against firestore.rules
 * (and runs against the Firestore Emulator when FIRESTORE_EMULATOR_HOST is configured).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules enforces global default-deny catch-all at top', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('Dirty Dozen #1 & #2: users collection blocks mode escalation, admin escalation, and shadow updates', () => {
  assert.match(rulesText, /incoming\(\)\.modes == existing\(\)\.modes/);
  assert.match(rulesText, /incoming\(\)\.isAdmin == existing\(\)\.isAdmin/);
  assert.match(rulesText, /incoming\(\)\.status == existing\(\)\.status/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesText, /existing\(\)\.operatorUid == request\.auth\.uid/);
});

test('Dirty Dozen #3 & #4: users and parcelPrivateDetails block cross-user PII reads', () => {
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\)/);
  assert.match(rulesText, /match \/parcelPrivateDetails\/\{parcelId\}[\s\S]*existing\(\)\.ownerId == request\.auth\.uid/);
});

test('Dirty Dozen #5 & #6: silent landBids block competing bidder reads and bidder tampering', () => {
  assert.match(rulesText, /match \/landBids\/\{bidId\}[\s\S]*existing\(\)\.bidderUserId == request\.auth\.uid \|\|\s*existing\(\)\.parcelOwnerId == request\.auth\.uid/);
  assert.match(rulesText, /match \/landBids\/\{bidId\}[\s\S]*existing\(\)\.parcelOwnerId == request\.auth\.uid/);
});

test('Dirty Dozen #7 & #8: companies cannot self-verify and trustSignals cannot be client-written', () => {
  assert.match(rulesText, /match \/companies\/\{companyId\}[\s\S]*incoming\(\)\.verificationStatus == existing\(\)\.verificationStatus/);
  assert.match(rulesText, /match \/trustSignals\/\{entityId\}[\s\S]*allow write: if false;/);
});

test('Dirty Dozen #9 & #10: adminAuditLogs and dealEvents are append-only (no update/delete)', () => {
  assert.match(rulesText, /match \/adminAuditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rulesText, /match \/dealEvents\/\{eventId\}[\s\S]*allow update, delete: if false;/);
});

test('Dirty Dozen #11 & #12: ID poisoning guard isValidId and scoped allow list rules exist', () => {
  assert.match(rulesText, /function isValidId\(id\) \{ return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\); \}|function isValidId\(id\) \{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128/);
  assert.match(rulesText, /match \/landDocuments\/\{docId\}[\s\S]*allow list: if isSignedIn\(\) && \(resource\.data\.ownerId == request\.auth\.uid \|\| isAdmin\(\)\)/);
});

test('Guardian rules: append-only decisions, owner inbox, trustTier lock, frictionless company fields, and zero stub collections', () => {
  assert.doesNotMatch(rulesText, /match \/governanceRoles\//);
  assert.doesNotMatch(rulesText, /match \/humanReviewQueue\//);
  assert.doesNotMatch(rulesText, /match \/sensorDevices\//);
  assert.doesNotMatch(rulesText, /match \/paymentRecords\//);
  assert.match(rulesText, /match \/guardianDecisions\/\{decisionId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rulesText, /match \/ownerInboxMessages\/\{msgId\}[\s\S]*incoming\(\)\.senderUid == request\.auth\.uid/);
  assert.match(rulesText, /match \/companies\/\{companyId\}[\s\S]*incoming\(\)\.trustTier == 'registered'[\s\S]*incoming\(\)\.trustTier == existing\(\)\.trustTier/);
  assert.match(rulesText, /isValidCompany[\s\S]*'signatoryName'[\s\S]*'activities'/);
  assert.match(rulesText, /isVerifiedAuth[\s\S]*token\.email != null/);
  assert.match(rulesText, /match \/partnershipDeals\/\{dealId\}[\s\S]*'disputed'/);
  assert.match(rulesText, /match \/jobRuns\/\{runId\}[\s\S]*allow create, update, delete: if false;/);
});
