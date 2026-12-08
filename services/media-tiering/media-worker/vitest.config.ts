import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";
import { TEST_VARS } from "./test/vars.ts";

// Fixed secrets so `npm test` works on a fresh clone, without a .dev.vars file.
// The Worker refuses secrets under 32 characters.
// wrangler.jsonc is the live config; tests replace its hosts (TEST_VARS) and use its POLICY.
const TEST_SECRETS = {
  API_KEY: "test-api-key-0123456789abcdef0123456789",
  MEDIA_SIGNING_KEY: "test-media-signing-key-0123456789abcdef",
  HOSTBRR_SIGNING_KEY: "test-hostbrr-signing-key-0123456789abcdef",
  BUNNY_TOKEN_KEY: "test-bunny-token-key-0123456789abcdef",
};

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: { ...TEST_SECRETS, ...TEST_VARS, TEST_MIGRATIONS: await readD1Migrations("./migrations") },
      },
    })),
  ],
  test: {
    setupFiles: ["./test/setup.ts"],
  },
});
