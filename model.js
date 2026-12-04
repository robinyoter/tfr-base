// Cohort-component population projection, single years of age 0..100+, annual steps.
(function (root) {
  'use strict';
  const AGES = 101;          // 0..99 + open group 100+
  const LT_N = 111;          // life table goes to 110

  // ---- Mortality: Siler-type hazard, one level parameter k (k=1 ≈ e0 70) ----
  // mu(x) = k^1.5 * (A1*e^(-B1 x) + A2) + k * A3 * e^(B3 x)
  // young-age mortality falls faster than old-age mortality as k decreases.
  const A1 = 0.06, B1 = 2.2, A2 = 0.0006, A3 = 0.000035, B3 = 0.096;

  function lifeTable(k) {
    const k15 = Math.pow(k, 1.5);
    const L = new Float64Array(LT_N);
    let lx = 1;
    for (let x = 0; x < LT_N; x++) {
      const ns = x < 2 ? 24 : 4;
      let Ls = 0;
      for (let s = 0; s < ns; s++) {
        const a = x + (s + 0.5) / ns;
        const mu = k15 * (A1 * Math.exp(-B1 * a) + A2) + k * A3 * Math.exp(B3 * a);
        const ln = lx * Math.exp(-mu / ns);
        Ls += (lx + ln) / (2 * ns);
        lx = ln;
      }
      L[x] = Ls;
    }
    const T = new Float64Array(LT_N + 1);
    for (let x = LT_N - 1; x >= 0; x--) T[x] = T[x + 1] + L[x];
    return { L, T, e0: T[0] };
  }

  function solveK(e0) {
    let lo = Math.log(0.0005), hi = Math.log(400);
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (lifeTable(Math.exp(mid)).e0 > e0) lo = mid; else hi = mid;
    }
    return Math.exp((lo + hi) / 2);
  }

  // Survival vectors on a grid of e0 (every 0.5 years), interpolated linearly.
  const E0_MIN = 18, E0_MAX = 100, E0_STEP = 0.5;
  const grid = new Map();
  function gridTable(i) {
    if (grid.has(i)) return grid.get(i);
    const e0 = E0_MIN + i * E0_STEP;
    const lt = lifeTable(solveK(e0));
    const S = new Float64Array(AGES);
    for (let x = 0; x < 99; x++) S[x] = lt.L[x + 1] / lt.L[x];
    S[99] = lt.L[100] / lt.L[99];
    const r = {
      S, Sopen: lt.T[101] / lt.T[100], L0: lt.L[0],
      old: Array.from({ length: 21 }, (_, j) => (j < 20 ? lt.L[80 + j] : lt.T[100])),
      L: lt.L,
    };
    grid.set(i, r);
    return r;
  }
  function survival(e0) {
    e0 = Math.min(E0_MAX, Math.max(E0_MIN, e0));
    const p = (e0 - E0_MIN) / E0_STEP;
    const i = Math.min(Math.floor(p), Math.round((E0_MAX - E0_MIN) / E0_STEP) - 1);
    const w = p - i;
    const a = gridTable(i), b = gridTable(i + 1);
    if (w <= 1e-9) return a;
    const S = new Float64Array(AGES);
    for (let x = 0; x < AGES; x++) S[x] = a.S[x] * (1 - w) + b.S[x] * w;
    return {
      S, Sopen: a.Sopen * (1 - w) + b.Sopen * w, L0: a.L0 * (1 - w) + b.L0 * w,
      old: a.old.map((v, j) => v * (1 - w) + b.old[j] * w),
      L: a.L.map((v, j) => v * (1 - w) + b.L[j] * w),
    };
  }

  // ---- Fertility: gamma-shaped age schedule, ages 15..49, given mean age ----
  const fertCache = new Map();
  function fertShape(meanAge) {
    const key = meanAge.toFixed(2);
    if (fertCache.has(key)) return fertCache.get(key);
    const a0 = 13, sd = 6.2, mu = meanAge - a0;
    const shape = (mu * mu) / (sd * sd), scale = (sd * sd) / mu;
    const w = new Float64Array(AGES);
    let s = 0;
    for (let x = 15; x <= 49; x++) {
      const z = x + 0.5 - a0;
      w[x] = Math.pow(z, shape - 1) * Math.exp(-z / scale);
      s += w[x];
    }
    for (let x = 15; x <= 49; x++) w[x] /= s;
    fertCache.set(key, w);
    return w;
  }

  // ---- Migration: Rogers–Castro age profile, normalised to 1 ----
  const MIG = (function () {
    const w = new Float64Array(AGES);
    let s = 0;
    for (let x = 0; x < AGES; x++) {
      let v = 0.02 * Math.exp(-0.1 * x) +
        0.06 * Math.exp(-0.1 * (x - 25) - Math.exp(-0.4 * (x - 25))) + 0.0015;
      if (x > 70) v *= Math.exp(-0.08 * (x - 70));
      w[x] = v; s += v;
    }
    for (let x = 0; x < AGES; x++) w[x] /= s;
    return w;
  })();

  // ---- 5-year groups (0-4 … 75-79, 80+) -> single years ----
  function ungroup(g, surv) {
    const out = new Float64Array(AGES);
    const d = g.slice(0, 16).map((v) => v / 5);
    for (let i = 0; i < 16; i++) {
      const slope = i === 0 ? (d[1] - d[0]) / 5 : i === 15 ? (d[15] - d[14]) / 5 : (d[i + 1] - d[i - 1]) / 10;
      let sum = 0;
      const vals = [];
      for (let a = 0; a < 5; a++) {
        const v = Math.max(d[i] * 0.2, d[i] + slope * (a - 2));
        vals.push(v); sum += v;
      }
      for (let a = 0; a < 5; a++) out[i * 5 + a] = sum > 0 ? (vals[a] * g[i]) / sum : 0;
    }
    const wsum = surv.old.reduce((a, b) => a + b, 0);
    for (let j = 0; j <= 20; j++) out[80 + j] = (g[16] * surv.old[j]) / wsum;
    return out;
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  const sum = (arr) => { let s = 0; for (let i = 0; i < arr.length; i++) s += arr[i]; return s; };

  // c: country record; p: {tfr, e0m, e0f, mig, years (transition length), mab, srb}; horizon in years
  function simulate(c, p, horizon) {
    const mig0 = c.mig || 0;
    return run(c, horizon, (t) => {
      const fr = p.years <= 0 ? 1 : Math.min(1, (t + 1) / p.years);
      return {
        tfr: lerp(c.tfr, p.tfr, fr), e0m: lerp(c.e0m, p.e0m, fr), e0f: lerp(c.e0f, p.e0f, fr),
        mig: lerp(mig0, p.mig, fr), mab: p.mab, srb: p.srb,
      };
    });
  }

  // path: {tfr[], e0m[], e0f[], mig[], mab[], srb[]} indexed by projection year t (last value is held)
  function simulatePath(c, path, horizon) {
    const at = (a, t) => a[Math.min(t, a.length - 1)];
    return run(c, horizon, (t) => ({
      tfr: at(path.tfr, t), e0m: at(path.e0m, t), e0f: at(path.e0f, t),
      mig: at(path.mig, t), mab: at(path.mab, t), srb: at(path.srb, t),
    }));
  }

  // rates(t) gives the rates applied from year t to year t+1
  function run(c, horizon, rates) {
    let M = ungroup(c.m, survival(c.e0m));
    let F = ungroup(c.f, survival(c.e0f));
    const r = { m: [], f: [], births: [], deaths: [], tfr: [], e0m: [], e0f: [], mig: [] };
    for (let t = 0; t <= horizon; t++) {
      r.m.push(M); r.f.push(F);
      const q = rates(t);
      const fert = fertShape(q.mab), boys = q.srb / (100 + q.srb);
      const sm = survival(q.e0m), sf = survival(q.e0f);
      const M2 = new Float64Array(AGES), F2 = new Float64Array(AGES);
      for (let x = 0; x < 99; x++) { M2[x + 1] = M[x] * sm.S[x]; F2[x + 1] = F[x] * sf.S[x]; }
      M2[100] = M[99] * sm.S[99] + M[100] * sm.Sopen;
      F2[100] = F[99] * sf.S[99] + F[100] * sf.Sopen;
      let B = 0;
      for (let x = 15; x <= 49; x++) B += q.tfr * fert[x] * (F[x] + F2[x]) / 2;
      M2[0] = B * boys * sm.L0;
      F2[0] = B * (1 - boys) * sf.L0;
      const deaths = sum(M) + sum(F) + B - sum(M2) - sum(F2);
      if (q.mig !== 0) {
        for (let x = 0; x < AGES; x++) {
          M2[x] = Math.max(0, M2[x] + q.mig * 0.5 * MIG[x]);
          F2[x] = Math.max(0, F2[x] + q.mig * 0.5 * MIG[x]);
        }
      }
      r.births.push(B); r.deaths.push(deaths);
      r.tfr.push(q.tfr); r.e0m.push(q.e0m); r.e0f.push(q.e0f); r.mig.push(q.mig);
      M = M2; F = F2;
    }
    return r;
  }

  function stats(M, F) {
    const P = new Float64Array(AGES);
    let tot = 0, y = 0, w = 0, o = 0, men = 0, women = 0, a2064 = 0;
    for (let x = 0; x < AGES; x++) {
      P[x] = M[x] + F[x]; tot += P[x]; men += M[x]; women += F[x];
      if (x < 15) y += P[x]; else if (x < 65) w += P[x]; else o += P[x];
      if (x >= 20 && x < 65) a2064 += P[x];
    }
    let cum = 0, median = 0;
    for (let x = 0; x < AGES; x++) {
      if (cum + P[x] >= tot / 2) { median = x + (tot / 2 - cum) / P[x]; break; }
      cum += P[x];
    }
    return {
      total: tot, men, women, median,
      young: y / tot, work: w / tot, old: o / tot,
      dep: ((y + o) / w) * 100,
      support: o > 0 ? a2064 / o : Infinity,   // people aged 20-64 per one person 65+
    };
  }

  const api = { simulate, simulatePath, stats, survival, lifeTable, solveK, fertShape, AGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PopModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
