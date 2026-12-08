// Simulation of hot/cold tiering policies on a synthetic video library.
// Not real data: it compares rules under identical assumptions. Run: SCALE=1 node tiering-sim.mjs
// (SCALE multiplies traffic; replace the CFG numbers with measured ones once analytics exist.)
//
// Assumptions (all tunable below):
//  - 20,000 existing videos, Zipf(0.9) popularity, lognormal sizes (median 400 MB)
//  - 20 uploads/day, each with a launch burst that halves every 5 days, then a long tail
//  - Friday traffic x1.6 (weekly seasonality)
//  - Sessions: 45% scroll past (~5 s), 35% partial (5-60%), 20% long (60-100%)
//  - Every session also downloads ~4 MB of read-ahead buffer
//  - HostBrr box: 16 TB -> 80 TB/month allowance
//  - R2 Standard storage $15/TB-month

const CFG = {
  seed: 42,
  days: 150,
  warmup: 60,
  videos: 20000,
  zipf: 0.9,
  sessionsPerDayOld: 14000 * Number(process.env.SCALE ?? 1),
  uploadsPerDay: 20,
  burstMeanSessions: 60 * Number(process.env.SCALE ?? 1),
  burstHalfLifeDays: 5,
  tailFraction: 0.04,
  friday: 1.6,
  sizeMedianMB: 400,
  sizeSigma: 0.6,
  readAheadMB: 4,
  allowanceTB: 80,
  r2PerTBMonth: 15,
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(r, lambda) {
  if (lambda <= 0) return 0;
  if (lambda > 50) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gauss(r)));
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L);
  return k - 1;
}

function gauss(r) {
  return Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());
}

/** Build the library and the per-day session plan once, so every policy sees the same demand. */
function buildWorld() {
  const r = rng(CFG.seed);
  const videos = [];
  const add = (rate, born, burst) =>
    videos.push({
      size: CFG.sizeMedianMB * Math.exp(CFG.sizeSigma * gauss(r)) * 1e6,
      rate,
      born,
      burst,
      duration: 0,
    });

  let z = 0;
  for (let i = 1; i <= CFG.videos; i++) z += 1 / i ** CFG.zipf;
  const perm = [...Array(CFG.videos).keys()].sort(() => r() - 0.5);
  for (let i = 0; i < CFG.videos; i++) add(CFG.sessionsPerDayOld / z / (perm[i] + 1) ** CFG.zipf, -9999, 0);

  for (let d = 0; d < CFG.days; d++) {
    for (let u = 0; u < CFG.uploadsPerDay; u++) {
      // Pareto-ish burst size: most uploads are modest, a few go viral.
      const burst = CFG.burstMeanSessions * 0.5 * (1 / Math.max(r(), 1e-4)) ** 0.6;
      add(burst * CFG.tailFraction, d, burst);
    }
  }

  // sessions[d] = array of {v, bytes, meaningful}
  const sessions = [];
  for (let d = 0; d < CFG.days; d++) {
    const week = d % 7 === 4 ? CFG.friday : 1;
    const today = [];
    for (let v = 0; v < videos.length; v++) {
      const vid = videos[v];
      if (vid.born > d) continue;
      const age = d - vid.born;
      const lambda = (vid.rate + vid.burst * 0.5 ** (age / CFG.burstHalfLifeDays) * (vid.born >= 0 ? 1 : 0)) * week;
      const n = poisson(r, lambda);
      for (let k = 0; k < n; k++) {
        const x = r();
        const frac = x < 0.45 ? 0.002 : x < 0.8 ? 0.05 + r() * 0.55 : 0.6 + r() * 0.4;
        const meaningful = x >= 0.45 && (frac >= 0.2 || frac * 3000 >= 30); // ~50 min average video
        today.push({ v, bytes: Math.min(vid.size, frac * vid.size + CFG.readAheadMB * 1e6), meaningful });
      }
    }
    sessions.push(today);
  }
  return { videos, sessions };
}

