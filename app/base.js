/* Small helpers, and the sums behind every number on the site. No screen work in the sums, so they can be tested. */
(function (root) {
  'use strict';
  const A = root.APP = {}, TD = root.TD;

  /* ---------- Elements ---------- */
  A.h = function (tag, attrs) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value' || k === 'checked') el[k] = v;
      else if (k === 'vars') for (const p in v) el.style.setProperty(p, v[p]);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) [].concat(arguments[i]).flat(3).forEach(c => { if (c != null && c !== false && c !== '') el.append(c); });
    return el;
  };
  const ICONS = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', shops: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9c0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0 0 3 4 3 4 0M10 20v-6h4v6', orders: 'M7 4h10v16H7zM10 8h4M10 12h4M10 16h2', todo: 'M4 7l2 2 3-4M4 16l2 2 3-4M12 7h8M12 17h8',
    pages: 'M8 3h8v18H8zM11 18h2', repeat: 'M5 12a7 7 0 0 1 12-5l2 2M19 4v5h-5M19 12a7 7 0 0 1-12 5l-2-2M5 20v-5h5', auto: 'M5 6h14v10H9l-4 4zM9 10h.01M12 10h.01M15 10h.01', plans: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4', money: 'M3 7h18v11H3zM12 15a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M6 10v0M18 15v0',
    invoices: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', buy: 'M4 5h2l2 10h9l2-7H7M9 19h.01M16 19h.01', plan: 'M12 6c-2-1.5-5-2-8-1.5V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6zM12 6v13.5', steps: 'M4 19h4v-5h4V9h4V4h4', test: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
    stands: 'M8 4h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM4 20h16M12 13h.01M9 9c2-1.600 4-1.600 6 0', words: 'M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100',
    more: 'M5 7h14M5 12h14M5 17h14', add: 'M12 5v14M5 12h14', search: 'M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12M20 20l-4.500-4.500', back: 'M14 6l-6 6 6 6', ok: 'M5 12l5 5 9-10', close: 'M6 6l12 12M18 6L6 18'
  };
  A.icon = function (name) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name] || ICONS.more); s.append(p); return s;
  };
  A.rich = t => TD.toDom(document, t == null ? '' : t, { marks: true });

  /* ---------- Numbers and days ---------- */
  const num = A.num = v => { const n = parseFloat(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; };
  A.rs = n => (n < 0 ? '−' : '') + 'Rs ' + Math.abs(Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 100 && n % 1 ? 2 : 0 });
  const iso = A.iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  A.today = () => iso(A.now ? A.now() : new Date());
  const day = A.day = s => { const p = String(s || '').split('-').map(Number); return p.length === 3 && p[0] ? new Date(p[0], p[1] - 1, p[2]) : null; };
  A.addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
  A.addMonths = (s, n) => { const d = day(s), want = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return iso(d); };
  A.apart = (a, b) => Math.round((day(b) - day(a)) / 864e5);
  A.date = s => { const d = day(s); return d ? d.toLocaleDateString('en-US', Object.assign({ month: 'short', day: 'numeric' }, d.getFullYear() !== day(A.today()).getFullYear() && Math.abs(A.apart(A.today(), s)) > 180 ? { year: 'numeric' } : null)) : ''; };
  A.when = s => { if (!s) return ''; const n = A.apart(A.today(), s); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n < 0 ? -n + ' days ago' : n < 15 ? 'in ' + n + ' days' : A.date(s); };
  A.month = s => day(s.length === 7 ? s + '-01' : s).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  A.count = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');
  A.copyOf = x => JSON.parse(JSON.stringify(x));
  A.id = () => TD.newId() + TD.newId().slice(0, 4);
  A.wa = TD.waLink;
  A.waText = (phone, text) => { const u = A.wa(phone); return u ? u + '?text=' + encodeURIComponent(text) : 'https://wa.me/?text=' + encodeURIComponent(text); };
  A.fill = (text, o) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => o[k] == null || o[k] === '' ? m : o[k]);

  /* ---------- Sums. "db" gives lists: db.all(kind), db.get(id), db.set() for the settings ---------- */
  const sum = A.sum = (list, f) => list.reduce((a, x) => a + (f ? f(x) : x), 0), C = A.calc = {};
  C.orderTotal = o => num(o.price) + num(o.delivery) - num(o.discount);
  C.paidFor = (db, key, id) => !id ? 0 : sum(db.all('payment').filter(p => p[key] === id), p => num(p.amount));
  C.orderDue = (db, o) => o.lent || o.stage === 'Cancelled' ? 0 : C.orderTotal(o) - C.paidFor(db, 'order', o.id);
  C.advance = (db, o) => Math.round(C.orderTotal(o) * num(db.set().advance) / 100);
  C.invoiceTotal = v => sum(v.lines || [], l => num(l.qty) * num(l.price));
  /* Money taken for an order also counts on that order's invoices, the oldest invoice first. */
  C.invoicePaid = function (db, v) {
    const own = x => C.paidFor(db, 'invoice', x.id) + (x.sub ? sum(db.all('payment').filter(p => !p.invoice && p.sub === x.sub && p.period === x.period), p => num(p.amount)) : 0); let got = own(v); if (!v.order) return got;
    let pool = sum(db.all('payment').filter(p => p.order === v.order && !p.invoice), p => num(p.amount));
    for (const x of db.all('invoice').filter(i => i.order === v.order).sort((a, b) => String(a.no).localeCompare(String(b.no)))) { const take = Math.max(0, Math.min(pool, C.invoiceTotal(x) - own(x))); if (x.id === v.id) return got + take; pool -= take; } return got;
  };
  C.invoiceDue = (db, v) => C.invoiceTotal(v) - C.invoicePaid(db, v);

  /* What one unit of something costs: what was really paid for it so far, or the estimate until it is bought. "item" is a thing in stock. */
  C.unit = function (db, item, estimate) {
    const bought = item ? db.all('purchase').filter(p => p.item === item && num(p.qty) > 0 && num(p.amount) > 0) : [], q = sum(bought, p => num(p.qty));
    return q ? { price: sum(bought, p => num(p.amount)) / q, real: true } : { price: num(estimate), real: false };
  };
  /* The ways to get a stand made: each has its own parts, for a counter stand, a table stand and a new front. One of them is used for the sums. */
  C.ways = db => db.set().ways || [];
  C.way = (db, id) => C.ways(db).find(w => w.id === id) || C.ways(db).find(w => w.id === db.set().way) || C.ways(db)[0] || { name: 'Not chosen yet' };
  /* The cost of one "counter", "table" or "plate" made in one way. "ask" counts the parts that have no price yet. */
  C.cost = function (db, what, way) {
    const w = way && way.id ? way : C.way(db, way), lines = (w[what] || []).map(l => { const qty = l.qty == null || l.qty === '' ? 1 : num(l.qty), u = C.unit(db, l.item, l.cost); return { name: l.what, qty, price: u.price, real: u.real, amount: u.price * qty, ask: !u.real && (l.cost == null || l.cost === '') }; });
    return { lines, total: sum(lines, l => l.amount), real: lines.filter(l => l.real).length, ask: lines.filter(l => l.ask).length + (lines.length ? 0 : 1) };
  };
  C.travel = db => num(db.set().travel);
  C.orderCost = function (db, o) {
    const n = num(o.counter) * C.cost(db, 'counter', o.way).total + num(o.table) * C.cost(db, 'table', o.way).total + num(o.plates) * C.cost(db, 'plate', o.way).total;
    const own = o.id ? sum(db.all('purchase').filter(p => p.order === o.id), p => num(p.amount)) : 0; return { making: n, travel: C.travel(db), own, total: n + C.travel(db) + own, ask: ['counter', 'table', 'plates'].reduce((a, k) => a + (num(o[k]) ? C.cost(db, k === 'plates' ? 'plate' : k, o.way).ask : 0), 0) };
  };
  C.packCost = (db, p, way) => { way = way || p.way; /* a package can have its own way of making, like a stand in wood */ const n = p.each ? num(p.min) || 1 : 1; return num(p.counter) * n * C.cost(db, 'counter', way).total + num(p.table) * n * C.cost(db, 'table', way).total + C.travel(db); };
  /* How many parts of a package still have no price. Until that is none, nobody can say what the package leaves. */
  C.packAsk = (db, p, way) => (num(p.counter) ? C.cost(db, 'counter', way || p.way).ask : 0) + (num(p.table) ? C.cost(db, 'table', way || p.way).ask : 0);
  C.packLeft = (db, p, way) => num(p.price) * (p.each ? num(p.min) || 1 : 1) - C.packCost(db, p, way);
  /* What one order takes from stock: [thing in stock, how much]. */
  C.uses = function (db, o) { const w = C.way(db, o.way), m = new Map(); [['counter', o.counter], ['table', o.table], ['plate', o.plates]].forEach(([k, n]) => { if (num(n)) (w[k] || []).forEach(l => { const s = l.item && db.get(l.item); if (s) m.set(l.item, (m.get(l.item) || 0) + num(n) * (l.qty == null || l.qty === '' ? 1 : num(l.qty))); }); }); return [...m].map(([id, q]) => [db.get(id), Math.round(q * 1000) / 1000]); };
  /* For how many counter stands the stock is enough, counting only the parts that are kept in stock. */
  C.enough = function (db) { const u = C.uses(db, { counter: 1 }).filter(x => x[1] > 0); return u.length ? Math.max(0, Math.min(...u.map(([s, q]) => Math.floor(num(s.have) / q + 1e-9)))) : null; };

  C.money = function (db, from, to) {
    const inside = x => (!from || x.date >= from) && (!to || x.date <= to), got = sum(db.all('payment').filter(inside), p => num(p.amount)), spent = sum(db.all('purchase').filter(inside), p => num(p.amount));
    return { got, spent, profit: got - spent };
  };
  C.months = function (db, n) { const t = A.today().slice(0, 7) + '-01', out = []; for (let i = n - 1; i >= 0; i--) { const a = A.addMonths(t, -i), z = A.addDays(A.addMonths(a, 1), -1); out.push(Object.assign({ month: a.slice(0, 7) }, C.money(db, a, z))); } while (out.length > 3 && !out[0].got && !out[0].spent) out.shift(); return out; };

  /* Monthly plans */
  C.service = (db, id) => (db.set().services || []).find(s => s.id === id) || { name: 'Service' };
  C.subPrice = (s, on) => s.introUntil && on < s.introUntil ? num(s.intro) : num(s.price);
  C.subActive = s => s.status === 'Active';
  C.subMonthly = (s, on) => C.subActive(s) ? C.subPrice(s, on) / (s.cycle === 'Yearly' ? 12 : 1) : 0;
  C.recurring = (db, on) => sum(db.all('sub'), s => C.subMonthly(s, on || A.today()));
  C.payers = (db, on) => new Set(db.all('sub').filter(s => C.subMonthly(s, on || A.today()) > 0).map(s => s.shop)).size;
  /* What is still to pay for the period that starts on "next", with the set-up price the first time. */
  C.subAsk = s => C.subPrice(s, s.next) + (s.setupPaid ? 0 : num(s.setup));
  C.subDue = (db, s) => s.next ? Math.max(0, C.subAsk(s) - sum(db.all('payment').filter(p => p.sub === s.id && p.period === s.next), p => num(p.amount))) : 0;
  C.nextDue = s => A.addMonths(s.next, s.cycle === 'Yearly' ? 12 : 1);
  /* A new plan from the price list. Free months: the first payment comes when they end. */
  C.newSub = function (sv, start, cycle) {
    const until = num(sv.introMonths) ? A.addMonths(start, num(sv.introMonths)) : '', yearly = cycle === 'Yearly' && num(sv.yearly);
    return { service: sv.id, cycle: yearly ? 'Yearly' : 'Monthly', start, price: yearly ? num(sv.yearly) : num(sv.monthly), intro: num(sv.intro), introUntil: until, next: until && !num(sv.intro) ? until : start, status: 'Active', setup: num(sv.setup) };
  };
  C.credit = (db, shop) => sum(db.all('credit').filter(c => c.shop === shop), c => c.what === 'Added' ? num(c.amount) : -num(c.amount));

  /* The three-shop test */
  C.trial = function (db) {
    const all = db.all('trial'), need = num(db.set().testShops) || 3, pass = num(db.set().testPass) || 2, yes = all.filter(t => t.bought === 'Yes').length, no = all.filter(t => t.bought === 'No').length;
    return { all, need, pass, yes, no, state: yes >= pass ? 'pass' : no > need - pass ? 'fail' : all.length < need ? 'start' : 'running' };
  };

  /* Everything that is waiting, the most pressing first. */
  C.waiting = function (db) {
    const t = A.today(), out = [], name = id => (db.get(id) || {}).name || 'A shop', add = (rank, text, sub, to, late) => out.push({ rank, text, sub, to, late });
    db.all('shop').forEach(s => { if (s.next && s.next <= A.addDays(t, 1) && !['Customer', 'Not now'].includes(s.stage) || s.next && s.next <= t) add(s.next < t ? 2 : 3, 'Contact ' + s.name, 'Planned for ' + A.when(s.next), '#/shop/' + s.id, s.next < t); });
    db.all('order').forEach(o => {
      if (['Done', 'Cancelled'].includes(o.stage)) return; const n = 'Order ' + o.no + ', ' + name(o.shop), due = C.orderDue(db, o), paid = C.paidFor(db, 'order', o.id);
      if (o.want && o.want < t && !['Follow-up'].includes(o.stage)) add(1, n + ' is past its day', 'Wanted ' + A.when(o.want), '#/order/' + o.id, true);
      else if (['Follow-up'].includes(o.stage) && due > 0) add(1, A.rs(due) + ' still to collect', n, '#/order/' + o.id, true);
      else if (['Approved', 'Making', 'Page and tag'].includes(o.stage) && !o.lent && paid < C.advance(db, o)) add(2, 'Advance of ' + A.rs(C.advance(db, o) - paid) + ' not in yet', n, '#/order/' + o.id, true);
    });
    db.all('sub').forEach(s => { if (C.subActive(s) && s.next && s.next <= A.addDays(t, 7) && C.subDue(db, s) > 0) add(s.next < t ? 1 : 4, name(s.shop) + ': ' + C.service(db, s.service).name + ', ' + A.rs(C.subDue(db, s)), 'Due ' + A.when(s.next), '#/plans', s.next < t); });
    db.all('invoice').forEach(v => { if (v.due && v.due < t && C.invoiceDue(db, v) > .5) add(2, v.no + ' is overdue, ' + A.rs(C.invoiceDue(db, v)), 'Was due ' + A.when(v.due), '#/invoice/' + v.id, true); });
    db.all('trial').forEach(x => { if (!x.bought && x.start && A.addDays(x.start, num(db.set().testDays) || 14) <= t) add(1, name(x.shop) + ': the test days are over', 'Count the reviews and ask for the sale', '#/test', true); });
    db.all('stock').forEach(s => { if (num(s.low) && num(s.have) <= num(s.low)) add(5, 'Running low: ' + s.name, num(s.have) + ' ' + (s.unit || '') + ' left', '#/stock'); });
    db.all('task').forEach(x => { if (!x.done && x.due && x.due <= t) add(x.due < t ? 3 : 4, x.text, 'For ' + A.when(x.due), '#/todo', x.due < t); });
    return out.sort((a, b) => a.rank - b.rank);
  };
  /* The next number in a row of numbers, like INV-001 or 12. */
  C.nextNo = (list, before) => (before || '') + String(1 + Math.max(0, ...list.map(x => parseInt(String(x.no || '').replace(/\D/g, ''), 10) || 0))).padStart(before ? 3 : 1, '0');
})(typeof window !== 'undefined' ? window : globalThis);
