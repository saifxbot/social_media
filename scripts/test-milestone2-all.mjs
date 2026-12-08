import { hasPermission, maskEmail, maskPhone, maskIp, sanitizeUserRecord } from '../src/lib/admin/rbac.ts';
import { generateMfaSecret, generateTotp, verifyTotpToken, generateTotpUri } from '../src/lib/admin/mfa.ts';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`[PASS] ${message}`);
    passed++;
  } else {
    console.error(`[FAIL] ${message}`);
    failed++;
  }
}

console.log('========================================');
console.log('   MILESTONE 2 COMPREHENSIVE TEST SUITE ');
console.log('========================================\n');

// 1. RBAC Permission Matrix Checks
console.log('--- 1. Testing Server-side RBAC Matrix ---');
assert(hasPermission('SUPER_ADMIN', 'users.ban'), 'SUPER_ADMIN can ban users');
assert(hasPermission('SUPER_ADMIN', 'admins.manage'), 'SUPER_ADMIN can manage admin accounts');
assert(hasPermission('MODERATOR', 'users.suspend'), 'MODERATOR can suspend users');
assert(!hasPermission('MODERATOR', 'users.ban'), 'MODERATOR CANNOT ban users (RBAC boundary)');
assert(!hasPermission('MODERATOR', 'admins.manage'), 'MODERATOR CANNOT manage admin accounts');
assert(hasPermission('SUPPORT_AGENT', 'users.revoke_sessions'), 'SUPPORT_AGENT can revoke user sessions');
assert(!hasPermission('SUPPORT_AGENT', 'users.suspend'), 'SUPPORT_AGENT CANNOT suspend users');
assert(!hasPermission('SUPPORT_AGENT', 'users.ban'), 'SUPPORT_AGENT CANNOT ban users');
assert(hasPermission('OPERATIONS_ADMIN', 'media.retry'), 'OPERATIONS_ADMIN can retry media jobs');
assert(!hasPermission('OPERATIONS_ADMIN', 'users.ban'), 'OPERATIONS_ADMIN CANNOT ban users');
assert(hasPermission('ANALYST_AUDITOR', 'audit.view'), 'ANALYST_AUDITOR can view audit logs');
assert(!hasPermission('ANALYST_AUDITOR', 'users.suspend'), 'ANALYST_AUDITOR CANNOT suspend users');

// 2. Data Masking Checks
console.log('\n--- 2. Testing Privacy & Data Masking Helpers ---');
const maskedEmail = maskEmail('john.doe@example.com');
const maskedPhone = maskPhone('+12345678901');
const maskedIp = maskIp('192.168.1.50');
assert(maskedEmail === 'j***e@example.com', `Email masked correctly: ${maskedEmail}`);
assert(maskedPhone === '+12****01', `Phone masked correctly: ${maskedPhone}`);
assert(maskedIp === '192.168.*.*', `IP address masked correctly: ${maskedIp}`);

const userObj = { email: 'john.doe@example.com', phoneNumber: '+12345678901', name: 'John Doe' };
const sanitizedForAnalyst = sanitizeUserRecord(userObj, 'ANALYST_AUDITOR');
assert(sanitizedForAnalyst.email === 'j***e@example.com', 'Analyst receives masked email');
assert(sanitizedForAnalyst.name === 'John Doe', 'Name remains unmasked');

const sanitizedForSuperAdmin = sanitizeUserRecord(userObj, 'SUPER_ADMIN');
assert(sanitizedForSuperAdmin.email === 'john.doe@example.com', 'Super Admin receives unmasked email');

// 3. MFA TOTP Verification Checks
console.log('\n--- 3. Testing 2FA / MFA TOTP Algorithm ---');
const secret = generateMfaSecret();
assert(secret && secret.length >= 20, `Generated base32 MFA secret: ${secret}`);

const totpUri = generateTotpUri(secret, 'admin@amanah.app');
assert(totpUri.startsWith('otpauth://totp/'), `Generated valid OTP URI: ${totpUri}`);

const code = generateTotp(secret, 0);
assert(code && code.length === 6, `Generated 6-digit TOTP code: ${code}`);

const isVerified = verifyTotpToken(secret, code, 1);
assert(isVerified === true, 'TOTP token verified successfully');

const isInvalidVerified = verifyTotpToken(secret, '000000', 1);
assert(isInvalidVerified === false, 'Invalid TOTP token correctly rejected');

console.log('\n========================================');
console.log(`Test Execution Summary: ${passed} passed, ${failed} failed.`);
console.log('========================================\n');

if (failed > 0) {
  process.exit(1);
}
