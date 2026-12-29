/* The page: reading, editing and saving. The plan's words live in data/plan.json, not here. */
(function () {
  'use strict';
  const TD = window.TD, app = document.getElementById('app');
  const where = /[?&]preview\b/.test(location.search) ? null : TD.whereAmI(location); /* ?preview: try things with a file, away from what is saved */
  const NS = 'tapdukaan:' + (where ? where.owner + '/' + where.repo : 'preview') + ':';
  const S = { plan: null, key: null, sha: null, saved: null, editing: false, dirty: false, undo: [], token: null, saving: false, unsaved: false, again: false, open: false, busy: '', checked: 0 };
  const git = where ? TD.GitHub(where, () => S.token) : null;

  /* ---------- Small helpers ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in { value: 1, checked: 1 }) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) [].concat(arguments[i]).forEach(c => { if (c != null && c !== false) el.append(c); });
    return el;
  }
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(NS + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(NS + k); } catch (e) { /* storage is off */ } }
  };
  /* Files waiting for the next save. They are locked before they get here. */
  const wait = {
    map: new Map(),
    db(mode, fn) {
      return new Promise(done => {
        try {
          const o = indexedDB.open('tapdukaan', 1);
          o.onupgradeneeded = () => o.result.createObjectStore('wait');
          o.onerror = () => done(null);
          o.onsuccess = () => { const t = o.result.transaction('wait', mode), q = fn(t.objectStore('wait')); t.oncomplete = () => { o.result.close(); done(q.result); }; t.onerror = t.onabort = () => { o.result.close(); done(null); }; };
        } catch (e) { done(null); }
      });
    },
    async put(id, blob) { this.map.set(id, blob); await this.db('readwrite', s => s.put(blob, NS + id)); },
    async get(id) { return this.map.get(id) || this.db('readonly', s => s.get(NS + id)); },
    async del(id) { this.map.delete(id); await this.db('readwrite', s => s.delete(NS + id)); },
    async ids() { const k = await this.db('readonly', s => s.getAllKeys()) || []; return [...new Set([...this.map.keys(), ...k.filter(x => x.startsWith(NS)).map(x => x.slice(NS.length))])]; }
  };
  const copy = x => JSON.parse(JSON.stringify(x));
  let toastTimer;
  function toast(text, long, action) {
    let t = document.getElementById('toast');
    if (!t) { t = h('div', { id: 'toast', role: 'status' }); document.body.append(t); }
    t.replaceChildren(text); if (action) t.append(h('button', { type: 'button', onclick() { t.className = ''; action.run(); } }, action.label)); t.className = action ? 'on act' : 'on'; clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, long || action ? 7000 : 3500);
  }
  function sheet(title, body, opts) {
    const d = h('dialog', { class: 'sheet', 'aria-label': title });
    const close = () => { if (d.open) d.close(); };
    d.append(h('div', { class: 'sheet-head' }, h('h2', {}, title), h('button', { type: 'button', class: 'plainbtn', onclick: close }, 'Close')), h('div', { class: 'sheet-body' }, body(close)));
    d.addEventListener('close', () => { d.remove(); if (opts && opts.onclose) opts.onclose(); });
    d.addEventListener('click', e => { if (e.target === d && !d.querySelector('form')) close(); });
    document.body.append(d); d.showModal();
    return d;
  }
  function menu(title, items) {
    sheet(title, close => h('div', { class: 'menu' }, items.filter(Boolean).map(it =>
      h('button', { type: 'button', class: it.danger ? 'danger' : null, onclick() { close(); it.run(); } }, it.label))));
  }
  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], { type: type || 'application/json' }));
    const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function passwordField(label, name, auto) {
    const input = h('input', { type: 'password', name, autocomplete: auto, required: true, autocapitalize: 'off', spellcheck: 'false', 'aria-label': label });
    const eye = h('button', { type: 'button', class: 'plainbtn', 'aria-label': 'Show or hide what you typed', onclick() { const show = input.type === 'password'; input.type = show ? 'text' : 'password'; eye.textContent = show ? 'Hide' : 'Show'; } }, 'Show');
    return { input, el: h('label', { class: 'field' }, h('span', {}, label), h('span', { class: 'with-btn' }, input, eye)) };
  }
  function brand(n) {
    n = [1, 2, 3].includes(n) ? n : 3; document.body.dataset.brand = n;
    const icon = document.querySelector('link[rel=icon]'); if (icon) icon.href = 'assets/logo/icon-' + n + '.svg';
    return n;
  }
  const logo = (dark, n) => h('img', { class: 'logo', src: 'assets/logo/logo-' + (n || S.plan && S.plan.brand || 3) + (dark ? '-dark' : '') + '.svg', alt: 'TapDukaan' });

  /* ---------- Changing the plan ---------- */
  let draftTimer;
  function touched() {
    S.dirty = true; bar();
    clearTimeout(draftTimer); draftTimer = setTimeout(keepDraft, 700);
  }
  async function keepDraft() {
    if (!S.dirty) return;
    const both = { mine: S.plan, base: JSON.parse(S.saved) };
    const plan = S.key ? { locked: await TD.seal(S.key, both), kdf: { salt: S.key.salt, iterations: S.key.iterations } } : { open: both };
    if (S.dirty) S.unsaved = !store.set('draft', Object.assign({ base: S.sha }, plan));
  }
  function remember(snapshot) { S.undo.push(snapshot || JSON.stringify(S.plan)); if (S.undo.length > 60) S.undo.shift(); }
  function change(fn, focus) {
    remember(); fn(); touched(); draw();
    if (focus) { const el = [...app.querySelectorAll('[data-k]')].find(e => e.dataset.k === focus); if (el) { el.focus(); el.scrollIntoView({ block: 'nearest' }); } }
  }
  /* For the everyday pages: change, then save at once if this device can. */
  function quick(fn) { change(fn); if (where && S.token) saveNow(); }
  function undo() {
    const s = S.undo.pop(); if (!s) return;
    S.plan = JSON.parse(s); touched(); draw();
  }

  /* One piece of text that can be read, or typed over while editing. */
  function text(tag, cls, get, set, o) {
    o = o || {};
    const el = h(tag, { class: cls });
    if (!S.editing || o.fixed) { el.append(TD.toDom(document, get(), { marks: true })); return el; }
    el.append(TD.toDom(document, get()));
    el.contentEditable = 'true'; el.classList.add('ed');
    if (o.k) el.dataset.k = o.k;
    el.setAttribute('role', 'textbox'); el.setAttribute('aria-label', o.label || 'Text'); el.dataset.ph = o.ph || 'Write here';
    let before = null;
    el.addEventListener('focus', () => { before = JSON.stringify(S.plan); });
    el.addEventListener('input', () => {
      if (before) { remember(before); before = null; }
      if (!el.textContent.trim() && el.innerHTML) el.textContent = '';
      set(TD.fromDom(el)); touched(); if (o.after) o.after();
    });
    el.addEventListener('beforeinput', e => {
      if (e.inputType === 'insertParagraph') {
        e.preventDefault();
        if (o.enter) { el.blur(); o.enter(); } else document.execCommand('insertLineBreak');
      }
      if (e.inputType === 'deleteContentBackward' && o.empty && !el.textContent.trim()) { e.preventDefault(); o.empty(); }
    });
    el.addEventListener('paste', e => {
      e.preventDefault();
      const t = (e.clipboardData || { getData: () => '' }).getData('text/plain').replace(/\s*\n\s*/g, ' ');
      document.execCommand('insertText', false, t);
    });
    el.addEventListener('click', e => { if (e.target.closest('a')) e.preventDefault(); });
    return el;
  }
  const dots = (label, run) => S.editing ? h('button', { type: 'button', class: 'dots', 'aria-label': label, title: label, onclick: run }, '⋯') : null;
  function moveIn(arr, i, by) { const x = arr.splice(i, 1)[0]; arr.splice(i + by, 0, x); }

  /* ---------- New parts ---------- */
  const NEW = {
    'Paragraph': () => ({ type: 'text', text: '' }),
    'Small heading': () => ({ type: 'heading', text: '' }),
    'Highlighted note': () => ({ type: 'note', text: '' }),
    'Bullet list': () => ({ type: 'list', ordered: false, items: [''] }),
    'Numbered list': () => ({ type: 'list', ordered: true, items: [''] }),
    'Table': () => ({ type: 'table', view: 'table', head: ['Column 1', 'Column 2', 'Column 3'], rows: [['', '', ''], ['', '', '']] })
  };
  function addMenu(arr, at, key) {
    menu('Add', Object.keys(NEW).map(n => ({ label: n, run: () => change(() => arr.splice(at, 0, NEW[n]()), key + at + (n === 'Table' ? '.0.0' : /list/.test(n) ? '.0' : '')) }))
      .concat({ label: 'Picture', run: () => pickPicture(src => change(() => arr.splice(at, 0, { type: 'image', src, alt: '', caption: '' }))) }));
  }
  function pickFile(accept, run) {
    const i = h('input', { type: 'file', accept, class: 'hide' });
    i.addEventListener('change', () => { if (i.files[0]) run(i.files[0]); i.remove(); });
    document.body.append(i); i.click();
  }
  function pickPicture(run, max) {
    pickFile('image/*', file => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, (max || 1100) / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
        let out = c.toDataURL('image/webp', .8);
        if (!out.startsWith('data:image/webp')) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); out = c.toDataURL('image/jpeg', .8); }
        URL.revokeObjectURL(url); run(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); toast('That file did not open as a picture. Try a JPG or PNG.'); };
      img.src = url;
    });
  }
  const picture = o => /^data:image\/(webp|png|jpeg|gif);base64,/.test(o.src || '') ? h('img', { src: o.src, alt: o.alt || '' }) : h('div', { class: 'nopic' }, 'No picture');

  /* ---------- Tables, drawn in the way that suits each one ---------- */
  const amount = s => { const m = /-?\d[\d,]*(\.\d+)?/.exec(String(s)); return m ? parseFloat(m[0].replace(/,/g, '')) : null; };
  const rs = n => 'Rs ' + Math.round(n).toLocaleString('en-US');
  const isTotal = r => /^\W*total\W*$/i.test(r[0] || '');
  function addUp(b) {
    const t = b.rows.findIndex(isTotal); if (t < 1) return null;
    const cols = [];
    for (let c = 1; c < b.head.length; c++) {
      const v = b.rows.slice(0, t).map(r => amount(r[c]));
      if (/\d/.test(b.rows[t][c] || '')) cols.push({ c, sum: v.reduce((a, x) => a + (x || 0), 0), v });
    }
    return cols.length ? { t, cols } : null;
  }
  function table(b, key) {
    const ed = S.editing, sums = b.view === 'costs' ? addUp(b) : null;
    const cell = (r, c, tag, cls, o) => text(tag || 'div', cls, () => b.rows[r][c], v => { b.rows[r][c] = v; }, Object.assign({ k: key + '.' + r + '.' + c, label: (b.head[c] || 'Cell') + ', row ' + (r + 1), ph: '…' }, o));
    const label = c => h('span', { class: 'lab' }, TD.toDom(document, b.head[c], { marks: true }));
    const rowDots = r => dots('Change row ' + (r + 1), () => menu('This row', [
      { label: 'Add a row below', run: () => change(() => b.rows.splice(r + 1, 0, b.head.map(() => '')), key + '.' + (r + 1) + '.0') },
      r > 0 && { label: 'Move up', run: () => change(() => moveIn(b.rows, r, -1)) },
      r < b.rows.length - 1 && { label: 'Move down', run: () => change(() => moveIn(b.rows, r, 1)) },
      b.rows.length > 1 && { label: 'Delete this row', danger: true, run: () => change(() => b.rows.splice(r, 1)) }]));
    const each = (cls, fn) => h('div', { class: cls }, b.rows.map((_, r) => fn(r)));
    const designs = {
      packages: () => each('packs', r => h('article', { class: 'pack' + (r === 1 ? ' main' : '') }, rowDots(r), cell(r, 0, 'h4'), cell(r, 3, 'p', 'price'), cell(r, 1, 'p', 'for'), cell(r, 2, 'p', 'gets'))),
      steps: () => each('steps', r => h('article', { class: 'step' }, rowDots(r), cell(r, 0, 'div', 'num'), h('div', { class: 'step-main' }, cell(r, 1, 'h4'), cell(r, 2, 'p', 'why')), h('div', { class: 'step-side' }, label(3), cell(r, 3, 'p')), h('div', { class: 'step-side goal' }, label(4), cell(r, 4, 'p')))),
      script: () => each('script', r => h('article', { class: 'say' }, rowDots(r), cell(r, 0, 'h4'), h('div', { class: 'bubbles' }, h('div', { class: 'bubble' }, label(1), cell(r, 1, 'p')), h('div', { class: 'bubble ur' }, label(2), cell(r, 2, 'p'))))),
      rules: () => h('div', { class: 'rules' }, [0, 1].map(c => h('div', { class: c ? 'no' : 'yes' }, h('h4', {}, h('span', { 'aria-hidden': 'true' }, c ? '✕' : '✓'), ' ', TD.toDom(document, b.head[c])), h('ul', {}, b.rows.map((_, r) => h('li', {}, cell(r, c), c || !ed ? rowDots(r) : null)))))),
      timeline: () => each('line', r => h('article', { class: 'stop' }, rowDots(r), cell(r, 0, 'h4'), cell(r, 1, 'p', 'work'), h('div', { class: 'gates' }, h('div', { class: 'gate go' }, label(2), cell(r, 2, 'p')), h('div', { class: 'gate stopit' }, label(3), cell(r, 3, 'p'))))),
      risks: () => each('risks', r => h('article', { class: 'risk ' + ((/high|medium|low/i.exec(b.rows[r][1]) || ['none'])[0].toLowerCase()) }, rowDots(r), cell(r, 1, 'div', 'size'), cell(r, 0, 'h4'), cell(r, 2, 'p')))
    };
    const design = !b.plain && designs[b.view];
    if (design) return h('div', { class: 'view' }, design());

    const bars = h('div', { class: 'bars' });
    const totals = [];
    function drawBars() {
      if (!sums) return;
      const now = addUp(b); if (!now) return;
      const max = Math.max.apply(null, now.cols.map(x => x.sum)) || 1;
      bars.replaceChildren();
      now.cols.forEach(x => {
        const vals = x.v.map(v => v || 0), top = vals.indexOf(Math.max.apply(null, vals)), big = vals[top];
        const a = h('span', { class: 'bar-a' }), z = h('span', { class: 'bar-b' });
        a.style.width = (big / max * 100) + '%'; z.style.width = ((x.sum - big) / max * 100) + '%';
        bars.append(h('div', { class: 'barrow' }, h('div', { class: 'barlab' }, h('strong', {}, rs(x.sum)), ' ', b.head[x.c].replace(/\*\*/g, '')), h('div', { class: 'bar', 'aria-hidden': 'true' }, a, z),
          h('div', { class: 'barnote' }, h('i', { class: 'dot a' }), (b.rows[top][0].split(',')[0]) + ' ' + rs(big), h('i', { class: 'dot b' }), 'Everything else ' + rs(x.sum - big))));
        if (ed) { b.rows[now.t][x.c] = '**' + rs(x.sum) + '**'; const el = totals[x.c]; if (el) el.replaceChildren(TD.toDom(document, b.rows[now.t][x.c])); }
      });
    }
    const short = b.rows.every(r => r.every((x, c) => !c || String(x).length < 36));
    const tbl = h('table', { class: short ? 'short' : null },
      h('thead', {}, h('tr', {}, b.head.map((_, c) => h('th', { scope: 'col' }, text('div', '', () => b.head[c], v => { b.head[c] = v; }, { label: 'Column name', ph: 'Column name', k: key + '.h.' + c }))), ed ? h('th', { class: 'ctl' }) : null)),
      h('tbody', {}, b.rows.map((row, r) => h('tr', { class: isTotal(row) ? 'total' : null }, b.head.map((_, c) => {
        const calc = sums && r === sums.t && sums.cols.some(x => x.c === c);
        const inner = cell(r, c, 'div', '', { fixed: calc, after: sums ? drawBars : null });
        if (calc) totals[c] = inner;
        const known = /^(found|estimate)$/i.exec((row[c] || '').trim());
        if (known && !ed) inner.replaceChildren(TD.mark(document, known[0]));
        return h('td', { class: row[c] === '' && !ed ? 'blank' : null }, c && b.head[c] ? label(c) : null, inner);
      }), ed ? h('td', { class: 'ctl' }, rowDots(r)) : null))));
    drawBars();
    return h('div', { class: 'view' }, sums ? bars : null, h('div', { class: 'tablebox' }, tbl), ed && sums ? h('p', { class: 'hint' }, 'The Total row adds itself up. Other amounts in the plan are typed by hand, so check the ones that depend on it.') : null);
  }

  /* ---------- One part of a chapter ---------- */
  function block(b, arr, i, base) {
    const key = base + i, ed = S.editing;
    const below = () => change(() => arr.splice(i + 1, 0, NEW.Paragraph()), base + (i + 1));
    const line = (tag, cls, label) => text(tag, cls, () => b.text, v => { b.text = v; }, { k: key, label, enter: below, empty: () => change(() => arr.splice(i, 1)) });
    let el;
    if (b.type === 'heading') el = line('h3', '', 'Small heading');
    else if (b.type === 'note') el = line('p', 'note', 'Note');
    else if (b.type === 'list') {
      el = h(b.ordered ? 'ol' : 'ul', { class: 'list' }, b.items.map((_, n) => h('li', {}, text('div', '', () => b.items[n], v => { b.items[n] = v; }, {
        k: key + '.' + n, label: 'List item ' + (n + 1),
        enter: () => change(() => b.items.splice(n + 1, 0, ''), key + '.' + (n + 1)),
        empty: () => { if (b.items.length > 1) change(() => b.items.splice(n, 1), key + '.' + Math.max(0, n - 1)); }
      }), dots('Change item ' + (n + 1), () => menu('This item', [
        { label: 'Add an item below', run: () => change(() => b.items.splice(n + 1, 0, ''), key + '.' + (n + 1)) },
        n > 0 && { label: 'Move up', run: () => change(() => moveIn(b.items, n, -1)) },
        n < b.items.length - 1 && { label: 'Move down', run: () => change(() => moveIn(b.items, n, 1)) },
        b.items.length > 1 && { label: 'Delete this item', danger: true, run: () => change(() => b.items.splice(n, 1)) }])))));
    } else if (b.type === 'questions') {
      el = h('ol', { class: 'asks' }, b.items.map((q, n) => h('li', { class: q.a ? 'done' : null },
        text('p', 'q', () => q.q, v => { q.q = v; }, { k: key + '.' + n, label: 'Question ' + (n + 1) }),
        ed || q.a ? h('div', { class: 'a' }, h('span', { class: 'lab' }, 'Your answer'), text('p', '', () => q.a, v => { q.a = v; }, { k: key + '.' + n + '.a', label: 'Your answer', ph: 'Type your answer' }))
          : h('button', { type: 'button', class: 'answer', onclick: () => edit(key + '.' + n + '.a') }, 'Write your answer'),
        dots('Change question ' + (n + 1), () => menu('This question', [
          { label: 'Add a question below', run: () => change(() => b.items.splice(n + 1, 0, { q: '', a: '' }), key + '.' + (n + 1)) },
          b.items.length > 1 && { label: 'Delete this question', danger: true, run: () => change(() => b.items.splice(n, 1)) }])))));
    } else if (b.type === 'table') el = table(b, key);
    else if (b.type === 'image') el = h('figure', {}, picture(b), text('figcaption', '', () => b.caption, v => { b.caption = b.alt = v; }, { k: key, label: 'Caption', ph: 'Caption' }));
    else el = line('p', 'body', 'Paragraph');
    if (!ed) return el;
    return h('div', { class: 'part part-' + b.type }, el, dots('Change this part', () => menu('This part', [
      { label: 'Add something below', run: () => setTimeout(() => addMenu(arr, i + 1, base)) },
      b.type === 'table' && { label: 'Add a row at the end', run: () => change(() => b.rows.push(b.head.map(() => '')), key + '.' + b.rows.length + '.0') },
      b.type === 'table' && (b.plain || b.view === 'table' || b.view === 'costs') && { label: 'Add a column', run: () => change(() => { b.head.push('New column'); b.rows.forEach(r => r.push('')); }, key + '.h.' + b.head.length) },
      b.type === 'table' && b.view === 'table' && b.head.length > 1 && { label: 'Delete the last column', danger: true, run: () => change(() => { b.head.pop(); b.rows.forEach(r => r.pop()); }) },
      b.type === 'table' && !['table', 'costs'].includes(b.view) && { label: b.plain ? 'Show with its design' : 'Show as a plain table', run: () => change(() => { b.plain = !b.plain; }) },
      b.type === 'image' && { label: 'Change the picture', run: () => pickPicture(src => change(() => { b.src = src; })) },
      i > 0 && { label: 'Move up', run: () => change(() => moveIn(arr, i, -1)) },
      i < arr.length - 1 && { label: 'Move down', run: () => change(() => moveIn(arr, i, 1)) },
      { label: 'Delete this part', danger: true, run: () => { change(() => arr.splice(i, 1)); toast('Deleted. Press Undo to bring it back.'); } }])));
  }
  const blocks = (arr, base) => {
    const out = arr.map((b, i) => block(b, arr, i, base));
    if (S.editing) out.push(h('button', { type: 'button', class: 'add', onclick: () => addMenu(arr, arr.length, base) }, '+ Add to this chapter'));
    return out;
  };

  /* ---------- The whole page ---------- */
  function burst() {
    const NSV = 'http://www.w3.org/2000/svg', s = document.createElementNS(NSV, 'svg');
    s.setAttribute('viewBox', '-200 -200 400 400'); s.setAttribute('class', 'burst'); s.setAttribute('aria-hidden', 'true');
    const petal = (r0, r1, w, n, off, cls) => { for (let i = 0; i < n; i++) {
      const p = document.createElementNS(NSV, 'path');
      p.setAttribute('d', 'M0 ' + -r0 + 'C' + w * .35 + ' ' + -(r0 + 8) + ' ' + w + ' ' + -(r1 - w * 1.1) + ' ' + w + ' ' + -(r1 - w) + 'A' + w + ' ' + w + ' 0 0 0 ' + -w + ' ' + -(r1 - w) + 'C' + -w + ' ' + -(r1 - w * 1.1) + ' ' + -w * .35 + ' ' + -(r0 + 8) + ' 0 ' + -r0 + 'Z');
      p.setAttribute('transform', 'rotate(' + (off + i * 360 / n) + ')'); p.setAttribute('class', cls); s.append(p); } };
    petal(126, 196, 17, 16, 0, 'p1'); petal(118, 160, 9, 16, 11.25, 'p2');
    const c = document.createElementNS(NSV, 'circle'); c.setAttribute('r', '122'); c.setAttribute('class', 'disc'); s.append(c);
    return s;
  }
  let numbers = [];
  const route = () => { const m = /^#\/([a-z]+)(?:\/([0-9a-z]+))?/.exec(location.hash); return m ? { page: m[1], n: m[2] } : { page: 'home' }; };
  function planPage() {
    const P = S.plan, ed = S.editing, hero = P.hero, set = (o, k) => [() => o[k], v => { o[k] = v; }];
    const T = (tag, cls, o, k, label) => text(tag, cls, ...set(o, k), { label, k: 'hero.' + k });
    return h('main', { id: 'top' },
      h('header', { class: 'hero' }, h('div', { class: 'hero-in' },
        h('div', { class: 'hero-words' }, T('h1', 'title', P, 'title', 'Title'), h('p', { class: 'eyebrow' }, text('span', '', ...set(hero, 'label'), { label: 'Label', k: 'hero.label' })), T('p', 'big', hero, 'big', 'Decision'), T('p', 'lead', hero, 'text', 'Text'),
          h('p', { class: 'dates' }, text('span', '', ...set(P, 'date'), { label: 'Date', k: 'hero.date' }))),
        h('figure', { class: 'stand' }, h('div', { class: 'stage' }, burst(), picture(hero.image)), T('figcaption', '', hero.image, 'caption', 'Caption'),
          ed ? h('button', { type: 'button', class: 'swap', onclick: () => pickPicture(src => change(() => { hero.image.src = src; })) }, 'Change picture') : null)),
        h('div', { class: 'awning', 'aria-hidden': 'true' })),
      h('section', { class: 'intro wrap' }, blocks(P.intro, 'i.')),
      P.chapters.map((c, i) => h('section', { class: 'chapter wrap', id: 'ch' + i }, h('div', { class: 'chead' }, h('span', { class: 'cnum' }, numbers[i] || ''), text('h2', '', ...set(c, 'title'), { label: 'Chapter title', k: 'c' + i }),
        dots('Change this chapter', () => menu('This chapter', [
          { label: 'Add a chapter below', run: () => change(() => P.chapters.splice(i + 1, 0, { title: '', numbered: true, blocks: [NEW.Paragraph()] }), 'c' + (i + 1)) },
          i > 0 && { label: 'Move up', run: () => change(() => moveIn(P.chapters, i, -1)) },
          i < P.chapters.length - 1 && { label: 'Move down', run: () => change(() => moveIn(P.chapters, i, 1)) },
          { label: 'Delete this chapter', danger: true, run: () => { change(() => P.chapters.splice(i, 1)); toast('Chapter deleted. Press Undo to bring it back.'); } }]))), blocks(c.blocks, 'c' + i + '.'))));
  }
  /* Redrawing must not move what the person is looking at. */
  const jump = y => window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  const parts = () => [...app.querySelectorAll('main > .wrap')].map(w => [...w.children]);
  function hold() {
    const y = window.scrollY, was = document.body.dataset.page, all = parts();
    for (let i = 0; i < all.length; i++) for (let j = 0; j < all[i].length; j++) {
      const b = all[i][j].getBoundingClientRect(); if (b.bottom > 80 && b.height) return () => {
        const el = document.body.dataset.page === was && (parts()[i] || [])[j]; if (!el) { jump(y); return; }
        jump(y); jump(window.scrollY + el.getBoundingClientRect().top - Math.max(b.top, -200)); };
    }
    return () => jump(y);
  }
  function draw() {
    const P = S.plan, back = hold(), at = route(), page = at.page === 'plan' || hub.pages[at.page] ? at.page : 'home';
    if (page !== 'plan') S.editing = false;
    brand(P.brand); document.body.classList.toggle('editing', S.editing); document.body.dataset.page = page;
    document.title = page !== 'plan' && hub.name(page, at.n) || (page === 'plan' ? 'Business plan' : hub.pages[page].title) + ' · TapDukaan'; /* an invoice's PDF takes this name */
    let n = 0; numbers = P.chapters.map(c => c.numbered ? ++n : null);
    const links = close => [
      h('div', { class: 'main-nav' }, hub.order.concat('plan').map(id => { const c = id === 'plan' ? 0 : hub.count(id); return h('a', { href: '#/' + id, class: id === page ? 'on' : null, 'aria-current': id === page ? 'page' : null, onclick: close || null }, h('span', {}, id === 'plan' ? 'Business plan' : hub.pages[id].title), c ? h('span', { class: 'count' }, c) : null); })),
      page === 'plan' ? h('div', { class: 'chapters' }, P.chapters.map((c, i) => h('a', { href: '#/plan/' + i, 'data-ch': i, onclick: () => { if (close) close(); if (at.n === String(i)) toChapter(i); } }, h('span', { class: 'n' }, numbers[i] || '·'), h('span', {}, c.title.replace(/\*\*/g, '') || 'New chapter')))) : null];
    const tools = () => h('div', { class: 'tools' }, h('button', { type: 'button', onclick: settings }, 'Settings'), S.key ? h('button', { type: 'button', onclick: lockNow }, 'Lock') : null);
    app.replaceChildren(
      h('aside', { class: 'side' }, h('a', { href: '#/home', class: 'home' }, logo(true)), h('nav', { 'aria-label': 'Pages' }, links()), tools()),
      h('div', { class: 'topbar' }, h('a', { href: '#/home', class: 'home' }, logo(true)), h('button', { type: 'button', onclick: () => sheet('Menu', close => [h('nav', { class: 'sheetnav', 'aria-label': 'Pages' }, links(close)), tools()]) }, 'Menu')),
      page === 'plan' ? planPage() : hub.draw(page, at.n), h('div', { id: 'bar' }));
    bar(); if (page === 'plan') spy(); back();
  }
  function toChapter(i) { const el = document.getElementById('ch' + i); if (el) el.scrollIntoView(); }
  window.addEventListener('hashchange', () => {
    if (!S.plan) return;
    const at = route(), stay = at.page === 'plan' && document.body.dataset.page === 'plan';
    if (!stay) { draw(); jump(0); }
    if (at.page === 'plan' && at.n !== undefined) toChapter(at.n); else if (stay) jump(0);
  });
  function spy() {
    if (!('IntersectionObserver' in window)) return;
    if (spy.o) spy.o.disconnect();
    const a = [...app.querySelectorAll('.side .chapters a')];
    spy.o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) a.forEach(x => x.classList.toggle('on', 'ch' + x.dataset.ch === e.target.id)); }), { rootMargin: '-20% 0px -70% 0px' });
    app.querySelectorAll('.chapter').forEach(c => spy.o.observe(c));
  }
  function bar() {
    const b = document.getElementById('bar'); if (!b) return;
    const word = !where ? 'Download' : 'Save';
    const save = h('button', { type: 'button', class: 'go', disabled: S.saving, onclick: () => saveNow() }, S.saving ? S.busy || 'Saving…' : word);
    const mark = cmd => ({ type: 'button', onmousedown: e => e.preventDefault(), onclick: cmd });
    const plan = document.body.dataset.page === 'plan', put = (...x) => b.append(...x.filter(Boolean));
    b.className = S.editing ? 'on' : S.dirty ? 'on wait' : '';
    b.replaceChildren();
    if (S.editing) put(
      h('button', { type: 'button', disabled: !S.undo.length, onclick: undo }, 'Undo'),
      h('button', Object.assign(mark(() => document.execCommand('bold')), { class: 'boldbtn', 'aria-label': 'Bold' }), 'B'),
      h('button', mark(addLink), 'Link'),
      h('span', { class: 'gap' }),
      S.dirty && save,
      h('button', { type: 'button', class: S.dirty ? '' : 'go', onclick: () => { S.editing = false; draw(); } }, S.dirty ? 'Preview' : 'Done'));
    else if (S.dirty) put(h('span', { class: 'gap' }, S.unsaved ? 'Not saved yet. Keep this page open' : 'Changes not saved yet'), h('button', { type: 'button', onclick: drop }, 'Discard'), plan && h('button', { type: 'button', onclick: () => edit() }, 'Edit'), save);
    else if (plan) put(h('button', { type: 'button', class: 'fab', onclick: () => edit() }, 'Edit plan'));
  }
  function addLink() {
    const sel = window.getSelection(), at = sel.rangeCount && sel.getRangeAt(0);
    const host = at && (at.startContainer.nodeType === 1 ? at.startContainer : at.startContainer.parentElement).closest('.ed');
    if (!host || sel.isCollapsed) { toast('First select the words that should be the link.'); return; }
    sheet('Add a link', close => {
      const i = h('input', { type: 'url', placeholder: 'https://', required: true, inputmode: 'url' });
      return h('form', { onsubmit(e) { e.preventDefault(); const u = TD.safeUrl(i.value); if (!u) { toast('That does not look like a web address.'); return; }
        close(); host.focus(); sel.removeAllRanges(); sel.addRange(at); document.execCommand('createLink', false, u); } }, h('label', { class: 'field' }, h('span', {}, 'Web address'), i), h('button', { class: 'go' }, 'Add link'));
    });
  }
  function edit(focus) {
    S.editing = true; draw();
    if (focus) { const el = [...app.querySelectorAll('[data-k]')].find(e => e.dataset.k === focus); if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } }
    else if (!store.get('seen')) { store.set('seen', 1); toast('Tap any words to change them. The ⋯ buttons add, move or delete.', true); }
  }
  function drop() {
    sheet('Discard your changes?', close => [h('p', {}, 'This goes back to the last saved plan. It can’t be undone.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'danger', onclick() { close(); store.del('draft'); S.dirty = false; S.undo = []; S.editing = false; S.plan = JSON.parse(S.saved); draw(); } }, 'Discard changes'))]);
  }

  /* ---------- Saving ---------- */
  function forget() { store.del('token'); S.token = null; }
  /* What is on GitHub now, opened with the password in use. */
  async function decode(text) {
    const j = JSON.parse(text);
    if (j.format === 'open') {
      if (S.key && !S.open) { S.key = null; store.del('token'); S.open = true; } /* opened to everyone on another device: don't lock it again from here */
      return hub.tidy(j.plan);
    }
    if (j.format === 'locked' && S.key && j.kdf.salt === S.key.salt) return hub.tidy(await TD.unseal(S.key, j));
    throw Object.assign(new Error('locked another way'), { code: 'relock' });
  }
  /* unlock: { keep } saves it without the lock. The password stays in use here until that save has gone through. */
  async function saveNow(force, unlock) {
    if (S.saving) { S.again = true; return; }
    if (!where) { download('tapdukaan-hub.json', JSON.stringify(S.plan, null, 1)); toast('Downloaded your file.'); return; }
    if (!S.token) { connect(() => saveNow(force, unlock), null, unlock); return; }
    if (S.editing && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    S.saving = true; S.busy = ''; S.again = false; bar();
    try {
      let now = null, joined = false;
      try { now = await git.read(); } catch (e) { if (e.code !== 404) throw e; }
      if (!force && now && S.sha && now.sha !== S.sha) {
        try { const theirs = await decode(now.text); S.plan = TD.merge(JSON.parse(S.saved), S.plan, theirs); S.saved = JSON.stringify(theirs); S.sha = now.sha; joined = true; draw(); }
        catch (e) { if (!['clash', 'relock'].includes(e.code)) throw e; S.saving = false; keepDraft(); bar(); clash(e.code, unlock); return; }
      }
      const files = (await wait.ids()).filter(id => S.plan.files[id]);
      for (let i = 0; i < files.length; i++) {
        S.busy = 'File ' + (i + 1) + ' of ' + files.length + '…'; bar();
        const blob = await wait.get(files[i]); if (blob) await git.writeFile(files[i], blob);
        await wait.del(files[i]);
      }
      S.busy = ''; bar();
      const sent = JSON.stringify(S.plan), out = JSON.parse(sent); out.changed = new Date().toISOString();
      const file = await TD.pack(out, unlock ? null : S.key);
      await git.write(file, now && now.sha);
      if (unlock) { S.key = null; if (unlock.keep !== false && store.get('token')) store.set('token', { plain: S.token }); else store.del('token'); }
      S.open = !S.key;
      S.sha = await TD.gitSha(file); S.saved = JSON.stringify(out);
      S.saving = false; S.dirty = JSON.stringify(S.plan) !== sent; S.plan.changed = out.changed;
      if (S.dirty) keepDraft(); else { store.del('draft'); S.undo = []; S.editing = false; }
      draw(); if (!document.querySelector('#toast.act')) toast(unlock ? 'Done. Anyone can open the page now, with no password.' : joined ? 'Saved, together with changes from another device.' : 'Saved.');
      if (S.dirty && S.again) saveNow();
      return true;
    } catch (e) {
      S.saving = false; keepDraft(); bar();
      if ([401, 403, 404].includes(e.code)) { forget(); connect(() => saveNow(force, unlock), TD.why(e), unlock); } else toast((unlock ? 'The page is still locked. ' : '') + TD.why(e), true);
    }
  }
  /* Bring in what the other person saved, when this page comes back into view. */
  async function refresh() {
    const busy = () => S.dirty || S.editing || S.saving || document.querySelector('dialog[open]');
    if (!git || !S.plan || !S.sha || busy() || Date.now() - S.checked < 60000) return;
    S.checked = Date.now();
    try {
      const now = await git.read(); if (now.sha === S.sha) return;
      const p = await decode(now.text); if (busy()) return;
      S.plan = p; S.sha = now.sha; S.saved = JSON.stringify(p); draw(); toast('Updated with the latest changes.');
    } catch (e) { /* offline, or locked with a new password: saving will say so */ }
  }
  function clash(why, unlock) {
    sheet(why === 'relock' ? S.key ? 'The password was changed on another device' : 'The page was locked on another device' : 'You both changed the same words', close => [
      h('p', {}, why === 'relock' ? 'Download your copy first, then open the newer one with its password.' : 'Another phone or computer saved different words in the same place after you opened this page. Which do you want to keep?'),
      h('div', { class: 'menu' },
        why === 'relock' ? '' : h('button', { type: 'button', onclick() { close(); saveNow(true, unlock); } }, 'Keep mine, and save over the newer one'),
        h('button', { type: 'button', onclick() { download('my-tapdukaan-hub.json', JSON.stringify(S.plan, null, 1)); } }, 'Download mine first, to be safe'),
        h('button', { type: 'button', class: 'danger', onclick() { close(); store.del('draft'); S.dirty = false; location.reload(); } }, 'Open the newer one and drop mine')),
      h('p', { class: 'hint' }, 'Whichever you replace stays under Settings, Earlier versions.')]);
  }
  /* The saving key is typed by the owner, and only ever sent to api.github.com. */
  function connect(then, problem, unlock) {
    const lock = unlock ? null : S.key;
    const url = 'https://github.com/settings/personal-access-tokens/new?name=' + encodeURIComponent(('Save ' + where.repo).slice(0, 40)) + '&description=' + encodeURIComponent('Lets the business page save changes') + '&target_name=' + encodeURIComponent(where.owner) + '&expires_in=366&contents=write';
    sheet('Turn on saving', close => {
      const key = passwordField('Saving key', 'gh-key', 'off'); key.input.placeholder = 'github_pat_…';
      const keep = h('input', { type: 'checkbox', checked: !!lock });
      return h('form', { onsubmit: async e => { e.preventDefault(); const t = key.input.value.trim(); if (!t) return;
        S.token = t;
        if (keep.checked) store.set('token', lock ? { box: await TD.seal(lock, t) } : { plain: t }); else store.del('token');
        close(); then(); } },
        problem ? h('p', { class: 'problem' }, problem) : h('p', {}, 'You do this once on each device. It shows GitHub that this device may save.'),
        h('ol', { class: 'list' }, h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open GitHub’s key page'), '. Most of it is filled in.'),
          h('li', {}, 'Choose ', h('strong', {}, 'Only select repositories'), ', then ', h('strong', {}, where.repo), '.'),
          h('li', {}, 'Press ', h('strong', {}, 'Generate token'), ', copy it and paste it here.')),
        key.el, h('label', { class: 'tick' }, keep, h('span', {}, lock ? 'Remember it on this device, locked with your password' : 'Remember it on this device. Leave this off on a shared phone or computer')),
        h('button', { class: 'go' }, 'Save my changes'),
        h('details', {}, h('summary', {}, 'Save without a key'), h('p', {}, 'Download the file, then add it on GitHub’s upload page. It has to be named plan.json. Attached files can’t go this way; they wait here until you save with a key.'),
          h('div', { class: 'row' }, h('button', { type: 'button', onclick: async () => { const out = copy(S.plan); out.changed = new Date().toISOString(); download('plan.json', await TD.pack(out, lock)); } }, 'Download plan.json'),
            h('a', { class: 'btn', href: 'https://github.com/' + where.owner + '/' + where.repo + '/upload/' + TD.BRANCH + '/data', target: '_blank', rel: 'noopener noreferrer' }, 'Open upload page'))));
    });
  }

  /* ---------- Settings ---------- */
  function settings() {
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    sheet('Settings', close => {
      const act = (label, run) => h('button', { type: 'button', onclick() { close(); run(); } }, label);
      return [h('p', { class: 'lab' }, 'Logo and colors'),
        h('div', { class: 'logos' }, [1, 2, 3].map(n => h('button', { type: 'button', 'aria-pressed': String(S.plan.brand === n), onclick() { close(); change(() => { S.plan.brand = n; }); } }, logo(false, n)))),
        h('div', { class: 'menu' },
          where ? act('Add another person or device', share) : null,
          act('Download a backup (attached files not included)', () => download('tapdukaan-hub.json', JSON.stringify(S.plan, null, 1))),
          act('Add a new section from a file', openAny),
          act('Open a backup file', openAny),
          where && S.sha ? act('Earlier versions', versions) : null,
          where && S.key ? act('Open to everyone', openToAll) : null,
          where ? act(S.key ? 'Change the password' : 'Lock it with a password', newPassword) : null,
          where && store.get('token') ? act('Forget the saving key on this device', () => { forget(); toast('The saving key is gone from this device.'); }) : null),
        S.plan.changed ? h('p', { class: 'hint' }, 'Last saved ' + new Date(S.plan.changed).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })) : null];
    });
  }
  /* Takes the lock off. What is saved now, with any unsaved changes, is saved again in readable form. */
  function openToAll() {
    const n = (k, one, many) => { const c = k === 'files' ? Object.keys(S.plan.files).length : S.plan.hub[k].length; return c ? c + ' ' + (c === 1 ? one : many) : null; };
    const has = [n('shops', 'shop', 'shops'), n('money', 'money entry', 'money entries'), n('invoices', 'invoice', 'invoices'), n('notes', 'note', 'notes'), n('files', 'attached file', 'attached files')].filter(Boolean);
    sheet('Open to everyone?', close => {
      const keep = h('input', { type: 'checkbox', checked: true }), kept = !!store.get('token');
      return h('form', { onsubmit: e => { e.preventDefault(); if (S.saving) { toast('It is still saving. Try again in a moment.'); return; } close(); saveNow(false, { keep: kept ? keep.checked : undefined }); } },
        h('p', {}, h('strong', {}, 'Anyone on the internet can then read everything on this site, with no password:'), ' the whole plan with its costs and prices, shops with their phone numbers and notes, money, invoices and attached files.'),
        has.length ? h('p', {}, 'Right now that includes ' + (has.length > 1 ? has.slice(0, -1).join(', ') + ' and ' + has[has.length - 1] : has[0]) + '.') : null,
        h('ul', { class: 'list' },
          h('li', {}, 'You can lock it again later, but copies may stay with other people, and in GitHub’s public history.'),
          h('li', {}, 'Others can only read. Saving still needs your saving key, and the key is never put in the page or the saved file.')),
        kept ? h('label', { class: 'tick' }, keep, h('span', {}, 'Keep the saving key on this device. The password no longer protects it here, so anyone using this browser could change the page. Without this, you paste a key again to save.')) : null,
        h('div', { class: 'row end' }, h('button', { type: 'button', onclick: close }, 'Cancel'), h('button', { class: 'go' }, 'Open it to everyone')));
    });
  }
  /* Something locked with an earlier password, on a page that is open now or has a new one. */
  function askPassword(title, words, box, kdf, then) {
    sheet(title, close => {
      const pw = passwordField('Password', 'password', 'current-password'), go = h('button', { class: 'go' }, 'Open'), bad = h('p', { class: 'problem', role: 'alert' });
      return h('form', { onsubmit: async e => { e.preventDefault(); go.disabled = true; bad.textContent = ''; let v;
        try { v = await TD.unseal(await TD.makeKey(pw.input.value, kdf.salt, kdf.iterations), box); } catch (x) { bad.textContent = 'That password doesn’t open it. Check capitals and spaces, and try again.'; go.disabled = false; return; }
        close(); then(v); } }, h('p', {}, words), pw.el, bad, go);
    });
  }
  function share() {
    sheet('Add another person or device', close => [
      h('ol', { class: 'list' },
        h('li', {}, 'On their phone or computer, open ', h('strong', {}, location.origin + location.pathname), '.'),
        S.key ? h('li', {}, 'Tell them the password in person. They can read everything now.') : null,
        h('li', {}, 'So that they can also change things, change something small there and press Save. The page then asks for a saving key. Make a separate key for that device with your own GitHub account, and paste it in there yourself.')),
      h('p', { class: 'hint' }, 'They don’t need a GitHub account. Don’t send the password or a key by chat or email. To stop a device from saving, delete its key on GitHub, under Settings, Developer settings.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'go', onclick: close }, 'Got it'))]);
  }
  const openAny = () => pickFile('', async f => {
    try { const t = await f.text(), j = JSON.parse(t); if (j.app === 'tapdukaan-add') { addSection(j); return; } const p = await readPlan(t); change(() => { S.plan = p; }); toast('Opened. Press Save to keep it.'); }
    catch (e) { toast('That is not a TapDukaan file.'); }
  });
  /* Adds a chapter and list entries to what is there. Nothing of theirs is replaced, except a sentence that still reads exactly as the file expects. */
  function addSection(j) {
    if (!Array.isArray(j.chapters) || !j.chapters.length || !j.chapters.every(c => c.title && Array.isArray(c.blocks))) throw new Error('not a section');
    const find = t => S.plan.chapters.findIndex(c => c.title === t), first = j.chapters[0].title, todo = j.chapters.filter(c => find(c.title) < 0);
    const swap = (x, r) => { for (const k in x) { if (x[k] === r.from) x[k] = r.to; else if (x[k] && typeof x[k] === 'object') swap(x[k], r); } };
    if (!todo.length) { toast('You already have “' + first + '”.', true); location.hash = '#/plan/' + find(first); return; }
    sheet(j.title || 'Add “' + first + '”?', close => [h('ul', { class: 'list' }, (j.adds || []).map(t => h('li', {}, t))), h('p', { class: 'hint' }, 'Everything else you wrote stays as it is. You can change or delete the new parts like any others.'),
      h('div', { class: 'row end' }, h('button', { type: 'button', class: 'go', onclick() { close();
        quick(() => { const at = find(j.after), P = S.plan; (j.swap || []).forEach(r => swap(P.chapters, r)); P.chapters.splice(at < 0 ? P.chapters.length : at + 1, 0, ...todo);
          for (const id in j.hub || {}) if (Array.isArray(P.hub[id])) j.hub[id].forEach(x => { if (!P.hub[id].some(y => y.id === x.id)) P.hub[id].push(x); }); });
        location.hash = '#/plan/' + find(first); if (!S.token) toast('Added. Press Save to keep it.', true); } }, 'Add it'))]);
  }
  /* Puts a shop's page online, or takes it down when there are no files. */
  async function publish(slug, files, then) {
    if (!where) { if (files) download('index.html', files['index.html'], 'text/html'); return; }
    if (!S.token) { connect(() => publish(slug, files, then)); return; }
    toast('Sending…', true);
    try { await git.page(slug, files); then(); }
    catch (e) { if ([401, 403, 404].includes(e.code)) { forget(); connect(() => publish(slug, files, then), TD.why(e)); } else toast(e.code === 'offline' ? 'No connection to GitHub. Nothing was sent. Try again when you are online.' : 'It didn’t go through. Try again in a minute.', true); }
  }
  const address = path => new URL(path, location.origin + location.pathname.replace(/[^/]*$/, '')).href;
  /* Reads a backup or the first file. Files packed inside it are locked and wait for the next save. */
  async function readPlan(t) {
    const p = JSON.parse(t), q = p && p.format === 'open' ? p.plan : p; if (!TD.isPlan(q)) throw new Error('not a plan');
    hub.tidy(q);
    for (const id in q.attachments || {}) { const f = await TD.sealFile(TD.unb64(q.attachments[id])); q.files[id].key = f.key; await wait.put(id, f.blob); }
    delete q.attachments; return q;
  }
  function passwordPair() {
    const a = passwordField('Password', 'new-password', 'new-password'), b = passwordField('The same password again', 'new-password-2', 'new-password');
    return { els: [a.el, b.el, h('p', { class: 'hint' }, 'Use at least 14 characters; four or five unrelated words work well. Anyone can download the locked file and keep guessing, so make it hard to guess. Nobody can reset it for you, so save it somewhere safe.')],
      read() { const p = a.input.value; if (p.length < 14) { toast('Make the password at least 14 characters.'); return null; } if (new Set(p).size < 6) { toast('That password is too easy to guess.'); return null; } if (p !== b.input.value) { toast('The two passwords are not the same.'); return null; } return p; } };
  }
  function newPassword() {
    const was = !!S.key;
    sheet(was ? 'Change the password' : 'Lock the plan', close => {
      const pw = passwordPair();
      return h('form', { onsubmit: async e => { e.preventDefault(); const p = pw.read(); if (!p) return;
        const t = S.token, kept = store.get('token'); S.key = await TD.makeKey(p); S.open = true; /* this password counts, even if the saved file is open */
        if (t && kept) store.set('token', { box: await TD.seal(S.key, t) }); else store.del('token');
        close(); touched(); draw(); saveNow(); } },
        pw.els, h('p', { class: 'hint' }, was ? 'Earlier versions on GitHub still open with the old password.' : 'Earlier versions on GitHub stay readable by anyone. To hide those too, start again in a new repository.'), h('button', { class: 'go' }, was ? 'Change it and save' : 'Lock it and save'));
    });
  }
  async function versions() {
    let list; try { list = await git.versions(); } catch (e) { toast(TD.why(e), true); return; }
    sheet('Earlier versions', close => h('div', { class: 'menu' }, list.map(v => h('button', { type: 'button', onclick: async () => {
      try {
        const j = JSON.parse((await git.read(v.id)).text); let p;
        if (j.format === 'open') p = hub.tidy(j.plan);
        else if (j.format === 'locked' && S.key && j.kdf.salt === S.key.salt) p = hub.tidy(await TD.unseal(S.key, j));
        const show = p => { change(() => { S.plan = p; }); toast('This is the earlier version. Press Save to bring it back, or Discard.', true); };
        if (!p && j.format === 'locked') { close(); askPassword('That version is locked', 'Type the password you used at that time.', j, j.kdf, q => show(hub.tidy(q))); return; }
        if (!p) { toast('There was no plan yet at that time.'); return; }
        close(); show(p);
      } catch (e) { toast('That version did not open.'); }
    } }, new Date(v.when).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })))));
  }

  /* ---------- Opening ---------- */
  function lockNow() { const go = () => { S.dirty = false; location.reload(); }; if (S.dirty) keepDraft().then(go); else go(); }
  function door(kids) { brand(S.plan ? S.plan.brand : 3); app.replaceChildren(h('div', { class: 'door' }, h('div', { class: 'awning', 'aria-hidden': 'true' }), h('div', { class: 'door-in' }, logo(true, 3), kids))); }
  async function begin(plan, sha, fresh) {
    S.plan = hub.tidy(plan); S.sha = sha; S.saved = JSON.stringify(plan); S.checked = Date.now(); S.open = !S.key; if (fresh) S.dirty = true;
    const t = store.get('token');
    if (t) { try { S.token = t.plain || (t.box && S.key ? await TD.unseal(S.key, t.box) : null); } catch (e) { store.del('token'); } }
    const d = store.get('draft'); let mine = null;
    if (d) { try { mine = d.open && !S.key ? d.open : d.locked && S.key ? await TD.unseal(S.key, d.locked) : null; } catch (e) { mine = null; } }
    if (mine && TD.isPlan(mine.mine) && JSON.stringify(mine.mine) !== S.saved) { S.plan = hub.tidy(mine.mine); if (!fresh) S.saved = JSON.stringify(mine.base); S.sha = d.base; S.dirty = true; toast('Your unsaved changes are back.', true); }
    draw();
    if (d && d.locked && d.kdf && !S.key) askPassword('You have unsaved changes on this device', 'They are from when this page was locked. Type the password you used then to bring them back, or close this and leave them.', d.locked, d.kdf, q => {
      if (!TD.isPlan(q.mine)) return; S.plan = hub.tidy(q.mine); S.saved = JSON.stringify(q.base); S.sha = d.base; S.dirty = true; keepDraft(); draw(); toast('Your unsaved changes are back. Press Save to keep them.', true); });
  }
  function unlock(file, sha, fresh) {
    const pw = passwordField('Password', 'password', 'current-password'), go = h('button', { class: 'go' }, 'Open'), bad = h('p', { class: 'problem', role: 'alert' });
    door(h('form', { onsubmit: async e => { e.preventDefault(); go.disabled = true; go.textContent = 'Opening…'; bad.textContent = '';
      try { const k = await TD.makeKey(pw.input.value, file.kdf.salt, file.kdf.iterations), q = await TD.unseal(k, file), p = q.mine || q; S.key = k; await begin(p, sha, fresh); }
      catch (x) { if (S.key) throw x; bad.textContent = 'That password doesn’t open it. Check capitals and spaces, and try again.'; go.disabled = false; go.textContent = 'Open'; pw.input.select(); } } },
      h('h1', {}, fresh ? 'Carry on setting up' : 'This page is locked'), pw.el, bad, go));
    pw.input.focus();
  }
  function setup(sha) {
    let plan = null; const name = h('span', { class: 'hint' }, 'No file chosen yet'), pw = passwordPair();
    const lock = h('input', { type: 'radio', name: 'who', checked: true }), open = h('input', { type: 'radio', name: 'who' });
    const pws = h('div', {}, pw.els); const flip = () => { pws.hidden = open.checked; };
    lock.addEventListener('change', flip); open.addEventListener('change', flip);
    door(h('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); if (!plan) { toast('Choose your file first.'); return; }
      let key = null; if (lock.checked) { const p = pw.read(); if (!p) return; key = await TD.makeKey(p); }
      S.key = key; S.plan = plan; S.sha = sha; S.saved = JSON.stringify(plan); S.dirty = true; keepDraft(); draw(); if (where) connect(() => saveNow()); } },
      h('h1', {}, 'Set up your business page'),
      h('h2', {}, '1. Choose tapdukaan-hub.json'), h('p', {}, h('button', { type: 'button', onclick: () => pickFile('', async f => { try { plan = await readPlan(await f.text()); name.textContent = 'Ready: ' + f.name; } catch (x) { plan = null; name.textContent = 'That is not a TapDukaan file. Look for tapdukaan-hub.json.'; } }) }, 'Choose file'), ' ', name),
      h('h2', {}, '2. Who can read it?'), h('label', { class: 'tick' }, lock, h('span', {}, 'Only people with the password')), h('label', { class: 'tick' }, open, h('span', {}, 'Anyone at all, costs and shop contacts included')), pws,
      h('button', { class: 'go' }, 'Set up')));
  }
  async function start() {
    let got = null;
    if (git) { try { got = await git.read(); } catch (e) { /* offline */ } } else got = { text: '{"format":"empty"}', sha: null };
    if (!got) { door([h('h1', {}, 'It didn’t load'), h('p', {}, 'Check your connection, then try again.'), h('button', { type: 'button', class: 'go', onclick: () => location.reload() }, 'Try again')]); return; }
    let f; try { f = JSON.parse(got.text); } catch (e) { door([h('h1', {}, 'The saved file has a mistake in it'), h('p', {}, 'data/plan.json in the “data” branch was changed by hand and no longer reads correctly. On GitHub, open its History and bring back the last good one.')]); return; }
    if (f.format === 'locked') unlock(f, got.sha); else if (f.format === 'open' && TD.isPlan(f.plan)) begin(f.plan, got.sha); else {
      const d = store.get('draft');
      if (d && d.locked && d.kdf) unlock(Object.assign({ kdf: d.kdf }, d.locked), got.sha, true);
      else if (d && d.open && TD.isPlan(d.open.mine)) begin(d.open.mine, got.sha, true);
      else setup(got.sha);
    }
  }
  window.addEventListener('beforeunload', e => { if (S.dirty && (S.unsaved || S.saving)) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keepDraft(); else refresh(); });
  window.addEventListener('focus', refresh);
  /* Attached files */
  async function attach(file) {
    if (file.size > 25e6) { toast('That file is over 25 MB. Put it in Google Drive and paste its link instead.', true); return null; }
    const id = TD.newId(), f = await TD.sealFile(new Uint8Array(await file.arrayBuffer())); await wait.put(id, f.blob);
    return { id, entry: { name: file.name, type: file.type || '', size: file.size, key: f.key } };
  }
  async function openFile(id) {
    const f = S.plan.files[id]; if (!f) return;
    toast('Getting ' + f.name + '…', true);
    try {
      const blob = await wait.get(id) || await git.readFile(id), bytes = await TD.openFile(f.key, blob);
      download(f.name, bytes, f.type || 'application/octet-stream'); toast('Downloaded ' + f.name + '.');
    } catch (e) { toast('That file didn’t open. Check your connection and try again.', true); }
  }
  const hub = TD.hub({ S, h, quick, sheet, menu, toast, pickFile, pickPicture, picture, attach, openFile, logo, publish, address, undo: () => { undo(); if (where && S.token) saveNow(); }, rs });
  TD._state = S;
  start();
})();
