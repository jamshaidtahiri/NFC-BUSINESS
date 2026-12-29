/* The everyday pages: next steps, shops, stands, stock, money, decisions and notes. Invoices are in invoices.js, tap pages in taps.js.
   To add a box to a form, add a line to that page's "fields" below. */
(function () {
  'use strict';
  const TD = window.TD;
  TD.hub = function (kit) {
    const { S, h, quick, sheet, toast, pickFile, pickPicture, picture, attach, openFile, rs } = kit;
    const STAGES = ['To approach', 'Demo done', 'On trial', 'Paying', 'Not now'];
    const STEPS = ['Order', 'Design', 'Print', 'Test', 'Setup', 'Payment', 'Follow up'];
    const T = s => TD.toDom(document, s || '', { marks: true });
    const items = id => S.plan.hub[id];
    const an = w => (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
    const day = s => new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: s.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
    const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
    const packages = () => { for (const c of S.plan.chapters) for (const b of c.blocks) if (b.view === 'packages') return b.rows.map(r => r[0].replace(/\*\*/g, '')).filter(Boolean); return ['Counter', 'Dukaan', 'Branches']; };
    const names = (id, k) => [...new Set(items(id).map(x => x[k]).filter(Boolean))];
    const questions = () => { const out = []; S.plan.chapters.concat({ blocks: S.plan.intro }).forEach(c => c.blocks.forEach(b => { if (b.type === 'questions') b.items.forEach(q => out.push(q)); })); return out; };
    const low = x => x.have != null && x.low != null && x.have <= x.low;

    /* ---------- What each page keeps ---------- */
    const pages = {
      home: { title: 'Home' },
      tasks: { title: 'Next steps', one: 'next step', name: 'text', empty: 'Nothing to do yet. Add the next thing either of you should do.', fields: [
        { k: 'text', label: 'What needs doing', must: true }, { k: 'who', label: 'Who does it', hint: () => names('tasks', 'who') }, { k: 'due', label: 'Do it by', type: 'date' }, { k: 'notes', label: 'Notes', type: 'long' }, { k: 'files', label: 'Files', type: 'files' }] },
      shops: { title: 'Shops', one: 'shop', name: 'name', empty: 'No shops yet. Add the first one you want to visit.', fields: [
        { k: 'name', label: 'Shop name', must: true }, { k: 'stage', label: 'Where it stands', type: 'pick', options: () => STAGES }, { k: 'area', label: 'Area or address' },
        { k: 'person', label: 'Who to talk to' }, { k: 'phone', label: 'Phone or WhatsApp', type: 'tel' }, { k: 'next', label: 'Next visit or call', type: 'date' },
        { k: 'pack', label: 'Package', type: 'pick', options: () => [''].concat(packages()) }, { k: 'step', label: 'Order step', type: 'pick', options: () => [''].concat(STEPS) },
        { k: 'link', label: 'Google review link', type: 'url' }, { k: 'before', label: 'Google reviews before the stand', type: 'number' }, { k: 'now', label: 'Google reviews now', type: 'number' },
        { k: 'notes', label: 'Notes', type: 'long' }, { k: 'files', label: 'Files and photos', type: 'files' }] },
      stands: { title: 'Stands and files', one: 'design', name: 'name', empty: 'No designs yet. Add a stand, faceplate or tag with its print files.', fields: [
        { k: 'name', label: 'Name', must: true }, { k: 'status', label: 'Status', type: 'pick', options: () => ['Idea', 'Designed, not printed', 'Test printed', 'Ready to sell', 'Kept, not in use'] }, { k: 'photo', label: 'Picture', type: 'photo' },
        { k: 'weight', label: 'Plastic, in grams', type: 'number' }, { k: 'size', label: 'Size' }, { k: 'print', label: 'How to print it', type: 'long' }, { k: 'link', label: '3D view or other link', type: 'url' }, { k: 'notes', label: 'Notes', type: 'long' }, { k: 'files', label: 'Print files', type: 'files' }] },
      taps: { title: 'Tap pages', one: 'tap page', name: 'name', empty: 'No shop has a page yet. Add one, look at it, then put it online.', fields: [] },
      stock: { title: 'Stock and parts', one: 'part', name: 'name', empty: 'Nothing listed yet. Add the parts you keep at home.', fields: [
        { k: 'name', label: 'Part', must: true }, { k: 'have', label: 'How many you have', type: 'number' }, { k: 'unit', label: 'Counted in (rolls, pieces)' }, { k: 'low', label: 'Buy more when it drops to', type: 'number' },
        { k: 'price', label: 'Price' }, { k: 'where', label: 'Where to buy it' }, { k: 'link', label: 'Link', type: 'url' }, { k: 'notes', label: 'Notes', type: 'long' }] },
      invoices: { title: 'Invoices', one: 'invoice', empty: 'No invoices yet. Add one for a shop, then print it or save it as a PDF.' },
      money: { title: 'Money', one: 'entry', name: 'what', empty: 'No entries yet. Add what you spend and what shops pay you.', fields: [
        { k: 'what', label: 'What it was for', must: true }, { k: 'way', label: 'In or out', type: 'pick', options: () => ['Out', 'In'] }, { k: 'amount', label: 'Amount in rupees', type: 'number', must: true }, { k: 'date', label: 'Date', type: 'date' }, { k: 'shop', label: 'Shop', hint: () => names('shops', 'name') }, { k: 'notes', label: 'Notes', type: 'long' }, { k: 'files', label: 'Receipt', type: 'files' }] },
      decisions: { title: 'Decisions', one: 'decision', name: 'text', empty: '', fields: [
        { k: 'text', label: 'What needs deciding', must: true }, { k: 'answer', label: 'What you decided (leave empty while it’s open)', type: 'long' }, { k: 'date', label: 'Decided on', type: 'date' }, { k: 'notes', label: 'Reasons and notes', type: 'long' }, { k: 'files', label: 'Files', type: 'files' }] },
      notes: { title: 'Notes', one: 'note', name: 'title', empty: 'No notes yet. Keep ideas, calls and shop visits here.', fields: [
        { k: 'title', label: 'Title', must: true }, { k: 'date', label: 'Date', type: 'date' }, { k: 'text', label: 'Note', type: 'long', big: true }, { k: 'files', label: 'Files', type: 'files' }] }
    };
    const order = ['home', 'tasks', 'shops', 'stands', 'taps', 'stock', 'invoices', 'money', 'decisions', 'notes'];
    const fresh = { shops: () => ({ stage: STAGES[0] }), stands: () => ({ status: 'Idea' }), money: () => ({ way: 'Out', date: today() }), notes: () => ({ date: today() }) };

    function tidy(p) {
      p.hub = p.hub || {}; p.files = p.files || {};
      order.slice(1).forEach(id => { p.hub[id] = Array.isArray(p.hub[id]) ? p.hub[id] : []; p.hub[id].forEach(x => { x.id = x.id || TD.newId(); }); });
      return p;
    }
    function count(id) {
      if (id === 'tasks') return items('tasks').filter(x => !x.done).length;
      if (id === 'stock') return items('stock').filter(low).length;
      if (id === 'invoices') return inv.unpaid().length;
      if (id === 'decisions') return questions().filter(q => !q.a).length + items('decisions').filter(d => !d.answer).length;
      return 0;
    }

    /* ---------- The form behind every "Add" and "Change" ---------- */
    function form(id, rec, preset) {
      const P = pages[id], isNew = !rec, now = Object.assign({}, isNew ? (fresh[id] ? fresh[id]() : {}) : rec, preset), get = {}, added = {};
      sheet(isNew ? 'Add ' + an(P.one) : 'Change this ' + P.one, close => {
        const box = (f, el) => h('label', { class: 'field' }, h('span', {}, f.label), el);
        const kids = P.fields.map((f, i) => {
          const v = now[f.k];
          if (f.type === 'long') { const el = h('textarea', { rows: f.big ? 9 : 3, value: v || '' }); get[f.k] = () => el.value.trim(); return box(f, el); }
          if (f.type === 'pick') { const el = h('select', {}, f.options().map(o => h('option', { value: o }, o || 'Not chosen'))); if (v && !f.options().includes(v)) el.append(h('option', { value: v }, v)); el.value = v || f.options()[0]; get[f.k] = () => el.value; return box(f, el); }
          if (f.type === 'photo') {
            let src = v || ''; const show = h('div', { class: 'thumb' }), paint = () => { show.replaceChildren(...(src ? [picture({ src, alt: '' }), h('button', { type: 'button', class: 'plainbtn', onclick() { src = ''; paint(); } }, 'Remove')] : [])); }; paint();
            get[f.k] = () => src; return h('div', { class: 'field' }, h('span', {}, f.label), show, h('button', { type: 'button', onclick: () => pickPicture(s => { src = s; paint(); }, 700) }, 'Choose picture'));
          }
          if (f.type === 'files') {
            let ids = (v || []).slice(); const list = h('ul', { class: 'filelist' });
            const paint = () => list.replaceChildren(...ids.map(x => h('li', {}, h('span', {}, (added[x] || S.plan.files[x] || { name: 'Missing file' }).name), h('button', { type: 'button', class: 'plainbtn', onclick() { ids = ids.filter(y => y !== x); paint(); } }, 'Remove')))); paint();
            const go = h('button', { type: 'button', onclick: () => pickFile('', async file => { go.disabled = true; go.textContent = 'Adding…'; try { const r = await attach(file); if (r) { added[r.id] = r.entry; ids.push(r.id); paint(); } } finally { go.disabled = false; go.textContent = 'Add a file'; } }) }, 'Add a file');
            get[f.k] = () => ids; return h('div', { class: 'field' }, h('span', {}, f.label), list, go);
          }
          const lid = f.hint ? 'hint-' + f.k : null, el = h('input', { type: f.type || 'text', inputmode: f.type === 'number' ? 'decimal' : null, step: f.type === 'number' ? 'any' : null, required: f.must, list: lid, value: v == null ? '' : v });
          get[f.k] = () => f.type === 'number' ? (el.value === '' ? null : Number(el.value)) : el.value.trim();
          return h('label', { class: 'field' }, h('span', {}, f.label), el, lid ? h('datalist', { id: lid }, f.hint().map(x => h('option', { value: x }))) : null);
        });
        return h('form', { class: 'record', onsubmit(e) {
          e.preventDefault(); const out = {}; for (const k in get) out[k] = get[k]();
          for (const f of P.fields) { const v = out[f.k]; if (f.type !== 'url' || !v || TD.safeUrl(v)) continue; const fixed = 'https://' + v; if (/^[^\s]+\.[^\s]+$/.test(v) && TD.safeUrl(fixed)) out[f.k] = fixed; else { toast('This does not look like a web address: ' + v); return; } }
          const wrong = P.check && P.check(out, rec); if (wrong) { toast(wrong, true); return; }
          close(); let saved;
          quick(() => {
            Object.assign(S.plan.files, added); const list = items(id), at = rec ? list.findIndex(x => x.id === rec.id) : -1;
            for (const k in out) if (out[k] === '' || out[k] == null || (Array.isArray(out[k]) && !out[k].length)) delete out[k];
            const next = Object.assign({ id: rec ? rec.id : TD.newId() }, out); if (now.done) next.done = now.done;
            if (at < 0) list.push(next); else list[at] = next; saved = next;
          });
          if (id === 'money') inv.asks(saved);
        } }, kids, h('div', { class: 'row end' }, rec ? h('button', { type: 'button', class: 'danger', onclick() { close(); remove(id, rec); } }, 'Delete') : null, h('button', { class: 'go' }, isNew ? 'Add' : 'Done')));
      });
    }
    function remove(id, rec) {
      const at = items(id).findIndex(x => x.id === rec.id); if (at < 0) return;
      if (id === 'taps' && rec.live) { toast('Take the page offline first, then delete it.', true); return; }
      quick(() => items(id).splice(at, 1));
      toast('Deleted.', true, { label: 'Bring back', run: () => quick(() => items(id).splice(at, 0, rec)) });
    }
    const set = (id, rec, k, v) => quick(() => { const x = items(id).find(y => y.id === rec.id); if (v == null || v === '') delete x[k]; else x[k] = v; });

    /* ---------- Small pieces ---------- */
    const add = id => h('button', { type: 'button', class: 'go', onclick: () => id === 'invoices' ? inv.form() : form(id) }, 'Add ' + an(pages[id].one));
    const title = (id, x, tag) => h(tag || 'h3', { class: 'rec' }, h('button', { type: 'button', onclick: () => form(id, x) }, x[pages[id].name] || 'No name'));
    const more = x => x ? h('p', { class: 'small' }, T(x)) : null;
    const link = (url, words) => TD.safeUrl(url) ? h('a', { href: TD.safeUrl(url), target: '_blank', rel: 'noopener noreferrer' }, words) : null;
    const files = x => x.files && x.files.length ? h('div', { class: 'files' }, x.files.filter(f => S.plan.files[f]).map(f => h('button', { type: 'button', class: 'file', onclick: () => openFile(f) }, h('span', {}, S.plan.files[f].name), h('small', {}, size(S.plan.files[f].size))))) : null;
    const size = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB';
    const when = (d, done) => d ? h('span', { class: 'when' + (!done && d < today() ? ' past' : !done && d === today() ? ' now' : '') }, !done && d === today() ? 'Today' : day(d)) : null;
    const nothing = id => h('div', { class: 'nothing' }, h('p', {}, pages[id].empty));
    const byDue = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : 0;
    const wa = TD.waLink;

    function task(x) {
      const tick = h('input', { type: 'checkbox', checked: !!x.done, 'aria-label': 'Done: ' + x.text, onchange: () => set('tasks', x, 'done', x.done ? null : today()) });
      return h('li', { class: 'task' + (x.done ? ' done' : '') }, tick, h('div', {}, title('tasks', x, 'div'), x.who || x.due ? h('p', { class: 'meta' }, x.who ? h('span', {}, x.who) : null, when(x.due, x.done)) : null, more(x.notes), files(x)));
    }
    function shop(x) {
      const stage = h('select', { 'aria-label': 'Where ' + x.name + ' stands', onchange: () => set('shops', x, 'stage', stage.value) }, STAGES.map(s => h('option', { value: s }, s))); stage.value = STAGES.includes(x.stage) ? x.stage : STAGES[0];
      const chips = [x.pack, x.step].filter(Boolean);
      return h('article', { class: 'card' }, title('shops', x), x.area ? h('p', { class: 'small' }, x.area) : null, x.person ? h('p', { class: 'small' }, x.person) : null,
        chips.length || x.next ? h('p', { class: 'meta' }, chips.map(c => h('span', { class: 'chip' }, c)), x.next ? h('span', {}, 'Next: ', when(x.next)) : null) : null,
        x.before != null && x.now != null ? h('p', { class: 'small' }, 'Google reviews: ' + x.before + ' before, ' + x.now + ' now') : null,
        more(x.notes), h('p', { class: 'links' }, x.phone ? link('tel:' + String(x.phone).replace(/[^\d+]/g, ''), 'Call') : null, x.phone && wa(x.phone) ? link(wa(x.phone), 'WhatsApp') : null, link(x.link, 'Review page')), files(x), h('button', { type: 'button', class: 'plainbtn makeinv', onclick: () => inv.form(null, x.id) }, 'Make an invoice'), stage);
    }
    function ask(q) {
      return h('li', { class: q.a ? 'done' : null }, h('p', { class: 'q' }, T(q.q)), q.a ? h('div', { class: 'a' }, h('span', { class: 'lab' }, 'Your answer'), h('p', {}, T(q.a))) : null,
        h('button', { type: 'button', class: 'answer', onclick: () => sheet('Your answer', close => { const el = h('textarea', { rows: 4, value: q.a || '', 'aria-label': 'Your answer' });
          return h('form', { onsubmit(e) { e.preventDefault(); close(); quick(() => { const now = questions().find(y => y.q === q.q); if (now) now.a = el.value.trim(); }); } }, h('p', {}, T(q.q)), h('div', { class: 'field' }, el), h('div', { class: 'row end' }, h('button', { class: 'go' }, 'Done'))); }) }, q.a ? 'Change' : 'Write your answer'));
    }

    const taps = TD.taps(Object.assign({ items, nothing, title }, kit)); pages.taps.fields = taps.fields; pages.taps.check = taps.check;
    const inv = TD.invoices(Object.assign({ items, today, day, when, nothing }, kit));

    /* ---------- The pages ---------- */
    const show = {
      home() {
        const todo = items('tasks').filter(x => !x.done).sort(byDue), buy = items('stock').filter(low), shops = items('shops');
        const soon = shops.filter(x => x.next).sort((a, b) => a.next < b.next ? -1 : 1).slice(0, 4), open = count('decisions'), uncounted = items('stock').filter(x => x.have == null).length, owed = inv.unpaid();
        const box = (id, head, ...kids) => h('section', { class: 'box box-' + id }, h('div', { class: 'boxhead' }, h('h2', {}, head), h('a', { href: '#/' + id }, 'Open')), kids);
        return [h('div', { class: 'homegrid' },
          box('tasks', 'Next steps', todo.length ? h('ul', { class: 'tasks' }, todo.slice(0, 5).map(task)) : nothing('tasks'), h('p', { class: 'row' }, h('button', { type: 'button', onclick: () => form('tasks') }, 'Add a next step'), todo.length > 5 ? h('a', { class: 'btn', href: '#/tasks' }, 'See all ' + todo.length) : null)),
          h('div', { class: 'stack' },
            box('shops', 'Shops', h('ul', { class: 'stages' }, STAGES.map(s => { const n = shops.filter(x => (x.stage || STAGES[0]) === s).length; return h('li', { class: n ? null : 'zero' }, h('strong', {}, n), h('span', {}, s)); })), soon.map(x => h('p', { class: 'soon' }, title('shops', x, 'span'), when(x.next)))),
            owed.length ? box('invoices', 'Invoices', h('p', {}, h('strong', { class: 'big' }, owed.length), (owed.length === 1 ? 'is' : 'are') + ' not paid yet, ' + rs(owed.reduce((t, x) => t + inv.total(x), 0)) + ' in all')) : null,
            box('decisions', 'Decisions', h('p', {}, open ? h('strong', { class: 'big' }, open) : null, open ? (open === 1 ? 'is' : 'are') + ' waiting for your answer' : 'Everything is decided.')),
            box('stock', 'Stock and parts', buy.length ? h('ul', { class: 'plain' }, buy.map(x => h('li', {}, h('strong', {}, 'Buy more: '), x.name, ' (' + x.have + ' left)'))) : h('p', {}, uncounted ? uncounted + (uncounted === 1 ? ' part has' : ' parts have') + ' no count yet.' : items('stock').length ? 'Nothing is running low.' : pages.stock.empty)))),
        h('section', { class: 'box wide' }, h('div', { class: 'boxhead' }, h('h2', {}, 'Business plan'), h('a', { href: '#/plan' }, 'Open')), h('p', {}, T(S.plan.hero.big)))];
      },
      tasks() {
        const all = items('tasks'), todo = all.filter(x => !x.done).sort(byDue), done = all.filter(x => x.done).sort((a, b) => a.done < b.done ? 1 : -1);
        return [todo.length ? h('ul', { class: 'tasks sheetlike' }, todo.map(task)) : nothing('tasks'), done.length ? h('details', { class: 'donelist' }, h('summary', {}, 'Done (' + done.length + ')'), h('ul', { class: 'tasks sheetlike' }, done.map(task))) : null];
      },
      shops() {
        const all = items('shops'); if (!all.length) return nothing('shops');
        return h('div', { class: 'board' }, STAGES.map(s => { const list = all.filter(x => (STAGES.includes(x.stage) ? x.stage : STAGES[0]) === s).sort((a, b) => (a.next || '9') < (b.next || '9') ? -1 : 1);
          return h('section', { class: 'col' + (list.length ? '' : ' none') }, h('h2', {}, s, ' ', h('span', { class: 'n' }, list.length)), list.map(shop)); }));
      },
      stands() {
        const all = items('stands'); if (!all.length) return nothing('stands');
        return h('div', { class: 'cards' }, all.map(x => h('article', { class: 'card stand-card' }, x.photo ? h('div', { class: 'photo' }, picture({ src: x.photo, alt: x.name })) : null, title('stands', x),
          h('p', { class: 'meta' }, x.status ? h('span', { class: 'chip' }, x.status) : null, x.weight != null ? h('span', {}, x.weight + ' g of plastic') : null), x.size ? h('p', { class: 'small' }, x.size) : null, more(x.notes),
          x.print ? h('details', {}, h('summary', {}, 'How to print it'), h('p', { class: 'small' }, T(x.print))) : null, h('p', { class: 'links' }, link(x.link, 'Open 3D view')), files(x))));
      },
      stock() {
        const all = items('stock'); if (!all.length) return nothing('stock');
        const step = (x, by) => h('button', { type: 'button', class: 'step', 'aria-label': (by > 0 ? 'One more ' : 'One less ') + x.name, disabled: by < 0 && !(x.have > 0), onclick: () => quick(() => { const y = items('stock').find(z => z.id === x.id); y.have = Math.max(0, (y.have || 0) + by); }) }, by > 0 ? '+' : '−');
        return h('div', { class: 'stocklist sheetlike' }, all.map(x => h('article', { class: 'stockrow' + (low(x) ? ' low' : '') }, h('div', {}, title('stock', x), h('p', { class: 'small' }, [x.price, x.where].filter(Boolean).join(', '), ' ', link(x.link, 'Shop page')), more(x.notes)),
          h('div', { class: 'count-box' }, step(x, -1), h('span', { class: 'have' }, h('strong', {}, x.have == null ? '?' : x.have), h('small', {}, x.have == null ? 'not counted' : x.unit || '')), step(x, 1)), low(x) ? h('p', { class: 'flag' }, 'Buy more') : null)));
      },
      money() {
        const all = items('money').concat(inv.income()).sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1); if (!all.length) return nothing('money');
        const sum = w => all.filter(x => (x.way || 'Out') === w).reduce((t, x) => t + (x.amount || 0), 0), i = sum('In'), o = sum('Out');
        const from = x => { const v = x.invoice || inv.paidBy(x); return v ? h('a', { href: '#/invoices/' + v.id }, x.invoice ? 'Open it' : 'Invoice ' + v.no) : null; };
        return [h('dl', { class: 'totals' }, [['Money in', i], ['Money out', o], [i - o < 0 ? 'Still to earn back' : 'Left over', Math.abs(i - o)]].map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, rs(b))))),
          h('div', { class: 'sheetlike' }, all.map(x => h('article', { class: 'entry' }, h('div', {}, x.invoice ? h('h3', { class: 'rec' }, x.what) : title('money', x), h('p', { class: 'meta' }, when(x.date, true), x.shop ? h('span', {}, x.shop) : null, from(x)), more(x.notes), files(x)), h('strong', { class: x.way === 'In' ? 'in' : 'out' }, (x.way === 'In' ? '+ ' : '− ') + rs(x.amount || 0)))))];
      },
      invoices: n => inv.show(n),
      taps: () => taps.show(),
      decisions() {
        const q = questions(), all = items('decisions'), open = all.filter(x => !x.answer), done = all.filter(x => x.answer).sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1);
        const card = x => h('li', { class: x.answer ? 'done' : null }, h('div', { class: 'q' }, title('decisions', x, 'div')), x.answer ? h('div', { class: 'a' }, h('span', { class: 'lab' }, 'Decided' + (x.date ? ' ' + day(x.date) : '')), h('p', {}, T(x.answer))) : null, more(x.notes), files(x), x.answer ? null : h('button', { type: 'button', class: 'answer', onclick: () => form('decisions', x, { date: today() }) }, 'Write what you decided'));
        return [open.length || q.some(x => !x.a) ? h('section', {}, h('h2', { class: 'sub' }, 'Still open'), h('ol', { class: 'asks nonum' }, open.map(card), q.filter(x => !x.a).map(ask))) : null,
          done.length || q.some(x => x.a) ? h('section', {}, h('h2', { class: 'sub' }, 'Decided'), h('ol', { class: 'asks nonum' }, done.map(card), q.filter(x => x.a).map(ask))) : null];
      },
      notes() {
        const all = items('notes').slice().sort((a, b) => (a.date || '') < (b.date || '') ? 1 : -1); if (!all.length) return nothing('notes');
        return h('div', { class: 'cards' }, all.map(x => h('article', { class: 'card' }, title('notes', x), h('p', { class: 'meta' }, when(x.date, true)), x.text ? h('p', {}, T(x.text)) : null, files(x))));
      }
    };
    function draw(id, n) {
      const P = pages[id];
      return h('main', { id: 'top', class: 'hub hub-' + id }, h('header', { class: 'phead' }, h('div', { class: 'phead-in' }, h('h1', {}, id === 'home' ? 'What’s next' : P.title), P.one ? add(id) : null), h('div', { class: 'awning', 'aria-hidden': 'true' })), h('div', { class: 'pbody' }, show[id](n)));
    }
    return { pages, order, count, draw, tidy, name: (id, n) => id === 'invoices' ? inv.name(n) : null };
  };
})();