/** Run one policy. policy.decide(state, day) mutates tiers; served bytes are tallied per tier. */
function run(world, policy) {
  const { videos, sessions } = world;
  const n = videos.length;
  const st = {
    hot: new Uint8Array(n),
    hotSince: new Float64Array(n),
    lastMeaningful: new Float64Array(n).fill(-1e9),
    meaningfulByDay: Array.from({ length: CFG.days }, () => new Map()),
    bytesEwma: new Float64Array(n),
    coldBytes30: new Float64Array(n), // rolling sum via per-day array
    coldBytesByDay: Array.from({ length: CFG.days }, () => new Map()),
    copiesToday: 0,
  };
  const out = { hostbrrTB: 0, copies: 0, r2TBdays: 0, servedR2TB: 0, maxDailyHostbrrTB: 0 };

  for (let d = 0; d < CFG.days; d++) {
    let hostbrr = 0;
    const meas = d >= CFG.warmup;
    st.copiesToday = 0;
    // New uploads appear before policy decides.
    policy.decide(st, d, videos, (v) => {
      if (st.hot[v]) return;
      st.hot[v] = 1;
      st.hotSince[v] = d;
      st.copiesToday++;
      hostbrr += videos[v].size; // copy cost is HostBrr egress
      if (meas) out.copies++;
    });

    const todayBytes = new Map();
    for (const s of sessions[d]) {
      todayBytes.set(s.v, (todayBytes.get(s.v) ?? 0) + s.bytes);
      if (s.meaningful) {
        st.lastMeaningful[s.v] = d;
        const m = st.meaningfulByDay[d];
        m.set(s.v, (m.get(s.v) ?? 0) + 1);
      }
      if (st.hot[s.v]) {
        if (meas) out.servedR2TB += s.bytes / 1e12;
      } else {
        hostbrr += s.bytes;
        const c = st.coldBytesByDay[d];
        c.set(s.v, (c.get(s.v) ?? 0) + s.bytes);
      }
    }
    // EWMA of all bytes served (both tiers), half-life 7 days.
    const decay = 0.5 ** (1 / 7);
    for (let v = 0; v < n; v++) st.bytesEwma[v] *= decay;
    for (const [v, b] of todayBytes) st.bytesEwma[v] += b * (1 - decay);

    if (meas) {
      out.hostbrrTB += hostbrr / 1e12;
      out.maxDailyHostbrrTB = Math.max(out.maxDailyHostbrrTB, hostbrr / 1e12);
      let stored = 0;
      for (let v = 0; v < n; v++) if (st.hot[v]) stored += videos[v].size;
      out.r2TBdays += stored / 1e12;
    }
  }
  const months = (CFG.days - CFG.warmup) / 30;
  const total = out.hostbrrTB + out.servedR2TB;
  return {
    "HostBrr TB/month": +(out.hostbrrTB / months).toFixed(1),
    "peak HostBrr TB/day": +out.maxDailyHostbrrTB.toFixed(2),
    "avg R2 stored TB": +(out.r2TBdays / (CFG.days - CFG.warmup)).toFixed(2),
    "R2 $/month": Math.round((out.r2TBdays / (CFG.days - CFG.warmup)) * CFG.r2PerTBMonth),
    "copies/month": Math.round(out.copies / months),
    "% traffic from R2": Math.round((out.servedR2TB / total) * 100),
  };
}

const sumWindow = (byDay, v, from, to) => {
  let s = 0;
  for (let d = Math.max(0, from); d <= to; d++) s += byDay[d].get(v) ?? 0;
  return s;
};

