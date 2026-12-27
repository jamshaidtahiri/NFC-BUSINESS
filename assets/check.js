/* check.html: can this browser lock, open, remember and reach GitHub? */
(async function () {
  'use strict';
  const TD = window.TD, out = document.getElementById('out'), where = TD.whereAmI(location);
  async function test(name, fn) {
    const li = document.createElement('li'); li.textContent = name + ': checking…'; out.append(li);
    const t = performance.now(); let r;
    try { r = await fn(); } catch (e) { r = 'problem (' + (e && (e.message || e.name)) + ')'; }
    li.textContent = name + ': ' + (r || 'works') + ', ' + Math.round(performance.now() - t) + ' ms';
  }
  const made = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(36)).join('-');
  await test('Lock and open again', async () => {
    const k = await TD.makeKey(made), file = await TD.pack({ word: 'Dukaan دکان' }, k), j = JSON.parse(file);
    if (file.includes('Dukaan')) return 'problem (not locked)';
    const again = await TD.makeKey(made, j.kdf.salt, j.kdf.iterations);
    if ((await TD.unseal(again, j)).word !== 'Dukaan دکان') return 'problem (came back different)';
  });
  await test('Refuse a wrong password', async () => {
    const k = await TD.makeKey(made), j = JSON.parse(await TD.pack({ a: 1 }, k)), bad = await TD.makeKey(made + 'x', j.kdf.salt, j.kdf.iterations);
    try { await TD.unseal(bad, j); } catch (e) { return ''; } return 'problem (it opened)';
  });
  await test('Lock a file', async () => {
    const f = await TD.sealFile(new Uint8Array([1, 2, 3])); if ((await TD.openFile(f.key, f.blob)).join() !== '1,2,3') return 'problem (came back different)';
  });
  await test('Keep unsaved changes', async () => {
    localStorage.setItem('tapdukaan:check', 'x'.repeat(1.5e6)); const ok = localStorage.getItem('tapdukaan:check').length === 1.5e6; localStorage.removeItem('tapdukaan:check'); if (!ok) return 'problem';
    await new Promise((y, n) => { const o = indexedDB.open('tapdukaan-check', 1); o.onupgradeneeded = () => o.result.createObjectStore('a'); o.onerror = () => n(o.error);
      o.onsuccess = () => { const t = o.result.transaction('a', 'readwrite'); t.objectStore('a').put(new Uint8Array(1e6), 'b'); t.oncomplete = () => { o.result.close(); indexedDB.deleteDatabase('tapdukaan-check'); y(); }; t.onerror = () => n(t.error); }; });
  });
  if (where) await test('Reach GitHub', async () => { const r = await TD.GitHub(where, () => null).read(); return 'works, the saved file is ' + JSON.parse(r.text).format; });
  document.querySelector('h1').textContent = /problem/.test(out.textContent) ? 'This device has a problem' : 'This device is fine';
})();
