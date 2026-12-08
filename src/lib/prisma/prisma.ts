import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
  // eslint-disable-next-line no-var
  var prismaSchemaVersion: string | undefined;
}

/** Bump when Prisma enums/models change so the Next.js global client is recreated in dev. */
const PRISMA_SCHEMA_VERSION = 'marketplace-message-received-v1';

const createPrismaClient = () => {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
};

let prisma: PrismaClient;

if (typeof window === 'undefined') {
  if (process.env.NODE_ENV === 'production') {
    prisma = createPrismaClient();
  } else if (!global.prisma || global.prismaSchemaVersion !== PRISMA_SCHEMA_VERSION) {
    global.prisma = createPrismaClient();
    global.prismaSchemaVersion = PRISMA_SCHEMA_VERSION;
    prisma = global.prisma;
  } else {
    prisma = global.prisma;
  }
} else {
  prisma = {} as PrismaClient;
}

export default prisma;
