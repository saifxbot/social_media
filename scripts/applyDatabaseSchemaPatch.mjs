import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  console.log('Connected to PostgreSQL database. Syncing AuditLog table columns...');

  try {
    await client.query(`
      DROP TABLE IF EXISTS "AuditLog";

      CREATE TABLE "AuditLog" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "adminId" TEXT NOT NULL,
        "action" TEXT NOT NULL,
        "targetType" TEXT NOT NULL,
        "targetId" TEXT NOT NULL,
        "reason" TEXT NOT NULL,
        "note" TEXT,
        "previousState" TEXT,
        "newState" TEXT,
        "ipAddress" TEXT,
        "userAgent" TEXT,
        "requestId" TEXT,
        "outcome" TEXT NOT NULL DEFAULT 'SUCCESS',
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log('Successfully updated "AuditLog" table schema in PostgreSQL database.');
  } catch (err) {
    console.error('Error syncing AuditLog table:', err);
  } finally {
    await client.end();
  }
}

main();
