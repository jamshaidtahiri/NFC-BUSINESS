/* The pieces every page is made of: windows, forms, short messages. */
(function (root) {
  'use strict';
  const A = root.APP, TD = root.TD, { h, icon, num } = A, K = A.kit = {};

  let timer;
  K.toast = function (text, o) {
    o = o || {}; let t = document.getElementById('toast'); if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.append(t); }
    t.replaceChildren(h('span', {}, text)); if (o.do) t.append(h('button', { type: 'button', onclick() { t.className = ''; o.run(); } }, o.do)); t.className = 'on'; clearTimeout(timer); timer = setTimeout(() => { t.className = ''; }, o.do || o.long ? 8000 : 3500);
  };
  K.sheet = function (title, body, o) {
    o = o || {}; const d = h('dialog', { class: 'sheet' + (o.wide ? ' wide' : ''), 'aria-label': title }), close = () => { if (d.open) d.close(); };
    d.append(h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { type: 'button', class: 'round', 'aria-label': 'Close', onclick: close }, icon('close'))), h('div', { class: 'sheet-body' }, body(close)));
    d.addEventListener('close', () => { d.remove(); if (o.onclose) o.onclose(); }); d.addEventListener('click', e => { if (e.target === d && !d.querySelector('form')) close(); });
    document.body.append(d); d.showModal(); const f = o.focus !== false && d.querySelector('.sheet-body input:not([type=checkbox]), .sheet-body textarea'); if (f && window.matchMedia && window.matchMedia('(min-width:900px)').matches) f.focus(); return d;
  };
  K.menu = (title, items) => K.sheet(title, close => h('div', { class: 'menu' }, items.filter(Boolean).map(i => h('button', { type: 'button', class: i.bad ? 'bad' : null, onclick() { close(); i.run(); } }, i.text, i.sub ? h('small', {}, i.sub) : null))));
  K.ask = (title, words, yes, run, bad) => K.sheet(title, close => [words ? [].concat(words).map(w => h('p', {}, w)) : null, h('div', { class: 'row end' }, h('button', { type: 'button', onclick: close }, 'Cancel'), h('button', { type: 'button', class: bad ? 'bad' : 'go', onclick() { close(); run(); } }, yes))]);
  K.download = function (name, data, type) { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: type || 'application/json' })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); };
  K.pickFile = function (accept, run, many) { const i = h('input', { type: 'file', accept, multiple: many, class: 'hide' }); i.addEventListener('change', () => { if (i.files.length) run(many ? [...i.files] : i.files[0]); i.remove(); }); document.body.append(i); i.click(); };
  K.copy = async function (text, said) { try { await navigator.clipboard.writeText(text); K.toast(said || 'Copied.'); } catch (e) { K.sheet('Copy this', () => h('textarea', { rows: 10, readonly: true, value: text })); } };
  K.btn = (text, run, cls, ic) => h('button', { type: 'button', class: cls || null, onclick: run }, ic ? icon(ic) : null, text);
  K.link = (text, to, cls) => h('a', { href: to, class: cls || null, target: /^(https?|mailto):/.test(to) ? '_blank' : null, rel: /^https?:/.test(to) ? 'noopener noreferrer' : null }, text);
  K.chip = (text, tone) => h('span', { class: 'chip ' + (tone || '') }, text);
  K.bar = (value, max, label) => h('div', { class: 'bar', role: 'img', 'aria-label': label || Math.round(value) + ' of ' + max }, h('i', { vars: { '--w': Math.max(0, Math.min(100, max ? value / max * 100 : 0)) + '%' } }));
  K.empty = (text, button) => h('div', { class: 'empty' }, h('p', {}, text), button || null);
  K.stat = (label, value, sub, tone) => h('div', { class: 'stat ' + (tone || '') }, h('span', {}, label), h('strong', {}, value), sub ? h('small', {}, sub) : null);
  K.head = (title, sub, ...buttons) => h('header', { class: 'phead' }, h('div', {}, h('h1', {}, title), sub ? h('p', {}, sub) : null), h('div', { class: 'row' }, buttons));
  K.card = (title, body, more) => h('section', { class: 'card' }, title ? h('div', { class: 'chead' }, h('h2', {}, title), more || null) : null, body);
  K.tabs = (list, at) => h('nav', { class: 'tabs' }, list.map(([to, text]) => h('a', { href: to, 'aria-current': to === at ? 'page' : null }, text)));
  /* A row that opens something: a main line, a second line and something on the right. */
  /* On a phone a table with three or more columns shows one block per line, each number with its own name. */
  K.cards = (box, full) => {
    const t = box.querySelector('table'), heads = [...t.querySelectorAll('thead th')].map(x => x.textContent); if (heads.length < 3) return box;
    t.classList.add('cards'); if (full) t.classList.add('full');
    t.querySelectorAll('tbody tr').forEach(r => { const c = [...r.children]; if (c.length === heads.length) c.forEach((x, i) => { if (i && heads[i]) x.dataset.l = heads[i]; }); }); return box;
  };
  K.row = (to, main, sub, right, late) => h(typeof to === 'function' ? 'button' : 'a', { class: 'line' + (late ? ' late' : ''), href: typeof to === 'string' ? to : null, type: typeof to === 'function' ? 'button' : null, onclick: typeof to === 'function' ? to : null }, h('span', { class: 'lmain' }, h('b', { dir: 'auto' }, main), sub ? h('small', {}, sub) : null), right ? h('span', { class: 'lright' }, right) : null);

  /* ---------- Forms ---------- */
  const opts = o => (typeof o === 'function' ? o() : o || []).map(x => Array.isArray(x) ? x : [x, x]);
  K.shops = blank => [['', blank || 'Choose a shop']].concat(A.db.all('shop').sort((a, b) => a.name.localeCompare(b.name)).map(s => [s.id, s.name]));
  function field(f, v, ctx) {
    const id = 'f' + Math.random().toString(36).slice(2), t = f.type || 'text', base = { id, name: f.k, required: f.must }; let el, get;
    if (t === 'area') { el = h('textarea', Object.assign(base, { rows: f.rows || 3, value: v || '', dir: 'auto' })); get = () => el.value.trim(); }
    else if (t === 'pick') { const l = opts(f.options); el = h('select', base, l.map(([k, n]) => h('option', { value: k }, n))); el.value = v != null && v !== '' ? v : f.start != null ? f.start : l[0] ? l[0][0] : ''; if (v && !l.some(x => x[0] === v)) { el.append(h('option', { value: v }, v)); el.value = v; } get = () => el.value; }
    else if (t === 'yes') { el = h('input', Object.assign(base, { type: 'checkbox', checked: !!v, required: false })); get = () => el.checked || ''; return { el: h('label', { class: 'tick wide' }, el, h('span', {}, f.label)), get, k: f.k, input: el }; }
    else if (t === 'files' || t === 'file') {
      const list = [].concat(v || []).filter(Boolean), ul = h('ul', { class: 'files' }), draw = () => ul.replaceChildren(...list.map((x, i) => { const r = A.db.get(x); return r ? h('li', {}, h('span', {}, r.name), h('button', { type: 'button', class: 'plain', onclick() { list.splice(i, 1); draw(); } }, 'Remove')) : null; }).filter(Boolean)); draw();
      el = h('div', {}, ul, K.btn(f.add || 'Add a file', () => K.pickFile(f.accept || '', async x => { for (const y of [].concat(x)) { if (y.size > 45e6) { K.toast('That file is over 45 MB. Keep it in Google Drive and paste its link in the notes.', { long: true }); continue; } const n = await A.db.upload(f.small ? await K.shrink(y, f.small) : y, y.name); if (t === 'file') list.length = 0; list.push(n); } draw(); }, t === 'files'))); get = () => t === 'file' ? list[0] || '' : list.length ? list : '';
    } else if (t === 'lines') { /* rows of small boxes, like an invoice's lines */
      const box = h('div', { class: 'frows' }), rows = []; const add = r => { const ins = f.cols.map(c => c.options ? h('select', { 'aria-label': c.label, value: r[c.k] || '', onchange: () => ctx.again() }, opts(c.options).map(([k, n]) => h('option', { value: k, selected: k === (r[c.k] || '') || null }, n))) : h('input', { type: c.num ? 'text' : 'text', inputmode: c.num ? 'decimal' : null, value: r[c.k] == null ? '' : r[c.k], placeholder: c.label, 'aria-label': c.label, class: c.num ? 'n' : null, oninput: () => ctx.again() })), line = h('div', { class: 'frow f' + f.cols.length }, ins, h('button', { type: 'button', class: 'round', 'aria-label': 'Remove this line', onclick() { rows.splice(rows.indexOf(me), 1); line.remove(); ctx.again(); } }, icon('close'))), me = { ins, old: r }; rows.push(me); box.append(line); };
      (v && v.length ? v : [{}]).forEach(add); el = h('div', {}, box, K.btn(f.add || 'Add a line', () => add({}))); get = () => rows.map(r => Object.assign({}, r.old, Object.fromEntries(f.cols.map((c, i) => [c.k, c.num ? r.ins[i].value.trim() === '' ? '' : num(r.ins[i].value) : r.ins[i].value.trim()])))).filter(r => f.cols.some(c => r[c.k] !== '' && r[c.k] !== 0 && c.k !== 'qty'));
    } else {
      const money = t === 'money' || t === 'num'; let list = null;
      if (f.hints) { list = h('datalist', { id: id + 'l' }, f.hints().map(x => h('option', { value: x }))); }
      el = h('input', Object.assign(base, { type: money ? 'text' : t, inputmode: money ? 'decimal' : t === 'tel' ? 'tel' : null, value: v == null ? '' : v, placeholder: f.hint || null, list: list ? id + 'l' : null, autocomplete: 'off', dir: t === 'text' ? 'auto' : null }));
      const box = el; get = () => { const x = box.value.trim(); if (x === '') return ''; if (money) return num(x); if (t === 'url') { const u = TD.safeUrl(/^[a-z]+:/i.test(x) ? x : 'https://' + x); if (!u) throw f.label + ' doesn’t look like a web address.'; return u; } if (t === 'tel' && x.replace(/\D/g, '').length < 7) throw f.label + ' looks too short.'; return x; };
      if (list) el = h('span', {}, box, list);
    }
    const input = el.matches && el.matches('input,select,textarea') ? el : el.querySelector('input,select,textarea');
    return { el: h(t === 'files' || t === 'file' || t === 'lines' ? 'div' : 'label', { class: 'field' + (f.wide || ['area', 'files', 'file', 'lines'].includes(t) ? ' wide' : '') }, h('span', { class: 'flabel' }, f.label, t === 'money' ? h('i', {}, ' Rs') : null), el, f.help ? h('small', {}, f.help) : null), get, k: f.k, input };
  }
  /* o: title, fields, rec, save(values), del(), go (button words), note, extra(values) shows something under the form as it is filled in. */
  K.form = function (o) {
    const rec = o.rec || {};
    return K.sheet(o.title, close => {
      const bad = h('p', { class: 'problem', role: 'alert' }), live = h('div', { class: 'live' }); let parts = [];
      const read = quiet => { const out = A.copyOf(rec); delete out.id; for (const p of parts) { try { out[p.k] = p.get(); } catch (e) { if (!quiet) { p.input.focus(); throw e; } } } return out; };
      const ctx = { again() { if (o.extra) live.replaceChildren(...[].concat(o.extra(Object.assign(read(true), rec.id ? { id: rec.id } : null), set)).filter(Boolean)); } };
      const set = (k, v) => { const p = parts.find(x => x.k === k); if (p) p.input.value = v; };
      parts = o.fields.filter(Boolean).map(f => field(f, rec[f.k], ctx));
      const form = h('form', { class: 'form', novalidate: true, oninput: ctx.again, onchange(e) { if (o.changed) { o.changed(e.target.name, read(true), set); ctx.again(); } }, onsubmit(e) { e.preventDefault(); bad.textContent = ''; let out; try { out = read(); } catch (x) { bad.textContent = x; return; }
        const gap = o.fields.filter(Boolean).find(f => f.must && (out[f.k] === '' || out[f.k] == null)); if (gap) { bad.textContent = 'Fill in “' + gap.label + '” first.'; const p = parts.find(x => x.k === gap.k); if (p && p.input) p.input.focus(); return; }
        const no = o.check && o.check(out); if (no) { bad.textContent = no; return; } close(); o.save(out); } },
        o.note ? h('p', { class: 'hint wide' }, o.note) : null, parts.map(p => p.el), live, bad,
        h('div', { class: 'row end wide' }, o.del ? h('button', { type: 'button', class: 'bad left', onclick() { close(); o.del(); } }, 'Delete') : null, h('button', { type: 'button', onclick: close }, 'Cancel'), h('button', { class: 'go' }, o.go || 'Save')));
      setTimeout(ctx.again); return form;
    }, { wide: o.wide });
  };
  /* Makes a photo smaller before it is kept. Other files pass through. */
  K.shrink = (file, max) => !/^image\/(jpe?g|png|webp)/.test(file.type) ? Promise.resolve(file) : new Promise(done => { const img = new Image(), u = URL.createObjectURL(file); img.onerror = () => { URL.revokeObjectURL(u); done(file); }; img.onload = () => { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); if (s === 1 && file.size < 4e5) { done(file); return; } c.toBlob(b => done(b && b.size < file.size ? b : file), 'image/webp', .85); }; img.src = u; });
  K.photo = function (id, alt) { const box = h('div', { class: 'photo' }); if (id) A.db.picture(id).then(u => box.replaceChildren(h('img', { src: u, alt: alt || '' }))).catch(() => box.replaceChildren(h('small', {}, 'Picture not here yet'))); return box; };
  K.files = ids => { const l = (ids || []).map(i => A.db.get(i)).filter(Boolean); return l.length ? h('ul', { class: 'files' }, l.map(f => h('li', {}, h('button', { type: 'button', class: 'plain', async onclick() { K.toast('Getting ' + f.name + '…'); try { K.download(f.name, await A.db.blob(f.id)); K.toast('Downloaded ' + f.name + '.'); } catch (e) { K.toast('That file didn’t open. Check your connection and try again.'); } } }, f.name), h('small', {}, f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1e3)) + ' KB')))) : null; };
  /* Delete, with a way back. */
  K.remove = (id, name, then) => { A.db.del(id); if (then) location.hash = then; K.toast(name + ' deleted.', { do: 'Bring back', run: () => A.db.back(id) }); };
  K.history = async function (id) {
    if (!A.db.base) { K.toast('Earlier versions are kept once you sign in with your own database.', { long: true }); return; }
    let l; try { l = await A.db.base.before(id); } catch (e) { K.toast('That didn’t load. Check your connection and try again.'); return; }
    if (!l.length) { K.toast('Nothing was changed here yet.'); return; } const r = A.db.rows.get(id);
    K.menu('Bring back an earlier version', l.map(v => ({ text: new Date(v.changed).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }), sub: Object.keys(v.data).filter(k => JSON.stringify(v.data[k]) !== JSON.stringify(r.data[k])).slice(0, 4).join(', ') || 'the same words', run: () => { A.db.put(r.kind, v.data, id); K.toast('That version is back.'); } })));
  };
})(typeof window !== 'undefined' ? window : globalThis);
