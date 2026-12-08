import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseRange, resolveRange } from "../src/media";
import {
  canAutoPromote,
  DAY_MS,
  HEALTHY,
  isRecent,
  meaningfulAfterSeconds,
  nextHealth,
  promotesOnUpload,
  dailyPromotionBytes,
  realTimeCovers,
  sessionWatchCap,
  shouldPromote,
  promotionCooldownMs,
  type HealthState,
  type Policy,
} from "../src/policy";
import { bunnySignedUrl, createViewToken, readViewToken, signedUrl, signPath, verifySignedUrl } from "../src/signing";

const policy: Policy = {
  promoteMinViews: 3,
  promoteWindowDays: 7,
  promoteBytesFactor: 1,
  meaningfulSeconds: 30,
  meaningfulFraction: 0.2,
  recentDays: 14,
  recentPromotion: "view",
  demoteIdleDays: 30,
  playbackTtlSeconds: 21600,
  viewerDailyViews: 300,
  viewerDailyWatchSeconds: 21600,
  dailyPromotionGB: 1000,
  maxHotGB: 5000,
};

describe("URL signatures", () => {
  it("match an independent HMAC implementation (what serve.php computes)", async () => {
    const sig = await signPath("k3y", "/v/2026/10/87531.mp4", 1800000000);
    const expected = createHmac("sha256", "k3y").update("/v/2026/10/87531.mp4\n1800000000").digest("base64url");
    expect(sig).toBe(expected);
  });

  it("verify only untampered, unexpired URLs", async () => {
    const now = 1_800_000_000;
    const url = new URL(await signedUrl("https://cold1.example.com", "/v/a/b.mp4", now + 60, "k"));
    expect(await verifySignedUrl(url, "k", now)).toBe("ok");
    expect(await verifySignedUrl(url, "k", now + 61)).toBe("expired");
    expect(await verifySignedUrl(url, "other", now)).toBe("invalid");

    const otherPath = new URL(url);
    otherPath.pathname = "/v/a/c.mp4";
    expect(await verifySignedUrl(otherPath, "k", now)).toBe("invalid");

    const longer = new URL(url);
    longer.searchParams.set("exp", String(now + 999999));
    expect(await verifySignedUrl(longer, "k", now)).toBe("invalid");

    const missing = new URL(url);
    missing.searchParams.delete("sig");
    expect(await verifySignedUrl(missing, "k", now)).toBe("invalid");
  });

  it("produce Bunny HS256 tokens over path + expires", async () => {
    const url = new URL(await bunnySignedUrl("https://zone.b-cdn.net", "/v/a/b.mp4", 1800000000, "bunny-key"));
    const mac = createHmac("sha256", "bunny-key").update("/v/a/b.mp4" + "1800000000").digest("base64url");
    expect(url.pathname).toBe("/v/a/b.mp4");
    expect(url.searchParams.get("token")).toBe(`HS256-${mac}`);
    expect(url.searchParams.get("expires")).toBe("1800000000");
  });
});

describe("view tokens", () => {
  const claims = { v: "vid1", s: "session", iat: 1000, exp: 2000, d: 120, u: "viewer-key", src: "hostbrr" as const };

  it("round-trip", async () => {
    const token = await createViewToken("k", claims);
    expect(await readViewToken("k", token, 1500)).toEqual(claims);
  });

  it("reject tampering, wrong keys, expiry and garbage", async () => {
    const token = await createViewToken("k", claims);
    const [payload, sig] = token.split(".");
    const forged = btoa(JSON.stringify({ ...claims, v: "other" })).replace(/=+$/, "");
    expect(await readViewToken("k", `${forged}.${sig}`, 1500)).toBeNull();
    expect(await readViewToken("other", token, 1500)).toBeNull();
    expect(await readViewToken("k", token, 2001)).toBeNull();
    expect(await readViewToken("k", `${payload}`, 1500)).toBeNull();
    expect(await readViewToken("k", "a.b.c", 1500)).toBeNull();
    expect(await readViewToken("k", "!!!.???", 1500)).toBeNull();
  });
});

