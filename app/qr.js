/* Makes a QR code (byte mode, medium error correction, versions 1 to 10) for a shop page's address. */
(function (root) {
  'use strict';
  const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BL = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5], ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const raw = v => { let n = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36; } return n; };
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  const gen = n => { const r = new Array(n).fill(0); r[n - 1] = 1; let q = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { r[j] = mul(r[j], q); if (j + 1 < n) r[j] ^= r[j + 1]; } q = mul(q, 2); } return r; };
  const rest = (d, g) => { const r = new Array(g.length).fill(0); d.forEach(b => { const f = b ^ r.shift(); r.push(0); g.forEach((c, i) => { r[i] ^= mul(c, f); }); }); return r; };
  root.APP.qr = function (text) {
    const data = Array.from(new TextEncoder().encode(text)); let v = 1, cap;
    for (; v <= 10; v++) { cap = Math.floor(raw(v) / 8) - EC[v] * BL[v]; if (4 + (v < 10 ? 8 : 16) + data.length * 8 <= cap * 8) break; }
    if (v > 10) throw new Error('too long');
    const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
    put(4, 4); put(data.length, v < 10 ? 8 : 16); data.forEach(b => put(b, 8)); put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap * 8; p ^= 0xEC ^ 0x11) put(p, 8);
    const words = []; bits.forEach((b, i) => { words[i >>> 3] = (words[i >>> 3] || 0) | b << (7 - (i & 7)); });
    const nb = BL[v], total = Math.floor(raw(v) / 8), shortN = nb - total % nb, shortLen = Math.floor(total / nb), g = gen(EC[v]), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = words.slice(k, k + shortLen - EC[v] + (i < shortN ? 0 : 1)); k += d.length; const e = rest(d, g); if (i < shortN) d.push(null); blocks.push(d.concat(e)); }
    const all = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach(b => { if (b[i] !== null) all.push(b[i]); });
    const size = v * 4 + 17, m = Array.from({ length: size }, () => new Array(size).fill(false)), fixed = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, on) => { m[y][x] = on; fixed[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4); } });
    const al = ALIGN[v], last = al.length - 1; al.forEach((cy, i) => al.forEach((cx, j) => { if (i === 0 && j === 0 || i === 0 && j === last || i === last && j === 0) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const format = mask => { let d = mask, r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = (d << 10 | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1; /* medium level is 00 */
      for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true); };
    format(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const on = ((b >>> i) & 1) === 1, a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, on); set(c, a, on); } }
    let i = 0; for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) { const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert; if (!fixed[y][x] && i < all.length * 8) { m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; } } }
    const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
    const flip = k => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASK[k](x, y) === 0) m[y][x] = !m[y][x]; };
    const score = () => { let p = 0, dark = 0; const line = get => { let run = 0, prev = null, s = ''; for (let a = 0; a < size; a++) { const b = get(a); s += b ? 1 : 0; if (b === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { run = 1; prev = b; } } for (let a = 0; a + 11 <= size; a++) { const q = s.substr(a, 11); if (q === '10111010000' || q === '00001011101') p += 40; } };
      for (let y = 0; y < size; y++) line(x => m[y][x]); for (let x = 0; x < size; x++) line(y => m[y][x]);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { if (m[y][x]) dark++; if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3; } return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10; };
    let best = 0, low = Infinity; for (let k = 0; k < 8; k++) { flip(k); format(k); const s = score(); if (s < low) { low = s; best = k; } flip(k); } flip(best); format(best); return m;
  };
  /* One path, four squares of empty edge, ready to put on a front plate. */
  root.APP.qrSvg = function (text) { const m = root.APP.qr(text), n = m.length + 8; let d = ''; m.forEach((r, y) => r.forEach((on, x) => { if (on) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; })); return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h' + n + 'v' + n + 'H0z"/><path d="' + d + '"/></svg>'; };
})(typeof window !== 'undefined' ? window : globalThis);
