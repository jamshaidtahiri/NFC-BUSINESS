/* The parts with no screen: text format, lock, and saving to GitHub. */
(function (root) {
  'use strict';
  const TD = root.TD = {};
  const enc = new TextEncoder(), dec = new TextDecoder();

  /* ---------- Text: **bold**, [words](https://link), line breaks ---------- */
  TD.safeUrl = function (u) {
    try {
      const x = new URL(String(u).trim());
      return ['https:', 'http:', 'mailto:', 'tel:'].includes(x.protocol) ? x.href : null;
    } catch (e) { return null; }
  };
  const TOKEN = /\*\*([\s\S]+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

  TD.toDom = function (doc, text, opts) {
    opts = opts || {};
    const frag = doc.createDocumentFragment();
    function plain(parent, s) {
      s.split('\n').forEach((line, i) => {
        if (i) parent.appendChild(doc.createElement('br'));
        if (!line) return;
        if (!opts.marks) { parent.appendChild(doc.createTextNode(line)); return; }
        line = line.replace(/\bRs (?=\d)/g, 'Rs\u00a0');
        let last = 0;
        line.replace(/\((found|estimate)\)/gi, (m, w, at) => {
          if (at > last) parent.appendChild(doc.createTextNode(line.slice(last, at)));
          parent.appendChild(TD.mark(doc, w)); last = at + m.length; return m;
        });
        if (last < line.length) parent.appendChild(doc.createTextNode(line.slice(last)));
      });
    }
    function walk(parent, s) {
      let last = 0, m; const re = new RegExp(TOKEN.source, 'g');
      while ((m = re.exec(s))) {
        const url = m[2] !== undefined ? TD.safeUrl(m[3]) : null;
        if (m[2] !== undefined && !url) continue;
        plain(parent, s.slice(last, m.index));
        if (url) {
          const a = doc.createElement('a');
          a.setAttribute('href', url); a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer');
          plain(a, m[2]); parent.appendChild(a);
        } else if (opts.marks && /^(found|estimate)$/i.test(m[1])) {
          parent.appendChild(TD.mark(doc, m[1]));
        } else {
          const b = doc.createElement('strong'); walk(b, m[1]); parent.appendChild(b);
        }
        last = m.index + m[0].length;
      }
      plain(parent, s.slice(last));
    }
    walk(frag, String(text == null ? '' : text));
    return frag;
  };
  TD.mark = function (doc, word) {
    const s = doc.createElement('span');
    s.className = 'mark mark-' + word.toLowerCase(); s.textContent = word.toLowerCase();
    return s;
  };
  TD.fromDom = function (el) {
    const BLOCK = /^(DIV|P|LI)$/;
    function walk(n) {
      let out = '';
      n.childNodes.forEach(c => {
        if (c.nodeType === 3) { out += c.nodeValue.replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '').replace(/\s*\n\s*/g, ' '); return; }
        if (c.nodeType !== 1) return;
        const t = c.tagName;
        if (t === 'BR') { out += '\n'; return; }
        const inner = walk(c);
        if (BLOCK.test(t)) { out += (out && !out.endsWith('\n') ? '\n' : '') + inner; return; }
        const bold = t === 'B' || t === 'STRONG' || /^(bold|[6-9]00)$/.test(c.style && c.style.fontWeight || '');
        if (t === 'A' && TD.safeUrl(c.getAttribute('href')) && inner.trim()) {
          out += '[' + inner.replace(/[\[\]]/g, '') + '](' + TD.safeUrl(c.getAttribute('href')).replace(/\(/g, '%28').replace(/\)/g, '%29') + ')';
        } else if (bold && inner.trim()) {
          const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
          out += m[1] + '**' + m[2].replace(/\*\*/g, '') + '**' + m[3];
        } else out += inner;
      });
      return out;
    }
    return walk(el).replace(/\*\*\*\*/g, '').trim();
  };

  /* ---------- Bytes ---------- */
  TD.b64 = function (bytes) {
    let s = ''; const b = new Uint8Array(bytes);
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return btoa(s);
  };
  TD.unb64 = s => Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0));
  /* The same fingerprint GitHub gives a file, so we can tell if it changed. */
  TD.gitSha = async function (text) {
    const body = enc.encode(text), head = enc.encode('blob ' + body.length + '\0');
    const all = new Uint8Array(head.length + body.length); all.set(head); all.set(body, head.length);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
    return Array.from(h, x => x.toString(16).padStart(2, '0')).join('');
  };

  /* ---------- Lock: PBKDF2 (SHA-256) makes the key, AES-256-GCM locks the plan ---------- */
  TD.ITERATIONS = 700000;
  TD.makeKey = async function (password, saltB64, iterations) {
    const salt = saltB64 ? TD.unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    const it = iterations || TD.ITERATIONS;
    const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return { key, salt: TD.b64(salt), iterations: it };
  };
  TD.seal = async function (k, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, enc.encode(JSON.stringify(value)));
    return { iv: TD.b64(iv), data: TD.b64(data) };
  };
  TD.unseal = async function (k, box) {
    const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: TD.unb64(box.iv) }, k.key, TD.unb64(box.data));
    return JSON.parse(dec.decode(out));
  };
  /* What is written to data/plan.json */
  TD.pack = async function (plan, k) {
    if (!k) return JSON.stringify({ format: 'open', plan }, null, 1) + '\n';
    const box = await TD.seal(k, plan);
    return JSON.stringify({ format: 'locked', version: 1, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: k.iterations, salt: k.salt }, cipher: 'AES-256-GCM', iv: box.iv, data: box.data }, null, 1) + '\n';
  };
  TD.isPlan = p => !!(p && p.app === 'tapdukaan-plan' && p.hero && Array.isArray(p.intro) && Array.isArray(p.chapters));

  /* ---------- Attached files: each one has its own key, kept inside the locked plan ---------- */
  TD.sealFile = async function (bytes) {
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
    const blob = new Uint8Array(12 + ct.length); blob.set(iv); blob.set(ct, 12);
    return { key: TD.b64(raw), blob };
  };
  TD.openFile = async function (keyB64, blob) {
    const b = new Uint8Array(blob), key = await crypto.subtle.importKey('raw', TD.unb64(keyB64), 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)));
  };
  TD.newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');

  /* ---------- Two people changing things: put both sets of changes together ---------- */
  TD.merge = function (base, mine, theirs) {
    const s = x => x === undefined ? '' : JSON.stringify(x), obj = x => x && typeof x === 'object' && !Array.isArray(x);
    if (s(mine) === s(theirs) || s(base) === s(theirs)) return mine;
    if (s(base) === s(mine)) return theirs;
    if (obj(mine) && obj(theirs)) {
      const out = {}, b = obj(base) ? base : {};
      new Set(Object.keys(theirs).concat(Object.keys(mine))).forEach(k => {
        const v = TD.merge(b[k], mine[k], theirs[k]); if (v !== undefined) out[k] = v;
      });
      return out;
    }
    const recs = a => Array.isArray(a) && a.every(x => obj(x) && x.id);
    if (recs(mine) && recs(theirs) && recs(base || [])) {
      const by = a => new Map((a || []).map(x => [x.id, x])), B = by(base), M = by(mine), T = by(theirs), out = [];
      const add = id => {
        const b = B.get(id), m = M.get(id), t = T.get(id);
        if (m && t) out.push(TD.merge(b, m, t));
        else if (!b || s(b) !== s(m || t)) out.push(m || t); /* new, or changed by one and deleted by the other: keep it */
      };
      mine.forEach(x => add(x.id)); theirs.forEach(x => { if (!M.has(x.id)) add(x.id); });
      return out;
    }
    if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(base) && mine.length === theirs.length && base.length === mine.length) return mine.map((x, i) => TD.merge(base[i], x, theirs[i]));
    throw Object.assign(new Error('both changed the same words'), { code: 'clash' });
  };

  /* ---------- GitHub ---------- */
  TD.FILE = 'data/plan.json';
  TD.BRANCH = 'data'; /* saves go to their own branch, so the site itself isn't rebuilt each time */
  TD.whereAmI = function (loc) {
    const m = /^([a-z0-9-]+)\.github\.io$/i.exec(loc.hostname || '');
    if (!m) return null;
    const first = (loc.pathname || '/').split('/').filter(Boolean)[0];
    const isRepo = first && !/\.html?$/.test(first);
    return { owner: m[1], repo: isRepo ? decodeURIComponent(first) : m[1] + '.github.io' };
  };
  TD.GitHub = function (where, getToken) {
    const base = 'https://api.github.com/repos/' + where.owner + '/' + where.repo;
    async function call(path, opt) {
      opt = opt || {};
      const headers = Object.assign({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opt.headers);
      const t = getToken(); if (t) headers.Authorization = 'Bearer ' + t;
      let r;
      try { r = await fetch(base + path, { method: opt.method || 'GET', headers, body: opt.body, cache: 'no-store' }); }
      catch (e) { throw Object.assign(new Error('offline'), { code: 'offline' }); }
      if (!r.ok) throw Object.assign(new Error('GitHub answered ' + r.status), { code: r.status });
      return r;
    }
    const RAW = { headers: { Accept: 'application/vnd.github.raw+json' } }, ref = r => '?ref=' + encodeURIComponent(r || TD.BRANCH);
    const mirror = path => 'https://raw.githubusercontent.com/' + where.owner + '/' + where.repo + '/' + TD.BRANCH + '/' + path;
    /* Without a saving key GitHub allows few reads an hour, so fall back to its plain copy. */
    async function get(path, at) {
      try { return await call('/contents/' + path + ref(at), RAW); }
      catch (e) { if (at || getToken() || ![403, 429].includes(e.code)) throw e; const r = await fetch(mirror(path), { cache: 'no-store' }); if (!r.ok) throw e; return r; }
    }
    const put = (path, b64, message, sha) => call('/contents/' + path, { method: 'PUT', body: JSON.stringify({ message, content: b64, sha: sha || undefined, branch: TD.BRANCH }) });
    return {
      async read(at) {
        const text = await (await get(TD.FILE, at)).text();
        return { text, sha: await TD.gitSha(text) };
      },
      async write(text, sha) {
        return (await (await put(TD.FILE, TD.b64(enc.encode(text)), 'Update', sha)).json()).content.sha;
      },
      async readFile(id) { return (await get('data/files/' + id + '.bin')).arrayBuffer(); },
      async writeFile(id, bytes) {
        try { await put('data/files/' + id + '.bin', TD.b64(bytes), 'Add a file'); }
        catch (e) { if (e.code !== 422) throw e; /* already there from an earlier try */ }
      },
      /* A shop's public pages, on the site's own branch. The files that are not given are taken offline. */
      async page(slug, files) {
        for (const name of ['offer/index.html', 'staff/index.html', 'index.html']) {
          const path = '/contents/s/' + slug + '/' + name, text = files && files[name]; let sha;
          try { sha = (await (await call(path + '?ref=main')).json()).sha; } catch (e) { if (e.code !== 404) throw e; }
          if (text != null) { if (!sha || sha !== await TD.gitSha(text)) await call(path, { method: 'PUT', body: JSON.stringify({ message: 'Update a shop page', content: TD.b64(enc.encode(text)), sha, branch: 'main' }) }); }
          else if (sha) await call(path, { method: 'DELETE', body: JSON.stringify({ message: 'Take a shop page offline', sha, branch: 'main' }) });
        }
      },
      async versions() {
        const r = await call('/commits?per_page=30&sha=' + TD.BRANCH + '&path=' + encodeURIComponent(TD.FILE));
        return (await r.json()).map(c => ({ id: c.sha, when: c.commit.committer.date }));
      }
    };
  };
  TD.why = function (e) {
    switch (e && e.code) {
      case 'offline': return 'No connection to GitHub. Your changes are still on this device. Try again when you are online.';
      case 401: return 'GitHub did not accept the saving key. It may have expired. Make a new one and paste it in.';
      case 403: return 'The saving key may read this site but not change it. Make a key with Contents set to “Read and write”.';
      case 404: return 'The saving key does not cover this site’s repository. Make a key and pick this repository in “Only select repositories”.';
      case 409: case 422: return 'The plan was changed somewhere else at the same moment. Try saving again.';
      default: return 'It did not save (' + (e && e.message || 'unknown reason') + '). Your changes are still on this device.';
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
