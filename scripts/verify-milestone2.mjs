import { hasPermission, maskEmail, maskPhone, maskIp, canAccessAdminView } from '../src/lib/admin/rbac';
import { validateUserStateTransition, validateContentStateTransition } from '../src/lib/stateMachine';
import { USER_MODERATION_REASONS, CONTENT_MODERATION_REASONS, REMOVAL_TYPES } from '../src/constants/reasons';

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

console.log('=== Milestone 2 Verification Suite ===\n');

// 1. RBAC Matrix Verification (canonical: lib/admin/rbac.ts)
console.log('--- 1. Testing RBAC Permission Boundaries ---');
assert(hasPermission('SUPER_ADMIN', 'users.ban'), 'SUPER_ADMIN can ban users');
assert(!hasPermission('MODERATOR', 'users.ban'), 'MODERATOR CANNOT ban users (RBAC boundary)');
assert(hasPermission('MODERATOR', 'users.suspend'), 'MODERATOR can suspend users');
assert(hasPermission('SUPPORT_AGENT', 'users.revoke_sessions'), 'SUPPORT_AGENT can revoke user sessions');
assert(!hasPermission('SUPPORT_AGENT', 'users.suspend'), 'SUPPORT_AGENT CANNOT suspend users');
assert(!hasPermission('SUPPORT_AGENT', 'users.ban'), 'SUPPORT_AGENT CANNOT ban users');
assert(hasPermission('SUPER_ADMIN', 'content.bulk'), 'SUPER_ADMIN can perform bulk content actions');
assert(!hasPermission('MODERATOR', 'content.bulk'), 'MODERATOR CANNOT perform bulk content actions');
assert(hasPermission('MODERATOR', 'content.remove'), 'MODERATOR can remove content');
assert(canAccessAdminView('OPERATIONS_ADMIN', 'media'), 'OPERATIONS_ADMIN sees media nav');
assert(!canAccessAdminView('OPERATIONS_ADMIN', 'users'), 'OPERATIONS_ADMIN cannot open users nav');
assert(!canAccessAdminView('MODERATOR', 'settings'), 'MODERATOR cannot open settings nav');
assert(!canAccessAdminView('ANALYST_AUDITOR', 'administrators'), 'ANALYST_AUDITOR cannot open admins nav');

// 2. Field Masking Verification
console.log('\n--- 2. Testing Analyst Field Masking ---');
const maskedEmail = maskEmail('user@example.com');
const maskedPhone = maskPhone('+12345678901');
const maskedIp = maskIp('192.168.1.50');
assert(maskedEmail && maskedEmail.includes('***@example.com'), `Email masked correctly: ${maskedEmail}`);
assert(maskedPhone && maskedPhone.includes('****') && maskedPhone.endsWith('01'), `Phone masked correctly: ${maskedPhone}`);
assert(maskedIp === '192.168.*.*', `IP address masked correctly: ${maskedIp}`);

// 3. User State Machine Verification
console.log('\n--- 3. Testing User State Machine Transitions ---');
const t1 = validateUserStateTransition('ACTIVE', 'SUSPENDED');
assert(t1.valid, 'Transition ACTIVE -> SUSPENDED is valid');

const t2 = validateUserStateTransition('BANNED', 'ACTIVE');
assert(!t2.valid, 'Direct transition BANNED -> ACTIVE without unban action is REJECTED');

const t3 = validateUserStateTransition('BANNED', 'ACTIVE', 'UNBAN');
assert(t3.valid, 'Transition BANNED -> ACTIVE with explicit UNBAN action is VALID');

const t4 = validateUserStateTransition('DELETED', 'ACTIVE');
assert(!t4.valid, 'Transition DELETED -> ACTIVE is REJECTED');

const t5 = validateUserStateTransition('ACTIVE', 'PENDING_DELETION');
assert(t5.valid, 'Transition ACTIVE -> PENDING_DELETION is VALID');

// 4. Content State Machine Verification
console.log('\n--- 4. Testing Content State Machine Transitions ---');
const c1 = validateContentStateTransition('ACTIVE', 'HIDDEN');
assert(c1.valid, 'Content transition ACTIVE -> HIDDEN is VALID');

const c2 = validateContentStateTransition('HIDDEN', 'REMOVED_BY_ADMIN');
assert(c2.valid, 'Content transition HIDDEN -> REMOVED_BY_ADMIN is VALID');

const c3 = validateContentStateTransition('REMOVED_BY_ADMIN', 'ACTIVE');
assert(c3.valid, 'Content transition REMOVED_BY_ADMIN -> ACTIVE (Restore) is VALID');

const c4 = validateContentStateTransition('DELETED', 'ACTIVE');
assert(!c4.valid, 'Content transition DELETED -> ACTIVE is REJECTED');

// 5. Standardized Reasons Export Check
console.log('\n--- 5. Standardized Reason Lists Check ---');
assert(USER_MODERATION_REASONS.length >= 5, `User moderation reasons count: ${USER_MODERATION_REASONS.length}`);
assert(CONTENT_MODERATION_REASONS.length >= 5, `Content moderation reasons count: ${CONTENT_MODERATION_REASONS.length}`);
assert(REMOVAL_TYPES.length >= 4, `Removal types count: ${REMOVAL_TYPES.length}`);

console.log(`\n========================================`);
console.log(`Verification Summary: ${passed} passed, ${failed} failed.`);
console.log(`========================================\n`);

if (failed > 0) {
  process.exit(1);
}
