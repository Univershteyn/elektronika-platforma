/* Sertifikat QR skaneri: faqat öqituvçi panelidan oçiladi (teach.js, «Sertifikat» bölimi).
   Brauzerning öz öquvçisi bölsa (Android Chrome) — öşa, bölmasa (iPhone, kompyuter) — şu fayldagi öquvçi işlaydi.
   Taşqi kutubxona yöq, rasm heç qayerga yuborilmaydi: kadr telefonning özida öqiladi.
   QR jadvallari umumiy.js dan olinadi (sertifikat QR i M darajada yaratiladi). */
(function (root) {
  "use strict";
  const P = root.ELAB_UMUMIY.qrParts;

  /* ───────── xatolarni tuzatiş (Rid–Solomon, GF(256)) ───────── */
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  const evalAt = (p, x) => { let y = 0; for (let i = p.length - 1; i >= 0; i--) y = mul(y, x) ^ p[i]; return y; }; /* p[i] — x^i koeffitsienti */
  function rsFix(block, necc) {
    const n = block.length, syn = [];
    let bad = false;
    for (let i = 0; i < necc; i++) { let s = 0; for (let j = 0; j < n; j++) s = mul(s, EXP[i]) ^ block[j]; syn.push(s); if (s) bad = true; }
    if (!bad) return block;
    let C = [1], B = [1], L = 0, m = 1, b = 1;
    for (let k = 0; k < necc; k++) {
      let d = syn[k];
      for (let i = 1; i <= L; i++) d ^= mul(C[i] || 0, syn[k - i]);
      if (!d) { m++; continue; }
      const q = EXP[(LOG[d] + 255 - LOG[b]) % 255], T = C.slice();
      for (let i = 0; i < B.length; i++) C[i + m] = (C[i + m] || 0) ^ mul(q, B[i]);
      for (let i = 0; i < C.length; i++) C[i] = C[i] || 0;
      if (2 * L <= k) { L = k + 1 - L; B = T; b = d; m = 1; } else m++;
    }
    while (C.length && !C[C.length - 1]) C.pop();
    if (C.length - 1 !== L || L * 2 > necc) return null;
    const om = [];
    for (let i = 0; i < necc; i++) { let s = 0; for (let j = 0; j <= Math.min(i, L); j++) s ^= mul(C[j], syn[i - j]); om.push(s); }
    const out = block.slice();
    let found = 0;
    for (let pos = 0; pos < n; pos++) {
      const xi = EXP[(255 - pos) % 255];
      if (evalAt(C, xi)) continue;
      found++;
      let der = 0;
      for (let i = 1; i < C.length; i += 2) der ^= mul(C[i], EXP[(LOG[xi] * (i - 1)) % 255]);
      if (!der) return null;
      const num = evalAt(om, xi);
      out[n - 1 - pos] ^= num ? EXP[(LOG[num] + 255 - LOG[der] + pos) % 255] : 0;
    }
    if (found !== L) return null;
    for (let i = 0; i < necc; i++) { let s = 0; for (let j = 0; j < n; j++) s = mul(s, EXP[i]) ^ out[j]; if (s) return null; }
    return out;
  }

  /* ───────── kataklar jadvali → matn ───────── */
  const FMT = [];
  for (let mask = 0; mask < 8; mask++) { let rem = mask; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537); FMT.push(((mask << 10) | rem) ^ 0x5412); }
  const ones = x => { let n = 0; while (x) { n += x & 1; x >>>= 1; } return n; };
  const fnCache = {};
  function readModules(M) {
    const n = M.length, ver = (n - 17) / 4;
    let a = 0, b = 0;
    const A = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
    for (let i = 0; i < 15; i++) {
      if (M[A[i][1]][A[i][0]]) a |= 1 << i;
      if (i < 8 ? M[8][n - 1 - i] : M[n - 15 + i][8]) b |= 1 << i;
    }
    let mask = -1, best = 4;
    FMT.forEach((f, k) => { const d = Math.min(ones(f ^ a), ones(f ^ b)); if (d < best) { best = d; mask = k; } });
    if (mask < 0) return null;
    let fn = fnCache[ver];
    if (!fn) { const g = P.blank(n); P.drawFunctions(g, ver); fn = fnCache[ver] = g.fn; }
    const total = Math.floor(P.rawModules(ver) / 8), cw = new Array(total).fill(0);
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < n; v++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - v : v;
        if (fn[y][x] || i >= total * 8) continue;
        if (!!M[y][x] !== P.maskBit(mask, x, y)) cw[i >> 3] |= 128 >> (i & 7);
        i++;
      }
    }
    const nb = P.BLK_M[ver], ne = P.ECC_M[ver], short = nb - total % nb, len = Math.floor(total / nb), blocks = Array.from({ length: nb }, () => []);
    let k = 0;
    for (let c = 0; c <= len - ne; c++) for (let j = 0; j < nb; j++) if (c < len - ne || j >= short) blocks[j].push(cw[k++]);
    for (let c = 0; c < ne; c++) for (let j = 0; j < nb; j++) blocks[j].push(cw[k++]);
    const data = [];
    for (const bl of blocks) { const ok = rsFix(bl, ne); if (!ok) return null; for (let c = 0; c < ok.length - ne; c++) data.push(ok[c]); }
    let p = 0;
    const take = z => { let v = 0; for (let q = 0; q < z; q++, p++) v = (v << 1) | ((data[p >> 3] >> (7 - (p & 7))) & 1); return v; };
    const bytes = [];
    while (p + 4 <= data.length * 8) {
      const mode = take(4);
      if (mode === 0) break;
      if (mode !== 4) return null;
      const c = take(ver < 10 ? 8 : 16);
      if (p + c * 8 > data.length * 8) return null;
      for (let q = 0; q < c; q++) bytes.push(take(8));
    }
    if (!bytes.length) return null;
    try { return decodeURIComponent(bytes.map(x => "%" + x.toString(16).padStart(2, "0")).join("")); } catch (e) { return String.fromCharCode.apply(null, bytes); }
  }

  /* ───────── kadrdan QR ni topiş ───────── */
  function toGray(img) {
    const d = img.data, n = img.width * img.height, g = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    return g;
  }
  /* mahalliy örtaçaga nisbatan qora-oq: soya va notekis yoruğlik xalaqit bermaydi */
  function toBits(g, w, h, win, k) {
    const I = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h), r = Math.max(4, win >> 1);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
        if (g[y * w + x] * (x1 - x0) * (y1 - y0) < s * k) out[y * w + x] = 1;
      }
    }
    return out;
  }
  function ratioOk(r) {
    const t = r[0] + r[1] + r[2] + r[3] + r[4];
    if (t < 7) return 0;
    const m = t / 7, v = m * 0.62 + 0.3;
    return Math.abs(r[0] - m) < v && Math.abs(r[1] - m) < v && Math.abs(r[2] - 3 * m) < 3 * v * 0.75 && Math.abs(r[3] - m) < v && Math.abs(r[4] - m) < v ? t : 0;
  }
  /* markazdan ikki tomonga: qora 3 — oq 1 — qora 1 */
  function cross(B, w, h, x, y, dx, dy, max) {
    const at = (i, j) => i >= 0 && j >= 0 && i < w && j < h ? B[j * w + i] : -1;
    if (at(x, y) !== 1) return null;
    const side = s => { const r = [0, 0, 0]; let i = x, j = y; for (let k = 0; k < 3; k++) { const c = k === 1 ? 0 : 1; while (at(i, j) === c) { r[k]++; i += dx * s; j += dy * s; if (r[k] > max) return null; } } return r; };
    const a = side(-1), b = side(1);
    if (!a || !b) return null;
    const t = ratioOk([a[2], a[1], a[0] + b[0] - 1, b[1], b[2]]);
    return t ? { t: t, c: (b[0] - a[0]) / 2 } : null;
  }
  function finders(B, w, h) {
    const list = [];
    for (let y = 0; y < h; y++) {
      const r = [0, 0, 0, 0, 0];
      let c = 0;
      for (let x = 0; x <= w; x++) {
        const v = x < w ? B[y * w + x] : -1;
        if (v === c) { r[4]++; continue; }
        if (c === 1) {
          const t = ratioOk(r);
          if (t) {
            const cx = Math.round(x - r[4] - r[3] - r[2] / 2 - 0.5), V = cross(B, w, h, cx, y, 0, 1, t);
            if (V && Math.abs(V.t - t) < 0.55 * Math.max(t, V.t)) {
              const cy = Math.round(y + V.c), H = cross(B, w, h, cx, cy, 1, 0, t * 1.5);
              if (H) {
                const px = cx + H.c, py = y + V.c, m = (H.t + V.t) / 14, hit = list.find(q => Math.abs(q.x - px) < m * 2 && Math.abs(q.y - py) < m * 2);
                if (hit) { hit.x = (hit.x * hit.n + px) / (hit.n + 1); hit.y = (hit.y * hit.n + py) / (hit.n + 1); hit.m = (hit.m * hit.n + m) / (hit.n + 1); hit.n++; }
                else list.push({ x: px, y: py, m: m, n: 1 });
              }
            }
          }
        }
        r.shift(); r.push(1); c = v;
      }
    }
    return list;
  }
  function triples(list) {
    const L = list.slice().sort((a, b) => b.n - a.n).slice(0, 14), out = [], D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) for (let k = j + 1; k < L.length; k++) {
      const s = [[L[i], D(L[j], L[k])], [L[j], D(L[i], L[k])], [L[k], D(L[i], L[j])]].sort((a, b) => b[1] - a[1]);
      const ms = [L[i].m, L[j].m, L[k].m], mr = Math.max.apply(null, ms) / Math.min.apply(null, ms), a = s[1][1], b = s[2][1], hyp = s[0][1] / Math.hypot(a, b);
      if (mr > 1.9 || b < 10 * Math.min.apply(null, ms) || a / b > 1.8 || hyp < 0.75 || hyp > 1.3) continue;
      const tl = s[0][0];
      let tr = s[1][0], bl = s[2][0];
      if ((tr.x - tl.x) * (bl.y - tl.y) - (tr.y - tl.y) * (bl.x - tl.x) < 0) { const q = tr; tr = bl; bl = q; }
      out.push({ tl: tl, tr: tr, bl: bl, e: (mr - 1) + (a / b - 1) + Math.abs(hyp - 1) * 2 - Math.min(L[i].n, L[j].n, L[k].n) * 0.01 });
    }
    return out.sort((a, b) => a.e - b.e).slice(0, 5);
  }
  /* uch burçak orasidagi yönalişda katak ölçami */
  function modSize(B, w, h, a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
    let c = 1, k = 0;
    for (let s = 0; s < d; s += 0.5) {
      const x = Math.round(a.x + ux * s), y = Math.round(a.y + uy * s);
      if (x < 0 || y < 0 || x >= w || y >= h) return 0;
      if (B[y * w + x] !== c) { c = 1 - c; if (++k === 3) return s / 3.5; }
    }
    return 0;
  }
  function homography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) { const x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
    for (let i = 0; i < 8; i++) {
      let p = i;
      for (let j = i + 1; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      if (Math.abs(A[p][i]) < 1e-9) return null;
      const q = A[i]; A[i] = A[p]; A[p] = q;
      for (let j = 0; j < 8; j++) if (j !== i) { const f = A[j][i] / A[i][i]; if (f) for (let k = i; k < 9; k++) A[j][k] -= f * A[i][k]; }
    }
    const H = A.map((r, i) => r[8] / r[i]);
    return (x, y) => { const z = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };
  }
  function alignAt(B, w, h, t, n) {
    const ex = [(t.tr.x - t.tl.x) / (n - 7), (t.tr.y - t.tl.y) / (n - 7)], ey = [(t.bl.x - t.tl.x) / (n - 7), (t.bl.y - t.tl.y) / (n - 7)], c = n - 10;
    const X = t.tl.x + ex[0] * c + ey[0] * c, Y = t.tl.y + ex[1] * c + ey[1] * c, R = Math.min(9, 4 + n / 12);
    let best = 20.5, sx = 0, sy = 0, cnt = 0;
    for (let i = -R; i <= R; i += 0.34) for (let j = -R; j <= R; j += 0.34) {
      const x = X + ex[0] * i + ey[0] * j, y = Y + ex[1] * i + ey[1] * j;
      let s = 0;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const px = Math.round(x + ex[0] * a + ey[0] * b), py = Math.round(y + ex[1] * a + ey[1] * b), v = px >= 0 && py >= 0 && px < w && py < h ? B[py * w + px] : 0;
        if (v === (Math.max(Math.abs(a), Math.abs(b)) !== 1 ? 1 : 0)) s++;
      }
      s -= Math.hypot(i, j) * 0.12;
      if (s > best + 0.6) { best = s; sx = x; sy = y; cnt = 1; } else if (s > best - 0.6 && cnt && Math.hypot(x - sx / cnt, y - sy / cnt) < Math.hypot(ex[0], ex[1]) * 1.2) { sx += x; sy += y; cnt++; if (s > best) best = s; }
    }
    return cnt ? [sx / cnt, sy / cnt] : null;
  }
  function sample(B, w, h, f, n, m) {
    const M = [], o = Math.max(1, Math.round(m * 0.2));
    for (let y = 0; y < n; y++) {
      const r = [];
      for (let x = 0; x < n; x++) {
        const p = f(x + 0.5, y + 0.5), i = Math.round(p[0]), j = Math.round(p[1]);
        if (!(i >= 0 && j >= 0 && i < w && j < h)) return null;
        let s = B[j * w + i] * 2;
        if (m >= 2.5) { if (i >= o) s += B[j * w + i - o]; if (i + o < w) s += B[j * w + i + o]; if (j >= o) s += B[(j - o) * w + i]; if (j + o < h) s += B[(j + o) * w + i]; r.push(s >= 3.5 ? 1 : 0); } else r.push(s ? 1 : 0);
      }
      M.push(r);
    }
    return M;
  }
  function tryBits(B, w, h) {
    for (const t of triples(finders(B, w, h))) {
      const q = [modSize(B, w, h, t.tl, t.tr), modSize(B, w, h, t.tr, t.tl), modSize(B, w, h, t.tl, t.bl), modSize(B, w, h, t.bl, t.tl)];
      if (!q[0] || !q[1] || !q[2] || !q[3]) continue;
      const dx = Math.hypot(t.tr.x - t.tl.x, t.tr.y - t.tl.y), dy = Math.hypot(t.bl.x - t.tl.x, t.bl.y - t.tl.y), m = (q[0] + q[1] + q[2] + q[3]) / 4;
      const est = ((dx / ((q[0] + q[1]) / 2) + dy / ((q[2] + q[3]) / 2)) / 2 + 7 - 17) / 4, v0 = Math.round(est);
      for (const v of [v0, est > v0 ? v0 + 1 : v0 - 1, est > v0 ? v0 - 1 : v0 + 1, v0 + 2, v0 - 2]) {
        if (v < 1 || v > 40) continue;
        const n = 17 + 4 * v, al = v > 1 ? alignAt(B, w, h, t, n) : null, src = [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5]], dst = [[t.tl.x, t.tl.y], [t.tr.x, t.tr.y], [t.bl.x, t.bl.y]];
        for (const br of [al && [[n - 6.5, n - 6.5], al], [[n - 3.5, n - 3.5], [t.tr.x + t.bl.x - t.tl.x, t.tr.y + t.bl.y - t.tl.y]]]) {
          if (!br) continue;
          const f = homography(src.concat([br[0]]), dst.concat([br[1]])), M = f && sample(B, w, h, f, n, m), s = M && readModules(M);
          if (s) return s;
        }
      }
    }
    return "";
  }
  /** Kadr (ImageData) → QR matni, topilmasa "". turn — ketma-ket kadrlarda har xil sozlama sinaladi. */
  function decode(img, turn) {
    const w = img.width, h = img.height, g = toGray(img), S = Math.min(w, h), set = [[S / 8, 0.88], [S / 5, 0.92], [S / 14, 0.9]];
    for (const c of turn == null ? set : [set[turn % set.length]]) { const s = tryBits(toBits(g, w, h, Math.round(c[0]), c[1]), w, h); if (s) return s; }
    return "";
  }

  /* ───────── kamera oynasi ───────── */
  const WHY = {
    yoq: "Bu brauzerda kamera oçilmaydi. Saytni telefonning Chrome yoki Safari brauzerida oçing yoki pastdagi tugma bilan sertifikatni suratga oling.",
    ruxsat: "Kameraga ruxsat berilmadi. Brauzer sözlamasida şu sayt uçun kamerani yoqing yoki pastdagi tugma bilan sertifikatni suratga oling.",
    qurilma: "Bu qurilmada kamera topilmadi. Telefonda saytga şu Gmail bilan kirib, «Öqituvçi → Sertifikat» bölimini oçing.",
    band: "Kamera boşqa dasturda oçiq. Uni yopib, qaytadan urinib köring."
  };
  let live = null;
  function close() {
    if (!live) return;
    const L = live;
    live = null;
    clearTimeout(L.timer);
    if (L.stream) L.stream.getTracks().forEach(t => t.stop());
    document.removeEventListener("visibilitychange", L.hide);
    L.el.remove();
  }
  async function fromPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = new Image();
      await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = url; });
      for (const size of [900, 1500, 560]) {
        const k = Math.min(1, size / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        const x = c.getContext("2d");
        x.drawImage(im, 0, 0, c.width, c.height);
        const s = decode(x.getImageData(0, 0, c.width, c.height));
        if (s) return s;
      }
      return "";
    } finally { URL.revokeObjectURL(url); }
  }
  /** host — öqituvçi oynasi; accept(matn) — bu bizning QR mi; done(matn) — topildi, kamera yopildi. */
  async function open(host, accept, done) {
    close();
    const el = document.createElement("div");
    el.className = "skan";
    el.innerHTML = `<style>.skan{position:fixed;inset:0;z-index:50;background:#020617;color:#e2e8f0;display:flex;flex-direction:column}.skan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.skan-top,.skan-bot{position:relative;z-index:2;background:rgba(2,6,23,.78);padding:12px 16px}.skan-top{display:flex;align-items:center;justify-content:space-between;gap:10px}.skan-mid{position:relative;z-index:1;flex:1;display:flex;align-items:center;justify-content:center;min-height:0}.skan-fr{width:min(72vw,52vh);aspect-ratio:1;border-radius:18px;box-shadow:0 0 0 3px #d4a348,0 0 0 200vmax rgba(2,6,23,.45)}.skan-bot{text-align:center;padding-bottom:calc(14px + env(safe-area-inset-bottom))}.skan-bot p{margin:0 0 10px;font-size:15px;line-height:1.4}.skan-bot p.bad{color:#fca5a5}.skan label{display:inline-block;padding:10px 16px;border-radius:8px;background:#334155;color:#e2e8f0;font-size:14px;cursor:pointer;margin:0}</style>
      <video playsinline muted autoplay></video>
      <div class="skan-top"><b>Sertifikatni skanerlaş</b><button type="button" class="sec" data-x>Yopiş</button></div>
      <div class="skan-mid"><div class="skan-fr"></div></div>
      <div class="skan-bot"><p role="status">Kamera oçilmoqda…</p><label>Suratga olib öqiş<input type="file" accept="image/*" capture="environment" hidden></label></div>`;
    host.appendChild(el);
    const L = live = { el: el, stream: null, timer: 0, hide: null }, v = el.querySelector("video"), msg = el.querySelector("p"), frame = el.querySelector(".skan-fr");
    const say = (t, bad) => { msg.textContent = t; msg.className = bad ? "bad" : ""; };
    const HINT = "Sertifikatdagi QR kodni ramka içiga tuting.";
    let alien = 0;
    const got = s => {
      if (live !== L || !s) return false;
      if (!accept(s)) { alien = Date.now(); say("Bu QR kod sertifikatniki emas.", true); return false; }
      try { if (navigator.vibrate) navigator.vibrate(90); } catch (e) { }
      close();
      done(s);
      return true;
    };
    el.querySelector("[data-x]").onclick = close;
    L.hide = () => { if (document.visibilityState === "hidden" && !L.photo) close(); };
    /* telefonning öz kamerasi oçiladi: jonli kamera boşatiladi, oyna esa yopilmaydi */
    el.querySelector("input").onclick = () => { L.photo = true; clearTimeout(L.timer); if (L.stream) L.stream.getTracks().forEach(t => t.stop()); L.stream = null; v.srcObject = null; say("Sertifikatni yaqinroqdan, soyasiz suratga oling."); };
    el.querySelector("input").onchange = async ev => {
      const f = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (!f) return;
      say("Surat öqilmoqda…");
      let s = "";
      try { s = await fromPhoto(f); } catch (e) { console.warn(e); }
      if (live === L && !s) say("Suratda QR kod topilmadi. Yaqinroqdan, soyasiz va qiyşaytirmay suratga oling.", true);
      else got(s);
    };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { say(WHY.yoq, true); return; }
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (live !== L) { st.getTracks().forEach(t => t.stop()); return; }
      L.stream = st;
      v.srcObject = st;
      await v.play().catch(() => { });
    } catch (e) {
      if (live !== L) return;
      const n = e && e.name;
      say(n === "NotAllowedError" || n === "SecurityError" ? WHY.ruxsat : n === "NotReadableError" || n === "AbortError" ? WHY.band : n === "NotFoundError" || n === "OverconstrainedError" ? WHY.qurilma : WHY.yoq, true);
      return;
    }
    /* suratga oliş oynasi telefonda sahifani yaşiradi: bu quloq faqat jonli kamera uçun */
    document.addEventListener("visibilitychange", L.hide);
    say(HINT);
    let det = null;
    try { if ("BarcodeDetector" in window && (await window.BarcodeDetector.getSupportedFormats()).indexOf("qr_code") >= 0) det = new window.BarcodeDetector({ formats: ["qr_code"] }); } catch (e) { det = null; }
    const cv = document.createElement("canvas"), cx = cv.getContext("2d", { willReadFrequently: true });
    let turn = 0;
    const tick = async () => {
      if (live !== L || L.photo) return;
      const t0 = Date.now();
      try {
        if (v.videoWidth) {
          if (det) { const r = await det.detect(v); if (live !== L || r.some(q => got(q.rawValue))) return; }
          /* ekrandagi ramka va uning atrofi (1,5 baravar) kadrning qaysi joyiga töğri keladi */
          const b = v.getBoundingClientRect(), f = frame.getBoundingClientRect(), k = Math.max(b.width / v.videoWidth, b.height / v.videoHeight) || 1;
          const side = Math.min(v.videoWidth, v.videoHeight, (turn % 4 === 3 ? 3 : 1.5) * f.width / k), mx = v.videoWidth / 2 + (f.left + f.width / 2 - b.left - b.width / 2) / k, my = v.videoHeight / 2 + (f.top + f.height / 2 - b.top - b.height / 2) / k;
          const sx = Math.max(0, Math.min(v.videoWidth - side, mx - side / 2)), sy = Math.max(0, Math.min(v.videoHeight - side, my - side / 2)), px = Math.round(Math.min(720, side));
          cv.width = cv.height = px;
          cx.drawImage(v, sx, sy, side, side, 0, 0, px, px);
          if (got(decode(cx.getImageData(0, 0, px, px), turn++))) return;
        }
      } catch (e) { console.warn(e); }
      if (live !== L || L.photo) return;
      if (alien && Date.now() - alien > 2500) { alien = 0; say(HINT); }
      L.timer = setTimeout(tick, Math.max(60, 140 - (Date.now() - t0)));
    };
    tick();
  }

  root.ELAB_SKANER = { open: open, close: close, decode: decode, fromPhoto: fromPhoto };
})(typeof globalThis !== "undefined" ? globalThis : window);
