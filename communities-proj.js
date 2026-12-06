/* Communities: click a community row to project its population (cohort-component model,
   single ages 0..100+, both sexes). Mortality and fertility age pattern come from model.js (PopModel),
   the same engine as the Pyramid tab. Starting age structure: stable population for the chosen rates. */
(function () {
  'use strict';
  const P = window.PopModel, AGES = P.AGES, BASE = 2025;
  const TR = window.HFC_TRADITIONS || [];
  const byId = {};
  for (const t of TR) for (const m of t.members) {
    byId[m.id] = { ...m, tradition: t.name };
    for (const k of m.kids || []) byId[k.id] = { ...k, tradition: t.name };
  }
  /* "≈6.1" -> 6.1, "6.1–6.5" -> 6.3, "3+" -> 3.2, "≈3–3.5" -> 3.25 */
  function parseTfr(s) {
    const n = String(s || '').replace(/[≈~]/g, '').match(/\d+(\.\d+)?/g);
    if (!n) return 4;
    const v = n.length > 1 ? (+n[0] + +n[1]) / 2 : +n[0];
    return /\+/.test(s) && n.length === 1 ? v + 0.2 : v;
  }
  /* share of children who stay in the community as adults (published retention where known) */
  const RET = { amish: 87, haredi: 88, hutterites: 80, oom: 85, mennonites: 85, weaverland: 85, holdeman: 80, laestadians: 80, oldbelievers: 70, lafamille: 80, mormonfund: 75 };

  /* young-adult age profile for converts / net migration */
  const CONV = (() => { const w = new Float64Array(AGES); let s = 0; for (let x = 0; x < AGES; x++) { const v = Math.exp(-0.12 * (x - 25) - Math.exp(-0.5 * (x - 25))) + 0.02 * Math.exp(-0.15 * x); w[x] = v; s += v; } return w.map(v => v / s); })();

  function stableStart(people, p) {
    const sm = P.survival(p.e0 - 2.5), sf = P.survival(p.e0 + 2.5), fert = P.fertShape(p.mab);
    const stay = retentionVec(p.ret);
    // net reproduction and intrinsic growth rate (Lotka), solved by bisection
    const lf = [1]; for (let x = 0; x < AGES - 1; x++) lf.push(lf[x] * sf.S[x] * stay[x]);
    const nrr = r => { let s = 0; for (let x = 15; x <= 49; x++) s += p.tfr * fert[x] * 0.488 * lf[x] * Math.exp(-r * (x + 0.5)); return s; };
    let lo = -0.1, hi = 0.1; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (nrr(mid) > 1) lo = mid; else hi = mid; }
    const r = (lo + hi) / 2;
    const M = new Float64Array(AGES), F = new Float64Array(AGES);
    let lm = 1, lfx = 1, tot = 0;
    for (let x = 0; x < AGES; x++) {
      const d = Math.exp(-r * (x + 0.5));
      M[x] = 0.512 * lm * d; F[x] = 0.488 * lfx * d; tot += M[x] + F[x];
      lm *= (sm.S[Math.min(x, 99)]) * stay[x]; lfx *= (sf.S[Math.min(x, 99)]) * stay[x];
    }
    for (let x = 0; x < AGES; x++) { M[x] *= people / tot; F[x] *= people / tot; }
    return { M, F, r };
  }
  /* annual probability of staying, by age: leaving happens between 16 and 25 */
  function retentionVec(retPct) {
    const v = new Float64Array(AGES).fill(1), q = Math.pow(retPct / 100, 1 / 10);
    for (let x = 16; x < 26; x++) v[x] = q;
    return v;
  }
  function project(m, p) {
    const st = stableStart(p.people, { ...p, tfr: p.tfr0 });
    let M = st.M, F = st.F;
    const out = [];
    const stay = retentionVec(p.ret);
    const sm = P.survival(p.e0 - 2.5), sf = P.survival(p.e0 + 2.5), fert = P.fertShape(p.mab);
    for (let y = BASE; y <= p.end; y++) {
      const tfr = y >= p.ty ? p.tfr1 : p.tfr0 + (p.tfr1 - p.tfr0) * (y - BASE) / Math.max(1, p.ty - BASE);
      const s = P.stats(M, F);
      const u18 = (() => { let a = 0; for (let x = 0; x < 18; x++) a += M[x] + F[x]; return a / s.total; })();
      out.push({ year: y, M, F, tfr, total: s.total, median: s.median, u18 });
      if (y === p.end) break;
      const M2 = new Float64Array(AGES), F2 = new Float64Array(AGES);
      let left = 0;
      for (let x = 0; x < 99; x++) {
        const a = M[x] * sm.S[x], b = F[x] * sf.S[x];
        M2[x + 1] = a * stay[x]; F2[x + 1] = b * stay[x]; left += (a + b) * (1 - stay[x]);
      }
      M2[100] = M[99] * sm.S[99] + M[100] * sm.Sopen; F2[100] = F[99] * sf.S[99] + F[100] * sf.Sopen;
      let B = 0; for (let x = 15; x <= 49; x++) B += tfr * fert[x] * (F[x] + F2[x]) / 2;
      M2[0] = B * 0.512 * sm.L0; F2[0] = B * 0.488 * sf.L0;
      if (p.conv) for (let x = 0; x < AGES; x++) { M2[x] = Math.max(0, M2[x] + p.conv * 0.5 * CONV[x]); F2[x] = Math.max(0, F2[x] + p.conv * 0.5 * CONV[x]); }
      out[out.length - 1].births = B; out[out.length - 1].left = left;
      M = M2; F = F2;
    }
    return out;
  }

  /* ---------- UI ---------- */
  const css = document.createElement('style');
  css.textContent = `
  .cp-back{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:50;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:24px 12px}
  .cp{background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius:16px;max-width:1100px;width:100%;padding:20px 22px 24px;box-shadow:0 10px 40px rgba(0,0,0,.3)}
  .cp h2{margin:0;font-size:22px}.cp .sub{color:var(--ink-2);margin:2px 0 14px;font-size:13.5px}
  .cp-x{float:right;border:1px solid var(--border);background:none;border-radius:8px;width:34px;height:34px;font-size:18px;cursor:pointer;color:var(--ink)}
  .cp-grid{display:grid;grid-template-columns:300px minmax(0,1fr);gap:22px}
  .cp-ctl label{display:block;font-size:13px;margin:0 0 12px}
  .cp-ctl .lr{display:flex;justify-content:space-between;font-weight:600;margin-bottom:3px}
  .cp-ctl .lr output{font-variant-numeric:tabular-nums}
  .cp-ctl input[type=range]{width:100%;accent-color:var(--accent)}
  .cp-ctl .hint{color:var(--muted);font-size:11.5px;margin-top:2px;font-weight:400}
  .cp-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}
  .cp-kpi{background:var(--surface-2);border-radius:10px;padding:8px 10px}.cp-kpi b{display:block;font-size:19px;font-variant-numeric:tabular-nums}.cp-kpi span{font-size:11.5px;color:var(--ink-2)}
  .cp-row{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:16px}
  .cp h3{font-size:13px;margin:6px 0 4px;color:var(--ink-2)}
  .cp-year{display:flex;align-items:center;gap:10px;margin:4px 0 8px}.cp-year b{font-size:22px;min-width:3em;font-variant-numeric:tabular-nums}.cp-year input{flex:1;accent-color:var(--accent)}
  .cp-year button{border:1px solid var(--border);background:var(--surface);border-radius:8px;width:34px;height:34px;cursor:pointer;color:var(--ink)}
  .cp svg text{fill:var(--muted);font-size:10px}
  .cp-note{font-size:11.5px;color:var(--muted);margin-top:12px;line-height:1.5}
  .cp-btn{border:1px solid var(--border);background:var(--surface-2);border-radius:8px;padding:5px 10px;cursor:pointer;color:var(--ink);font-size:12.5px}
  .row[data-member].cp-can .name,.row[data-member].cp-can .expand span{cursor:pointer}
  .cp-ico{display:inline-block;margin-left:6px;font-size:11px;color:var(--accent);border:1px solid var(--border);border-radius:6px;padding:0 5px;vertical-align:1px}
  @media(max-width:820px){.cp-grid,.cp-row{grid-template-columns:1fr}.cp-kpis{grid-template-columns:repeat(2,1fr)}}`;
  document.head.append(css);

  const fmtN = v => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 1 : 2) + ' M' : v >= 1e3 ? Math.round(v / 1e3) + 'k' : Math.round(v) + '';
  let S = null, cur = null, play = null;

  function open(id) {
    const m = byId[id]; if (!m || !m.people) return;
    const t0 = +parseTfr(m.tfr).toFixed(2);
    S = { id, people: m.people, tfr0: t0, tfr1: t0, ty: 2075, ret: m.ret ?? RET[id] ?? 80, e0: 80, mab: 30, conv: 0, end: 2125, year: 2125 };
    const back = document.createElement('div'); back.className = 'cp-back';
    back.innerHTML = `<div class="cp" role="dialog" aria-modal="true" aria-label="Population projection">
      <button class="cp-x" aria-label="Close">×</button>
      <h2>${m.name}</h2><p class="sub">${m.tradition} · ${m.region || ''} · ${fmtN(m.people)} people today · TFR ${m.tfr} (${m.src || ''})</p>
      <div class="cp-grid"><div class="cp-ctl" id="cp-ctl"></div><div>
        <div class="cp-kpis" id="cp-kpis"></div>
        <div class="cp-year"><button id="cp-play" aria-label="Play">▶</button><b id="cp-yl"></b><input type="range" id="cp-y" min="${BASE}" step="1"></div>
        <div class="cp-row"><div><h3>Population by age <span id="cp-pt"></span></h3><div id="cp-pyr"></div></div>
        <div><h3>Population</h3><div id="cp-pop"></div><h3>Births per year and people leaving</h3><div id="cp-bl"></div></div></div>
        <p class="cp-note">Cohort-component model, one-year steps from ${BASE}, the same mortality and fertility-by-age engine as the Pyramid tab. The starting age structure is not known for most groups, so it is the stable population implied by today’s fertility, retention and life expectancy. Retention = share of children raised in the group who stay as adults (leaving happens at ages 16–25). Estimates of people and TFR are rough; treat results as scenarios, not forecasts.</p>
      </div></div></div>`;
    document.body.append(back);
    const close = () => { stop(); back.remove(); document.removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    back.addEventListener('click', e => { if (e.target === back) close(); });
    back.querySelector('.cp-x').onclick = close; document.addEventListener('keydown', esc);
    controls(); run();
  }
  const CTL = [
    ['people', 'People today', 100, 5e6, 100, v => fmtN(v), 'starting population'],
    ['tfr0', 'Fertility now (TFR)', 1, 9, 0.05, v => v.toFixed(2), 'children per woman'],
    ['tfr1', 'Fertility later', 1, 9, 0.05, v => v.toFixed(2), 'TFR reached by the year below'],
    ['ty', '…reached by', 2026, 2125, 1, v => v, ''],
    ['ret', 'Retention', 30, 100, 1, v => v + '%', 'children who stay in the group as adults'],
    ['e0', 'Life expectancy', 60, 90, 0.5, v => v.toFixed(1) + ' yrs', 'at birth, both sexes'],
    ['mab', 'Mean age of mothers', 24, 36, 0.5, v => v.toFixed(1), 'at birth of a child'],
    ['conv', 'Converts / net migration', -5000, 5000, 50, v => (v > 0 ? '+' : '') + fmtN(v) + '/yr', 'people joining per year (negative = leaving)'],
    ['end', 'Project to', 2050, 2200, 5, v => v, ''],
  ];
  function controls() {
    const el = document.getElementById('cp-ctl');
    el.innerHTML = CTL.map(([k, lab, mn, mx, st, f, h]) => `<label><span class="lr">${lab}<output id="cp-o-${k}">${f(S[k])}</output></span><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${S[k]}">${h ? `<span class="hint">${h}</span>` : ''}</label>`).join('') +
      `<button class="cp-btn" id="cp-reset">Reset</button>`;
    el.querySelectorAll('input').forEach(i => i.oninput = () => {
      const k = i.dataset.k; const prev = S[k]; S[k] = +i.value;
      if (k === 'tfr0' && Math.abs(S.tfr1 - prev) < 1e-9) { S.tfr1 = S.tfr0; const t1 = el.querySelector('[data-k=tfr1]'); t1.value = S.tfr1; document.getElementById('cp-o-tfr1').textContent = S.tfr1.toFixed(2); } document.getElementById('cp-o-' + k).textContent = CTL.find(c => c[0] === k)[5](S[k]);
      if (k === 'end') S.year = Math.min(S.year, S.end);
      run();
    });
    document.getElementById('cp-reset').onclick = () => { const id = S.id; document.querySelector('.cp-back').remove(); open(id); };
  }
  function run() {
    cur = project(byId[S.id], S);
    const y = document.getElementById('cp-y'); y.max = S.end; y.value = S.year = Math.min(S.year, S.end);
    y.oninput = () => { S.year = +y.value; draw(); };
    document.getElementById('cp-play').onclick = () => {
      if (play) return stop();
      if (S.year >= S.end) S.year = BASE;
      document.getElementById('cp-play').textContent = '❚❚';
      play = setInterval(() => { if (S.year >= S.end) return stop(); S.year++; document.getElementById('cp-y').value = S.year; draw(); }, 90);
    };
    draw();
  }
  function stop() { clearInterval(play); play = null; const b = document.getElementById('cp-play'); if (b) b.textContent = '▶'; }
  function draw() {
    const o = cur[S.year - BASE], first = cur[0], last = cur[cur.length - 1];
    document.getElementById('cp-yl').textContent = S.year;
    const at = y => cur[Math.min(cur.length - 1, y - BASE)];
    const growth = (Math.pow(last.total / first.total, 1 / (cur.length - 1)) - 1) * 100;
    document.getElementById('cp-kpis').innerHTML = [
      [fmtN(o.total), 'people in ' + S.year],
      [(o.total / first.total).toFixed(o.total / first.total >= 10 ? 0 : 1) + '×', 'vs ' + BASE],
      [growth.toFixed(1) + '%', 'average growth per year'],
      [growth > 0 ? Math.round(Math.log(2) / Math.log(1 + growth / 100)) + ' yrs' : '—', 'doubling time'],
      [o.median.toFixed(1), 'median age'],
      [Math.round(o.u18 * 100) + '%', 'under 18'],
      [fmtN(at(2050).total), 'in 2050'],
      [fmtN(at(2100).total), 'in 2100'],
    ].map(([b, s]) => `<div class="cp-kpi"><b>${b}</b><span>${s}</span></div>`).join('');
    pyramid(document.getElementById('cp-pyr'), o, first);
    document.getElementById('cp-pt').textContent = '· outline ' + BASE;
    line(document.getElementById('cp-pop'), [{ pts: cur.map(r => [r.year, r.total]), c: 'var(--accent)' }]);
    line(document.getElementById('cp-bl'), [{ pts: cur.filter(r => r.births != null).map(r => [r.year, r.births]), c: 'var(--age2)' }, { pts: cur.filter(r => r.left != null).map(r => [r.year, r.left]), c: 'var(--female)' }], true);
  }
  const g5 = a => { const o = []; for (let i = 0; i < 100; i += 5) { let s = 0; for (let j = i; j < i + 5; j++) s += a[j]; o.push(s); } o.push(a[100]); return o; };
  function pyramid(el, o, ref) {
    const W = el.clientWidth || 440, H = 300, mid = W / 2, n = 21, bh = (H - 18) / n;
    const M = g5(o.M), F = g5(o.F), RM = g5(ref.M), RF = g5(ref.F);
    const sh = (a, tot) => a.map(v => v / tot * 100), tO = o.total, tR = ref.total;
    const m = sh(M, tO), f = sh(F, tO), rm = sh(RM, tR), rf = sh(RF, tR);
    const mx = Math.max(...m, ...f, ...rm, ...rf) * 1.05, sc = v => v / mx * (mid - 26);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
    for (let i = 0; i < n; i++) {
      const y = H - 18 - (i + 1) * bh;
      s += `<rect x="${mid - 14 - sc(m[i])}" y="${y + .5}" width="${sc(m[i])}" height="${bh - 1}" fill="var(--male)"/><rect x="${mid + 14}" y="${y + .5}" width="${sc(f[i])}" height="${bh - 1}" fill="var(--female)"/>`;
      if (i % 2 === 0) s += `<text x="${mid}" y="${y + bh - 2}" text-anchor="middle">${i === 20 ? '100+' : i * 5}</text>`;
    }
    for (let i = 0; i < n; i++) {
      const y = H - 18 - (i + 1) * bh, lab = i === 20 ? '100+' : `${i * 5}–${i * 5 + 4}`;
      s += `<rect class="cp-hit" x="0" y="${y}" width="${W}" height="${bh}" fill="transparent"><title>Age ${lab}\nMen: ${Math.round(M[i]).toLocaleString('en-US')} (${m[i].toFixed(1)}%)\nWomen: ${Math.round(F[i]).toLocaleString('en-US')} (${f[i].toFixed(1)}%)\nStart year: ${(rm[i] + rf[i]).toFixed(1)}% of total</title></rect>`;
    }
    const pl = (a, dir) => { let d = ''; for (let i = 0; i < n; i++) { const y = H - 18 - (i + 1) * bh, x = dir < 0 ? mid - 14 - sc(a[i]) : mid + 14 + sc(a[i]); d += (i ? 'L' : 'M') + x + ',' + (y + bh) + 'L' + x + ',' + y; } return d; };
    s += `<path d="${pl(rm, -1)}" fill="none" stroke="var(--ink)" stroke-width="1"/><path d="${pl(rf, 1)}" fill="none" stroke="var(--ink)" stroke-width="1"/>`;
    s += `<text x="2" y="${H - 3}">Men · % of total</text><text x="${W - 2}" y="${H - 3}" text-anchor="end">Women</text></svg>`;
    el.innerHTML = s;
  }
  function line(el, series, legend) {
    const W = el.clientWidth || 440, H = 140, l = 46, r = 8, t = 6, b = 18;
    const xs = [BASE, S.end], all = series.flatMap(s => s.pts.map(p => p[1])), ym = Math.max(...all, 1) * 1.05;
    const X = v => l + (v - xs[0]) / (xs[1] - xs[0]) * (W - l - r), Y = v => H - b - v / ym * (H - b - t);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
    for (let k = 0; k <= 4; k++) { const v = ym / 4 * k; s += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--grid)"/><text x="${l - 4}" y="${Y(v) + 3}" text-anchor="end">${fmtN(v)}</text>`; }
    const step = (S.end - BASE) > 100 ? 50 : 25;
    for (let y = Math.ceil(BASE / step) * step; y <= S.end; y += step) s += `<text x="${X(y)}" y="${H - 4}" text-anchor="middle">${y}</text>`;
    for (const se of series) s += `<path d="${se.pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('')}" fill="none" stroke="${se.c}" stroke-width="2"/>`;
    s += `<line x1="${X(S.year)}" x2="${X(S.year)}" y1="${t}" y2="${H - b}" stroke="var(--muted)" stroke-dasharray="2 3"/>`;
    if (legend) s += `<text x="${l + 6}" y="${t + 10}" style="fill:var(--age2)">births</text><text x="${l + 50}" y="${t + 10}" style="fill:var(--female)">leaving</text>`;
    el.innerHTML = s + '</svg>';
  }

  /* hook into the table: rows of communities with a population open the projection */
  const rows = document.getElementById('rows');
  const mark = () => rows.querySelectorAll('.row[data-member]').forEach(r => {
    const m = byId[r.dataset.member]; if (!m || !m.people || r.classList.contains('cp-can')) return;
    r.classList.add('cp-can'); const nm = r.querySelector('.name'); if (nm && !nm.querySelector('.cp-ico')) nm.insertAdjacentHTML('beforeend', '<span class="cp-ico" title="Project population">↗ project</span>');
  });
  mark();
  rows.addEventListener('click', e => {
    if (e.target.closest('input,label.tog,[data-expand],[data-edit],.ce-add') || document.body.classList.contains('ce-on')) return;
    const r = e.target.closest('.row[data-member]'); if (!r) return;
    const m = byId[r.dataset.member]; if (m && m.people) open(m.id);
  });
  /* single-member traditions (Haredi, Old Believers, Dutch Reformed): open from the tradition row too */
  rows.addEventListener('dblclick', e => { const r = e.target.closest('.row.group'); if (!r) return; const t = TR.find(x => x.id === r.dataset.row); if (t && t.members.length === 1 && t.members[0].people) open(t.members[0].id); });
  window.HFCProject = { open, project, parseTfr };
})();
