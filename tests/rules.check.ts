import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const firestoreRules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const storageRules = fs.readFileSync(path.join(root, 'storage.rules'), 'utf8');

const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');

console.log('1) Running Firestore Dirty Dozen & Guardian rules test suite...');
if (fs.existsSync(tsxCli)) {
  execFileSync(process.execPath, [tsxCli, '--test', 'firestore.rules.test.ts'], { stdio: 'inherit' });
} else {
  execFileSync(npxBin, ['tsx', '--test', 'firestore.rules.test.ts'], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

console.log('2) Verifying Storage security rules invariants...');
assert.match(storageRules, /match \/\{allPaths=\*\*\} \{\s*allow read, write: if false;/);
assert.match(storageRules, /function isValidImage\(\)/);
assert.match(storageRules, /function isValidDocument\(\)/);
assert.match(storageRules, /match \/users\/\{userId\}\/media\/\{fileName\}[\s\S]*request\.auth\.uid == userId/);
assert.match(storageRules, /match \/users\/\{userId\}\/documents\/\{fileName\}[\s\S]*request\.auth\.uid == userId/);
assert.match(storageRules, /match \/companies\/\{companyId\}\/kyb\/\{userId\}\/\{fileName\}[\s\S]*isValidDocument\(\)/);
assert.match(storageRules, /match \/deals\/\{dealId\}\/agreements\/\{userId\}\/\{fileName\}[\s\S]*isValidDocument\(\)/);
assert.match(storageRules, /match \/parcels\/\{parcelId\}\/photos\/\{userId\}\/\{fileName\}[\s\S]*isValidImage\(\)/);
assert.doesNotMatch(storageRules, /allow read:\s*if\s*true/i);
assert.doesNotMatch(firestoreRules, /allow read, write:\s*if\s*true/i);
console.log('Storage security rules structural verification PASSED.');

let javaPath = '';
try {
  const probeCmd = process.platform === 'win32' ? 'where' : 'which';
  javaPath = execFileSync(probeCmd, ['java'], { encoding: 'utf8' }).trim().split(/\r?\n/)[0] || '';
} catch {
  javaPath = '';
}

if (!javaPath) {
  console.log(
    '3) Live Firebase Emulator Suite: BLOCKED (missing prerequisite: Java JRE/JDK binary not installed in container). Structural Dirty Dozen & Storage checks passed.'
  );
} else {
  console.log('3) Java runtime detected at:', javaPath);
}
