/* The frame around the pages: menu, search, signing in, setting up, and keeping everything in step. */
(function (root) {
  'use strict';
  const A = root.APP, TD = root.TD, K = A.kit, { h, icon, num } = A, ls = A.ls, $ = s => document.querySelector(s);
  const MENU = [['Every day', ['home', 'shops', 'orders', 'todo']], ['Services', ['pages', 'repeat', 'auto', 'plans']], ['Money', ['money', 'purchases', 'invoices']], ['Business', ['plan', 'steps', 'talks', 'test', 'designs', 'words', 'notes', 'settings']]], BOTTOM = ['home', 'shops', 'orders', 'money'];
  const DEFAULTS = { packages: [], services: [], ways: [], advance: 50, goalPayers: 10, testShops: 3, testDays: 14, testPass: 2, platePrice: 0, messagePrice: 0, biz: { name: 'TapDukaan' } };
  A.DEFAULTS = DEFAULTS;
  A.conn = () => ls.get('td2:conn') || root.TD_CONN || null;
  let owner = false, poll = null, leaving = false;

  /* ---------- The store for each way of using the site ---------- */
  function open(mode) { const c = A.conn(); A.db = A.Store(mode, mode === 'live' ? A.base : null, tell); A.db.defaults(DEFAULTS); ls.set('td2:mode', mode); if (mode === 'demo' && !A.db.all('design').length) { A.db.load(A.demo()); } return A.db; }
  /* The person's own data, from wherever they are: sign in, or what is on this device, or the start file. */
  A.openMine = function () {
    if (A.conn()) { const out = () => { location.hash = '#/signin'; draw(); }; if (A.base && A.base.signedIn()) enter().then(() => { location.hash = '#/home'; draw(); }, out); else out(); return; } const s = A.Store('local', null, tell), go = () => { open('local'); location.hash = '#/home'; draw(); };
    if (!s.lacks()) go(); else A.pickStart(s, go);
  };
  A.forgetLocal = () => { A.db.wipe(); ls.del('td2:mode'); A.db = null; location.hash = '#/start'; draw(); };
  A.demoAgain = () => K.ask('Start the demo again?', 'What you changed in the demo is thrown away.', 'Start again', () => { A.db.wipe(); open('demo'); location.hash = '#/home'; draw(); });
  A.leave = function () {
    const go = async () => { leaving = true; clearInterval(poll); if (A.db.mode === 'live') { const s = A.db; await A.base.signOut(); s.wipe(); } ls.del('td2:mode'); A.db = null; owner = false; leaving = false; location.hash = '#/start'; draw(); };
    if (A.db.mode === 'live') K.ask('Sign out?', A.db.unsent() ? ['Some changes have not been sent yet. Signing out now loses them.', 'Wait until the top says “All saved”.'] : 'What is kept on this device is removed. Everything stays in your database.', 'Sign out', go, !!A.db.unsent()); else go();
  };
  let later = 0;
  function tell(what, x) {
    if (what === 'state') banner(); else if (what === 'data') { clearTimeout(later); later = setTimeout(draw, 0); } else if (what === 'bigfile') K.toast('That file is too big for the database. Keep it in Google Drive and paste its link in the notes.', { long: true });
    else if (what === 'error') { if (x.code === 403) { A.leaveQuiet('This account can’t open the business site.'); } } else if (what === 'clash') clash(x);
  }
  A.leaveQuiet = async msg => { clearInterval(poll); if (A.base) await A.base.signOut(); if (A.db && A.db.mode === 'live' && !A.db.unsent()) A.db.wipe(); ls.del('td2:mode'); A.db = null; location.hash = '#/signin'; draw(); K.toast(msg, { long: true }); };
  function clash(x) {
    const name = x.mine.name || x.mine.title || x.mine.what || x.mine.text || 'this', keys = [...new Set(Object.keys(x.mine).concat(Object.keys(x.theirs)))].filter(k => k !== 'id' && JSON.stringify(x.mine[k]) !== JSON.stringify(x.theirs[k])), show = v => v == null ? 'empty' : typeof v === 'object' ? A.count(Array.isArray(v) ? v.length : 1, 'part') + ' changed' : String(v).slice(0, 300); let done = false; const pick = w => { done = true; x.pick(w); };
    K.sheet('You both changed “' + name + '”', close => [h('p', {}, 'The same part was changed on two devices. Which one stays? The other is kept under Earlier versions.'), h('div', { class: 'tablebox' }, h('table', { class: 'wide' }, h('thead', {}, h('tr', {}, h('th', {}, 'Yours'), h('th', {}, 'The other one'))), h('tbody', {}, keys.map(k => h('tr', {}, h('td', { dir: 'auto' }, show(x.mine[k])), h('td', { dir: 'auto' }, show(x.theirs[k]))))))), h('div', { class: 'row end' }, K.btn('Keep the other one', () => { pick('theirs'); close(); }), K.btn('Keep mine', () => { pick('mine'); close(); }, 'go'))], { onclose: () => { if (!done) setTimeout(() => clash(x), 400); } });
  }
  function banner() {
    const b = $('#sync'); if (!b || !A.db) return; if (A.db.mode !== 'live') return; const st = A.db.state(), say = { saving: ['Saving…', ''], saved: ['All saved', 'good'], waiting: ['Saving…', ''], offline: [A.db.unsent() ? 'No connection. ' + A.count(A.db.unsent(), 'change') + ' kept on this device' : 'No connection', 'warm'], signin: ['Sign in again to save', 'bad'], trouble: ['Not saved yet. Trying again soon', 'bad'], held: ['Choose which version stays', 'bad'], full: ['This device is full. Keep this page open until it says saved', 'bad'] }[st] || ['', ''];
    b.className = 'sync ' + say[1]; b.replaceChildren(h('i'), say[0]); if (st === 'signin') b.append(K.link('Sign in', '#/signin'));
  }

  /* ---------- Search ---------- */
  function search() {
    const db = A.db, all = []; const add = (kind, k, to, name, more) => db.all(k).forEach(x => all.push({ kind, to: to(x), name: name(x) || '', more: [].concat(more(x)).filter(Boolean).join(' ') })), sn = id => (db.get(id) || {}).name || '';
    add('Shop', 'shop', x => '#/shop/' + x.id, x => x.name, x => [x.area, x.person, x.phone, x.notes]); add('Order', 'order', x => '#/order/' + x.id, x => 'Order ' + x.no + ', ' + sn(x.shop), x => [x.notes, x.stage]); add('Invoice', 'invoice', x => '#/invoice/' + x.id, x => x.no + ', ' + sn(x.shop), x => (x.lines || []).map(l => l.what)); add('Stand', 'design', x => '#/design/' + x.id, x => x.shape + ', ' + x.material, x => [x.size, x.made, x.note, x.color, x.state]); db.all('palette').forEach(p => p.colors.forEach(c => all.push({ kind: 'Color', to: '#/colors', name: c.n + ', ' + p.material, more: c.code || '' }))); add('Plan', 'chapter', x => '#/plan/' + x.id, x => x.title, x => [x.sum].concat((x.blocks || []).map(A.blockText))); add('Step', 'step', () => '#/steps', x => x.title, x => [x.why, x.gate].concat((x.todo || []).map(t => t.t + ' ' + (t.how || '')))); add('To do', 'task', () => '#/todo', x => x.text, x => x.how); add('Message', 'words', () => '#/words', x => x.title, x => [x.text, x.ur]); add('What to say', 'talk', x => '#/talk/' + x.id, x => x.title, x => [x.who].concat(x.ask || [], (x.say || []).map(l => l.join(' ')), (x.replies || []).map(l => l.join(' ')))); add('Note', 'note', () => '#/notes', x => x.title, x => x.text); add('Bought', 'purchase', () => '#/purchases', x => x.what, x => [x.from, x.note]); add('Stand', 'stand', () => '#/stands', x => x.name, x => [x.what, x.print]); add('Visit', 'visit', x => '#/shop/' + x.shop, x => sn(x.shop) + ', ' + A.date(x.date), x => x.said);
    Object.keys(A.pages).forEach(k => { const p = A.pages[k]; if (p.title) all.push({ kind: 'Page', to: '#/' + k, name: p.title, more: '' }); });
    K.sheet('Search', close => { const out = h('div', { class: 'lines' }), i = h('input', { type: 'search', placeholder: 'A shop, an order, a word in the plan…', 'aria-label': 'Search', oninput: () => { const q = i.value.trim().toLowerCase(); if (!q) { out.replaceChildren(); return; } const hit = all.map(x => { const n = x.name.toLowerCase(), m = x.more.toLowerCase(), at = m.indexOf(q); return { x, s: n.startsWith(q) ? 3 : n.includes(q) ? 2 : at >= 0 ? 1 : 0, at }; }).filter(y => y.s).sort((a, b) => b.s - a.s).slice(0, 30); out.replaceChildren(...(hit.length ? hit.map(({ x, s, at }) => h('a', { class: 'line', href: x.to, onclick: close }, h('span', { class: 'lmain' }, h('b', { dir: 'auto' }, x.name), s === 1 ? h('small', {}, (at > 30 ? '…' : '') + x.more.slice(Math.max(0, at - 30), at + 70).replace(/\*\*/g, '')) : null), h('span', { class: 'lright' }, h('small', {}, x.kind)))) : [h('p', { class: 'hint' }, 'Nothing found.')])); } }); setTimeout(() => i.focus(), 50); return h('div', { class: 'stack' }, i, out); });
  }

  /* ---------- The screen ---------- */
  const route = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return { page: p[0], id: p[1] && decodeURIComponent(p[1]) }; };
  const item = (k, at, cls) => { const p = A.pages[k], n = p.count ? p.count() : 0; return h('a', { href: '#/' + k, class: cls || null, 'aria-current': at === k ? 'page' : null }, icon(p.icon), h('span', {}, p.title), n ? h('em', { 'aria-label': n + ' waiting' }, n) : null); };
  const logo = dark => h('a', { class: 'logo', href: '#/home', 'aria-label': 'TapDukaan, home' }, h('img', { src: dark ? 'logo-dark.svg' : 'logo.svg', alt: '' }));
  let last = '', wasPage = '';
  function draw() {
    const app = $('#app'), r = route(); if (!A.db || ['start', 'setup', 'signin', 'join'].includes(r.page)) { front(app, r); return; }
    if (A.db.mode === 'live' && !owner) { front(app, { page: 'signin' }); return; }
    let p = A.pages[r.page]; if (!p) { location.replace('#/home'); return; } if (r.page !== 'plan' && A.leftPlan) A.leftPlan();
    const at = p.parent && A.pages[p.parent] && !(p.icon && MENU.some(g => g[1].includes(r.page))) ? p.parent : r.page, key = location.hash, y = window.scrollY, keep = key === last, openOnes = keep ? [...document.querySelectorAll('main details')].map(d => d.open) : null;
    let body; try { body = [].concat(p.draw(r.id)).flat(3).filter(Boolean); } catch (e) { console.error(e); body = [K.empty('This page didn’t open. Try another one, or reload.')]; }
    const mode = A.db.mode, noPlan = mode !== 'demo' && (!A.db.all('chapter').some(c => (c.blocks || []).length) || !(A.db.set().packages || []).length), empty = noPlan && (r.page === 'home' || !ls.get('td2:nofile'));
    const side = h('aside', { class: 'side noprint' }, logo(true), h('button', { type: 'button', class: 'find', onclick: search }, icon('search'), 'Search'), h('nav', { 'aria-label': 'Pages' }, MENU.map(([t, l]) => [h('h2', {}, t), l.map(k => item(k, at))])));
    const top = h('header', { class: 'top noprint' }, logo(), h('div', { class: 'row' }, h('button', { type: 'button', class: 'round', 'aria-label': 'Search', onclick: search }, icon('search')), h('button', { type: 'button', class: 'round go', 'aria-label': 'Add', onclick: A.quickAdd }, icon('add'))));
    const more = () => K.sheet('All pages', close => h('div', { class: 'allpages', onclick: e => { if (e.target.closest('a')) close(); } }, MENU.map(([t, l]) => h('section', {}, h('h3', {}, t), h('div', {}, l.map(k => item(k, at)))))));
    const main = h('main', { id: 'main' }, mode === 'demo' ? h('div', { class: 'demo noprint' }, h('span', {}, h('b', {}, 'Demo. '), 'Shops and prices are made up. Try anything.'), h('span', { class: 'row' }, K.btn(A.conn() ? 'Sign in to your own' : 'Open my real plan', A.openMine, 'go'), A.conn() ? null : K.link('Set up your own', '#/setup'))) : h('div', { id: 'sync', class: 'sync noprint' }, mode === 'local' ? [h('i'), 'Only on this device'] : null), mode === 'local' && !empty ? h('p', { class: 'hint noprint' }, 'To see the same data on both your phones, ', K.link('set up the private sign-in', '#/setup'), '.') : null, empty ? startCard() : null, body);
    app.className = 'shell'; app.replaceChildren(side, h('div', { class: 'col' }, top, main), h('nav', { class: 'bottom noprint', 'aria-label': 'Main pages' }, BOTTOM.map(k => item(k, at)), h('button', { type: 'button', onclick: more, 'aria-current': BOTTOM.includes(at) ? null : 'page' }, icon('more'), h('span', {}, 'More'))));
    const nm = p.title || (A.db.get(r.id) || {}).name || (A.db.get(r.id) || {}).no && (r.page === 'order' ? 'Order ' : '') + A.db.get(r.id).no || (A.pages[at] || {}).title; document.title = (nm ? nm + ' · ' : '') + 'TapDukaan'; banner();
    if (keep) { if (openOnes) document.querySelectorAll('main details').forEach((d, i) => { if (i < openOnes.length) d.open = openOnes[i]; }); window.scrollTo(0, y); } else { window.scrollTo(0, 0); if (last) { const hd = main.querySelector('h1'); if (hd) { hd.tabIndex = -1; hd.focus({ preventScroll: true }); } } } last = key;
    main.querySelectorAll('.tabs [aria-current], .stages .now').forEach(x => { const b = x.parentNode; b.scrollLeft = (b.classList.contains('stages') ? x.offsetLeft : x.offsetLeft - b.offsetLeft) - (b.clientWidth - x.offsetWidth) / 2; });
    const s = side.querySelector('[aria-current]'); if (s && s.offsetTop > window.innerHeight - 60) s.scrollIntoView({ block: 'nearest' });
  }
  A.draw = draw;
  function startCard() {
    const local = A.db.mode === 'live' && ls.get('td2:local:rows');
    return h('section', { class: 'card first' }, h('h2', {}, 'Your plan is not here yet'), h('p', {}, 'Choose the start file, tapdukaan-start.json. It brings in your business plan, prices, budget, steps and stand designs. You do this once, and nothing you already typed is changed.'), h('div', { class: 'row' }, K.btn('Choose the start file', () => A.pickStart(A.db, () => { location.hash = '#/home'; draw(); }), 'go'), local && local.rows && local.rows.length ? K.btn('Use what is on this device', async () => { const from = A.Store('local', null, () => 0), files = []; for (const f of from.all('file')) try { await A.db.keep(f.id, await from.blob(f.id)); files.push(f.id); } catch (e) { /* not here any more */ } const n = A.db.load(from.dump().map(r => r.kind === 'file' ? Object.assign({}, r, { data: Object.assign({}, r.data, { sent: false }) }) : r)); K.toast(A.count(n, 'item') + ' brought in.'); draw(); }) : null, ls.get('td2:nofile') ? null : K.btn('Not now', () => { ls.set('td2:nofile', 1); A.db.load(A.WORDS); draw(); K.toast('You can bring it in later, from Home or Settings.', { long: true }); })));
  }

  /* ---------- Before you are in: start, sign in, set up ---------- */
  function front(app, r) {
    app.className = 'front'; last = ''; const c = A.conn(), box = (...x) => app.replaceChildren(h('main', { class: 'gate' }, h('img', { class: 'biglogo', src: 'logo.svg', alt: 'TapDukaan' }), x));
    document.title = 'TapDukaan';
    if (r.page === 'setup') { setup(app); return; }
    if (r.page === 'join') { try { const [url, key] = new TextDecoder().decode(TD.unb64(String(r.id).replace(/-/g, '+').replace(/_/g, '/'))).split('|'), x = A.checkConn(url, key); if (x.bad) throw 0; const now = A.conn(); if (now && now.url !== x.url) { box(h('h1', {}, 'Open another database?'), h('p', {}, 'This device already uses ' + now.url + '. The link is for ' + x.url + '. Only continue if you made this link yourself.'), h('div', { class: 'row' }, K.link('Stay', '#/signin', 'btn go'), K.btn('Use the other one', () => { ls.set('td2:conn', x); location.hash = '#/signin'; }))); return; } ls.set('td2:conn', x); location.replace('#/signin'); } catch (e) { box(h('h1', {}, 'This link isn’t complete'), h('p', {}, 'Ask for it again, and copy all of it.'), K.link('Back', '#/start', 'btn')); } return; }
    if (r.page === 'signin' && c) { signin(box); return; }
    box(h('h1', {}, 'Run the whole business from one place'), h('p', { class: 'lead' }, 'Shops, orders, services, money and the plan, for the two of you.'),
      h('div', { class: 'choices' }, c ? K.link('Sign in', '#/signin', 'btn go') : null, K.btn(ls.get('td2:local:rows') ? 'Open my plan on this device' : 'Open my start file on this device', () => { if (!c) { A.openMine(); return; } const s = A.Store('local', null, tell), go = () => { open('local'); location.hash = '#/home'; draw(); }; if (s.lacks()) A.pickStart(s, go); else go(); }, c ? null : 'go'), K.btn('Look around with made-up data', () => { open('demo'); location.hash = '#/home'; draw(); }), c ? null : K.link('Set up the private sign-in', '#/setup', 'btn')),
      h('p', { class: 'hint' }, 'The start file is tapdukaan-start.json. It opens in your browser only and is not sent anywhere.'));
  }
  function signin(box) {
    const e = h('input', { type: 'email', name: 'email', autocomplete: 'username', required: true }), p = h('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true }), bad = h('p', { class: 'problem', role: 'alert' }), b = h('button', { class: 'go' }, 'Sign in');
    box(h('h1', {}, 'Sign in'), h('form', { class: 'form one', async onsubmit(ev) { ev.preventDefault(); bad.textContent = ''; b.disabled = true; b.textContent = 'Signing in…'; try { A.base = A.Base(A.conn(), signedOut); await A.base.signIn(e.value, p.value); await enter(); location.hash = '#/home'; draw(); } catch (x) { bad.textContent = x.code === 'offline' ? 'No connection, or the database is asleep. Open your project on supabase.com once to wake it.' : x.code === 'stranger' ? 'This account can’t open the business site. Only the people you added as owners can.' : x.code === 400 ? 'The email or password isn’t right.' : x.code === 404 ? 'The database isn’t set up yet. Do step 3 of the set-up first.' : x.code === 429 ? 'Too many tries. Wait a few minutes.' : 'That didn’t work. Try again in a minute.'; } finally { b.disabled = false; b.textContent = 'Sign in'; } } },
      h('label', { class: 'field wide' }, h('span', { class: 'flabel' }, 'Email'), e), h('label', { class: 'field wide' }, h('span', { class: 'flabel' }, 'Password'), p), bad, b), h('p', { class: 'hint' }, 'Forgot it? Open Supabase, then Authentication, Users, and set a new one there.'), h('p', {}, K.link('Back', '#/start'), ' · ', K.link('Set-up steps', '#/setup')));
  }
  const signedOut = () => { owner = false; if (!leaving) tell('state'); if (A.db && A.db.mode === 'live') { owner = true; banner(); } };
  async function enter() {
    const me = await A.base.run('owner_me'); if (!me || !me.owner) { await A.base.signOut(); throw Object.assign(new Error('stranger'), { code: 'stranger' }); } owner = true;
    const who = A.base.email(), before = ls.get('td2:who'); if (before && before !== who) { A.Store('live', null, () => 0).wipe(); } ls.set('td2:who', who); open('live'); try { await A.db.pull(); } catch (e) { if (A.db.lacks()) throw e; } watch();
  }
  function watch() { clearInterval(poll); poll = setInterval(() => { if (document.visibilityState === 'visible' && A.db && A.db.mode === 'live') A.db.pull().catch(() => 0); }, 30000); }

  /* ---------- Setting up the private sign-in ---------- */
  A.invite = function () { const c = A.conn(), code = TD.b64(new TextEncoder().encode(c.url + '|' + c.key)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), u = location.href.split('#')[0] + '#/join/' + code; K.sheet('Open this site on another device', () => [h('p', {}, 'Scan this with the other phone, or send the link. It only says which database to use. The person still needs their own email and password.'), h('div', { class: 'qr' }, h('img', { src: 'data:image/svg+xml,' + encodeURIComponent(A.qrSvg(u)), alt: 'QR code for the link' })), K.btn('Copy the link', () => K.copy(u), 'go')]); };
  const ref = () => { const c = A.conn(); return c ? c.url.replace(/^https:\/\//, '').split('.')[0] : '_'; };
  function setup(app) {
    const done = ls.get('td2:setup') || [], c = A.conn(), bad = h('p', { class: 'problem', role: 'alert' }), url = h('input', { type: 'url', name: 'url', placeholder: 'https://….supabase.co', value: c ? c.url : '', required: true, autocomplete: 'off' }), key = h('input', { type: 'text', name: 'key', placeholder: 'sb_publishable_…', value: c ? c.key : '', required: true, autocomplete: 'off', spellcheck: 'false' });
    const step = (n, title, ...body) => h('li', { class: 'card' + (done.includes(n) ? ' past' : '') }, h('div', { class: 'chead' }, h('h2', {}, n + '. ' + title), h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: done.includes(n), onchange: e => { const l = (ls.get('td2:setup') || []).filter(x => x !== n); if (e.target.checked) l.push(n); ls.set('td2:setup', l); e.target.closest('li').classList.toggle('past', e.target.checked); } }), h('span', {}, 'Done'))), body);
    const sql = async () => { try { const r = await fetch('database.sql', { cache: 'no-cache' }); if (!r.ok) throw 0; K.copy(await r.text(), 'Copied. Paste it in Supabase and press Run.'); } catch (e) { K.toast('That didn’t load. Check your connection and try again.'); } };
    const dash = 'https://supabase.com/dashboard/project/' + ref();
    app.className = 'front'; app.replaceChildren(h('main', { class: 'gate wide' }, h('img', { class: 'biglogo', src: 'logo.svg', alt: 'TapDukaan' }), h('h1', {}, 'Set up your private site'), h('p', { class: 'lead' }, 'You do this once. Supabase is the free service that keeps your data and checks who signs in. A computer is easier than a phone for this.'),
      h('ol', { class: 'setup' },
        step(1, 'Make the database', h('p', {}, 'Open ', K.link('supabase.com', 'https://supabase.com/dashboard'), ', make a free account and press ', h('b', {}, 'New project'), '. Name it tapdukaan, let it make a database password, and choose the region nearest to Pakistan, like Mumbai or Singapore.')),
        step(2, 'Add the two of you', h('p', {}, 'In the project open ', K.link('Authentication, then Users', dash + '/auth/users'), '. Press ', h('b', {}, 'Add user'), ' and ', h('b', {}, 'Create new user'), ' twice, once for each of you. Give each an email and a password of 10 letters or more, and keep ', h('b', {}, 'Auto Confirm User'), ' ticked.'), h('p', {}, 'Then open ', K.link('Sign In / Providers', dash + '/auth/providers'), ' and turn off ', h('b', {}, 'Allow new users to sign up'), '.')),
        step(3, 'Put in the rules', h('p', {}, 'Copy the set-up, open the ', K.link('SQL Editor', dash + '/sql/new'), ', paste it and press ', h('b', {}, 'Run'), '. If Supabase asks about destructive operations, confirm; your project is new and has nothing to lose.'), h('p', {}, 'The result should say ', h('b', {}, 'Ready. Owners:'), ' and your two emails.'), K.btn('Copy the database set-up', sql, 'go')),
        step(4, 'Connect this site', h('p', {}, 'In the project press ', h('b', {}, 'Connect'), ' at the top, or open ', K.link('Project Settings, then API Keys', dash + '/settings/api-keys'), '. Copy the project address and the publishable key here. Both may be public. Never copy a secret key anywhere.'), h('form', { class: 'form', onsubmit(e) { e.preventDefault(); const x = A.checkConn(url.value, key.value); if (x.bad) { bad.textContent = x.bad; if (x.secret) key.value = ''; return; } ls.set('td2:conn', x); location.hash = '#/signin'; } }, h('label', { class: 'field wide' }, h('span', { class: 'flabel' }, 'Project address'), url), h('label', { class: 'field wide' }, h('span', { class: 'flabel' }, 'Publishable key'), key), bad, h('div', { class: 'row end wide' }, h('button', { class: 'go' }, 'Connect and sign in')))),
        step(5, 'Bring in your start file', h('p', {}, 'After you sign in, press “Choose the start file”. Your plan, prices, budget and stand designs go into your private database. Then open Settings and use “Link for another device” for the second phone.'))),
      h('p', {}, K.link('Back', A.db ? '#/home' : '#/start'))));
  }

  /* ---------- Start ---------- */
  window.addEventListener('hashchange', draw); window.addEventListener('online', () => { if (A.db && A.db.mode === 'live') A.db.pull().catch(() => 0); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && A.db && A.db.mode === 'live') A.db.pull().catch(() => 0); });
  window.addEventListener('beforeunload', e => { if (A.db && A.db.mode === 'live' && A.db.state() === 'full') e.preventDefault(); });
  document.addEventListener('keydown', e => { if (e.key === '/' && A.db && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('dialog[open]')) { e.preventDefault(); search(); } });
  (async function () {
    const mode = ls.get('td2:mode'), r = route(); if (A.conn()) A.base = A.Base(A.conn(), signedOut);
    if (mode === 'live' && A.conn() && A.base.signedIn()) { owner = true; open('live'); if (!A.db.lacks()) draw(); try { const me = await A.base.run('owner_me'); if (!me || !me.owner) { await A.leaveQuiet('This account can’t open the business site any more.'); return; } } catch (e) { if (e.code === 'signin') { /* the page shows that a new sign-in is needed */ } } await A.db.pull().catch(() => 0); watch(); }
    else if (mode === 'demo' || mode === 'local') open(mode);
    if (!r.page) location.replace(A.db ? '#/home' : A.conn() ? '#/signin' : '#/start'); draw();
  })();
})(typeof window !== 'undefined' ? window : globalThis);