describe("policy", () => {
  it("promotes on distinct viewers or HostBrr bandwidth", () => {
    expect(shouldPromote(policy, { viewers: 2, hostbrrBytes: 999 }, 1000)).toBeNull();
    expect(shouldPromote(policy, { viewers: 3, hostbrrBytes: 0 }, 1000)).toBe("views");
    expect(shouldPromote(policy, { viewers: 1, hostbrrBytes: 1000 }, 1000)).toBe("bandwidth");
    expect(shouldPromote({ ...policy, promoteBytesFactor: 2 }, { viewers: 1, hostbrrBytes: 1500 }, 1000)).toBeNull();
    expect(shouldPromote({ ...policy, promoteBytesFactor: 0 }, { viewers: 1, hostbrrBytes: 9e9 }, 1000)).toBeNull();
  });

  it("promotes a recent video at its first meaningful view, on upload, or not at all", () => {
    const now = Date.now();
    const recent = now - 3 * DAY_MS;
    const old = now - 30 * DAY_MS;
    expect(isRecent(policy, recent, now)).toBe(true);
    expect(isRecent(policy, old, now)).toBe(false);
    expect(isRecent({ ...policy, recentPromotion: "off" }, recent, now)).toBe(false);

    // "view": one viewer is enough for a recent video, nothing happens on upload.
    expect(shouldPromote(policy, { viewers: 1, hostbrrBytes: 0 }, 1000, true)).toBe("recent");
    expect(shouldPromote(policy, { viewers: 0, hostbrrBytes: 0 }, 1000, true)).toBeNull();
    expect(shouldPromote(policy, { viewers: 1, hostbrrBytes: 0 }, 1000, false)).toBeNull();
    expect(promotesOnUpload(policy, recent, now)).toBe(false);
    // "upload": copied on registration; views follow the normal rules.
    const onUpload: Policy = { ...policy, recentPromotion: "upload" };
    expect(promotesOnUpload(onUpload, recent, now)).toBe(true);
    expect(promotesOnUpload(onUpload, old, now)).toBe(false);
    expect(shouldPromote(onUpload, { viewers: 1, hostbrrBytes: 0 }, 1000, true)).toBeNull();
  });

  it("credits a playback no more watching than real time allows", () => {
    const now = 1_800_000_000_000;
    // A playback session can't have watched longer than it has existed (plus a little slack)...
    expect(sessionWatchCap(now, now)).toBe(5);
    expect(sessionWatchCap(now - 40_000, now)).toBe(45);
    // ...and the slack alone never makes a view meaningful: real time has to cover it,
    // counting the 2 s players play before their first report.
    expect(realTimeCovers(now, now, 2)).toBe(true);
    expect(realTimeCovers(now, now, 4)).toBe(false);
    expect(realTimeCovers(now - 28_000, now, 30)).toBe(true);
    expect(realTimeCovers(now - 27_000, now, 30)).toBe(false);
  });

  it("limits what the automatic rules copy to R2 per day", () => {
    expect(dailyPromotionBytes(policy)).toBe(1e12);
    expect(dailyPromotionBytes({ ...policy, dailyPromotionGB: 0.5 })).toBe(5e8);
    expect(dailyPromotionBytes({ ...policy, dailyPromotionGB: 0 })).toBeNull();
  });

  it("meaningful view threshold", () => {
    expect(meaningfulAfterSeconds(policy, null)).toBe(30);
    expect(meaningfulAfterSeconds(policy, 3600)).toBe(30);
    expect(meaningfulAfterSeconds(policy, 60)).toBe(12);
    expect(meaningfulAfterSeconds(policy, 12)).toBe(3);
    expect(meaningfulAfterSeconds(policy, 2)).toBe(1);
  });

  it("backs off after failed copies", () => {
    expect(promotionCooldownMs(0)).toBe(0);
    expect(promotionCooldownMs(1)).toBe(3_600_000);
    expect(promotionCooldownMs(3)).toBe(4 * 3_600_000);
    expect(promotionCooldownMs(20)).toBe(24 * 3_600_000);

    const now = 10 * 3_600_000;
    expect(canAutoPromote({ tier: "cold", promote_failures: 0, tier_changed_at: now }, now)).toBe(true);
    expect(canAutoPromote({ tier: "cold", promote_failures: 2, tier_changed_at: now - 3_600_000 }, now)).toBe(false);
    expect(canAutoPromote({ tier: "cold", promote_failures: 2, tier_changed_at: now - 2 * 3_600_000 }, now)).toBe(true);
    expect(canAutoPromote({ tier: "hot", promote_failures: 0, tier_changed_at: 0 }, now)).toBe(false);
  });

  it("degrades after 3 failed probes and recovers after 10 good ones", () => {
    let h: HealthState = HEALTHY;
    h = nextHealth(h, false, 1);
    h = nextHealth(h, false, 2);
    expect(h.degraded).toBe(false);
    h = nextHealth(h, false, 3);
    expect(h).toMatchObject({ degraded: true, changedAt: 3 });

    for (let i = 0; i < 9; i++) h = nextHealth(h, true, 10 + i);
    expect(h.degraded).toBe(true);
    h = nextHealth(h, false, 30); // a blip restarts the recovery count
    for (let i = 0; i < 9; i++) h = nextHealth(h, true, 40 + i);
    expect(h.degraded).toBe(true);
    h = nextHealth(h, true, 50);
    expect(h).toMatchObject({ degraded: false, changedAt: 50 });
  });
});

describe("Range parsing", () => {
  it("parses single byte ranges and ignores the rest", () => {
    expect(parseRange("bytes=0-99")).toEqual({ offset: 0, length: 100 });
    expect(parseRange("bytes=500-")).toEqual({ offset: 500 });
    expect(parseRange("bytes=-200")).toEqual({ suffix: 200 });
    expect(parseRange(null)).toBeUndefined();
    expect(parseRange("bytes=0-1,5-6")).toBeUndefined();
    expect(parseRange("bytes=9-3")).toBeUndefined();
    expect(parseRange("bytes=-0")).toBeUndefined();
    expect(parseRange("items=0-1")).toBeUndefined();
  });

  it("resolves to the bytes actually served", () => {
    expect(resolveRange({ offset: 0, length: 100 }, 1000)).toEqual({ start: 0, end: 99 });
    expect(resolveRange({ offset: 990, length: 100 }, 1000)).toEqual({ start: 990, end: 999 });
    expect(resolveRange({ offset: 500 }, 1000)).toEqual({ start: 500, end: 999 });
    expect(resolveRange({ suffix: 200 }, 1000)).toEqual({ start: 800, end: 999 });
    expect(resolveRange({ suffix: 5000 }, 1000)).toEqual({ start: 0, end: 999 });
  });
});
