// Hosts the tests run against, in place of the live ones in wrangler.jsonc (vitest.config.ts
// passes them as bindings, which override wrangler vars).
export const HOSTBRR = "https://cold1.example.com";
export const BUNNY = "https://example-cold1.b-cdn.net";
export const MEDIA = "https://media.example-media.net";
export const LIBRARY = "https://files.example.com";
export const TEST_VARS = {
  MEDIA_BASE_URL: MEDIA,
  ALLOWED_ORIGINS: "https://www.example.com,https://example.com",
  HOSTBRR_BOXES: { box1: { baseUrl: HOSTBRR, bunnyBaseUrl: BUNNY }, library: { baseUrl: LIBRARY, public: true } },
};
