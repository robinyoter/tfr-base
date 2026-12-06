/* Communities editor: add, change and delete traditions and communities in the browser.
   Changes are kept in this browser (localStorage "hfc-data-v1") and can be exported as communities-data.js,
   which replaces the site's default list for everyone once it is pushed to the repository. */
(function () {
  const TR = window.HFC_TRADITIONS; if (!TR) return;
  const KEY = 'hfc-data-v1';
  const rows = document.getElementById('rows'), tools = document.querySelector('.hfc .tools') || document.querySelector('.tools');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const on = sessionStorage.getItem('hfc-edit') === '1';

  const css = document.createElement('style');
  css.textContent = `
  .ce-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px;padding:10px 12px;border:1px dashed var(--accent,#c4562f);border-radius:10px;font-size:12.5px}
  .ce-bar .ce-msg{color:var(--muted);flex:1 1 220px}
  .ce-btn{font:inherit;font-size:12.5px;font-weight:600;padding:5px 10px;border-radius:8px;border:1px solid var(--grid,#ddd);background:var(--surface,#fff);color:var(--ink,#222);cursor:pointer}
  .ce-btn.pri{background:var(--accent,#c4562f);border-color:var(--accent,#c4562f);color:#fff}
  .ce-btn.danger{color:#c0392b}
  .ce-pen{font:inherit;font-size:12px;border:0;background:none;color:var(--accent,#c4562f);cursor:pointer;padding:0 4px;margin-left:4px}
  .ce-add{font:inherit;font-size:12.5px;font-weight:600;color:var(--accent,#c4562f);background:none;border:0;cursor:pointer;padding:6px 0 6px 30px;display:block}
  .ce-tog{margin-right:auto}
  dialog.ce-dlg{border:1px solid var(--grid,#ddd);border-radius:14px;padding:0;max-width:520px;width:calc(100% - 24px);background:var(--surface,#fff);color:var(--ink,#222)}
  dialog.ce-dlg::backdrop{background:#0006}
  .ce-dlg form{padding:18px 20px;display:grid;gap:10px}
  .ce-dlg h3{margin:0 0 4px;font-size:17px}
  .ce-dlg label{display:grid;gap:3px;font-size:12px;font-weight:600;color:var(--muted)}
  .ce-dlg input,.ce-dlg select,.ce-dlg textarea{font:inherit;font-size:14px;font-weight:400;color:var(--ink,#222);background:var(--page,#fff);border:1px solid var(--grid,#ddd);border-radius:8px;padding:7px 9px}
  .ce-dlg textarea{min-height:70px;resize:vertical}
  .ce-dlg .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .ce-dlg .hint{font-size:11.5px;font-weight:400;color:var(--muted)}
  .ce-dlg .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:6px}
  .ce-dlg .acts .ce-btn.danger{margin-right:auto}`;
  document.head.appendChild(css);

  /* footnotes written in the editor are shown in Notes and sources */
  const notes = document.querySelector('.hfc-notes');
  if (notes) TR.forEach(t => t.members.flatMap(m => m.kids || [m]).forEach(m => {
    if (!m.footnote) return;
    const p = document.createElement('p');
    p.innerHTML = `${m.mark ? `<span class="m">${esc(m.mark)}</span> ` : ''}<b>${esc(m.name)}:</b> ${esc(m.footnote)}`;
    notes.appendChild(p);
  }));

  /* toolbar */
  const tb = document.createElement('button'); tb.type = 'button'; tb.className = 'reset ce-tog'; tb.textContent = on ? 'Done editing' : '✎ Edit data';
  tools.prepend(tb);
  tb.addEventListener('click', () => { sessionStorage.setItem('hfc-edit', on ? '0' : '1'); location.reload(); });
  if (!on && window.HFC_EDITED) {
    const n = document.createElement('span'); n.className = 'hint'; n.style.cssText = 'font-size:12px;color:var(--muted);margin-right:10px';
    n.textContent = 'Showing your edited data (saved in this browser).'; tools.insertBefore(n, tb.nextSibling);
  }
  if (!on) return;
  document.body.classList.add('ce-on');

  const save = () => { localStorage.setItem(KEY, JSON.stringify(TR)); location.reload(); };
  const slug = s => (String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'group');
  const allIds = () => new Set(TR.flatMap(t => [t.id, ...t.members.flatMap(m => [m.id, ...(m.kids || []).map(k => k.id)])]));
  const newId = name => { const ids = allIds(); let b = slug(name), id = b, i = 2; while (ids.has(id)) id = b + '-' + i++; return id; };
  const find = id => {
    for (const t of TR) {
      if (t.id === id) return { kind: 'trad', obj: t, t };
      for (const m of t.members) {
        if (m.id === id) return { kind: m.kids ? 'fam' : 'comm', obj: m, t, list: t.members };
        for (const k of m.kids || []) if (k.id === id) return { kind: 'comm', obj: k, t, fam: m, list: m.kids };
      }
    }
    return null;
  };

  /* bar with export / import / reset */
  const bar = document.createElement('div'); bar.className = 'ce-bar';
  bar.innerHTML = `<span class="ce-msg">Edit mode: click ✎ to change a row, “+ Add” to add one. Changes are saved in this browser. To publish them for everyone, Export and put the file in the site folder, then push.</span>
    <button type="button" class="ce-btn" id="ce-newt">+ Tradition</button>
    <button type="button" class="ce-btn pri" id="ce-exp">Export file</button>
    <button type="button" class="ce-btn" id="ce-imp">Import</button>
    <button type="button" class="ce-btn danger" id="ce-rst">Reset to site data</button>`;
  tools.parentNode.insertBefore(bar, tools);

  const dataJs = () => '/* Communities data: the site\'s default list. Edits made in the page\'s editor are kept in the browser;\n   use Export in the editor to get an updated copy of this file. */\nwindow.HFC_DATA = ' + JSON.stringify(TR, null, 2) + ';\n';
  document.getElementById('ce-exp').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dataJs()], { type: 'text/javascript' }));
    a.download = 'communities-data.js'; document.body.appendChild(a); a.click(); a.remove();
  };
  document.getElementById('ce-imp').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.js,.json';
    inp.onchange = async () => {
      const txt = await inp.files[0].text();
      try {
        const json = txt.slice(txt.indexOf('['), txt.lastIndexOf(']') + 1);
        const d = JSON.parse(json); if (!Array.isArray(d)) throw 0;
        localStorage.setItem(KEY, JSON.stringify(d)); location.reload();
      } catch (e) { alert('This file could not be read. Use a file made with Export.'); }
    };
    inp.click();
  };
  document.getElementById('ce-rst').onclick = () => {
    if (confirm('Discard all edits made in this browser and go back to the site data?')) { localStorage.removeItem(KEY); location.reload(); }
  };
  document.getElementById('ce-newt').onclick = () => openForm({ kind: 'trad', obj: null });

  /* pencils on rows, + Add at the end of each list */
  rows.querySelectorAll('.row.group[data-row], .row[data-member]').forEach(r => {
    const id = r.dataset.member || r.dataset.row;
    const host = r.querySelector('.name, .expand.name'); if (!host) return;
    host.insertAdjacentHTML(host.matches('.expand') ? 'afterend' : 'beforeend', `<button type="button" class="ce-pen" data-edit="${esc(id)}" title="Edit">✎ edit</button>`);
  });
  TR.forEach(t => {
    const k = document.getElementById('kids-' + t.id); if (!k) return;
    k.insertAdjacentHTML('beforeend', `<button type="button" class="ce-add" data-addto="${esc(t.id)}">+ Add community to ${esc(t.name)}</button>`);
    t.members.filter(m => m.kids).forEach(m => {
      const kk = document.getElementById('kids-' + m.id);
      if (kk) kk.insertAdjacentHTML('beforeend', `<button type="button" class="ce-add" style="padding-left:48px" data-addto="${esc(t.id)}" data-fam="${esc(m.id)}">+ Add to ${esc(m.name)}</button>`);
    });
  });
  rows.addEventListener('click', e => {
    const p = e.target.closest('[data-edit]'), a = e.target.closest('[data-addto]');
    if (!p && !a) return;
    e.preventDefault(); e.stopPropagation();
    if (p) { const f = find(p.dataset.edit); if (f) openForm(f); }
    else openForm({ kind: 'comm', obj: null, t: TR.find(x => x.id === a.dataset.addto), famId: a.dataset.fam || '' });
  }, true);

  /* the form */
  const dlg = document.createElement('dialog'); dlg.className = 'ce-dlg'; document.body.appendChild(dlg);
  const field = (name, label, val, opts = {}) => opts.area
    ? `<label>${label}<textarea name="${name}" placeholder="${esc(opts.ph || '')}">${esc(val)}</textarea>${opts.hint ? `<span class="hint">${opts.hint}</span>` : ''}</label>`
    : `<label>${label}<input name="${name}" type="${opts.type || 'text'}" value="${esc(val)}" placeholder="${esc(opts.ph || '')}"${opts.req ? ' required' : ''}${opts.min != null ? ` min="${opts.min}"` : ''}${opts.max != null ? ` max="${opts.max}"` : ''}>${opts.hint ? `<span class="hint">${opts.hint}</span>` : ''}</label>`;

  function openForm(f) {
    const o = f.obj || {}, isNew = !f.obj;
    let body = '';
    if (f.kind === 'trad') {
      body = `<h3>${isNew ? 'New tradition' : 'Edit tradition'}</h3>
        ${field('name', 'Name', o.name, { req: true, ph: 'e.g. Anabaptist' })}
        ${field('desc', 'Description under the name', o.desc, { ph: 'e.g. Plain churches' })}
        ${field('range', 'TFR range shown on the row', o.range, { ph: 'e.g. 3–8' })}`;
    } else if (f.kind === 'fam') {
      body = `<h3>Edit group</h3>
        ${field('name', 'Name', o.name, { req: true })}
        ${field('region', 'Description under the name', o.region)}
        ${field('range', 'TFR range', o.range)}`;
    } else {
      const t = f.t, fams = t.members.filter(m => m.kids), curFam = f.fam ? f.fam.id : (f.famId || '');
      body = `<h3>${isNew ? 'New community' : 'Edit community'}</h3>
        ${field('name', 'Name', o.name, { req: true, ph: 'e.g. Amish' })}
        ${field('region', 'Description under the name', o.region, { ph: 'e.g. North America · horse-and-buggy' })}
        <div class="two">${field('people', 'People', o.people, { type: 'number', req: true, min: 0 })}${field('tfr', 'TFR (text)', o.tfr, { ph: '≈6.1, 3.5–4, 5+', hint: 'The projection uses the middle of a range.' })}</div>
        <div class="two">${field('src', 'TFR source (small text)', o.src, { ph: 'e.g. US, 2025 study' })}${field('ret', 'Retention, % (projection)', o.ret, { type: 'number', min: 0, max: 100, ph: 'default 80' })}</div>
        <div class="two">${field('note', 'Extra note (orange)', o.note)}${field('mark', 'Footnote mark', o.mark, { ph: '† ‡ § …' })}</div>
        ${field('footnote', 'Footnote text (shown in Notes and sources)', o.footnote, { area: true })}
        <div class="two"><label>Tradition<select name="trad">${TR.map(x => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        <label>Inside group<select name="fam"><option value="">—</option>${TR.flatMap(x => x.members.filter(m => m.kids).map(m => `<option value="${esc(m.id)}" data-t="${esc(x.id)}"${m.id === curFam ? ' selected' : ''}>${esc(x.name)} › ${esc(m.name)}</option>`)).join('')}</select></label></div>`;
    }
    dlg.innerHTML = `<form method="dialog">${body}<div class="acts">${isNew ? '' : '<button type="button" class="ce-btn danger" data-del>Delete</button>'}<button type="button" class="ce-btn" data-cancel>Cancel</button><button class="ce-btn pri">Save</button></div></form>`;
    const form = dlg.querySelector('form');
    dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
    const famSel = form.elements.fam, tradSel = form.elements.trad;
    if (famSel) famSel.onchange = () => { const opt = famSel.selectedOptions[0]; if (opt && opt.dataset.t) tradSel.value = opt.dataset.t; };
    if (tradSel) tradSel.onchange = () => { const opt = famSel.selectedOptions[0]; if (opt && opt.dataset.t && opt.dataset.t !== tradSel.value) famSel.value = ''; };
    const del = dlg.querySelector('[data-del]');
    if (del) del.onclick = () => {
      const what = f.kind === 'trad' ? `the tradition “${o.name}” and all its communities` : f.kind === 'fam' ? `the group “${o.name}” and all its communities` : `“${o.name}”`;
      if (!confirm(`Delete ${what}? You can undo with Reset to site data (this also drops your other edits).`)) return;
      if (f.kind === 'trad') TR.splice(TR.indexOf(o), 1);
      else { f.list.splice(f.list.indexOf(o), 1); if (f.fam && !f.fam.kids.length) f.t.members.splice(f.t.members.indexOf(f.fam), 1); }
      save();
    };
    form.onsubmit = e => {
      e.preventDefault();
      const v = n => (form.elements[n] ? form.elements[n].value.trim() : '');
      const set = (obj, k, val) => { if (val === '' || val == null) delete obj[k]; else obj[k] = val; };
      if (f.kind === 'trad') {
        const t = o; if (isNew) { t.id = newId(v('name')); t.members = []; TR.push(t); }
        set(t, 'name', v('name')); set(t, 'desc', v('desc')); set(t, 'range', v('range'));
      } else if (f.kind === 'fam') {
        set(o, 'name', v('name')); set(o, 'region', v('region')); set(o, 'range', v('range'));
      } else {
        const c = o; if (isNew) c.id = newId(v('name'));
        ['name', 'region', 'tfr', 'src', 'note', 'mark', 'footnote'].forEach(k => set(c, k, v(k)));
        c.people = Math.max(0, Math.round(+v('people') || 0));
        const r = v('ret'); if (r === '') delete c.ret; else c.ret = Math.max(0, Math.min(100, +r));
        /* place: tradition, optionally inside a group */
        const tNew = TR.find(x => x.id === v('trad')), famNew = v('fam') ? tNew.members.find(m => m.id === v('fam')) : null;
        const target = famNew ? famNew.kids : tNew.members;
        if (!isNew && f.list !== target) { f.list.splice(f.list.indexOf(c), 1); if (f.fam && !f.fam.kids.length) f.t.members.splice(f.t.members.indexOf(f.fam), 1); }
        if (isNew || f.list !== target) target.push(c);
      }
      save();
    };
    dlg.showModal();
  }
})();
