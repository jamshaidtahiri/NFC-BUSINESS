/* check.html: can this browser open files, remember changes and reach GitHub? */
(async function () {
  'use strict';
  const TD = window.TD, out = document.getElementById('out'), where = TD.whereAmI(location);
  async function test(name, fn) {
    const li = document.createElement('li'); li.textContent = name + ': checking…'; out.append(li);
    const t = performance.now(); let r;
    try { r = await fn(); } catch (e) { r = 'problem (' + (e && (e.message || e.name)) + ')'; }
    li.textContent = name + ': ' + (r || 'works') + ', ' + Math.round(performance.now() - t) + ' ms';
  }
  await test('Pack and open a file', async () => {
    const f = await TD.sealFile(new Uint8Array([1, 2, 3])); if ((await TD.openFile(f.key, f.blob)).join() !== '1,2,3') return 'problem (came back different)';
  });
  await test('Keep unsaved changes', async () => {
    localStorage.setItem('tapdukaan:check', 'x'.repeat(1.5e6)); const ok = localStorage.getItem('tapdukaan:check').length === 1.5e6; localStorage.removeItem('tapdukaan:check'); if (!ok) return 'problem';
    await new Promise((y, n) => { const o = indexedDB.open('tapdukaan-check', 1); o.onupgradeneeded = () => o.result.createObjectStore('a'); o.onerror = () => n(o.error);
      o.onsuccess = () => { const t = o.result.transaction('a', 'readwrite'); t.objectStore('a').put(new Uint8Array(1e6), 'b'); t.oncomplete = () => { o.result.close(); indexedDB.deleteDatabase('tapdukaan-check'); y(); }; t.onerror = () => n(t.error); }; });
  });
  if (where) await test('Reach GitHub', async () => { const r = await TD.GitHub(where, () => null).read(); return JSON.parse(r.text).format === 'open' ? 'works, and the page is open to everyone' : 'problem (the saved file is ' + JSON.parse(r.text).format + ')'; });
  document.querySelector('h1').textContent = /problem/.test(out.textContent) ? 'This device has a problem' : 'This device is fine';
})();
