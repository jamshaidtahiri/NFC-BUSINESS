/* Invoices: a record to hand to a shop. No one pays through this page.
   A paid invoice shows on the Money page by itself. It isn't copied there, so it can't be counted twice. */
(function () {
  'use strict';
  const TD = window.TD;
  TD.invoices = function (kit) {
    const { S, h, quick, sheet, toast, rs, logo, items, today, day, when, nothing } = kit;
    const hub = () => S.plan.hub, all = () => items('invoices'), find = id => all().find(x => x.id === id);
    const T = s => TD.toDom(document, s || '');
    const money = n => n < 0 ? '− ' + rs(-n) : rs(n);
    const line = l => Math.round((l.qty || 0) * (l.price || 0)), total = x => (x.lines || []).reduce((t, l) => t + line(l), 0);
    const long = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const nextNo = () => 'INV-' + String(all().reduce((m, x) => { const d = /(\d+)\s*$/.exec(x.no || ''); return d ? Math.max(m, Number(d[1])) : m; }, 0) + 1).padStart(3, '0');
    const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
    const field = (label, el) => h('label', { class: 'field' }, h('span', {}, label), el);
    const goTo = id => { location.hash = '#/invoices' + (id ? '/' + id : ''); };

    /* ---------- What the Money page shows for paid invoices ---------- */
    const entry = x => x.money ? items('money').find(m => m.id === x.money) : null;
    const income = () => all().filter(x => x.paid && !entry(x)).map(x => ({ id: x.id, invoice: x, what: 'Invoice ' + x.no, way: 'In', amount: total(x), date: x.paid, shop: x.to }));
    const paidBy = m => all().find(x => x.paid && x.money === m.id);

    /* ---------- Your own details, printed on every invoice ---------- */
    const FROM = [['name', 'Business name'], ['address', 'Address', 2], ['phone', 'Phone or WhatsApp'], ['email', 'Email'], ['tax', 'Tax number, if you have one'], ['pay', 'How shops can pay you', 4]];
    function details() {
      const now = hub().from || {}, get = {};
      sheet('Your details on invoices', close => {
        const mark = h('input', { type: 'checkbox', checked: !now.nologo });
        return h('form', { class: 'record', onsubmit(e) {
          e.preventDefault(); const out = {}; for (const k in get) { const v = get[k].value.trim(); if (v) out[k] = v; } if (!mark.checked) out.nologo = true;
          close(); quick(() => { hub().from = out; });
        } }, h('p', {}, 'These print on every invoice. Boxes you leave empty don’t print.'), h('label', { class: 'tick' }, mark, h('span', {}, 'Print the logo picked in Settings')),
          FROM.map(([k, label, rows]) => field(label, get[k] = rows ? h('textarea', { rows, value: now[k] || '' }) : h('input', { type: 'text', value: now[k] || '' }))),
          h('div', { class: 'row end' }, h('button', { class: 'go' }, 'Done')));
      });
    }

    /* ---------- Writing one ---------- */
    function form(rec, shopId) {
      const now = rec || { no: nextNo(), date: today(), lines: [] }, shops = items('shops');
      sheet(rec ? 'Change invoice ' + rec.no : 'Add an invoice', close => {
        const text = (v, more) => h('input', Object.assign({ type: 'text', value: v == null ? '' : v }, more));
        const no = text(now.no, { required: true }), date = text(now.date, { type: 'date', required: true }), due = text(now.due, { type: 'date' }), to = text(now.to, { required: true }), address = h('textarea', { rows: 2, value: now.address || '' }), notes = h('textarea', { rows: 2, value: now.notes || '' });
        const pick = h('select', { onchange: () => { const s = shops.find(x => x.id === pick.value); if (s) { to.value = s.name || ''; address.value = s.area || ''; } } }, h('option', { value: '' }, 'Choose, or type a name below'), shops.map(s => h('option', { value: s.id }, s.name)));
        const was = shops.find(s => s.id === (shopId || now.shop)); pick.value = was ? was.id : ''; if (shopId && was) pick.dispatchEvent(new Event('change'));
        const old = new Map(); all().forEach(x => x.lines.forEach(l => old.set(l.what.toLowerCase(), l)));
        const sum = h('strong', {}), box = h('div', { class: 'inv-edit' }), rows = [];
        const count = () => { sum.textContent = money(rows.reduce((t, r) => t + line(r.read()), 0)); };
        function row(l) {
          const what = text(l && l.what, { list: 'inv-hint', 'aria-label': 'What it is' }), qty = text(l ? l.qty : 1, { type: 'number', step: 'any', min: '0', inputmode: 'decimal', 'aria-label': 'Quantity' }), price = text(l && l.price, { type: 'number', step: 'any', 'aria-label': 'Price each, in rupees' }), out = h('span', { class: 'inv-sum' });
          const r = { read: () => ({ id: l && l.id || TD.newId(), what: what.value.trim(), qty: Number(qty.value) || 0, price: price.value === '' ? null : Number(price.value) }) };
          const paint = () => { out.textContent = money(line(r.read())); count(); };
          what.addEventListener('change', () => { const o = old.get(what.value.trim().toLowerCase()); if (o && price.value === '') { price.value = o.price; paint(); } });
          qty.addEventListener('input', paint); price.addEventListener('input', paint);
          r.el = h('div', { class: 'inv-row' }, h('label', { class: 'inv-what' }, h('span', { class: 'lab' }, 'What it is'), what), h('label', {}, h('span', { class: 'lab' }, 'Quantity'), qty), h('label', {}, h('span', { class: 'lab' }, 'Price each'), price), h('div', { class: 'inv-end' }, out, h('button', { type: 'button', class: 'plainbtn', onclick() { rows.splice(rows.indexOf(r), 1); r.el.remove(); if (!rows.length) row(); count(); } }, 'Remove')));
          r.what = what; rows.push(r); box.append(r.el); paint(); return r;
        }
        (now.lines.length ? now.lines : [null]).forEach(row);
        const known = [...new Set(items('stands').map(x => x.name).concat([...old.values()].map(l => l.what)).filter(Boolean))];
        return h('form', { class: 'record', onsubmit(e) {
          e.preventDefault();
          const lines = rows.map(r => r.read()).filter(l => l.what || l.price != null);
          if (!lines.length) { toast('Add at least one line, with a price.'); return; }
          if (lines.some(l => !l.what || l.price == null || !(l.qty > 0))) { toast('Each line needs a name, a quantity and a price.'); return; }
          const num = no.value.trim(); if (!num || !to.value.trim() || !date.value) { toast('Fill in the number, the date and who it’s for.'); return; }
          if (all().some(x => x.id !== (rec && rec.id) && same(x.no, num))) { toast('There is already an invoice ' + num + '. Give this one another number.', true); return; }
          const out = Object.assign({}, rec, { id: rec ? rec.id : TD.newId(), no: num, date: date.value, due: due.value, shop: pick.value, to: to.value.trim(), address: address.value.trim(), lines, notes: notes.value.trim() });
          for (const k in out) if (out[k] === '' || out[k] == null) delete out[k];
          close(); quick(() => { const at = all().findIndex(x => x.id === out.id); if (at < 0) all().push(out); else all()[at] = out; }); if (!rec) goTo(out.id);
        } },
          field('Shop', pick), field('Name on the invoice', to), field('Address on the invoice', address),
          h('div', { class: 'two' }, field('Invoice number', no), field('Date', date)), field('Pay by, if you want a date', due),
          h('div', { class: 'field' }, h('span', {}, 'What you’re charging for')), box, h('datalist', { id: 'inv-hint' }, known.map(x => h('option', { value: x }))),
          h('div', { class: 'inv-total' }, h('button', { type: 'button', onclick: () => row().what.focus() }, 'Add a line'), h('span', {}, 'Total ', sum)),
          h('p', { class: 'hint' }, 'For a discount, add a line with a minus price, like -200.'),
          field('Note on the invoice', notes),
          h('div', { class: 'row end' }, rec ? h('button', { type: 'button', class: 'danger', onclick() { close(); remove(rec); } }, 'Delete') : null, h('button', { class: 'go' }, rec ? 'Done' : 'Add')));
      });
    }
    function remove(rec) {
      const at = all().findIndex(x => x.id === rec.id); if (at < 0) return; const gone = all()[at];
      goTo(); quick(() => all().splice(at, 1));
      toast(gone.paid ? 'Deleted, also from the Money page.' : 'Deleted.', true, { label: 'Bring back', run: () => quick(() => all().splice(at, 0, gone)) });
    }

    /* ---------- Paid or not ---------- */
    const free = x => items('money').filter(m => m.way === 'In' && m.amount === total(x) && (!m.shop || same(m.shop, x.to)) && !paidBy(m));
    function pay(x) {
      const like = free(x);
      sheet('Invoice ' + x.no + ' is paid', close => {
        const date = h('input', { type: 'date', value: today(), required: true });
        const which = like.length ? h('select', {}, h('option', { value: '' }, 'No, count it as new money in'), like.map(m => h('option', { value: m.id }, 'Yes: ' + m.what + (m.date ? ', ' + day(m.date) : '')))) : null;
        if (which) which.value = like[0].id;
        return h('form', { class: 'record', onsubmit(e) { e.preventDefault(); close(); quick(() => { const y = find(x.id); if (!y) return; y.paid = date.value || today(); if (which && which.value) y.money = which.value; else delete y.money; }); } },
          h('p', {}, money(total(x)) + ' from ' + x.to + '. It shows on the Money page as money in.'), field('Paid on', date),
          which ? field('Is this payment already on the Money page?', which) : null, h('div', { class: 'row end' }, h('button', { class: 'go' }, 'Mark as paid')));
      });
    }
    const unpay = x => quick(() => { const y = find(x.id); delete y.paid; delete y.money; });
    /* After money in is typed by hand: is it an invoice's payment? */
    function asks(m) {
      if (m.way !== 'In' || paidBy(m)) return;
      const x = all().find(y => total(y) === m.amount && same(y.to, m.shop) && !entry(y)); if (!x) return;
      sheet('Is this the payment for invoice ' + x.no + '?', close => [h('p', {}, x.paid ? 'That invoice is already on the Money page as paid. If this is the same payment, it should count once.' : 'It has the same shop and the same amount.'),
        h('div', { class: 'row end' }, h('button', { type: 'button', onclick: close }, 'No, another payment'), h('button', { type: 'button', class: 'go', onclick() { close(); quick(() => { const y = find(x.id); y.money = m.id; if (!y.paid) y.paid = m.date || today(); }); } }, x.paid ? 'Yes, count it once' : 'Yes, mark it paid'))]);
    }

    /* ---------- Pages ---------- */
    const state = x => x.paid ? h('span', { class: 'chip paid' }, 'Paid') : x.due && x.due < today() ? h('span', { class: 'chip late' }, 'Past its date') : h('span', { class: 'chip' }, 'Not paid');
    const unpaid = () => all().filter(x => !x.paid);
    const newest = (a, b) => (a.date || '') < (b.date || '') ? 1 : (a.date || '') > (b.date || '') ? -1 : a.no < b.no ? 1 : -1;
    const twice = x => all().some(y => y.id !== x.id && same(y.no, x.no));
    const item = x => h('article', { class: 'entry' }, h('div', {}, h('h3', { class: 'rec' }, h('a', { href: '#/invoices/' + x.id }, x.no + ', ' + x.to)), h('p', { class: 'meta' }, state(x), h('span', {}, x.paid ? 'on ' + day(x.paid) : day(x.date)), !x.paid && x.due ? h('span', {}, 'Pay by ', when(x.due)) : null), twice(x) ? h('p', { class: 'flag' }, 'Two invoices have this number. Change one.') : null), h('strong', {}, money(total(x))));
    function list() {
      const open = unpaid().sort(newest), done = all().filter(x => x.paid).sort(newest), sum = a => a.reduce((t, x) => t + total(x), 0);
      const mine = h('p', { class: 'row' }, h('button', { type: 'button', onclick: details }, 'Your details on invoices'));
      if (!all().length) return [nothing('invoices'), mine];
      return [h('dl', { class: 'totals two-up' }, [['Waiting for payment', sum(open)], ['Paid', sum(done)]].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, money(b))))),
        open.length ? h('section', {}, h('h2', { class: 'sub' }, 'Not paid yet'), h('div', { class: 'sheetlike' }, open.map(item))) : null,
        done.length ? h('section', {}, h('h2', { class: 'sub' }, 'Paid'), h('div', { class: 'sheetlike' }, done.map(item))) : null, mine];
    }
    function paper(x) {
      const f = hub().from || {}, cell = (role, cls, ...kids) => h('div', { role, class: cls }, kids), rows = (x.lines || []);
      return h('article', { class: 'paper' },
        h('header', {}, h('div', { class: 'from' }, f.nologo ? null : logo(false), f.name ? h('p', { class: 'who' }, f.name) : null, f.address ? h('p', {}, T(f.address)) : null, f.phone ? h('p', {}, f.phone) : null, f.email ? h('p', {}, f.email) : null, f.tax ? h('p', {}, 'Tax number: ' + f.tax) : null),
          h('div', { class: 'num' }, h('h2', {}, 'Invoice'), h('p', {}, h('strong', {}, x.no)), h('p', {}, long(x.date)))),
        h('section', { class: 'billto' }, h('div', {}, h('p', { class: 'lab' }, 'Billed to'), h('p', { class: 'who' }, x.to), x.address ? h('p', {}, T(x.address)) : null),
          h('div', { class: 'num' }, x.paid ? [h('p', { class: 'stamp' }, 'Paid'), h('p', {}, long(x.paid))] : x.due ? [h('p', { class: 'lab' }, 'Pay by'), h('p', { class: 'who' }, long(x.due))] : null)),
        h('div', { role: 'table', class: 'lines', 'aria-label': 'Charges' },
          cell('row', 'l head', cell('columnheader', '', 'Item'), cell('columnheader', 'r', 'Quantity'), cell('columnheader', 'r', 'Price each'), cell('columnheader', 'r', 'Amount')),
          rows.map(l => cell('row', 'l', cell('cell', '', l.what), cell('cell', 'r', String(l.qty)), cell('cell', 'r', each(l.price)), cell('cell', 'r', money(line(l)))))),
        h('p', { class: 'grand' }, h('span', {}, 'Total'), h('strong', {}, money(total(x)))),
        !x.paid && f.pay ? h('section', {}, h('p', { class: 'lab' }, 'How to pay'), h('p', {}, T(f.pay))) : null,
        x.notes ? h('section', {}, h('p', {}, T(x.notes))) : null);
    }
    const each = n => (n < 0 ? '− ' : '') + 'Rs ' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    function one(x) {
      const f = hub().from || {}, lacks = !f.name && !f.phone && !f.address && !f.pay;
      return [h('div', { class: 'row inv-tools' }, h('button', { type: 'button', class: 'go', onclick: () => window.print() }, 'Print or save as PDF'),
        x.paid ? h('button', { type: 'button', onclick: () => unpay(x) }, 'Not paid after all') : h('button', { type: 'button', onclick: () => pay(x) }, 'Mark as paid'),
        h('button', { type: 'button', onclick: () => form(x) }, 'Change'), h('button', { type: 'button', onclick: details }, 'Your details'), h('a', { class: 'btn', href: '#/invoices' }, 'All invoices')),
        lacks ? h('p', { class: 'tip' }, 'Your phone, address and how to pay you aren’t on here yet. Press “Your details” to add them once for every invoice.') : null, paper(x),
        h('p', { class: 'hint inv-tip' }, 'For a PDF, choose “Save as PDF” where the printer is chosen. On an iPhone, press Share in the print window.')];
    }
    return {
      form, details, asks, income, paidBy, total, unpaid, money, find,
      show: n => { const x = n && find(n); return x ? one(x) : list(); },
      name: n => { const x = n && find(n); return x ? x.no + ' ' + x.to : null; }
    };
  };
})();
