// Creates an admin account in the DB from DATABASE_URL. Safe to use in production:
// no credentials live in this file, and MFA is enrolled on first login (/admin/login shows a QR code).
//
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='...' node scripts/create-admin.js
//
// Optional: ADMIN_USERNAME (default: part of the email before @), ADMIN_NAME, ADMIN_ROLE (default: SUPER_ADMIN).
require('dotenv').config({ quiet: true });
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const bcrypt = require('bcryptjs');

const ADMIN_ROLES = ['SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'OPERATIONS_ADMIN', 'ANALYST_AUDITOR'];

// Same rules as src/lib/auth/passwordPolicy.ts.
function isStrongPassword(password) {
  return (
    password.length >= 8 &&
    [/\p{Lu}/u, /\p{Ll}/u, /\p{N}/u, /[^\p{L}\p{N}\s]/u].every((pattern) => pattern.test(password))
  );
}

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const username = (process.env.ADMIN_USERNAME || email?.split('@')[0] || '').trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim() || 'Admin';
const adminRole = process.env.ADMIN_ROLE || 'SUPER_ADMIN';

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('ADMIN_EMAIL must be a valid email address');
if (!password || !isStrongPassword(password)) {
  fail('ADMIN_PASSWORD must be at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character');
}
if (!ADMIN_ROLES.includes(adminRole)) fail(`ADMIN_ROLE must be one of: ${ADMIN_ROLES.join(', ')}`);

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

async function main() {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
    select: { email: true, username: true },
  });
  if (existing) {
    fail(
      existing.email === email
        ? `an account with email ${email} already exists`
        : `username "${username}" is taken; set ADMIN_USERNAME to another one`,
    );
  }

  const admin = await prisma.user.create({
    data: {
      email,
      username,
      name,
      password: await bcrypt.hash(password, 12),
      role: 'ADMIN',
      adminRole,
      emailVerified: new Date(),
      // Left empty so the first login at /admin/login generates a fresh secret and shows the QR code.
      mfaSecret: null,
      isMfaEnabled: false,
    },
  });

  console.log(`Admin created: ${admin.email} (username: ${admin.username}, role: ${adminRole})`);
  console.log('Log in at /admin/login and scan the QR code with an authenticator app to finish MFA setup.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
