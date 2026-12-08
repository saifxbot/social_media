import { afterEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error -- plain JS module shared with the app backend; no type declarations.
import { bunnyUrl, getPlayback, hostbrrUrl } from "../../clients/media-fallback.mjs";
import { bunnySignedUrl, verifySignedUrl } from "../src/signing";

afterEach(() => {
  vi.restoreAllMocks();
});

const video = {
  path: "2026/10/87531.mp4",
  box: { baseUrl: "https://cold1.example.com", bunnyBaseUrl: "https://zone.b-cdn.net" },
};
const keys = { hostbrrSigningKey: "hostbrr-key", bunnyTokenKey: "bunny-key" };

describe("app-side fallback signer", () => {
  it("signs HostBrr URLs exactly like the Worker", async () => {
    const now = 1_800_000_000_000;
    const url = new URL(hostbrrUrl({ baseUrl: video.box.baseUrl, path: video.path, signingKey: "hostbrr-key", now }));
    expect(await verifySignedUrl(url, "hostbrr-key", now / 1000)).toBe("ok");
    expect(url.pathname).toBe("/v/2026/10/87531.mp4");
  });

  it("signs Bunny URLs exactly like the Worker", async () => {
    const now = 1_800_000_000_000;
    const exp = now / 1000 + 21600;
    const fromApp = bunnyUrl({ bunnyBaseUrl: "https://zone.b-cdn.net", path: video.path, tokenKey: "bunny-key", now });
    expect(fromApp).toBe(await bunnySignedUrl("https://zone.b-cdn.net", "/v/2026/10/87531.mp4", exp, "bunny-key"));
  });

  it("falls back to Bunny when the Worker is unreachable or failing", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("network down"));
    const down = await getPlayback({ workerUrl: "https://media.example", apiKey: "k", videoId: "87531", video, keys });
    expect(down).toMatchObject({ source: "bunny", fallback: true, viewToken: null });
    expect(down.url).toMatch(/^https:\/\/zone\.b-cdn\.net\/v\/2026\/10\/87531\.mp4\?token=HS256-/);

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("oops", { status: 503 }));
    const failing = await getPlayback({
      workerUrl: "https://media.example",
      apiKey: "k",
      videoId: "87531",
      video: { ...video, box: { baseUrl: video.box.baseUrl } },
      keys,
    });
    expect(failing).toMatchObject({ source: "hostbrr", fallback: true });
  });

  it("passes the viewer id to the Worker", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({ source: "r2" }));
    await getPlayback({ workerUrl: "https://media.example", apiKey: "k", videoId: "87531", viewer: "user 7", video, keys });
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe("https://media.example/api/playback/87531?viewer=user%207");
  });

  it("does not hide configuration errors", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("no", { status: 401 }));
    await expect(
      getPlayback({ workerUrl: "https://media.example", apiKey: "bad", videoId: "87531", video, keys }),
    ).rejects.toThrow("401");
  });
});
