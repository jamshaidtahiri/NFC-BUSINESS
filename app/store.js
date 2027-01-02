/* Keeps the records. Two kinds of place: this browser only (the demo, or a file you opened), or your own private database.
   Every change shows at once, is kept on this device, and is sent when there is a connection. */
(function (root) {
  'use strict';
  const A = root.APP, TD = root.TD;
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage is off */ } } };
  A.ls = ls;
  const fail = (code, m) => Object.assign(new Error(m || String(code)), { code });

  /* ---------- Files kept in this browser (demo), or waiting to be sent ---------- */
  const box = (mode, fn) => new Promise(done => { try {
    const o = indexedDB.open('tapdukaan-app', 1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onerror = () => done(null);
    o.onsuccess = () => { const t = o.result.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => { o.result.close(); done(q.result); }; t.onerror = t.onabort = () => { o.result.close(); done(null); }; };
  } catch (e) { done(null); } });

  /* ---------- The private database (Supabase), spoken to directly ---------- */
  A.Base = function (conn, onout) {
    const KEY = 'td2:session'; let s = ls.get(KEY), renewing = null;
    const keep = x => { s = x; x ? ls.set(KEY, x) : ls.del(KEY); };
    async function raw(path, o) {
      o = o || {}; const headers = Object.assign({ apikey: conn.key }, o.body && !o.bytes ? { 'Content-Type': 'application/json' } : null, o.headers); if (o.token) headers.Authorization = 'Bearer ' + o.token;
      let r; try { r = await fetch(conn.url + path, { method: o.method || (o.body ? 'POST' : 'GET'), headers, body: o.bytes ? o.body : o.body ? JSON.stringify(o.body) : undefined, cache: 'no-store' }); } catch (e) { throw fail('offline'); }
      if (!r.ok) { let b = {}; try { b = await r.json(); } catch (e) { /* no details */ } throw Object.assign(fail(r.status, b.message || b.msg || b.error_description || b.error), { kind: b.code || b.error_code || b.error }); }
      return r;
    }
    const session = j => ({ access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email || s && s.email });
    async function renew() {
      if (!renewing) renewing = (async () => {
        const go = async () => { const now = ls.get(KEY); if (now && s && now.refresh !== s.refresh && now.until > Date.now() + 60000) { s = now; return; } /* another tab did it */
          try { keep(session(await (await raw('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } })).json())); } catch (e) { if ([400, 401, 403].includes(e.code)) { keep(null); onout(); throw fail('signin'); } throw e; } };
        return navigator.locks ? navigator.locks.request('td2-renew', go) : go();
      })().finally(() => { renewing = null; });
      return renewing;
    }
    async function call(path, o) {
      if (!s) throw fail('signin'); if (s.until < Date.now() + 60000) await renew();
      try { return await raw(path, Object.assign({}, o, { token: s.access })); } catch (e) { if (e.code !== 401) throw e; await renew(); return raw(path, Object.assign({}, o, { token: s.access })); }
    }
    const COLS = 'id,kind,data,gone,version,changed', enc = encodeURIComponent;
    return {
      signedIn: () => !!s, email: () => s && s.email,
      async signIn(email, password) { keep(session(await (await raw('/auth/v1/token?grant_type=password', { body: { email: email.trim(), password } })).json())); },
      async signOut() { const t = s && s.access; keep(null); if (t) try { await raw('/auth/v1/logout?scope=local', { method: 'POST', token: t }); } catch (e) { /* signed out here in any case */ } },
      async password(p) { await call('/auth/v1/user', { method: 'PUT', body: { password: p } }); },
      async run(f, a) { const t = await (await call('/rest/v1/rpc/' + f, { body: a || {} })).text(); return t ? JSON.parse(t) : null; },
      async since(t) { const out = []; for (let n = 0; ; n += 500) { const part = await (await call('/rest/v1/td_records?select=' + COLS + (t ? '&changed=gte.' + enc(t) : '') + '&order=changed.asc,id.asc&limit=500&offset=' + n)).json(); out.push(...part); if (part.length < 500) return out; } },
      async one(id) { return (await (await call('/rest/v1/td_records?select=' + COLS + '&id=eq.' + enc(id))).json())[0]; },
      async add(rows) { return (await call('/rest/v1/td_records?on_conflict=id&select=' + COLS, { body: rows, headers: { Prefer: 'resolution=ignore-duplicates,return=representation' } })).json(); },
      async change(id, version, data, gone) { return (await (await call('/rest/v1/td_records?id=eq.' + enc(id) + '&version=eq.' + version + '&select=' + COLS, { method: 'PATCH', body: { data, gone }, headers: { Prefer: 'return=representation' } })).json())[0]; },
      async before(id) { return (await call('/rest/v1/td_before?select=version,data,gone,changed&id=eq.' + enc(id) + '&order=version.desc&limit=20')).json(); },
      async putFile(path, blob) { await call('/storage/v1/object/tdfiles/' + path, { method: 'POST', body: blob, bytes: true, headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' } }); },
      async dropFile(path) { await call('/storage/v1/object/tdfiles/' + path, { method: 'DELETE' }); },
      async getFile(path) { return (await call('/storage/v1/object/authenticated/tdfiles/' + path)).blob(); }
    };
  };

  /* ---------- The records ---------- */
  A.Store = function (mode, base, tell) {
    const NS = 'td2:' + mode + ':', rows = new Map(), server = new Map(), dirty = new Set(); let mark = null, busy = null, again = false, full = false, state = '', defaults = {}, cache = new Map(), asking = false;
    const saved = ls.get(NS + 'rows'); if (saved) { saved.rows.forEach(r => rows.set(r.id, r)); mark = saved.mark; (saved.dirty || []).forEach(i => dirty.add(i)); (saved.server || []).forEach(x => server.set(x[0], x[1])); }
    /* "server" holds what the database last said, only for records with changes still to send. */
    const remember = () => { full = !ls.set(NS + 'rows', { rows: [...rows.values()], mark, dirty: [...dirty], server: [...server] }); };
    const say = x => { state = x; tell('state'); };
    const view = r => Object.assign({}, r.data, { id: r.id });
    const T = {
      mode, rows, base, online: !!base, state: () => full && dirty.size ? 'full' : state, unsent: () => dirty.size, lacks: () => !rows.size,
      all(kind) { if (!cache.has(kind)) cache.set(kind, [...rows.values()].filter(r => r.kind === kind && !r.gone).map(view)); return cache.get(kind); },
      get(id) { const r = rows.get(id); return r && !r.gone ? view(r) : undefined; },
      gone: () => [...rows.values()].filter(r => r.gone),
      set() { const r = rows.get('settings'); return r ? Object.assign({}, defaults, r.data) : defaults; }, defaults(d) { defaults = d; },
      /* Keep a record. Returns its id. */
      put(kind, data, id) {
        const d = A.copyOf(data); delete d.id; for (const k in d) if (d[k] === '' || d[k] == null) delete d[k]; id = id || A.id(); const old = rows.get(id);
        if (old && !old.gone && JSON.stringify(old.data) === JSON.stringify(d)) return id;
        touch(id); rows.set(id, { id, kind, data: d, gone: false, version: old ? old.version : 0 }); done(); return id;
      },
      change(id, fn) { const r = rows.get(id); if (!r) return; const d = A.copyOf(r.data); fn(d); T.put(r.kind, d, id); },
      del(id) { const r = rows.get(id); if (!r) return; touch(id); rows.set(id, Object.assign({}, r, { gone: true })); done(); },
      back(id) { const r = rows.get(id); if (!r) return; touch(id); rows.set(id, Object.assign({}, r, { gone: false })); done(); },
      /* Many at once, adding only what is missing: the start file, a backup, the demo. */
      load(list) { let n = 0; list.forEach(x => { if (rows.has(x.id)) return; n++; touch(x.id); rows.set(x.id, { id: x.id, kind: x.kind, data: x.data, gone: false, version: 0 }); }); done(); return n; },
      dump: () => [...rows.values()].filter(r => !r.gone).map(r => ({ id: r.id, kind: r.kind, data: r.data })),
      wipe() { rows.clear(); server.clear(); dirty.clear(); cache.clear(); mark = null; ls.del(NS + 'rows'); box('readwrite', s => s.clear()); pics.forEach(u => URL.revokeObjectURL(u)); pics.clear(); },
      async pull() {
        if (!base) return; try { const got = await base.since(mark ? new Date(new Date(mark) - 15000).toISOString() : null); let news = false;
          got.forEach(r => { if (!mark || r.changed > mark) mark = r.changed; const mine = rows.get(r.id); if (mine && mine.version === r.version) return; if (dirty.has(r.id)) return; news = true; rows.set(r.id, { id: r.id, kind: r.kind, data: r.data, gone: r.gone, version: r.version }); });
          if (news) { cache.clear(); } remember(); say(dirty.size ? 'waiting' : 'saved'); if (news) tell('data'); if (dirty.size) push(); return true;
        } catch (e) { say(e.code === 'offline' ? 'offline' : e.code === 'signin' ? 'signin' : 'trouble'); throw e; }
      },
      push, settled: () => busy || Promise.resolve(),
      async keep(id, blob) { await box('readwrite', s => s.put(blob, NS + id)); },
      /* Gone for good, from the bin only. */
      async erase(id) { const r = rows.get(id); if (!r || !r.gone) return; if (base) { if (dirty.has(id)) await push(); await base.run('owner_erase', { p_id: id }); if (r.kind === 'file') await base.dropFile(r.data.path || id).catch(() => 0); } rows.delete(id); dirty.delete(id); server.delete(id); box('readwrite', s => s.delete(NS + id)); cache.clear(); remember(); },
      async upload(file, name) { const id = A.id(), path = id; await box('readwrite', s => s.put(file, NS + id)); T.put('file', { name: name || file.name, type: file.type, size: file.size, path, sent: !base }, id); if (base) sendFile(id); return id; },
      async blob(id) { const f = T.get(id); if (!f) throw fail('none'); const here = await box('readonly', s => s.get(NS + id)); if (here) return here; if (!base) throw fail('none'); const b = await base.getFile(f.path || id); if (b.size < 4e6) box('readwrite', s => s.put(b, NS + id)); return b; },
      async picture(id) { if (!pics.has(id)) pics.set(id, URL.createObjectURL(await T.blob(id))); return pics.get(id); }
    };
    const pics = new Map();
    function touch(id) { if (!base) return; const r = rows.get(id); if (!dirty.has(id)) { dirty.add(id); if (r && r.version) server.set(id, r.data); } }
    function done() { cache.clear(); remember(); tell('data'); if (base) { say('waiting'); push(); } }
    async function sendFile(id) { try { const b = await box('readonly', s => s.get(NS + id)); if (!b) return; await base.putFile(T.get(id).path, b); T.change(id, f => { f.sent = true; }); } catch (e) { if (e.code === 413) { T.del(id); tell('bigfile'); } say(e.code === 'offline' ? 'offline' : 'trouble'); } }
    function push() {
      if (!base) return Promise.resolve(); if (busy) { again = true; return busy; }
      busy = (async () => {
        say('saving');
        try {
          do { again = false;
            const fresh = [...dirty].filter(i => rows.has(i) && !rows.get(i).version);
            for (let i = 0; i < fresh.length; i += 50) { /* new ones, in groups */
              const ids = fresh.slice(i, i + 50), sent = new Map(ids.map(x => [x, rows.get(x)])), got = new Map((await base.add(ids.map(x => { const r = sent.get(x); return { id: r.id, kind: r.kind, data: r.data, gone: r.gone }; }))).map(r => [r.id, r]));
              for (const id of ids) { let r = got.get(id), mine = rows.get(id); if (!r) { r = await base.one(id); if (!r) throw fail('trouble'); if (JSON.stringify(r.data) !== JSON.stringify(sent.get(id).data)) { server.set(id, sent.get(id).data); rows.set(id, Object.assign({}, mine, { version: r.version })); continue; } } settle(id, sent.get(id), r); }
            }
            for (const id of [...dirty]) { const r = rows.get(id); if (!r) { dirty.delete(id); continue; } if (!r.version) continue; const sent = r, ok = await base.change(id, r.version, r.data, r.gone); if (ok) { settle(id, sent, ok); continue; }
              const theirs = await base.one(id); if (!theirs) { rows.set(id, Object.assign({}, r, { version: 0 })); again = true; continue; } /* deleted for good elsewhere, but changed here: keep it */ await join(id, theirs); again = true; }
          } while (again || [...dirty].length);
          remember(); say('saved'); T.all('file').forEach(f => { if (!f.sent) sendFile(f.id); });
        } catch (e) { remember(); say(e.code === 'offline' ? 'offline' : e.code === 'signin' ? 'signin' : e.code === 'held' ? 'held' : 'trouble'); if (!['offline', 'signin', 'held'].includes(e.code)) tell('error', e); }
      })().finally(() => { busy = null; });
      return busy;
    }
    /* The database took it. If it was changed again meanwhile, that newer change is still to send. */
    function settle(id, sent, got) { const now = rows.get(id); if (now === sent) { dirty.delete(id); server.delete(id); rows.set(id, { id, kind: got.kind, data: got.data, gone: got.gone, version: got.version }); } else { server.set(id, got.data); rows.set(id, Object.assign({}, now, { version: got.version })); again = true; } cache.clear(); if (!mark || got.changed > mark) { /* the next look still starts before this one, so nothing is missed */ } }
    /* Someone else changed the same record: put both sets of changes together, or ask. */
    async function join(id, theirs) {
      const mine = rows.get(id), was = server.get(id); let data;
      if (mine.gone || theirs.gone) data = mine.gone ? theirs.data : mine.data;
      else try { data = TD.merge(was, mine.data, theirs.data); } catch (e) { if (asking) throw fail('held'); asking = true; try { data = await new Promise(done => tell('clash', { mine: view(mine), theirs: Object.assign({}, theirs.data, { id }), kind: mine.kind, pick: x => { if (x === 'mine') done(mine.data); else if (x === 'theirs') done(theirs.data); } })); } finally { asking = false; } }
      server.set(id, theirs.data); rows.set(id, Object.assign({}, mine, { data, gone: mine.gone && theirs.gone ? true : mine.gone, version: theirs.version })); cache.clear(); tell('data');
    }
    return T;
  };
  /* The two values that may be public: the project's address and its publishable key. A secret key is never kept. */
  A.checkConn = function (url, key) {
    const m = /^https:\/\/([a-z0-9]{6,40})\.supabase\.co/.exec(String(url).trim()), k = String(key).trim();
    if (!m) return { bad: 'The project address looks like https://….supabase.co' };
    if (/^sb_secret_/.test(k)) return { bad: 'That is the secret key. Never paste it anywhere. Use the publishable key.', secret: true };
    if (!/^sb_publishable_\w+/.test(k)) { try { const r = JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; if (r !== 'anon') return { bad: 'That is a secret key. Never paste it anywhere. Use the publishable key.', secret: true }; } catch (e) { return { bad: 'That doesn’t look like the publishable key. It starts with sb_publishable_.' }; } }
    return { url: m[0], key: k };
  };
})(typeof window !== 'undefined' ? window : globalThis);
