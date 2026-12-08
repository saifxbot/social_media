import { loadEnvConfig } from '@next/env';
loadEnvConfig(process.cwd());

async function main() {
  const target = process.argv[2];
  const { prisma } = await import('../src/lib/prisma');

  if (!target) {
    console.log('Usage: npx tsx scripts/reset-mfa.ts <email>');
    console.log('       npx tsx scripts/reset-mfa.ts --all');

    console.log('\nCurrent MFA status:');
    const users = await prisma.adminUser.findMany({
      select: {
        email: true,
        mfaEnabled: true,
      },
    });
    users.forEach((u) => {
      console.log(`  ${u.email} | mfaEnabled=${u.mfaEnabled}`);
    });
    await prisma.$disconnect();
    process.exit(0);
  }

  let updatedCount = 0;
  if (target === '--all') {
    const result = await prisma.adminUser.updateMany({
      data: {
        mfaEnabled: false,
        mfaSecret: null,
        pendingMfaSecret: null,
      },
    });
    updatedCount = result.count;
    console.log(`✅ Reset MFA for all ${updatedCount} admin user(s).`);
  } else {
    try {
      const user = await prisma.adminUser.update({
        where: { email: target },
        data: {
          mfaEnabled: false,
          mfaSecret: null,
          pendingMfaSecret: null,
        },
      });
      console.log(`✅ Reset MFA for ${user.email}`);
      updatedCount = 1;
    } catch (e: any) {
      console.log(`❌ No user found with email: ${target}`);
      await prisma.$disconnect();
      process.exit(1);
    }
  }

  await prisma.$disconnect();
  console.log(`\nDone. ${updatedCount} user(s) updated. They can now log in without MFA and set it up fresh.`);
}

main().catch((err) => {
  console.error('Error resetting MFA:', err);
  process.exit(1);
});