const policies = {
  "A. none (all HostBrr)": { decide() {} },

  "B. 3 meaningful views/7d, demote 30d idle, recent 14d hot (current code)": {
    decide(st, d, videos, promote) {
      for (let v = 0; v < videos.length; v++) {
        const vid = videos[v];
        if (vid.born > d) continue;
        if (!st.hot[v]) {
          if (d - vid.born < 14 && vid.born >= 0) promote(v);
          else if (d > 0 && sumWindow(st.meaningfulByDay, v, d - 7, d - 1) >= 3) promote(v);
        } else if (d - vid.born >= 14 && d - Math.max(st.lastMeaningful[v], st.hotSince[v]) > 30) {
          st.hot[v] = 0;
        }
      }
    },
  },

  "C. same, demote after 90d idle (PDF)": {
    decide(st, d, videos, promote) {
      for (let v = 0; v < videos.length; v++) {
        const vid = videos[v];
        if (vid.born > d) continue;
        if (!st.hot[v]) {
          if (d - vid.born < 14 && vid.born >= 0) promote(v);
          else if (d > 0 && sumWindow(st.meaningfulByDay, v, d - 7, d - 1) >= 3) promote(v);
        } else if (d - vid.born >= 14 && d - Math.max(st.lastMeaningful[v], st.hotSince[v]) > 90) {
          st.hot[v] = 0;
        }
      }
    },
  },

  "B2. 10 meaningful views/7d, demote 30d idle, recent 14d hot": {
    decide(st, d, videos, promote) {
      for (let v = 0; v < videos.length; v++) {
        const vid = videos[v];
        if (vid.born > d) continue;
        if (!st.hot[v]) {
          if (d - vid.born < 14 && vid.born >= 0) promote(v);
          else if (d > 0 && sumWindow(st.meaningfulByDay, v, d - 7, d - 1) >= 10) promote(v);
        } else if (d - vid.born >= 14 && d - Math.max(st.lastMeaningful[v], st.hotSince[v]) > 30) {
          st.hot[v] = 0;
        }
      }
    },
  },

  "D. ski rental: promote when HostBrr served >= 1x size in 14d; demote when 30d demand < 2x size": {
    decide(st, d, videos, promote) {
      for (let v = 0; v < videos.length; v++) {
        const vid = videos[v];
        if (vid.born > d) continue;
        if (!st.hot[v]) {
          if (d > 0 && sumWindow(st.coldBytesByDay, v, d - 14, d - 1) >= vid.size) promote(v);
        } else if (d - st.hotSince[v] >= 30 && st.bytesEwma[v] * 30 < 2 * vid.size) {
          st.hot[v] = 0;
        }
      }
    },
  },

  "E. budget controller: hot set = top bytes/GB until HostBrr forecast <= 70% of allowance": {
    decide(st, d, videos, promote) {
      if (d === 0) return;
      const target = (0.7 * CFG.allowanceTB * 1e12) / 30; // bytes/day
      const ids = [];
      let forecast = 0;
      for (let v = 0; v < videos.length; v++) {
        if (videos[v].born > d || st.bytesEwma[v] <= 0) continue;
        ids.push(v);
        forecast += st.bytesEwma[v];
      }
      // Highest demand per byte stored first (fractional knapsack).
      ids.sort((a, b) => st.bytesEwma[b] / videos[b].size - st.bytesEwma[a] / videos[a].size);
      const keep = new Uint8Array(videos.length);
      let i = 0;
      for (; i < ids.length && forecast > target; i++) {
        keep[ids[i]] = 1;
        forecast -= st.bytesEwma[ids[i]];
      }
      // Hysteresis: a hot video stays at least 14 days, and leaves only when its
      // demand density falls below a quarter of today's cutoff.
      const last = ids[Math.max(0, i - 1)];
      const cutoff = i > 0 ? st.bytesEwma[last] / videos[last].size : Infinity;
      for (let v = 0; v < videos.length; v++) {
        if (keep[v]) promote(v);
        else if (st.hot[v] && d - st.hotSince[v] >= 14 && st.bytesEwma[v] / videos[v].size < cutoff / 4) st.hot[v] = 0;
      }
      // Spike fast-path: anything that served >= 3x its size from HostBrr yesterday.
      for (const [v, b] of st.coldBytesByDay[d - 1]) if (b >= 3 * videos[v].size) promote(v);
    },
  },
};

const world = buildWorld();
let demand = 0;
for (let d = CFG.warmup; d < CFG.days; d++) for (const s of world.sessions[d]) demand += s.bytes;
const months = (CFG.days - CFG.warmup) / 30;
let lib = 0;
for (const v of world.videos) if (v.born < CFG.days) lib += v.size;
console.log(
  `library ${(lib / 1e12).toFixed(1)} TB, ${world.videos.length} videos; demand ${(demand / 1e12 / months).toFixed(1)} TB/month; HostBrr allowance ${CFG.allowanceTB} TB/month\n`,
);
const rows = [];
for (const [name, p] of Object.entries(policies)) rows.push({ policy: name, ...run(world, p) });
console.table(rows);
