/* The discount offer: the box on a shop's page, the customer's page and the staff page.
   A real shop talks to its database, where every rule is checked again. A demo pretends to, inside this browser only. */
(function () {
  'use strict';
  const root = document.querySelector('main.tap'); if (!root) return;
  const set = root.dataset, demo = !set.url, shop = set.shop, DAY = 864e5, NS = 'tapoffer:' + shop + ':';
  const get = k => { try { return JSON.parse(localStorage.getItem(NS + k)); } catch (e) { return null; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(NS + k) : localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* private browsing */ } };
  const token = () => { let t = get('me'); if (!t) { t = Array.from(crypto.getRandomValues(new Uint8Array(24)), x => x.toString(16).padStart(2, '0')).join(''); put('me', t); } return t; };
  const phone = p => { const d = String(p || '').replace(/\D/g, ''), x = /^03\d{9}$/.test(d) ? '92' + d.slice(1) : d.startsWith('0092') ? d.slice(2) : d; return /^923\d{9}$/.test(x) ? x : null; };

  /* ---------- A real shop's database ---------- */
  function live() {
    let pass = null; try { pass = JSON.parse(sessionStorage.getItem(NS + 'staff')); } catch (e) { /* signed out */ }
    const keep = p => { pass = p; try { p ? sessionStorage.setItem(NS + 'staff', JSON.stringify(p)) : sessionStorage.removeItem(NS + 'staff'); } catch (e) { /* only for this page */ } };
    async function call(path, body, staff) {
      const headers = { apikey: set.key, 'Content-Type': 'application/json' }; if (staff && pass) headers.Authorization = 'Bearer ' + pass.access_token;
      let r; try { r = await fetch(set.url + path, { method: 'POST', headers, body: JSON.stringify(body) }); } catch (e) { throw Object.assign(new Error('offline'), { code: 'offline' }); }
      if (!r.ok) throw Object.assign(new Error('answer ' + r.status), { code: r.status }); return r.json();
    }
    const run = (f, a) => call('/rest/v1/rpc/' + f, a || {});
    async function work(f, a) {
      try { return await call('/rest/v1/rpc/' + f, a || {}, true); }
      catch (e) {
        if (e.code !== 401 || !pass) throw e;
        try { keep(await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: pass.refresh_token })); } catch (x) { if (x.code !== 'offline') keep(null); throw Object.assign(x, { code: x.code === 'offline' ? 'offline' : 'signin' }); }
        return call('/rest/v1/rpc/' + f, a || {}, true);
      }
    }
    return { offer: () => run('offer', { p_shop: shop }), mine: make => run('offer_mine', { p_shop: shop, p_device: token(), p_make: !!make }), join: x => run('offer_join', { p_shop: shop, p_device: token(), p_name: x.name, p_phone: x.phone, p_day: x.day, p_month: x.month, p_messages: x.messages }),
      signedIn: () => !!pass, async signIn(email, password) { keep(await call('/auth/v1/token?grant_type=password', { email, password })); }, signOut: () => keep(null),
      home: () => work('staff_home'), save: x => work('staff_save', { p_on: x.on, p_percent: x.percent, p_every_days: x.every_days, p_valid_hours: x.valid_hours }), code: (c, use) => work('staff_code', { p_code: c, p_use: !!use }), forget: p => work('staff_forget', { p_phone: p }) };
  }

  /* ---------- The demo: the same rules, kept in this browser ---------- */
  function pretend() {
    const db = () => get('db') || { on: true, percent: 20, every_days: 30, valid_hours: 24, ahead: 0, customers: [], codes: [] };
    const now = d => Date.now() + d.ahead, iso = t => new Date(t).toISOString(), AB = 'ACDEFGHJKLMNPQRTUVWXY34679';
    const fresh = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), x => AB[x % 26]).join('');
    function state(d, c, make) {
      const mine = d.codes.filter(k => k.phone === c.phone), open = mine.find(k => !k.used && k.ends > now(d));
      if (open) return { state: 'code', name: c.name, code: open.code, percent: open.percent, ends: iso(open.ends) };
      if (!d.on) return { state: 'off' };
      const last = Math.max(0, ...mine.map(k => k.used || 0)), next = last + d.every_days * DAY;
      if (last && !d.every_days) return { state: 'done', name: c.name };
      if (last && next > now(d)) return { state: 'early', name: c.name, percent: d.percent, next: iso(next) };
      if (!make) return { state: 'ready', name: c.name, percent: d.percent };
      d.codes.push({ code: fresh(), phone: c.phone, percent: d.percent, ends: now(d) + d.valid_hours * 36e5 }); put('db', d); return state(d, c, false);
    }
    const home = d => ({ name: set.name, on: d.on, percent: d.percent, every_days: d.every_days, valid_hours: d.valid_hours, used: d.codes.filter(k => k.used > now(d) - 30 * DAY).length, customers: d.customers.length });
    return { demo: true, now: () => now(db()), offer: async () => ({ on: db().on, percent: db().percent }),
      async mine(make) { const d = db(), c = d.customers.find(x => x.device === token()); return c ? state(d, c, make) : { state: d.on ? 'new' : 'off' }; },
      async join(x) {
        const d = db(), p = phone(x.phone); if (!d.on) return { state: 'off' }; if (!p || !x.name.trim()) return { state: 'wrong' };
        let c = d.customers.find(y => y.phone === p); if (!c) { c = { phone: p, name: x.name.trim() }; d.customers.push(c); }
        if (c.device !== token()) { if (c.device && state(d, c, false).state !== 'ready') return { state: 'taken' }; d.customers.forEach(y => { if (y.device === token()) delete y.device; }); c.device = token(); }
        put('db', d); return state(d, c, true);
      },
      signedIn: () => true, signOut() {}, home: async () => home(db()), async save(x) { const d = Object.assign(db(), x); put('db', d); return home(d); },
      async code(text, use) {
        const d = db(), k = d.codes.find(y => y.code === String(text).toUpperCase().replace(/[^A-Z0-9]/g, '')); if (!k) return { state: 'none' };
        const name = (d.customers.find(c => c.phone === k.phone) || {}).name, tell = (s, at) => ({ state: s, name, percent: k.percent, at: iso(at) });
        if (k.used) return tell('used', k.used); if (k.ends <= now(d)) return tell('ended', k.ends); if (!use) return tell('good', k.ends);
        k.used = now(d); put('db', d); return tell('done', k.used);
      },
      async forget(p) { const d = db(), x = phone(p), n = d.customers.length; d.customers = d.customers.filter(c => c.phone !== x); d.codes = d.codes.filter(k => k.phone !== x); put('db', d); return { gone: d.customers.length < n }; },
      jump() { const d = db(); d.ahead += 31 * DAY; put('db', d); }, reset() { put('db', null); put('me', null); }, another() { put('me', null); } };
  }
  const api = demo ? pretend() : live();

  /* ---------- Small helpers ---------- */
  function h(tag, a, ...kids) { const e = document.createElement(tag); for (const k in a || {}) { const v = a[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } kids.flat().forEach(c => { if (c != null && c !== false) e.append(c); }); return e; }
  const when = t => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), day = t => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const why = e => e.code === 'offline' ? 'No internet connection. Try again.' : 'That didn’t work. Try again in a minute.';
  const pretty = c => c.slice(0, 3) + ' ' + c.slice(3);

  /* ---------- The box on the shop's page ---------- */
  if (set.page === 'shop') {
    const box = root.querySelector('.deal'); if (!box) return;
    const paint = () => api.offer().then(o => { if (!o || !o.on) { box.hidden = true; return; } box.hidden = false; box.querySelector('b').textContent = o.percent + '%'; }).catch(() => { /* leave the box as it is */ });
    paint(); window.addEventListener('pageshow', e => { if (e.persisted) paint(); }); return;
  }

  const view = root.querySelector('.tw'), show = (...k) => { view.replaceChildren(...k.flat().filter(Boolean), ...(demo ? [bench()] : [])); window.scrollTo(0, 0); };
  const top = title => [h('p', { class: 'shop' }, set.name), h('h1', {}, title)];
  function bench() {
    const b = (t, f) => h('button', { type: 'button', onclick: f }, t);
    return h('section', { class: 'demo' }, h('strong', {}, 'This is a demo'), h('p', {}, 'The shop is made up. What you type stays in this browser and is never sent, so use made-up details.'),
      set.page === 'offer' ? [h('a', { class: 'btn', href: '../staff/' }, 'Open the staff page'), b('Jump a month ahead', () => { api.jump(); customer(); }), b('Be a different phone', () => { api.another(); customer(); })] : h('a', { class: 'btn', href: '../offer/' }, 'Open the customer’s page'),
      b('Start the demo again', () => { api.reset(); set.page === 'offer' ? customer() : staff(); }));
  }

  /* ---------- The customer's page ---------- */
  const back = () => h('a', { class: 'btn', href: '../' }, 'Back to ' + set.name);
  async function customer() { try { step(await api.mine()); } catch (e) { show(top('Discount'), h('p', {}, why(e)), h('button', { type: 'button', class: 'main', onclick: customer }, 'Try again')); } }
  function step(r) {
    const hi = r.name ? 'Hello, ' + r.name : 'Discount';
    const other = h('button', { type: 'button', class: 'link', onclick: () => { put('me', null); customer(); } }, 'Not ' + r.name + '? Use another number');
    if (r.state === 'new') return form();
    if (r.state === 'ready') return show(top(hi), h('p', {}, 'Your ' + r.percent + '% discount is ready.'), press('Get my code', async () => step(await api.mine(true))), back(), other);
    if (r.state === 'code') return show(top('Your ' + r.percent + '% code'), h('div', { class: 'ticket' }, h('b', {}, r.percent + '% off'), h('code', {}, pretty(r.code)), h('span', {}, 'Show this to the staff before you pay')), h('p', {}, 'It works once, until ', h('strong', {}, when(r.ends)), '. You can come back to this page to see it.'),
      set.wa ? h('a', { class: 'btn', href: set.wa + '?text=' + encodeURIComponent('My discount code for ' + set.name + ' is ' + r.code), rel: 'noopener' }, 'Send it to the shop on WhatsApp') : null, back(), other);
    if (r.state === 'early') return show(top(hi), h('p', {}, 'You’ve used your discount. You can get the next one from ', h('strong', {}, day(r.next)), '.'), back(), other);
    if (r.state === 'done') return show(top(hi), h('p', {}, 'You’ve used this offer. It is for one time only.'), back(), other);
    if (r.state === 'taken') return show(top('This number has had its code'), h('p', {}, 'If that isn’t right, ask the staff.'), h('button', { type: 'button', class: 'main', onclick: () => form() }, 'Try another number'), back());
    if (r.state === 'busy') return show(top('Too many at once'), h('p', {}, 'Try again in ten minutes, or ask the staff.'), back());
    if (r.state === 'wrong') return form('Check the name and the mobile number. It starts with 03 and has 11 digits.');
    show(top('No discount right now'), h('p', {}, 'Ask the staff when the next one starts.'), back());
  }
  function press(label, run) { const b = h('button', { type: 'button', class: 'main', onclick: async () => { b.disabled = true; try { await run(); } catch (e) { b.disabled = false; bad.textContent = why(e); } } }, label), bad = h('p', { class: 'bad', role: 'alert' }); return h('div', {}, b, bad); }
  async function form(problem) {
    let o = { percent: '' }; try { o = await api.offer(); } catch (e) { /* the button will say so */ }
    const name = h('input', { type: 'text', autocomplete: 'given-name', maxlength: 60, required: true, value: demo ? 'Sana' : '' }), tel = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel', required: true, placeholder: '03', value: demo ? '0300 0000000' : '' });
    const d = h('select', { 'aria-label': 'Day' }, h('option', { value: '' }, 'Day'), Array.from({ length: 31 }, (_, i) => h('option', { value: i + 1 }, i + 1))), m = h('select', { 'aria-label': 'Month' }, h('option', { value: '' }, 'Month'), Array.from({ length: 12 }, (_, i) => h('option', { value: i + 1 }, new Date(2024, i, 1).toLocaleDateString('en-US', { month: 'long' })))), msg = h('input', { type: 'checkbox' });
    const go = h('button', { class: 'main' }, 'Get my code'), bad = h('p', { class: 'bad', role: 'alert' }, problem || '');
    show(top(o.percent ? 'Get ' + o.percent + '% off' : 'Get your discount'), h('p', {}, 'You only fill this in once on this phone.'), h('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (!name.value.trim()) { bad.textContent = 'Write your name.'; name.focus(); return; } if (!phone(tel.value)) { bad.textContent = 'Check the mobile number. It starts with 03 and has 11 digits.'; tel.focus(); return; }
      go.disabled = true; try { const r = await api.join({ name: name.value, phone: tel.value, day: Number(d.value) || null, month: Number(m.value) || null, messages: msg.checked }); if (r.state === 'wrong') { bad.textContent = 'Check the name and the mobile number.'; go.disabled = false; } else step(r); } catch (x) { bad.textContent = why(x); go.disabled = false; }
    } }, h('label', {}, 'Your name', name), h('label', {}, 'Mobile number', tel), h('fieldset', { class: 'pair' }, h('legend', {}, 'Birthday ', h('small', {}, 'if you like')), d, m), h('label', { class: 'tick' }, msg, h('span', {}, 'Send me offers on WhatsApp')), bad, go,
      h('p', { class: 'fine' }, set.name + ' uses this only to give one discount to each person. Ask the staff to delete it at any time. The discount has nothing to do with leaving a review.')), back());
  }

  /* ---------- The staff page ---------- */
  function signIn(problem) {
    const a = h('input', { type: 'email', autocomplete: 'username', required: true }), p = h('input', { type: 'password', autocomplete: 'current-password', required: true }), bad = h('p', { class: 'bad', role: 'alert' }, problem || ''), go = h('button', { class: 'main' }, 'Sign in');
    show(top('Staff'), h('form', { onsubmit: async e => { e.preventDefault(); go.disabled = true; try { await api.signIn(a.value.trim(), p.value); await staff(); } catch (x) { bad.textContent = x.code === 400 ? 'That email or password isn’t right.' : why(x); go.disabled = false; } } }, h('label', {}, 'Email', a), h('label', {}, 'Password', p), bad, go));
  }
  async function staff() {
    if (!api.signedIn()) return signIn();
    let s; try { s = await api.home(); } catch (e) { if (e.code === 'signin') return signIn('Sign in again.'); return show(top('Staff'), h('p', {}, why(e)), h('button', { type: 'button', class: 'main', onclick: staff }, 'Try again')); }
    if (!s) { api.signOut(); return signIn('This account isn’t linked to a shop yet.'); }
    const fail = (e, el) => { if (e.code === 'signin') signIn('Sign in again.'); else el.replaceChildren(note('no', why(e))); };
    const note = (kind, head, more) => h('div', { class: 'say ' + kind }, head, more ? h('p', {}, more) : null);
    /* Check a code */
    const code = h('input', { class: 'codein', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 9, 'aria-label': 'Code' }), out = h('div', { role: 'status' });
    const look = async use => { if (!code.value.trim()) { code.focus(); return; } let r; try { r = await api.code(code.value, use); } catch (e) { fail(e, out); return; }
      const who = (r.name || 'Customer') + ', ' + r.percent + '% off';
      if (r.state === 'good') out.replaceChildren(note('good', 'Good: ' + who, 'Valid until ' + when(r.at) + '. Take the discount off, then press the button.'), h('button', { type: 'button', class: 'main', onclick: e => { e.target.disabled = true; look(true); } }, 'Mark it used'));
      else if (r.state === 'done') { out.replaceChildren(note('good', 'Done: ' + who, 'This code can’t be used again.')); code.value = ''; stats(); }
      else if (r.state === 'used') out.replaceChildren(note('no', 'Already used', (r.name || 'Customer') + ' used it on ' + when(r.at) + '.'));
      else if (r.state === 'ended') out.replaceChildren(note('no', 'Too late', 'It ended on ' + when(r.at) + '. The customer can get a new one on their phone.'));
      else out.replaceChildren(note('no', 'No such code', 'Check the letters and try again.')); };
    /* The offer */
    const on = h('input', { type: 'checkbox', role: 'switch', checked: s.on }), pct = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 100, value: s.percent }), quick = h('div', { class: 'quick' }), saved = h('div', { role: 'status' });
    const marks = () => quick.replaceChildren(...[5, 10, 15, 20].map(n => h('button', { type: 'button', 'aria-pressed': String(Number(pct.value) === n), onclick: () => { pct.value = n; marks(); } }, n + '%'))); marks(); pct.addEventListener('input', marks);
    const pick = (list, v) => { const e = h('select', {}, list.map(([n, t]) => h('option', { value: n }, t))); if (!list.some(x => x[0] === v)) e.append(h('option', { value: v }, 'Now: ' + v)); e.value = v; return e; };
    const every = pick([[1, 'Every day'], [7, 'Once a week'], [30, 'Once a month'], [90, 'Once every 3 months'], [0, 'One time only']], s.every_days), hours = pick([[3, '3 hours'], [24, '1 day'], [72, '3 days'], [168, '1 week']], s.valid_hours), go = h('button', { class: 'main' }, 'Save the offer');
    const gone = h('input', { type: 'tel', inputmode: 'tel', placeholder: '03' }), said = h('div', { role: 'status' }), nums = h('div', { class: 'stats' });
    const fill = x => nums.replaceChildren(h('div', {}, h('strong', {}, x.used), 'codes used in 30 days'), h('div', {}, h('strong', {}, x.customers), 'customers')), stats = () => api.home().then(x => x && fill(x)).catch(() => {}); fill(s);
    show(h('p', { class: 'shop' }, s.name), h('h1', {}, 'Staff'),
      h('form', { class: 'panel', onsubmit: e => { e.preventDefault(); look(false); } }, h('h2', {}, 'Check a code'), code, h('button', { class: 'main' }, 'Check'), out),
      h('form', { class: 'panel', novalidate: true, onsubmit: async e => { e.preventDefault(); const n = Number(pct.value); if (!Number.isInteger(n) || n < 1 || n > 100) { saved.replaceChildren(note('no', 'Write a whole number from 1 to 100.')); return; }
        go.disabled = true; try { fill(await api.save({ on: on.checked, percent: n, every_days: Number(every.value), valid_hours: Number(hours.value) })); saved.replaceChildren(note('good', on.checked ? 'Saved. Customers now see ' + n + '%.' : 'Saved. The offer is off and its box is hidden.', 'Codes that customers already have keep their old discount.')); } catch (x) { fail(x, saved); } go.disabled = false; } },
        h('h2', {}, 'The offer'), h('label', { class: 'switch' }, 'Offer is on', on), h('label', {}, 'Discount, in percent', pct), quick, h('label', {}, 'Each customer can get it', every), h('label', {}, 'A code works for', hours), saved, go), nums,
      h('details', { class: 'panel' }, h('summary', {}, 'Delete a customer’s details'), h('form', { onsubmit: async e => { e.preventDefault(); if (!phone(gone.value)) { said.replaceChildren(note('no', 'Check the number.')); return; } try { const r = await api.forget(gone.value); said.replaceChildren(note(r.gone ? 'good' : 'no', r.gone ? 'Deleted, with their codes.' : 'Nobody here has that number.')); stats(); } catch (x) { fail(x, said); } } }, h('label', {}, 'Mobile number', gone), said, h('button', {}, 'Delete'))),
      demo ? h('p', { class: 'fine' }, 'A real shop’s staff sign in before they see this page.') : h('button', { type: 'button', class: 'link', onclick: () => { api.signOut(); signIn(); } }, 'Sign out'));
  }
  root._api = api; if (set.page === 'offer') customer(); else staff();
})();
