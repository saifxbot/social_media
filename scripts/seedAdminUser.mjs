import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding Super Administrator account...');

  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@platform.com' },
    update: {
      adminRole: 'SUPER_ADMIN',
      role: 'ADMIN',
      username: 'superadmin',
      name: 'Super Administrator',
      isMfaEnabled: true,
      mfaSecret: 'JBSWY3DPEHPK3PXP', // Sample base32 secret
      disabledAt: null,
    },
    create: {
      email: 'superadmin@platform.com',
      username: 'superadmin',
      name: 'Super Administrator',
      role: 'ADMIN',
      adminRole: 'SUPER_ADMIN',
      isMfaEnabled: true,
      mfaSecret: 'JBSWY3DPEHPK3PXP',
    },
  });

  console.log('Successfully created/updated Super Administrator account:');
  console.log({
    id: superAdmin.id,
    email: superAdmin.email,
    username: superAdmin.username,
    adminRole: superAdmin.adminRole,
    isMfaEnabled: superAdmin.isMfaEnabled,
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error('Error seeding admin user:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
