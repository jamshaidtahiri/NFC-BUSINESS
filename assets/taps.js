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
        small.length ? el(doc, 'nav', { class: 'more', 'aria-label': 'More from ' + (x.name || 'us') }, small.map(k => el(doc, 'a', { href: to(k), rel: sample ? null : 'noopener' }, icon(doc, k), name[k]))) : null,
        sample ? el(doc, 'p', { class: 'sample' }, 'This is a sample. The shop is made up, and the buttons only show what they would do.') : null),
      sample ? Object.keys(told).map(k => el(doc, 'section', { class: 'told', id: inside ? null : k }, el(doc, 'div', {}, el(doc, 'b', {}, told[k][0]), el(doc, 'p', {}, told[k][1]), el(doc, 'a', { href: '#top' }, 'Back')))) : null);
    m.style.setProperty('--c', COLORS[x.color] || COLORS.Green); return m;
  };
  /* The whole file that goes online, two folders below the site's own address. */
  TD.tapFile = function (doc, x, css, sample) {
    const e = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), font = '../../assets/fonts/baloo-2-latin-800-normal.woff2';
    return '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; font-src \'self\'; base-uri \'none\'; form-action \'none\'">\n<meta name="robots" content="noindex">\n<meta name="referrer" content="no-referrer">\n<meta name="theme-color" content="' + (COLORS[x.color] || COLORS.Green) + '">\n' +
      '<title>' + e(x.name) + (sample ? ' (sample)' : '') + '</title>\n<link rel="preload" as="font" type="font/woff2" href="' + font + '" crossorigin>\n<style>\n@font-face{font-family:"Baloo 2";font-weight:800;font-display:swap;src:url(' + font + ') format("woff2")}\nhtml,body{margin:0;min-height:100%;-webkit-text-size-adjust:100%}\n' + css.trim() + '\n</style>\n</head>\n<body>\n' + TD.tapBody(doc, x, sample).outerHTML + '\n</body>\n</html>\n';
  };

  TD.taps = function (kit) {
    const { S, h, quick, sheet, toast, items, nothing, title, publish, address } = kit;
    const KEYS = ['name', 'line', 'review', 'wa', 'word', 'menu', 'site', 'color'], shown = x => JSON.stringify(KEYS.map(k => x[k] || ''));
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
    const look = x => h('div', { class: 'tapframe', onclick: stop }, TD.tapBody(document, x, false, true));
    function put(x) {
      if (!TD.safeUrl(x.review)) { toast('Add the shop’s Google review link first.'); return; }
      sheet(x.live ? 'Update ' + x.name : 'Put ' + x.name + ' online', close => [look(x),
        h('p', {}, 'Anyone who opens the address can see this page, without a password. Everything on it becomes public, the WhatsApp number included, and stays in the site’s public history. Put it online once the shop has said yes to it.'),
        h('div', { class: 'row end' }, h('button', { type: 'button', class: 'go', onclick: async () => { close();
          let css; try { const r = await fetch('assets/tap.css'); if (!r.ok) throw 0; css = await r.text(); } catch (e) { toast('That didn’t work. Check your connection and try again.', true); return; }
          const sent = shown(x); publish(x.slug, TD.tapFile(document, x, css), () => { quick(() => { const y = items('taps').find(z => z.id === x.id); if (y) y.live = sent; }); toast('Sent. The page shows the change in a minute or two.', true); }); } }, x.live ? 'Update it' : 'Put it online'))]);
    }
    const off = x => sheet('Take ' + x.name + ' offline?', close => [h('p', {}, 'A tag or QR code that uses this address will stop working until you put the page online again.'), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'danger', onclick() { close(); publish(x.slug, null, () => { quick(() => { const y = items('taps').find(z => z.id === x.id); if (y) delete y.live; }); toast('It goes offline in a minute or two.', true); }); } }, 'Take it offline'))]);
    const copy = async x => { try { await navigator.clipboard.writeText(url(x)); toast('Copied. Use this address for the tag and the QR code.'); } catch (e) { toast(url(x), true); } };
    const card = x => { const old = x.live && x.live !== shown(x);
      return h('article', { class: 'card' }, title('taps', x), h('p', { class: 'meta' }, h('span', { class: 'chip' + (x.live ? old ? ' late' : ' paid' : '') }, x.live ? old ? 'Changed, not online yet' : 'Online' : 'Not online')),
        h('p', { class: 'small' }, x.live ? h('a', { href: url(x), target: '_blank', rel: 'noopener noreferrer' }, url(x)) : url(x)),
        h('div', { class: 'row' }, !x.live || old ? h('button', { type: 'button', class: 'go', onclick: () => put(x) }, old ? 'See it and update' : 'See it and put online') : h('button', { type: 'button', onclick: () => sheet(x.name, () => look(x)) }, 'See it'), x.live ? [h('button', { type: 'button', onclick: () => copy(x) }, 'Copy address'), h('button', { type: 'button', class: 'plainbtn', onclick: () => off(x) }, 'Take offline')] : null)); };
    function show() {
      const demo = { name: 'Sample Cafe', line: 'Thanks for visiting', color: 'Green' }, pic = h('div', { class: 'tapframe', onclick(e) { if (e.target.closest('a')) { e.preventDefault(); window.open('s/sample-cafe/', '_blank', 'noopener'); } } }, TD.tapBody(document, demo, true, true));
      return [h('div', { class: 'tapintro' }, pic, h('div', {}, h('h2', { class: 'sub' }, 'One tap opens the shop’s page'),
        h('ul', { class: 'list' }, ['One tag and one QR code on each stand. Both hold the same address.', 'The Google review button is the biggest and has its own color. WhatsApp, the menu and the website sit under it.', 'When a number or a menu changes, you change the page here. The stand and its tag stay as they are.'].map(t => h('li', {}, t))),
        h('p', {}, h('a', { class: 'btn', href: 's/sample-cafe/', target: '_blank', rel: 'noopener' }, 'Open the sample page')),
        h('h3', {}, 'What the link looks like'), h('p', { class: 'addr' }, address('s/shop-name/')), h('p', { class: 'small' }, 'Set up your own web address before you write tags for real shops. It is shorter, and the tags then don’t depend on this GitHub address. For example, your-own-address/shop-name.'))),
        h('h2', { class: 'sub' }, 'Your shops’ pages'), items('taps').length ? h('div', { class: 'cards' }, items('taps').map(card)) : nothing('taps')];
    }
    const fields = [{ k: 'name', label: 'Shop name on the page', must: true, hint: () => items('shops').map(s => s.name) }, { k: 'line', label: 'Short line under it, if you want one' }, { k: 'review', label: 'Google review link (left empty, it comes from Shops)', type: 'url' }, { k: 'wa', label: 'WhatsApp number, seen by everyone', type: 'tel' }, { k: 'word', label: 'The second box says', type: 'pick', options: () => ['Menu', 'Price list', 'Services', 'Offers'] }, { k: 'menu', label: 'Link for that box', type: 'url' }, { k: 'site', label: 'Website, Instagram or Facebook link', type: 'url' }, { k: 'color', label: 'Color', type: 'pick', options: () => Object.keys(COLORS) }, { k: 'slug', label: 'Short name in the address (left empty, it is made from the shop name)' }];
    return { show, check, fields };
  };
})();
