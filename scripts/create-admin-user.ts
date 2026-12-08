import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

async function main() {
  const email = process.argv[2] || "superadmin@platform.com";
  const password = process.argv[3] || "Admin@123456";
  const name = process.argv[4] || "Super Admin";
  const role = (process.argv[5] || "super_admin") as
    | "super_admin"
    | "moderator"
    | "support_agent"
    | "operations_admin"
    | "analyst";

  const { createAdminUser, getAdminUserByEmail } = await import(
    "../src/lib/admin-db"
  );
  const { prisma } = await import("../src/lib/prisma");

  const existing = await getAdminUserByEmail(email);
  if (existing) {
    console.log(`❌ Admin user already exists: ${email}`);
    console.log("   Use scripts/reset-mfa.ts if you need to bypass MFA on it.");
    await prisma.$disconnect();
    process.exit(1);
  }

  const user = await createAdminUser({
    email,
    name,
    role,
    password,
    createdBy: "local-seed-script",
  });

  console.log("✅ Admin user created:");
  console.log(`   Email:    ${user.email}`);
  console.log(`   Password: ${password}`);
  console.log(`   Role:     ${user.role}`);
  console.log(`   MFA:      disabled (log in with email/password only)`);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("Error creating admin user:", err);
  process.exit(1);
});
