/* Tap pages: the small public page that a stand's tag and QR code open for a shop's customers.
   A shop's page is made from the few details typed in the form below. It has no scripts, so it opens fast. */
(function () {
  'use strict';
  const TD = window.TD, NS = 'http://www.w3.org/2000/svg';
  const COLORS = { Green: '#0A5C43', Purple: '#4B1761', Blue: '#123F73', Red: '#8C1F1B', Black: '#1B1B1F' };
  const ICONS = {
    review: ['M4 5h16v11H11l-4 4v-4H4z', 'M8 9h8', 'M8 12h5'],
    whatsapp: ['M12 4a8 8 0 1 1-4 14.9L4 20l1.1-4A8 8 0 0 1 12 4z', 'M8.5 12h.01', 'M12 12h.01', 'M15.5 12h.01'],
    menu: ['M12 6c-2-1.5-5-2-8-1.5V18c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6z', 'M12 6v13.5'],
    website: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', 'M3 12h18', 'M12 3c3 3 3 15 0 18', 'M12 3c-3 3-3 15 0 18']
  };
  const el = (doc, tag, attrs, ...kids) => { const e = doc.createElement(tag); for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]); kids.flat().forEach(c => c && e.append(c)); return e; };
  const icon = (doc, name) => { const s = doc.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); ICONS[name].forEach(d => { const p = doc.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }); return s; };
  TD.waLink = p => { let d = String(p || '').replace(/[^\d+]/g, ''); if (d.startsWith('+')) d = d.slice(1); else if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '92' + d.slice(1); return d.length >= 10 ? 'https://wa.me/' + d : null; };

  /* The page's body. With "sample", its buttons say what they would do and go nowhere. */
  TD.tapBody = function (doc, x, sample, inside) {
    const word = x.word || 'Menu', web = u => { const s = TD.safeUrl(u); return s && /^https?:/.test(s) ? s : null; };
    const go = { review: web(x.review), whatsapp: TD.waLink(x.wa), menu: web(x.menu), website: web(x.site) }, name = { whatsapp: 'WhatsApp', menu: word, website: 'Website' };
    const told = { review: ['Google review', 'On a real shop’s page, this opens the shop’s own review page on Google.'], whatsapp: ['WhatsApp', 'On a real shop’s page, this opens a WhatsApp chat with the shop.'], menu: [word, 'On a real shop’s page, this opens the shop’s own menu.'], website: ['Website', 'On a real shop’s page, this opens the shop’s website.'] };
    const to = k => sample ? '#' + k : go[k], small = ['whatsapp', 'menu', 'website'].filter(k => sample || go[k]);
    const m = el(doc, inside ? 'div' : 'main', { class: 'tap', id: inside ? null : 'top' }, el(doc, 'div', { class: 'roof' }),
      el(doc, 'div', { class: 'tw' }, el(doc, 'h1', { dir: 'auto' }, x.name || ''), x.line ? el(doc, 'p', { class: 'under', dir: 'auto' }, x.line) : null,
        sample || go.review ? el(doc, 'a', { class: 'big', href: to('review'), rel: sample ? null : 'noopener' }, icon(doc, 'review'), el(doc, 'b', {}, 'Review us on Google'), el(doc, 'span', {}, 'Tell others how it was')) : null,
        x.deal ? el(doc, 'a', { class: 'deal', href: 'offer/' }, el(doc, 'b', {}, '%'), el(doc, 'span', {}, 'Discount', el(doc, 'small', {}, 'Tap for your code'))) : null,
        small.length ? el(doc, 'nav', { class: 'more', 'aria-label': 'More from ' + (x.name || 'us') }, small.map(k => el(doc, 'a', { href: to(k), rel: sample ? null : 'noopener' }, icon(doc, k), name[k]))) : null,
        sample ? el(doc, 'p', { class: 'sample' }, 'This is a sample. The shop is made up, and nothing you do here is real.') : null),
      sample ? Object.keys(told).map(k => el(doc, 'section', { class: 'told', id: inside ? null : k }, el(doc, 'div', {}, el(doc, 'b', {}, told[k][0]), el(doc, 'p', {}, told[k][1]), el(doc, 'a', { href: '#top' }, 'Back')))) : null);
    if (x.deal && !inside) for (const k in x.deal) m.setAttribute('data-' + k, x.deal[k]);
    m.style.setProperty('--c', COLORS[x.color] || COLORS.Green); return m;
  };
  /* The files that go online for one shop, by their path inside its folder. "deal" holds what the discount pages need. */
  TD.tapFiles = function (doc, x, css, sample, base) {
    const e = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), color = COLORS[x.color] || COLORS.Green, db = x.base && x.base.url ? new URL(x.base.url).origin : '';
    const page = (title, up, policy, head, body) => '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'self\' \'unsafe-inline\'; font-src \'self\'; ' + policy + 'base-uri \'none\'; form-action \'none\'">\n<meta name="robots" content="noindex">\n<meta name="referrer" content="no-referrer">\n<meta name="theme-color" content="' + color + '">\n<title>' + e(title) + (sample ? ' (sample)' : '') + '</title>\n<link rel="preload" as="font" type="font/woff2" href="' + up + 'assets/fonts/baloo-2-latin-800-normal.woff2" crossorigin>\n' + head + '</head>\n<body>\n' + body + '\n</body>\n</html>\n';
    const talks = "script-src 'self'; connect-src " + (db || "'none'") + '; ', script = up => '\n<script src="' + up + 'assets/offer.js" defer></script>';
    const counts = x.count && db; /* only counts that the page was opened */
    const data = p => x.deal ? Object.assign({ page: p, shop: x.slug, name: x.name }, TD.waLink(x.wa) ? { wa: TD.waLink(x.wa) } : null, db ? { url: db, key: x.base.key } : null) : null;
    const out = { 'index.html': page(x.name, '../../', x.deal || counts ? talks : '', '<style>\n@font-face{font-family:"Baloo 2";font-weight:800;font-display:swap;src:url(../../assets/fonts/baloo-2-latin-800-normal.woff2) format("woff2")}\nhtml,body{margin:0;min-height:100%;-webkit-text-size-adjust:100%}\n' + css.trim() + '\n</style>\n', TD.tapBody(doc, Object.assign({}, x, { deal: data('shop') }), sample).outerHTML + (x.deal ? script('../../') : '') + (counts ? '\n<script src="../../assets/count.js" data-url="' + e(db) + '" data-key="' + e(x.base.key) + '" data-shop="' + e(x.slug) + '" defer></script>' : '')) };
    if (x.deal) for (const p of ['offer', 'staff']) {
      const m = el(doc, 'main', { class: 'tap page' }, el(doc, 'div', { class: 'roof' }), el(doc, 'div', { class: 'tw' }, el(doc, 'p', {}, 'Opening…'))), d = data(p); for (const k in d) m.setAttribute('data-' + k, d[k]); m.style.setProperty('--c', color);
      out[p + '/index.html'] = page(x.name + (p === 'offer' ? ' discount' : ' staff'), '../../../', talks, '<link rel="stylesheet" href="../../../assets/tap.css">\n<link rel="stylesheet" href="../../../assets/offer.css">\n', m.outerHTML + script('../../../'));
    }
    return out;
  };

  TD.taps = function (kit) {
    const { S, h, quick, sheet, toast, items, nothing, title, publish, address } = kit;
    const KEYS = ['name', 'line', 'review', 'wa', 'word', 'menu', 'site', 'color'], base = () => S.plan.hub.base || {}, deals = x => x.deal === 'Yes';
    const shown = x => JSON.stringify(KEYS.map(k => x[k] || '').concat(deals(x) ? [base().url || '', base().key || ''] : []));
    const url = x => address('s/' + x.slug + '/');
    const slugOf = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    /* Runs before a tap page is kept. Returns what is wrong, or nothing. */
    function check(out, rec) {
      if (!out.review) { const s = items('shops').find(y => String(y.name).toLowerCase() === out.name.toLowerCase()); if (s && s.link) out.review = s.link; }
      if (out.wa && !TD.waLink(out.wa)) return 'That WhatsApp number looks too short.';
      const used = s => s === 'sample-cafe' || items('taps').some(y => y.slug === s && y.id !== (rec && rec.id));
      const want = slugOf(out.slug);
      if (rec && rec.live) { if (want && want !== rec.slug) return 'The address can’t change while the page is online, because the tag and QR code already use it.'; out.slug = rec.slug; }
      else if (want && used(want) && want !== (rec && rec.slug)) return 'Another page already uses “' + want + '” in its address.';
      else { let s = want || slugOf(out.name) || 'shop', n = 1; const first = s; while (used(s)) s = first + '-' + ++n; out.slug = s; }
      if (rec && rec.live) { out.live = rec.live; if (rec.since) out.since = rec.since; }
    }
    const stop = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); toast('This opens ' + a.getAttribute('href'), true); };
    const look = x => h('div', { class: 'tapframe', onclick: stop }, TD.tapBody(document, Object.assign({}, x, { deal: deals(x) }), false, true));
    function put(x) {
      if (!TD.safeUrl(x.review)) { toast('Add the shop’s Google review link first.'); return; }
      if (deals(x) && !base().key) { toast('Connect the discount database first.', true); connect(); return; }
      sheet(x.live ? 'Update ' + x.name : 'Put ' + x.name + ' online', close => [look(x),
        h('p', {}, 'Anyone who opens the address can see this page, without a password. Everything on it becomes public, the WhatsApp number included, and stays in the site’s public history. Put it online once the shop has said yes to it.'),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'go', onclick: async () => { close();
          let css; try { const r = await fetch('assets/tap.css'); if (!r.ok) throw 0; css = await r.text(); } catch (e) { toast('That didn’t work. Check your connection and try again.', true); return; }
          const sent = shown(x); publish(x.slug, TD.tapFiles(document, Object.assign({}, x, { deal: deals(x), base: base() }), css), () => { quick(() => { const y = items('taps').find(z => z.id === x.id); if (y) y.live = sent; }); toast('Sent. The page shows the change in a minute or two.', true); }); } }, x.live ? 'Update it' : 'Put it online'))]);
    }
    const off = x => sheet('Take ' + x.name + ' offline?', close => [h('p', {}, 'A tag or QR code that uses this address will stop working until you put the page online again.'), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'danger', onclick() { close(); publish(x.slug, null, () => { quick(() => { const y = items('taps').find(z => z.id === x.id); if (y) delete y.live; }); toast('It goes offline in a minute or two.', true); }); } }, 'Take it offline'))]);
    const copy = async x => { try { await navigator.clipboard.writeText(url(x)); toast('Copied. Use this address for the tag and the QR code.'); } catch (e) { toast(url(x), true); } };
    /* The database for discount offers. Only the two values that may be public are kept: its address and its publishable key. */
    const sql = x => "select add_shop('" + x.slug + "', '" + String(x.name).replace(/'/g, "''") + "');";
    const grab = async (text, done) => { try { await navigator.clipboard.writeText(text); toast(done); } catch (e) { sheet('Copy this', () => h('textarea', { rows: 10, value: text })); } };
    function keyProblem(k) {
      if (/^sb_publishable_\w+/.test(k)) return '';
      if (/^sb_secret_/.test(k)) return 'That is the secret key. Never paste it here. Use the publishable key.';
      try { const r = JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; return r === 'anon' ? '' : 'That is a secret key. Never paste it here. Use the publishable key.'; } catch (e) { return 'That doesn’t look like a publishable key. It starts with sb_publishable_.'; }
    }
    function connect() {
      const u = h('input', { type: 'url', placeholder: 'https://….supabase.co', value: base().url || '', required: true }), k = h('input', { type: 'text', placeholder: 'sb_publishable_…', value: base().key || '', required: true, autocomplete: 'off', spellcheck: 'false' }), bad = h('p', { class: 'problem', role: 'alert' });
      sheet('Discount database', close => h('form', { onsubmit(e) { e.preventDefault(); const m = /^https:\/\/[a-z0-9]+\.supabase\.co/.exec(u.value.trim()), p = keyProblem(k.value.trim()); if (!m) { bad.textContent = 'The project address looks like https://….supabase.co'; return; } if (p) { bad.textContent = p; if (/secret/.test(p)) k.value = ''; return; } close(); quick(() => { S.plan.hub.base = { url: m[0], key: k.value.trim() }; }); } },
        h('p', {}, 'You do this once, for all shops. The steps are in the business plan.'), h('button', { type: 'button', onclick: async () => { try { const r = await fetch('setup/offers.sql'); if (!r.ok) throw 0; grab(await r.text(), 'Copied. Paste it in Supabase, under SQL Editor, and press Run.'); } catch (e) { toast('That didn’t work. Check your connection and try again.', true); } } }, 'Copy the database setup'),
        h('label', { class: 'field' }, h('span', {}, 'Project address'), u), h('label', { class: 'field' }, h('span', {}, 'Publishable key'), k), h('p', { class: 'hint' }, 'Both end up on the public pages, which is what they are made for. Never paste a secret key.'), bad, h('div', { class: 'row end' }, h('button', { class: 'go' }, 'Done'))));
    }
    const card = x => { const old = x.live && x.live !== shown(x);
      return h('article', { class: 'card' }, title('taps', x), h('p', { class: 'meta' }, h('span', { class: 'chip' + (x.live ? old ? ' late' : ' paid' : '') }, x.live ? old ? 'Changed, not online yet' : 'Online' : 'Not online')),
        h('p', { class: 'small' }, x.live ? h('a', { href: url(x), target: '_blank', rel: 'noopener noreferrer' }, url(x)) : url(x)),
        deals(x) ? h('details', {}, h('summary', {}, 'Discount offer'), x.live ? h('p', { class: 'small' }, 'Staff page: ', h('a', { href: url(x) + 'staff/', target: '_blank', rel: 'noopener noreferrer' }, url(x) + 'staff/')) : null, h('p', { class: 'small' }, 'Add this shop to the database once. Copy the line, paste it in Supabase under SQL Editor, and press Run.'), h('button', { type: 'button', onclick: () => grab(sql(x), 'Copied.') }, 'Copy the line for this shop')) : null,
        h('div', { class: 'row' }, !x.live || old ? h('button', { type: 'button', class: 'go', onclick: () => put(x) }, old ? 'See it and update' : 'See it and put online') : h('button', { type: 'button', onclick: () => sheet(x.name, () => look(x)) }, 'See it'), x.live ? [h('button', { type: 'button', onclick: () => copy(x) }, 'Copy address'), h('button', { type: 'button', class: 'plainbtn', onclick: () => off(x) }, 'Take offline')] : null)); };
    function show() {
      const demo = { name: 'Sample Cafe', line: 'Thanks for visiting', color: 'Green', deal: true }, pic = h('div', { class: 'tapframe', onclick(e) { if (e.target.closest('a')) { e.preventDefault(); window.open('s/sample-cafe/', '_blank', 'noopener'); } } }, TD.tapBody(document, demo, true, true));
      return [h('div', { class: 'tapintro' }, pic, h('div', {}, h('h2', { class: 'sub' }, 'One tap opens the shop’s page'),
        h('ul', { class: 'list' }, ['One tag and one QR code on each stand. Both hold the same address.', 'The Google review button is the biggest and has its own color. WhatsApp, the menu and the website sit under it.', 'A shop can also have a discount box. Only that box asks for a name and number. Leaving a review never does.', 'When a number or a menu changes, you change the page here. The stand and its tag stay as they are.'].map(t => h('li', {}, t))),
        h('p', {}, h('a', { class: 'btn', href: 's/sample-cafe/', target: '_blank', rel: 'noopener' }, 'Open the sample page'), ' ', h('a', { class: 'btn', href: 's/sample-cafe/staff/', target: '_blank', rel: 'noopener' }, 'Open the sample staff page')),
        h('h3', {}, 'What the link looks like'), h('p', { class: 'addr' }, address('s/shop-name/')), h('p', { class: 'small' }, 'Set up your own web address before you write tags for real shops. It is shorter, and the tags then don’t depend on this GitHub address. For example, your-own-address/shop-name.'))),
        h('h2', { class: 'sub' }, 'Your shops’ pages'), h('p', { class: 'row tapbase' }, h('button', { type: 'button', onclick: connect }, base().key ? 'Discount database: connected' : 'Connect the discount database')), items('taps').length ? h('div', { class: 'cards' }, items('taps').map(card)) : nothing('taps')];
    }
    const fields = [{ k: 'name', label: 'Shop name on the page', must: true, hint: () => items('shops').map(s => s.name) }, { k: 'line', label: 'Short line under it, if you want one' }, { k: 'review', label: 'Google review link (left empty, it comes from Shops)', type: 'url' }, { k: 'wa', label: 'WhatsApp number, seen by everyone', type: 'tel' }, { k: 'word', label: 'The second box says', type: 'pick', options: () => ['Menu', 'Price list', 'Services', 'Offers'] }, { k: 'menu', label: 'Link for that box', type: 'url' }, { k: 'site', label: 'Website, Instagram or Facebook link', type: 'url' }, { k: 'deal', label: 'Discount box', type: 'pick', options: () => ['No', 'Yes'] }, { k: 'color', label: 'Color', type: 'pick', options: () => Object.keys(COLORS) }, { k: 'slug', label: 'Short name in the address (left empty, it is made from the shop name)' }];
    return { show, check, fields };
  };
})();
