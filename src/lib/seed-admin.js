require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const crypto = require('crypto');

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

function hashPasswordSync(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

async function main() {
  const passwordHash = hashPasswordSync('Admin@123456');

  const admin = await prisma.user.upsert({
    where: { email: 'superadmin@platform.com' },
    update: {
      username: 'superadmin',
      role: 'ADMIN',
      adminRole: 'SUPER_ADMIN',
      password: passwordHash,
      isMfaEnabled: true,
      mfaSecret: '123456',
      disabledAt: null,
    },
    create: {
      email: 'superadmin@platform.com',
      username: 'superadmin',
      name: 'Super Admin',
      role: 'ADMIN',
      adminRole: 'SUPER_ADMIN',
      password: passwordHash,
      isMfaEnabled: true,
      mfaSecret: '123456',
    },
  });

  console.log('SUCCESSFULLY SEEDED SUPERADMIN USER:', admin.email);
}

main()
  .catch((e) => {
    console.error('Error seeding admin user:', e);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
