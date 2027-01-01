/* SAYT VA ILOVA UCHUN UMUMIY QISM. Ikki nusxasi bor va ular baytma-bayt bir xil bo‘lishi shart:
     elektronika-platforma/laboratoriya/umumiy.js
     smartboard-electronics/src/lib/umumiy/umumiy.js
   (tests/umumiy.test.ts tekshiradi). Birini o‘zgartirsangiz, ikkinchisiga ham nusxalang.
   Ichida: bitta ish — bitta natija qoidasi, sertifikat raqami, QR kod va sertifikat dizayni. */
(function (root) {
  "use strict";

  /* ───────── bitta ish — bitta natija (jurnal skriptidagi mergeLab_ bilan bir xil) ───────── */
  const TRIES_MAX = 10;
  function labDone(lab) { return !!(lab && lab.done && lab.score != null && lab.score !== "" && isFinite(Number(lab.score))); }
  function labFrom(lab) { return lab && lab.source === "app" ? "ilova" : "sayt"; }
  function tryOf(lab) {
    const c = lab.cert, own = c && (typeof c === "string" || !c.t1 || Number(c.t1) === Number(lab.t1));
    const cert = own && (typeof c === "string" ? c : c.no);
    return { from: labFrom(lab), score: Number(lab.score), mark: Number(lab.gradeAuto || lab.gradePoint) || null, t0: Number(lab.t0) || null, t1: Number(lab.t1) || null, cert: cert || "" };
  }
  function certHist(prev, lab) {
    const seen = {}, out = [];
    const cur = lab.cert && (typeof lab.cert === "string" ? lab.cert : lab.cert.no);
    if (cur) seen[cur] = true;
    const add = c => {
      if (!c) return;
      if (typeof c === "string") c = { no: c };
      if (!c.no || seen[c.no]) return;
      seen[c.no] = true;
      out.push(c);
    };
    (Array.isArray(lab.certHist) ? lab.certHist : []).forEach(add);
    (Array.isArray(prev.certHist) ? prev.certHist : []).forEach(add);
    add(prev.cert);
    if (out.length) lab.certHist = out.slice(-10);
  }
  /** Jurnaldagi (prev) va yangi kelgan (next) natijadan qaysi biri qoladi. */
  function mergeLab(prev, next) {
    prev = prev || {};
    const had = labDone(prev), now = labDone(next);
    let tries = (Array.isArray(prev.tries) ? prev.tries : []).slice();
    const note = lab => {
      const x = tryOf(lab);
      tries = tries.filter(t => !(t && t.from === x.from && Number(t.t1) === Number(x.t1)));
      tries.push(x);
    };
    if (!now) {
      if (!had) { certHist(prev, next); if (tries.length) next.tries = tries; return { lab: next, kept: false }; }
      prev.redo = { from: labFrom(next), step: Number(next.step) || 1, at: Date.now() };
      return { lab: prev, kept: true };
    }
    if (had) note(prev);
    note(next);
    tries.sort((a, b) => Number(a.t1) - Number(b.t1));
    tries = tries.slice(-TRIES_MAX);
    const same = had && labFrom(prev) === labFrom(next) && Number(prev.t1) === Number(next.t1);
    const keep = had && !same && Number(next.score) < Number(prev.score);
    const win = keep ? prev : next, other = keep ? next : prev;
    certHist(other, win);
    win.tries = tries;
    delete win.redo;
    return { lab: win, kept: keep };
  }

  /* ───────── reyting (jurnal skriptidagi rankList_ bilan bir xil) ─────────
     O‘rtacha = baholar yig‘indisi / guruhda boshlangan ishlar soni. Topshirilmagan ish 0 bo‘lib kiradi,
     tekshirilmagan yozma ish hisobga kirmaydi. Hammasi teng bo‘lsa o‘rin bitta. */
  const GROUP_MIN = 3;
  function expectedWork(id) {
    const m = /^(lab|lecture)-(\d+)$/.exec(id);
    if (m) return Number(m[2]) >= 1 && Number(m[2]) <= (m[1] === "lab" ? 14 : 12);
    return id === "oraliq-yozma" || id === "yakuniy";
  }
  function groupKey(kurs, guruh) {
    const g = String(guruh || "").trim().toLowerCase().replace(/[-\s]*(guruh|группа|group)$/, "").trim();
    const k = String(kurs || "").trim().toLowerCase().replace(/[-\s]*(kurs|курс|course)$/, "").trim();
    return g ? k + "|" + g : "";
  }
  /** people: { sub, name, avatar, kurs, guruh, marks: {ish: baho}, pending: {ish: true}, scores: [] } */
  function rankList(people, members) {
    const groups = new Map();
    const group = x => {
      const key = groupKey(x.kurs, x.guruh);
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { key: key, subs: new Set(), works: new Set() }));
      return g;
    };
    (members || []).forEach(x => group(x).subs.add(x.sub));
    people.forEach(x => {
      const g = group(x);
      g.subs.add(x.sub);
      Object.keys(x.marks).forEach(id => { if (expectedWork(id)) g.works.add(id); });
    });
    const all = Array.from(groups.values());
    const full = g => g.key !== "" && g.subs.size >= GROUP_MIN;
    const big = all.filter(full);
    let most = new Set();
    (big.length ? big : all).forEach(g => { if (g.works.size > most.size) most = g.works; });
    const list = people.map(x => {
      const g = group(x), marks = Object.keys(x.marks).map(k => x.marks[k]);
      let expected = marks.length;
      (full(g) ? g.works : most).forEach(id => { if (!x.marks[id] && !(x.pending || {})[id]) expected++; });
      const sum = marks.reduce((a, b) => a + b, 0), sc = x.scores || [];
      return {
        sub: x.sub, name: x.name, avatar: x.avatar, kurs: x.kurs, guruh: x.guruh,
        avg: expected ? Math.round((sum / expected) * 100) / 100 : 0, count: marks.length, expected: expected,
        score: sc.length ? Math.round((sc.reduce((a, b) => a + b, 0) / sc.length) * 10) / 10 : 0, rank: 0
      };
    }).filter(x => x.count > 0)
      .sort((a, b) => b.avg - a.avg || b.count - a.count || b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    list.forEach((x, i) => {
      const p = list[i - 1];
      x.rank = p && p.avg === x.avg && p.count === x.count && p.score === x.score ? p.rank : i + 1;
    });
    return list;
  }

  /* ───────── bitta kirish ─────────
     Sayt laboratoriyasi va veb-ilova bitta manzilda turadi: birida kirilsa (yoki chiqilsa), ikkinchisida ham
     shunday bo‘ladi. Windows va Android ilovasining xotirasi alohida, u yerda bu ish bermaydi. */
  const SES = { sayt: "elektronika_google_v1", ilova: "smartboard_google_v1" };
  const other = from => from === "sayt" ? SES.ilova : SES.sayt;
  function readSes(key) { try { return JSON.parse(localStorage.getItem(key) || "null") || {}; } catch (e) { return {}; } }
  const ready = s => !!(s && s.account && s.account.sub && ((s.mode === "student" && s.student && s.student.code) || s.mode === "teacher"));
  /** Kirish, kodga ulanish yoki chiqishdan keyin chaqiriladi. */
  function shareSession(from, st) {
    try {
      const o = readSes(other(from));
      if (o.mode === "guest") return;
      if (!st || !st.account) {
        if (!o.account) return;
        o.account = null; o.mode = null; o.student = null; o.teacher = null; delete o.sync;
      } else {
        if (!ready(st)) return;
        if (!o.account || o.account.sub !== st.account.sub) { delete o.sync; o.student = null; o.teacher = null; }
        o.account = st.account;
        o.mode = st.mode;
        o.student = st.mode === "student" ? Object.assign({}, o.student, st.student) : null;
        o.teacher = st.teacher ? Object.assign({}, o.teacher, st.teacher) : st.mode === "teacher" ? o.teacher || null : null;
      }
      localStorage.setItem(other(from), JSON.stringify(o));
    } catch (e) { /* xotira yopiq — har biri o‘zicha ishlayveradi */ }
  }
  /** Sahifa ochilganda: bu yerda hisob yo‘q bo‘lsa, ikkinchisidagi olinadi. Qaytaradi: yangi qiymatlar yoki null. */
  function takeSession(from, own) {
    const o = readSes(other(from));
    if (!ready(o) || (own && own.mode === "guest")) return null;
    if (own && own.account && own.account.sub !== o.account.sub) return null;
    const mine = own && own.account ? own : {};
    const fresh = Number(o.account.tokenAt) > Number(mine.account && mine.account.tokenAt || 0);
    if (ready(mine)) return fresh ? { account: o.account } : null;
    return { account: fresh || !mine.account ? o.account : mine.account, mode: o.mode, student: o.student || null, teacher: o.teacher || null };
  }

  /* ───────── sertifikat raqami ───────── */
  function fnv(s) {
    let h = 2166136261 >>> 0;
    for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  }
  function hex8(n) { return (n >>> 0).toString(16).toUpperCase().padStart(8, "0"); }
  function hashIds(base) {
    const h1 = fnv(base), h2 = fnv("v|" + base + "|" + h1), h3 = fnv("w|" + h2);
    const B32 = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let v = "";
    for (let i = 0; i < 10; i++) v += B32[((i < 5 ? h2 >>> (i * 6) : h3 >>> ((i - 5) * 6)) & 31)];
    return { hex: hex8(h1), code: v.slice(0, 5) + "-" + v.slice(5) };
  }
  function clean(s) { return String(s == null ? "" : s).trim().replace(/\s+/g, " "); }
  const WORD = { 5: "a’lo", 4: "yaxşi", 3: "qoniqarli", 2: "qoniqarsiz" };
  function certIds(r) {
    return hashIds(["v3", r.k, r.sub || "mehmon", clean(r.name).toLowerCase(), clean(r.group), Number(r.lab), r.score, r.mark, r.t1].join("|"));
  }
  function certNo(r, ids) {
    const y = new Date(Number(r.t1)).getFullYear() || new Date().getFullYear();
    return "TerDPI-EL-" + y + "-" + r.k + String(r.lab).padStart(2, "0") + "-" + (ids || certIds(r)).hex;
  }
  const TITLES = ["Diodlarning işlaşini örganiş", "Bipolyar tranzistorning işlaşini örganiş", "Maydonli tranzistorning işlaşini örganiş", "Özgaruvçan tokni töğrilaş. Töğrilagiçlar", "Qarşiliklarda tuzilgan kuçaytirgiç (RC-kuçaytirgiç)", "Kuçaytirgiçlarda teskari boğlaniş", "Emitter qaytargiçi", "Elektron stabilizator", "Rezonans kuçaytirgiç", "Operatsion kuçaytirgiç", "RC-generator", "LC-generator", "Multivibrator", "Mantiqiy sxemalarni örganiş"];
  /** Jurnaldagi talaba (ism, familiya, kurs, guruh) → sertifikat va jurnalda bir xil yoziladigan ko‘rinish. */
  function person(p) {
    const k = clean(p && p.kurs), g = clean(p && p.guruh);
    return { name: clean((p && p.familiya || "") + " " + (p && p.ism || "")), group: [k && k + "-kurs", g && g + "-guruh"].filter(Boolean).join(", ") };
  }
  /** Bitta natijadan bitta sertifikat: qayerda yuklab olinsa ham raqami bir xil chiqadi. */
  function makeCert(x) {
    const t = clean(x.teacher);
    const r = {
      v: 3, k: x.k === "R" ? "R" : "M", name: clean(x.name), group: clean(x.group), sub: clean(x.sub),
      lab: Number(x.lab), title: TITLES[Number(x.lab) - 1] || clean(x.title).slice(0, 160),
      score: Number(x.score), mark: Number(x.mark), t1: Number(x.t1), from: x.from || "",
      /* jurnal egasi: ismi va gmaili uning Google hisobidan, sinf kodi bo‘yicha reestrdan olinadi */
      teacher: t.indexOf("@") < 0 ? t : "", teacherEmail: clean(x.teacherEmail) || (t.indexOf("@") > 0 ? t : "")
    };
    const ids = certIds(r);
    r.no = certNo(r, ids);
    r.code = ids.code;
    r.word = WORD[r.mark] || "";
    return r;
  }
  /* Raqam va tasdiqlash kodi bitta QR da. Ism va ball QR ga yozilmaydi: ular jurnaldan chiqadi, shuning uchun
     qog‘ozdagi ismni almashtirish yordam bermaydi. Qisqa bo‘lgani uchun QR siyrak va kamera tez o‘qiydi. */
  const VERIFY = "https://elektronika-tdpi.uz/laboratoriya/?s=";
  function verifyUrl(r) { return VERIFY + r.no + "." + r.code; }
  /** Jurnalda shu ishning yaxshiroq natijasi turgan bo‘lsa (boshqa urinish yoki ilova/sayt) — o‘shani qaytaradi. */
  function betterInJournal(got, local) {
    if (!got || !got.found || !got.done || !got.t1) return null;
    if (local && Number(got.t1) === Number(local.t1)) return null;
    if (local && local.score != null && Number(got.score) < Number(local.score)) return null;
    const ov = Number(got.gradeOverride), auto = Number(got.gradePoint), s = Number(got.score);
    return { score: s, mark: ov >= 2 && ov <= 5 ? ov : auto >= 2 && auto <= 5 ? auto : s >= 90 ? 5 : s >= 70 ? 4 : s >= 60 ? 3 : 2, t1: Number(got.t1), from: got.from || "" };
  }

  /* QR Code Model 2, byte mode, ECC M. Mask tanlanadi; format bitlari mask bilan mos. */
  const ECC_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  const BLK_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 255;
  }
  function rsDivisor(degree) {
    const result = new Array(degree).fill(0);
    result[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < degree) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return result;
  }
  function rsRemainder(data, divisor) {
    const result = new Array(divisor.length).fill(0);
    for (let n = 0; n < data.length; n++) {
      const factor = data[n] ^ result.shift();
      result.push(0);
      for (let i = 0; i < divisor.length; i++) result[i] ^= gfMul(divisor[i], factor);
    }
    return result;
  }
  function rawModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numalign = Math.floor(ver / 7) + 2;
      result -= (25 * numalign - 10) * numalign - 55;
    }
    if (ver >= 7) result -= 36;
    return result;
  }
  function dataCodewords(ver) {
    return Math.floor(rawModules(ver) / 8) - ECC_M[ver] * BLK_M[ver];
  }
  function utf8(text) {
    if (typeof TextEncoder !== "undefined") return [...new TextEncoder().encode(String(text))];
    const out = [];
    for (const c of unescape(encodeURIComponent(String(text)))) out.push(c.charCodeAt(0));
    return out;
  }
  function appendBits(bits, val, len) {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  }
  function chooseVersion(nbytes) {
    for (let ver = 1; ver <= 40; ver++) {
      const cc = ver < 10 ? 8 : 16;
      const used = 4 + cc + nbytes * 8;
      if (used <= dataCodewords(ver) * 8) return ver;
    }
    return 0;
  }
  function dataBytes(payload, ver) {
    const bits = [];
    const cc = ver < 10 ? 8 : 16;
    appendBits(bits, 0x4, 4);
    appendBits(bits, payload.length, cc);
    payload.forEach(b => appendBits(bits, b, 8));
    const cap = dataCodewords(ver) * 8;
    appendBits(bits, 0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      data.push(v);
    }
    for (let p = 0; data.length < dataCodewords(ver); p++) data.push(p % 2 ? 0x11 : 0xEC);
    return data;
  }
  function addEcc(data, ver) {
    const numblocks = BLK_M[ver];
    const blockecclen = ECC_M[ver];
    const rawcodewords = Math.floor(rawModules(ver) / 8);
    const numshortblocks = numblocks - rawcodewords % numblocks;
    const shortblocklen = Math.floor(rawcodewords / numblocks);
    const rsdiv = rsDivisor(blockecclen);
    const blocks = [];
    let k = 0;
    for (let i = 0; i < numblocks; i++) {
      const len = shortblocklen - blockecclen + (i < numshortblocks ? 0 : 1);
      const dat = data.slice(k, k + len);
      k += dat.length;
      const ecc = rsRemainder(dat, rsdiv);
      const block = dat.slice();
      if (i < numshortblocks) block.push(0);
      blocks.push(block.concat(ecc));
    }
    const result = [];
    for (let i = 0; i < blocks[0].length; i++) {
      for (let j = 0; j < blocks.length; j++) {
        if (i !== shortblocklen - blockecclen || j >= numshortblocks) result.push(blocks[j][i]);
      }
    }
    return result;
  }
  function bitAt(x, i) { return ((x >>> i) & 1) !== 0; }
  function alignmentPositions(ver, size) {
    if (ver === 1) return [];
    const numalign = Math.floor(ver / 7) + 2;
    const step = Math.floor((ver * 8 + numalign * 3 + 5) / (numalign * 4 - 4)) * 2;
    const result = [];
    for (let i = 0; i < numalign - 1; i++) result.push(size - 7 - i * step);
    result.push(6);
    result.reverse();
    return result;
  }
  function blank(size) {
    const mod = [], fn = [];
    for (let y = 0; y < size; y++) {
      mod.push(new Array(size).fill(false));
      fn.push(new Array(size).fill(false));
    }
    return { mod: mod, fn: fn, size: size };
  }
  function setFn(g, x, y, dark) {
    if (x < 0 || y < 0 || x >= g.size || y >= g.size) return;
    g.mod[y][x] = !!dark;
    g.fn[y][x] = true;
  }
  function drawFinder(g, x, y) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      setFn(g, x + dx, y + dy, dist !== 2 && dist !== 4);
    }
  }
  function drawAlign(g, x, y) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      setFn(g, x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  function drawFormat(g, mask) {
    let data = mask & 7;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i < 6; i++) setFn(g, 8, i, bitAt(bits, i));
    setFn(g, 8, 7, bitAt(bits, 6));
    setFn(g, 8, 8, bitAt(bits, 7));
    setFn(g, 7, 8, bitAt(bits, 8));
    for (let i = 9; i < 15; i++) setFn(g, 14 - i, 8, bitAt(bits, i));
    for (let i = 0; i < 8; i++) setFn(g, g.size - 1 - i, 8, bitAt(bits, i));
    for (let i = 8; i < 15; i++) setFn(g, 8, g.size - 15 + i, bitAt(bits, i));
    setFn(g, 8, g.size - 8, true);
  }
  function drawVersion(g, ver) {
    if (ver < 7) return;
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const bits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = bitAt(bits, i);
      const a = g.size - 11 + i % 3;
      const b = Math.floor(i / 3);
      setFn(g, a, b, bit);
      setFn(g, b, a, bit);
    }
  }
  function drawFunctions(g, ver) {
    for (let i = 0; i < g.size; i++) {
      setFn(g, 6, i, i % 2 === 0);
      setFn(g, i, 6, i % 2 === 0);
    }
    drawFinder(g, 3, 3);
    drawFinder(g, g.size - 4, 3);
    drawFinder(g, 3, g.size - 4);
    const pos = alignmentPositions(ver, g.size);
    const n = pos.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      drawAlign(g, pos[i], pos[j]);
    }
    drawFormat(g, 0);
    drawVersion(g, ver);
  }
  function drawCodewords(g, data) {
    let i = 0;
    for (let right = g.size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < g.size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? (g.size - 1 - vert) : vert;
          if (!g.fn[y][x] && i < data.length * 8) {
            g.mod[y][x] = bitAt(data[i >> 3], 7 - (i & 7));
            i++;
          }
        }
      }
    }
  }
  function maskBit(mask, x, y) {
    if (mask === 0) return ((x + y) & 1) === 0;
    if (mask === 1) return (y & 1) === 0;
    if (mask === 2) return x % 3 === 0;
    if (mask === 3) return (x + y) % 3 === 0;
    if (mask === 4) return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    if (mask === 5) return ((x * y) % 2 + (x * y) % 3) === 0;
    if (mask === 6) return (((x * y) % 2 + (x * y) % 3) & 1) === 0;
    return (((x + y) & 1) + (x * y) % 3) % 2 === 0;
  }
  function penalty(mod) {
    const n = mod.length;
    let score = 0;
    const line = (get) => {
      for (let a = 0; a < n; a++) {
        let run = 1;
        for (let b = 1; b < n; b++) {
          if (get(a, b) === get(a, b - 1)) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score++;
          } else run = 1;
        }
      }
    };
    line((y, x) => mod[y][x]);
    line((x, y) => mod[y][x]);
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
      if (mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) score += 3;
    }
    let dark = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (mod[y][x]) dark++;
    score += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return score;
  }
  function qrMatrix(text) {
    const payload = utf8(text);
    const ver = chooseVersion(payload.length);
    if (!ver) return null;
    const codewords = addEcc(dataBytes(payload, ver), ver);
    const size = 17 + 4 * ver;
    const base = blank(size);
    drawFunctions(base, ver);
    drawCodewords(base, codewords);
    let best = null, bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const g = { mod: base.mod.map(row => row.slice()), fn: base.fn, size: size };
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (!g.fn[y][x] && maskBit(mask, x, y)) g.mod[y][x] = !g.mod[y][x];
      }
      drawFormat(g, mask);
      const score = penalty(g.mod);
      if (score < bestScore) { bestScore = score; best = g.mod; }
    }
    return best;
  }

  /* ───────── laboratoriyaning sxema belgisi (54 × 26 katakda) ───────── */
  function symbol(d, lab, x0, y0, k, col) {
    const X = x => x0 + x * k, Y = y => y0 + y * k;
    d.setDrawColor(col[0], col[1], col[2]); d.setFillColor(col[0], col[1], col[2]); d.setLineWidth(0.45 * k);
    const L = (...p) => { for (let i = 0; i + 3 < p.length; i += 2) d.line(X(p[i]), Y(p[i + 1]), X(p[i + 2]), Y(p[i + 3])); };
    const R = (x, y, w, h) => d.rect(X(x), Y(y), w * k, h * k);
    const O = (x, y, r, f) => d.circle(X(x), Y(y), r * k, f || "S");
    const tri = (a, b, c, e, f, g) => d.triangle(X(a), Y(b), X(c), Y(e), X(f), Y(g), "F");
    const res = (x, y) => R(x, y - 1.7, 8, 3.4);
    const resV = (x, y) => R(x - 1.7, y, 3.4, 7);
    const gnd = (x, y) => { L(x, y, x, y + 1.6); L(x - 2.4, y + 1.6, x + 2.4, y + 1.6); L(x - 1.5, y + 2.6, x + 1.5, y + 2.6); L(x - 0.6, y + 3.6, x + 0.6, y + 3.6); };
    const coil = (x, y, n, r) => { let px = x, py = y; for (let i = 0; i < n; i++) for (let a = 1; a <= 8; a++) { const t = Math.PI * (1 - a / 8), qx = x + r + i * 2 * r + Math.cos(t) * r, qy = y - Math.sin(t) * r; L(px, py, qx, qy); px = qx; py = qy; } };
    const sine = (x, y, w, h, n) => { let px = x, py = y; for (let i = 1; i <= 24 * n; i++) { const qx = x + w * i / (24 * n), qy = y - h * Math.sin(2 * Math.PI * i / 24); L(px, py, qx, qy); px = qx; py = qy; } };
    const diode = (x, y) => { tri(x, y - 3, x, y + 3, x + 5, y); L(x + 5, y - 3, x + 5, y + 3); };
    const npn = (x, y) => { O(x, y, 6.5); L(x - 2.5, y - 4, x - 2.5, y + 4); L(x - 9, y, x - 2.5, y); L(x - 2.5, y - 1.6, x + 3, y - 5.6, x + 3, y - 9); L(x - 2.5, y + 1.6, x + 3, y + 5.6, x + 3, y + 9); tri(x + 2.9, y + 5.5, x + 0.1, y + 4.9, x + 1.5, y + 2.7); };
    const amp = (x, y, h) => L(x, y - h, x, y + h, x + h * 1.7, y, x, y - h);
    switch (Number(lab)) {
      case 1: L(6, 13, 24, 13); diode(24, 13); L(29, 13, 48, 13); O(6, 13, 0.9, "F"); O(48, 13, 0.9, "F"); break;
      case 2: npn(27, 13); break;
      case 3: O(27, 13, 6.5); L(24.5, 8.5, 24.5, 17.5); L(17, 13, 24.5, 13); tri(24.4, 13, 21.6, 11.6, 21.6, 14.4); L(24.5, 10, 30, 10, 30, 3.5); L(24.5, 16, 30, 16, 30, 22.5); break;
      case 4: L(27, 2, 38, 13, 27, 24, 16, 13, 27, 2); L(8, 13, 16, 13); L(38, 13, 46, 13); diode(24.6, 13); L(18, 13, 24.6, 13); L(29.6, 13, 36, 13); break;
      case 5: L(3, 9, 8, 9); L(8, 6, 8, 12); L(10, 6, 10, 12); L(10, 9, 26, 9); O(18, 9, 0.7, "F"); L(18, 9, 18, 12); resV(18, 12); gnd(18, 19); amp(26, 9, 6); L(36.2, 9, 41, 9); L(41, 6, 41, 12); L(43, 6, 43, 12); L(43, 9, 50, 9); break;
      case 6: amp(22, 15, 7); L(8, 15, 22, 15); L(33.9, 15, 47, 15); O(16, 15, 0.8, "F"); O(40, 15, 0.8, "F"); L(16, 15, 16, 4.5, 24, 4.5); res(24, 4.5); L(32, 4.5, 40, 4.5, 40, 15); break;
      case 7: npn(24, 9.5); L(27, 18.5, 27, 15.5); L(27, 17, 44, 17); O(27, 17, 0.8, "F"); O(44, 17, 0.9, "F"); R(25.3, 18.4, 3.4, 5); break;
      case 8: L(5, 7, 14, 7); res(14, 7); L(22, 7, 48, 7); O(34, 7, 0.8, "F"); L(34, 7, 34, 11.5); tri(31, 16.5, 37, 16.5, 34, 11.5); L(30, 12.6, 31, 11.5, 37, 11.5, 38, 10.4); L(34, 16.5, 34, 19.5); gnd(34, 19); break;
      case 9: L(12, 5, 42, 5); L(12, 21, 42, 21); L(18, 5, 18, 11.8); L(14, 11.8, 22, 11.8); L(14, 14.2, 22, 14.2); L(18, 14.2, 18, 21); coil(27, 13, 4, 2); L(35, 5, 43, 5); L(27, 13, 27, 5); L(43, 13, 43, 21); O(18, 5, 0.8, "F"); O(18, 21, 0.8, "F"); break;
      case 10: L(20, 3, 20, 23, 38, 13, 20, 3); L(9, 8.5, 20, 8.5); L(9, 17.5, 20, 17.5); L(38, 13, 48, 13); L(22.5, 8.5, 25.5, 8.5); L(22.5, 17.5, 25.5, 17.5); L(24, 16, 24, 19); break;
      case 11: L(4, 8, 8, 8); res(8, 8); L(16, 8, 20, 8); L(20, 5, 20, 11); L(22, 5, 22, 11); L(22, 8, 27, 8); L(27, 8, 27, 11); resV(27, 11); gnd(27, 18); O(41, 12, 7); sine(36.5, 12, 9, 3, 1); L(27, 8, 34, 8, 35.2, 8.2); break;
      case 12: L(8, 5, 26, 5); L(8, 21, 26, 21); L(8, 5, 8, 11.8); L(4, 11.8, 12, 11.8); L(4, 14.2, 12, 14.2); L(8, 14.2, 8, 21); coil(17, 13, 3, 1.8); L(17, 13, 17, 5); L(27.8, 13, 27.8, 21, 26, 21); O(42, 13, 7); sine(37.5, 13, 9, 3, 1); L(27.8, 13, 35, 13); break;
      case 13: R(6, 5, 15, 16); L(21, 13, 27, 13); L(27, 19, 30, 19, 30, 7, 36, 7, 36, 19, 42, 19, 42, 7, 48, 7, 48, 19, 51, 19); L(10, 16, 12, 16, 12, 10, 15, 10, 15, 16, 17, 16); break;
      case 14: { L(18, 5, 27, 5); L(18, 21, 27, 21); L(18, 5, 18, 21); let px = 27, py = 5; for (let i = 1; i <= 16; i++) { const a = -Math.PI / 2 + Math.PI * i / 16, qx = 27 + 8 * Math.cos(a), qy = 13 + 8 * Math.sin(a); L(px, py, qx, qy); px = qx; py = qy; } L(8, 9, 18, 9); L(8, 17, 18, 17); O(36.4, 13, 1.3); L(37.7, 13, 47, 13); break; }
      default: sine(6, 13, 42, 7, 3);
    }
  }

  /* ───────── sertifikat dizayni: bosma plata ─────────
     d — jsPDF (A4 yotiq, mm); r — makeCert natijasi; env: { font, emblem } */
  const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg" };
  function drawCert(d, r, env) {
    env = env || {};
    const F = env.font || "helvetica", W = 297, H = 210, B = 78, mid = (B + W) / 2;
    const pcb = [10, 46, 62], pcb2 = [14, 60, 80], gold = [212, 163, 72], silk = [221, 235, 240], ink = [14, 32, 58], sub = [84, 102, 122], teal = [11, 125, 120], red = [170, 32, 32];
    const fill = c => d.setFillColor(c[0], c[1], c[2]), draw = c => d.setDrawColor(c[0], c[1], c[2]);
    const T = (x, y, s, size, o) => {
      o = o || {};
      s = String(s);
      d.setFont(F, o.b ? "bold" : "normal");
      let z = size;
      d.setFontSize(z);
      if (o.w) while (z > 6 && d.getTextWidth(s) > o.w) { z -= 0.5; d.setFontSize(z); }
      const c = o.c || ink;
      d.setTextColor(c[0], c[1], c[2]);
      d.text(s, x, y, { align: o.a || "center" });
    };
    const via = (x, y, s, hole) => { fill(gold); d.circle(x, y, s || 1.5, "F"); fill(hole || pcb); d.circle(x, y, (s || 1.5) * 0.45, "F"); };
    const trace = (pts, w) => { draw(gold); d.setLineWidth(w || 0.55); d.setLineCap && d.setLineCap("round"); for (let i = 0; i + 3 < pts.length; i += 2) d.line(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); };

    fill([252, 253, 254]); d.rect(0, 0, W, H, "F");
    /* plata */
    fill(pcb); d.rect(0, 0, B, H, "F");
    fill(pcb2); d.rect(B - 2.2, 0, 2.2, H, "F");
    const cy = 97, h = 22.5, cx = (B - 2.2) / 2, step = 4.1;
    /* mikrosxema oyoqlaridan chiqqan yo‘llar */
    for (let i = 0; i < 10; i++) {
      const y = cy - 4.5 * step + i * step, up = i < 5, n = up ? 4 - i : i - 5;
      const lx = 11.5 - n * 1.9, rx = B - 2.2 - (11.5 - n * 1.9), ey = up ? cy - 31.5 - (4 - n) * 0.9 : cy + 31.5 + (4 - n) * 0.9;
      trace([cx - h - 2.2, y, lx + 1.6, y, lx, y + (up ? -1.6 : 1.6), lx, ey], 0.45);
      trace([cx + h + 2.2, y, rx - 1.6, y, rx, y + (up ? -1.6 : 1.6), rx, ey], 0.45);
      via(lx, ey, 0.85); via(rx, ey, 0.85);
      fill(gold); d.rect(cx - h - 2.4, y - 0.95, 3, 1.9, "F"); d.rect(cx + h - 0.6, y - 0.95, 3, 1.9, "F");
    }
    fill([17, 24, 33]); d.roundedRect(cx - h, cy - h, 2 * h, 2 * h, 1.6, 1.6, "F");
    fill([255, 255, 255]); d.roundedRect(cx - 20.9, cy - 20.9, 41.8, 41.8, 0.8, 0.8, "F");
    const m = qrMatrix(verifyUrl(r));
    if (m) {
      const n = m.length, s = 41.8 / (n + 8), ox = cx - s * n / 2, oy = cy - s * n / 2;
      fill([10, 20, 32]);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) {
        let e = x; while (e + 1 < n && m[y][e + 1]) e++;
        d.rect(ox + x * s, oy + y * s, (e - x + 1) * s + 0.02, s + 0.02, "F");
        x = e;
      }
    }
    fill([255, 255, 255]); d.circle(cx, 30, 16, "F"); draw(gold); d.setLineWidth(0.9); d.circle(cx, 30, 16, "S");
    if (env.emblem) { try { d.addImage(env.emblem, "PNG", cx - 12.6, 18, 25.2, 24); } catch (e) { /* emblemasiz ham chiqadi */ } }
    T(cx, 52.5, "TerDPI · FIZIKA KAFEDRASI", 7.2, { b: 1, c: silk });
    T(cx, 141.5, "HAQIQIYLIGINI TEKŞIRIŞ", 7, { b: 1, c: gold }); T(cx, 145.5, "öqituvçi QR kodni skanerlaydi", 6.8, { c: silk });
    draw(silk); d.setLineWidth(0.25); d.setLineDashPattern([1.2, 1], 0); d.roundedRect(8.9, 153, 58, 35, 1.2, 1.2, "S"); d.setLineDashPattern([], 0);
    fill(pcb); d.rect(12, 151, 17, 4, "F"); T(13, 154.3, "LAB-" + String(r.lab).padStart(2, "0"), 7.5, { b: 1, c: gold, a: "left" });
    symbol(d, r.lab, 10.9, 157.5, 1, silk);
    T(cx, 196.5, "elektronika-tdpi.uz", 7.5, { b: 1, c: gold });
    via(5, 5); via(B - 8, 5); via(5, H - 5); via(B - 8, H - 5);

    /* ramka: plata yo‘li */
    trace([B, 9, W - 15, 9, W - 9, 15, W - 9, H - 15, W - 15, H - 9, B, H - 9], 0.9);
    trace([B, 12, W - 16.2, 12, W - 12, 16.2, W - 12, H - 16.2, W - 16.2, H - 12, B, H - 12], 0.3);
    [[W - 12, 12], [W - 12, H - 12]].forEach(p => via(p[0], p[1], 1.9, [252, 253, 254]));

    T(mid, 24, "TERMIZ DAVLAT PEDAGOGIKA INSTITUTI", 11, { b: 1 });
    /* signal: analog → diskret → raqamli */
    const sx = B + 22, sw = W - 12 - 22 - sx, third = sw / 3, sy = 37, am = 5.2;
    draw([205, 214, 224]); d.setLineWidth(0.2); d.line(sx, sy, sx + sw, sy);
    const f = x => Math.sin(x / third * Math.PI * 4);
    draw(teal); d.setLineWidth(0.7);
    for (let i = 0; i < 60; i++) { const a = third * i / 60, b = third * (i + 1) / 60; d.line(sx + a, sy - am * f(a), sx + b, sy - am * f(b)); }
    fill(gold); draw(gold); d.setLineWidth(0.4);
    for (let i = 1; i < 16; i++) { const a = third * i / 16; d.line(sx + third + a, sy, sx + third + a, sy - am * f(a)); d.circle(sx + third + a, sy - am * f(a), 0.65, "F"); }
    draw(ink); d.setLineWidth(0.6);
    const bits = [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1]; let pv = 0;
    bits.forEach((b, i) => { const a = sx + 2 * third + third * i / bits.length, e = a + third / bits.length, y = sy - (b ? am : -0.01), py = sy - (pv ? am : -0.01); if (b !== pv) d.line(a, py, a, y); d.line(a, y, e, y); pv = b; });

    T(mid, 60, "S E R T I F I K A T", 30, { b: 1, c: pcb });
    if (r.k === "M") { fill([253, 236, 236]); d.roundedRect(mid - 50, 64.6, 100, 7.4, 1.5, 1.5, "F"); T(mid, 69.7, "MEHMON REJIMIDA OLINGAN — TASDIQLANMAGAN", 8.8, { b: 1, c: red }); }
    else T(mid, 69, "Elektronika va signallarni qayta işlaş · 3D virtual laboratoriya", 9.5, { c: sub });
    T(mid, 79.5, "Uşbu sertifikat", 10.5, { c: sub });
    T(mid, 91.5, r.name, 24, { b: 1, w: 176 });
    trace([mid - 78, 96.5, mid + 78, 96.5], 0.6); via(mid - 78, 96.5, 1.4, [252, 253, 254]); via(mid + 78, 96.5, 1.4, [252, 253, 254]);
    T(mid, 103.5, r.group + " talabasiga", 10.5, { c: sub, w: 170 });
    T(mid, 110.5, "quyidagi laboratoriya işini muvaffaqiyatli bajargani uçun berildi:", 10.5, { c: sub });
    d.setFont(F, "bold"); d.setFontSize(14.5);
    const lines = d.splitTextToSize(r.lab + "-laboratoriya işi. " + r.title, 176).slice(0, 2);
    lines.forEach((l, i) => T(mid, (lines.length > 1 ? 118.5 : 121.5) + i * 6.6, l, 14.5, { b: 1, c: teal }));

    /* o‘lchov asbobi paneli: baho — yetti segmentli indikator, ball — LED shkala */
    const px = mid - 83, py = 131.5;
    fill([20, 30, 42]); d.roundedRect(px, py, 166, 21, 2.2, 2.2, "F");
    fill([8, 14, 20]); d.roundedRect(px + 4, py + 2.6, 15, 15.8, 1, 1, "F");
    const on = [255, 184, 46], off = [44, 42, 34], gx = px + 8, gy = py + 4.7, gw = 7, gh = 11.6, tk = 1.35, seg = SEG[r.mark] || "";
    const sg = (id, x, y, w, hh) => { fill(seg.indexOf(id) >= 0 ? on : off); d.roundedRect(x, y, w, hh, 0.4, 0.4, "F"); };
    sg("a", gx + 0.9, gy, gw - 1.8, tk); sg("g", gx + 0.9, gy + gh / 2 - tk / 2, gw - 1.8, tk); sg("d", gx + 0.9, gy + gh - tk, gw - 1.8, tk);
    sg("f", gx, gy + 0.9, tk, gh / 2 - 1.3); sg("b", gx + gw - tk, gy + 0.9, tk, gh / 2 - 1.3); sg("e", gx, gy + gh / 2 + 0.4, tk, gh / 2 - 1.3); sg("c", gx + gw - tk, gy + gh / 2 + 0.4, tk, gh / 2 - 1.3);
    T(px + 23, py + 9.2, "Baho: " + r.mark, 11, { b: 1, c: [255, 255, 255], a: "left" }); T(px + 23, py + 15, r.word || WORD[r.mark] || "", 9.5, { c: [255, 206, 110], a: "left" });
    for (let i = 0; i < 25; i++) { const lit = r.score >= (i + 1) * 4 - 2, c = i < 15 ? [64, 196, 120] : i < 20 ? [90, 200, 190] : [255, 184, 46]; fill(lit ? c : [47, 60, 74]); d.roundedRect(px + 53 + i * 3, py + 7.4, 2.2, 6.2, 0.4, 0.4, "F"); }
    T(px + 162, py + 10.6, r.score + " / 100", 13, { b: 1, c: [255, 255, 255], a: "right" }); T(px + 162, py + 15.6, "ball", 8, { c: [170, 186, 200], a: "right" });

    /* imzo, muhr va sana; raqam va tasdiqlash kodi faqat QR ichida */
    const ys = 171, lx = B + 16, lw = 74, D = new Date(r.t1), p2 = n => String(n).padStart(2, "0");
    draw(ink); d.setLineWidth(0.3); d.line(lx, ys, lx + lw, ys); T(lx, ys - 1.6, "Öqituvçi", 8.5, { c: sub, a: "left" }); T(lx + lw, ys - 1.6, "imzo", 7, { c: sub, a: "right" });
    if (r.teacher) T(lx + lw / 2, ys + 5.2, r.teacher, 11.5, { b: 1, w: lw });
    if (r.teacherEmail) T(lx + lw / 2, ys + (r.teacher ? 10.2 : 5.2), r.teacherEmail, 9, { c: teal, w: lw });
    draw(sub); d.setLineDashPattern([1, 1], 0); d.circle(mid + 11, ys - 1, 10, "S"); d.setLineDashPattern([], 0); T(mid + 11, ys, "M.Ö.", 8, { c: sub });
    const rx = W - 21 - 46;
    draw(ink); d.line(rx, ys, rx + 46, ys); T(rx + 23, ys - 2.2, p2(D.getDate()) + "." + p2(D.getMonth() + 1) + "." + D.getFullYear(), 13, { b: 1 }); T(rx + 23, ys + 5, "Berilgan sana", 9, { c: sub });
    T(mid, 192.5, "Dastur muallifi: Oromiddinov Sardorbek Botiroviç · Guvohnoma № DGU 68679", 7.8, { c: sub });
    d.setProperties({ title: "Sertifikat " + r.no, subject: r.title, author: "Oromiddinov S.B.", creator: "elektronika-tdpi.uz" });
    return d;
  }
  function certFile(r) { return "Sertifikat_Lab" + r.lab + "_" + clean(r.name).replace(/[^\wА-яЁёöğşçÖĞŞÇ’‘' -]/g, "").replace(/\s+/g, "_") + ".pdf"; }

  root.ELAB_UMUMIY = {
    mergeLab: mergeLab, rankList: rankList, shareSession: shareSession, takeSession: takeSession, TITLES: TITLES, person: person, betterInJournal: betterInJournal, labDone: labDone, labFrom: labFrom, tryOf: tryOf,
    hashIds: hashIds, certIds: certIds, certNo: certNo, makeCert: makeCert, verifyUrl: verifyUrl,
    qrMatrix: qrMatrix, qrParts: { ECC_M: ECC_M, BLK_M: BLK_M, rawModules: rawModules, blank: blank, drawFunctions: drawFunctions, maskBit: maskBit }, symbol: symbol, drawCert: drawCert, certFile: certFile, WORD: WORD
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
