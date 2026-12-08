import { config } from 'dotenv';

// Imported first by migrate.ts. Same precedence as Next.js: .env.local over .env.
config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });
