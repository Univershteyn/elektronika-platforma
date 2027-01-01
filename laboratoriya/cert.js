/* Sertifikat raqami va o‘qituvchi tekshiruvi.
   Ro‘yxatdan o‘tgan talaba sertifikati laboratoriya yozuvi bilan birga
   o‘qituvchining Google jurnaliga tushadi (alohida kalit yo‘q).
   Mehmon sertifikati jurnalga yozilmaydi: raqamida M belgisi bor va
   u ro‘yxatdan o‘tgan hisob deb tasdiqlanmaydi.
   Eski PDF (shu yangilanishdan oldin) markazda saqlanmagan.
   2026-12-14: ilova raqami (EL10-2026-XXXXXX) ham tekshiriladi; talaba
   qayta topshirsa eski raqam certHist da qoladi; mehmon sertifikati
   «Mehmonlar» bo‘limidan qidiriladi; raqam jurnal natijasidan qayta
   hisoblanib ham tekshiriladi.
   2026-12-27: hozirgi jurnalda topilmasa, yopilgan semestrlar ham qaraladi.
   2027-01-02: raqam, QR va dizayn umumiy.js da — sayt va ilova bir xil sertifikat beradi
   (3-tur raqam TerDPI-EL-<yil>-R01-XXXXXXXX). Eski sayt (2026) va ilova (EL01-…) raqamlari ham topiladi. */
(function () {
  "use strict";
  const root = typeof window !== "undefined" ? window : globalThis;
  const U = root.ELAB_UMUMIY;

  const hashIds = U.hashIds;
  function fnv(s) {
    let h = 2166136261 >>> 0;
    for (const c of String(s)) {
      h ^= c.charCodeAt(0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h;
  }
  function hex8(n) { return (n >>> 0).toString(16).toUpperCase().padStart(8, "0"); }
  function nid(id) { return String(id || "").trim().toLowerCase().replace(/\s+/g, ""); }
  function kind() {
    const st = root.ELAB_AUTH && root.ELAB_AUTH.state;
    if (st && st.mode === "student" && st.account && st.account.sub && st.student && st.student.code) {
      return { k: "R", sub: String(st.account.sub) };
    }
    return { k: "M", sub: "" };
  }
  function wordOf(mark) {
    const rows = root.ELAB && root.ELAB.MEZON;
    const row = rows && rows.find(x => x.n === Number(mark));
    return row ? row.w : "";
  }
  function labTitle(id, lab) {
    if (lab && lab.title) {
      if (typeof lab.title === "string") return lab.title;
      if (lab.title.uz) return lab.title.uz;
    }
    const L = root.ELAB && root.ELAB.LABS && root.ELAB.LABS.find(x => x.id === Number(id));
    if (L && L.title) return L.title.uz || L.title;
    return "Laboratoriya " + id;
  }
  function fmtDate(t1) {
    if (t1 == null || t1 === "") return "";
    const n = Number(t1);
    if (!n) return "";
    const d = new Date(n);
    if (!isFinite(d.getTime())) return "";
    const p = n => String(n).padStart(2, "0");
    return p(d.getDate()) + "." + p(d.getMonth() + 1) + "." + d.getFullYear();
  }
  function checksum(rec) {
    const base = [rec.k, rec.no, rec.code, rec.name, rec.group, rec.sid, rec.lab, rec.score, rec.mark, rec.t1, rec.sub || ""].join("|");
    return hex8(fnv("c|" + base));
  }
  /* Ism va guruh Google jurnalidagidek olinadi (forma emas), shunda ilovadagi sertifikat bilan bir xil chiqadi. */
  function holder(acc) {
    const st = root.ELAB && root.ELAB.S && root.ELAB.S.student;
    const A = root.ELAB_AUTH && root.ELAB_AUTH.state;
    const who = A && (acc.k === "R" ? A.student : A.mode === "guest" ? A.guest : null);
    const p = who && (who.ism || who.familiya) ? U.person(who) : { name: "", group: "" };
    return { name: p.name || (st && st.name) || "", group: p.group || (st && st.group) || "", teacher: (who && who.teacherName) || "", teacherEmail: (who && who.teacherEmail) || "" };
  }
  /* best — jurnalda turgan yaxshiroq natija (U.betterInJournal): sertifikat o‘sha natija uchun beriladi */
  function issue(L, ld, sc, mark, best) {
    const st = root.ELAB && root.ELAB.S && root.ELAB.S.student;
    if (!st || !L || !ld) throw new Error("student");
    const acc = kind(), h = holder(acc);
    const src = best || { score: sc && sc.score != null ? sc.score : null, mark: mark, t1: ld.t1, from: "sayt" };
    const rec = U.makeCert({
      k: acc.k, sub: acc.sub, name: h.name, group: h.group, teacher: h.teacher, teacherEmail: h.teacherEmail,
      lab: L.id, title: labTitle(L.id, L), score: src.score, mark: src.mark, t1: src.t1, from: src.from
    });
    if (ld.cert && ld.cert.no && ld.cert.no !== rec.no) {
      const hist = (Array.isArray(ld.certHist) ? ld.certHist : []).filter(x => x && x.no && x.no !== rec.no && x.no !== ld.cert.no);
      hist.push(slimCert(ld.cert));
      ld.certHist = hist.slice(-10);
    }
    ld.cert = rec;
    return rec;
  }
  function slimCert(c) {
    return {
      v: c.v, k: c.k, no: c.no, code: c.code, name: c.name, group: c.group, sid: c.sid, sub: c.sub,
      lab: c.lab, score: c.score, mark: c.mark, t1: c.t1 || c.date, from: c.from, at: Date.now()
    };
  }
  function certObj(c) {
    if (!c) return null;
    if (typeof c === "string") return { no: c };
    return c.no ? c : null;
  }

  /* qaralayotgan yopilgan semestr (null — hozirgi jurnal) */
  let closed = null;
  function journalStudents() {
    if (closed) return closed.students;
    const TJ = root.TEACH && root.TEACH.TJ;
    if (!TJ) return [];
    const j = TJ.load();
    return Object.keys(j.students || {}).map(k => j.students[k]).filter(Boolean);
  }
  function currentPoint(lab) {
    if (!lab) return null;
    if (lab.gradeOverride >= 2 && lab.gradeOverride <= 5) return lab.gradeOverride;
    if (lab.gradePoint >= 2 && lab.gradePoint <= 5) return lab.gradePoint;
    if (lab.baho && lab.baho.mark >= 2 && lab.baho.mark <= 5) return lab.baho.mark;
    if (lab.cert && lab.cert.mark >= 2 && lab.cert.mark <= 5) return lab.cert.mark;
    return null;
  }
  /* «Ism Familiya» va «Familiya Ism» — bitta odam */
  function sameName(a, b) {
    const k = s => String(s || "").trim().toLowerCase().split(/\s+/).sort().join(" ");
    return k(a) === k(b);
  }
  /* eski raqamlar «Ism Familiya», yangilari «Familiya Ism» dan hisoblangan */
  function nameForms(st) {
    const nm = String(st.name || "").trim().replace(/\s+/g, " "), w = nm.split(" "), out = [nm];
    const add = x => { x = x.trim().replace(/\s+/g, " "); if (x && out.indexOf(x) < 0) out.push(x); };
    if (st.ism || st.familiya) { add((st.familiya || "") + " " + (st.ism || "")); add((st.ism || "") + " " + (st.familiya || "")); }
    if (w.length === 2) add(w[1] + " " + w[0]);
    return out;
  }
  function accountText(status, k) {
    if (k === "M" || status === "guest") return "Mehmon — tasdiqlanmagan";
    if (status === "valid" || status === "old") return "Röyxatdan ötgan talaba";
    if (status === "local") return "Google hisobi boğlanmagan";
    if (status === "revoked" && k === "R") return "Röyxatdan ötgan talaba";
    if (status === "badcode" && k === "R") return "Röyxatdan ötgan talaba";
    return "";
  }
  function pack(status, extra) {
    const row = Object.assign({
      status: status, source: "", no: "", code: "", name: "", group: "", sid: "",
      email: "", sub: "", journalName: "", lab: "", labTitle: "", score: null,
      mark: null, certMark: null, word: "", t1: null, date: "", k: "",
      nameDiffers: false, noteKey: ""
    }, extra || {});
    row.date = row.date || fmtDate(row.t1);
    row.word = row.word || wordOf(row.mark);
    if (!row.accountText) row.accountText = accountText(row.status, row.k);
    if (row.journalName && row.name && !sameName(row.journalName, row.name)) row.nameDiffers = true;
    return row;
  }
  /* ilova sertifikati: k yo‘q, raqam EL10-2026-XXXXXX; yozuv Google jurnal qatorida bo‘lsa — haqiqiy */
  function describeStored(st, lab, cert, old) {
    const point = currentPoint(lab);
    /* tarixda turgan bo‘lsa ham, jurnaldagi hozirgi natijaning o‘zi bo‘lsa — bu amaldagi raqam */
    if (old && Number(cert.v) === 3 && Number(cert.t1) === Number(lab.t1) && Number(cert.score) === Number(lab.score) && Number(cert.mark) === Number(point)) old = false;
    const no = canonNo(cert.no);
    const app = isAppNo(no);
    const subOk = app ? !!st.google : !!(cert.sub && nid(cert.sub) === nid(st.id) && (st.google || st.email));
    let status = "local", noteKey = "";
    if (cert.k === "M") { status = "guest"; noteKey = lab.fromGuest ? "cert_note_guest_moved" : "cert_note_guest"; }
    else if (subOk && old) { status = "old"; noteKey = "cert_note_old"; }
    else if (subOk && point === 2) status = "revoked";
    else if (subOk) { status = "valid"; if (app) noteKey = "cert_note_valid_app"; }
    const cur = old ? certObj(lab.cert) : null;
    return pack(status, {
      source: old ? "history" : "journal", no: no || cert.no, code: cert.code || "",
      name: cert.name || st.name || "", group: cert.group || st.group || "",
      sid: cert.sid || "", email: st.email || "", sub: st.google ? st.id : (cert.sub || ""),
      journalName: st.name || "", lab: cert.lab || lab.id, labTitle: cert.title || labTitle(cert.lab || lab.id, lab),
      score: cert.score != null ? cert.score : lab.score, mark: old && cert.mark != null ? cert.mark : point, certMark: cert.mark,
      t1: cert.t1 || cert.date || lab.t1, k: cert.k || (app ? "R" : ""), via: app || cert.from === "ilova" ? VIA_APP : (cert.k === "M" ? VIA_GUEST : VIA_SITE),
      current: cur && cur.no ? canonNo(cur.no) || cur.no : "", noteKey: noteKey
    });
  }
  const VIA_SITE = "Sayt (elektronika-tdpi.uz)";
  const VIA_APP = "Ilova (Windows / Android)";
  const VIA_GUEST = "Sayt, mehmon rejimi";
  const RANK = { valid: 6, old: 5, revoked: 4, local: 3, guest: 2 };
  function better(a, b) {
    if (!b) return true;
    const ra = RANK[a.status] || 0, rb = RANK[b.status] || 0;
    return ra > rb || (ra === rb && !!a.email && !b.email);
  }
  function findStored(no) {
    let found = null;
    journalStudents().forEach(st => {
      Object.keys(st.labs || {}).forEach(id => {
        const lab = st.labs[id];
        if (!lab) return;
        const cert = certObj(lab.cert);
        if (cert && canonNo(cert.no) === no) {
          const row = describeStored(st, lab, cert, false);
          if (better(row, found)) found = row;
        }
        (Array.isArray(lab.certHist) ? lab.certHist : []).forEach(h => {
          const oldCert = certObj(h);
          if (!oldCert || canonNo(oldCert.no) !== no) return;
          const row = describeStored(st, lab, oldCert, true);
          if (better(row, found)) found = row;
        });
      });
    });
    return found;
  }
  function guestList() {
    if (closed) return closed.guests;
    const TJ = root.TEACH && root.TEACH.TJ;
    if (!TJ) return [];
    const j = TJ.load();
    return Object.keys(j.guests || {}).map(k => j.guests[k]).filter(Boolean);
  }
  /* mehmon sertifikati asosiy jurnalda yo‘q — «Mehmonlar» varag‘idan qidiriladi */
  function findGuest(no) {
    let found = null;
    guestList().forEach(g => {
      Object.keys(g.labs || {}).forEach(id => {
        const lab = g.labs[id];
        if (!lab || found) return;
        const all = [certObj(lab.cert)].concat((Array.isArray(lab.certHist) ? lab.certHist : []).map(certObj));
        const cert = all.find(c => c && canonNo(c.no) === no);
        if (!cert) return;
        found = pack("guest", {
          source: "guests", no: no, code: cert.code || "", name: cert.name || g.name || "", group: cert.group || g.group || "",
          journalName: g.name || "", lab: cert.lab || lab.id, labTitle: cert.title || labTitle(cert.lab || lab.id, lab),
          score: cert.score != null ? cert.score : lab.score, mark: cert.mark != null ? cert.mark : currentPoint(lab), certMark: cert.mark,
          t1: cert.t1 || lab.t1, k: "M", via: VIA_GUEST, noteKey: "cert_note_guest_sheet"
        });
      });
    });
    return found;
  }
  /* sertifikat yozuvi jurnalga yetmagan bo‘lsa ham: raqamni jurnaldagi natijadan qayta hisoblash */
  function findRecomputed(no) {
    const m = /^TerDPI-EL-\d{4}-R(\d{2})-([0-9A-F]{8})$/.exec(no);
    if (!m) return null;
    const labId = Number(m[1]);
    let found = null;
    journalStudents().forEach(st => {
      if (found || !st.google) return;
      const lab = st.labs && (st.labs[labId] || st.labs[String(labId)]);
      if (!lab) return;
      const sub = String(st.id || "").trim(), group = String(st.group || "").trim();
      const names = nameForms(st);
      const best = { score: lab.score, t1: lab.t1, from: U.labFrom(lab), marks: [lab.gradeOverride, lab.gradeAuto, lab.gradePoint, lab.baho && lab.baho.mark, 5, 4, 3] };
      const tries = (Array.isArray(lab.tries) ? lab.tries : []).filter(t => t && Number(t.t1) !== Number(lab.t1)).map(t => ({ score: t.score, t1: t.t1, from: t.from, old: true, marks: [t.mark, 5, 4, 3] }));
      [best].concat(tries).forEach(x => {
        if (found || x.t1 == null || x.score == null) return;
        const marks = x.marks.map(Number).filter((n, i, all) => n >= 3 && n <= 5 && all.indexOf(n) === i);
        names.forEach(name => marks.forEach(mark => {
          if (found) return;
          let ids = U.certIds({ k: "R", sub: sub, name: name, group: group, lab: labId, score: x.score, mark: mark, t1: x.t1 });
          if (ids.hex !== m[2]) ids = hashIds(["v2", "R", sub, name.toLowerCase(), group, sub, labId, x.score, mark, x.t1].join("|"));
          if (ids.hex !== m[2]) return;
          const now = currentPoint(lab), bad = !x.old && now === 2;
          found = pack(x.old ? "old" : bad ? "revoked" : "valid", {
            source: "recomputed", no: no, code: ids.code, name: name, group: st.group || "", sid: sub,
            email: st.email || "", sub: sub, journalName: st.name || "", lab: labId, labTitle: labTitle(labId, lab),
            score: x.score, mark: x.old ? mark : now, certMark: mark, t1: x.t1, k: "R", via: x.from === "ilova" ? VIA_APP : VIA_SITE,
            noteKey: x.old ? "cert_note_old" : bad ? "" : "cert_note_recomputed"
          });
        }));
      });
    });
    return found;
  }
  function findLegacy(no) {
    const m = /^TerDPI-EL-2026-(\d{2})-([0-9A-F]{8})$/.exec(no);
    if (!m) return null;
    const labId = Number(m[1]);
    let found = null;
    journalStudents().forEach(st => {
      const lab = st.labs && (st.labs[labId] || st.labs[String(labId)]);
      if (!lab || lab.t1 == null || lab.score == null || (lab.cert && lab.cert.v === 2)) return;
      const ids = nameForms(st).map(nm => hashIds([nm.toLowerCase(), String(st.group || "").trim(), String(st.id || "").trim(), labId, lab.score, lab.t1].join("|"))).find(x => x.hex === m[2]);
      if (!ids) return;
      const point = currentPoint(lab);
      const google = !!(st.google && st.email);
      const row = pack(point === 2 ? "revoked" : (google ? "valid" : "local"), {
        source: "legacy", no: no, code: ids.code,
        name: st.name || "", group: st.group || "", sid: st.id || "",
        email: st.email || "", sub: google ? st.id : "", journalName: st.name || "",
        lab: labId, labTitle: labTitle(labId, lab), score: lab.score,
        mark: point, certMark: point, t1: lab.t1, k: google ? "R" : "",
        noteKey: point === 2 ? "" : (google ? "cert_note_valid_old" : "cert_note_local")
      });
      if (!found || (google && !found.email)) found = row;
    });
    return found;
  }
  /* katta-kichik harf, bo‘shliq, qatordan ko‘chgan raqam va har xil chiziqchalar bir xil o‘qiladi */
  function canonNo(s) {
    const t = String(s || "").toUpperCase().replace(/[‐-―−­]/g, "-").replace(/\s+/g, "");
    let m = t.match(/TERDPI-EL-(\d{4})-([RM]?\d{2})-([0-9A-FO]{8})/);
    if (m) return "TerDPI-EL-" + m[1] + "-" + m[2] + "-" + m[3].replace(/O/g, "0");
    m = t.match(/(?:^|[^A-Z0-9])EL(\d{2})-(\d{4})-([0-9A-Z]{6})(?![0-9A-Z])/);
    if (m) return "EL" + m[1] + "-" + m[2] + "-" + m[3];
    return "";
  }
  function isAppNo(no) { return /^EL\d{2}-\d{4}-[0-9A-Z]{6}$/.test(no); }
  function isGuestNo(no) { return /^TerDPI-EL-\d{4}-M\d{2}-[0-9A-F]{8}$/.test(no); }
  function isRegNo(no) { return /^TerDPI-EL-\d{4}-R\d{2}-[0-9A-F]{8}$/.test(no); }
  function b64urlDecode(token) {
    const s = String(token || "").replace(/-/g, "+").replace(/_/g, "/");
    const pad = s + "===".slice((s.length + 3) % 4);
    const bin = atob(pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (typeof TextDecoder !== "undefined") return new TextDecoder().decode(bytes);
    return decodeURIComponent([...bin].map(c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
  }
  function decodePayload(token) {
    try {
      const o = JSON.parse(b64urlDecode(token));
      if (!o || Number(o.v) !== 2 || !o.no) return null;
      return o;
    } catch (e) { return null; }
  }
  function payloadOk(o) {
    if (!o) return false;
    const rec = {
      k: o.k, no: o.no, code: o.code, name: o.name, group: o.group, sid: o.sid,
      lab: o.lab, score: o.score, mark: o.mark, t1: o.t1, sub: o.sub || ""
    };
    return checksum(rec) === o.sum;
  }
  /* QR dagi ism/ball/vaqt raqam va tasdiqlash kodiga mosmi (qo‘lda o‘zgartirilgan havola ushlanadi) */
  function payloadHashOk(o) {
    if (!o || !o.k) return false;
    const base = ["v2", o.k, o.sub || "mehmon", String(o.name || "").toLowerCase(), o.group, o.sid, Number(o.lab), o.score, o.mark, o.t1].join("|");
    const ids = hashIds(base);
    return canonNo(o.no).slice(-8) === ids.hex && String(o.code || "").toUpperCase() === ids.code;
  }
  function parseInput(raw) {
    let s = String(raw == null ? "" : raw).trim();
    if (!s) return null;
    try {
      if (/^https?:/i.test(s)) {
        const u = new URL(s);
        const p = u.searchParams.get("sertifikat") || u.searchParams.get("s");
        if (p) s = p;
      }
    } catch (e) {}
    const embedded = s.match(/[?&](?:sertifikat|s)=([^&\s#]+)/i);
    if (embedded) { try { s = decodeURIComponent(embedded[1]); } catch (e) { s = embedded[1]; } }
    let payload = null;
    if (/^[A-Za-z0-9_-]{20,}$/.test(s) && !/^terdpi/i.test(s)) payload = decodePayload(s);
    const no = canonNo(payload && payload.no ? payload.no : s);
    let code = "";
    if (!payload) {
      const cm = s.toUpperCase().match(/[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}/);
      if (cm) code = cm[0];
    }
    if (!no && !payload) return { no: s, code: code, payload: null };
    return { no: no || canonNo(payload && payload.no), code: code, payload: payload };
  }
  function applyCode(row, code) {
    if (!row || !code || !row.code) return row;
    if (String(code).toUpperCase() !== String(row.code).toUpperCase()) {
      const bad = Object.assign({}, row, { status: "badcode", noteKey: "cert_note_badcode" });
      bad.accountText = accountText("badcode", row.k);
      return bad;
    }
    return row;
  }
  function guestFromPayload(o) {
    return pack("guest", {
      source: "payload", no: canonNo(o.no), code: o.code || "",
      name: o.name || "", group: o.group || "", sid: o.sid || "",
      lab: o.lab, labTitle: labTitle(o.lab), score: o.score, mark: o.mark, certMark: o.mark,
      t1: o.t1, k: "M", noteKey: "cert_note_guest"
    });
  }
  function payloadMissing(o) {
    return pack("missing", {
      source: "payload", no: canonNo(o.no), code: o.code || "",
      name: o.name || "", group: o.group || "", sid: o.sid || "",
      lab: o.lab, labTitle: labTitle(o.lab), score: o.score, mark: o.mark, certMark: o.mark,
      t1: o.t1, k: "R", via: VIA_SITE, noteKey: "cert_note_missing_qr"
    });
  }
  function labOfNo(no) {
    const m = /^TerDPI-EL-\d{4}-[RM]?(\d{2})-/.exec(no) || /^EL(\d{2})-/.exec(no);
    return m ? Number(m[1]) : "";
  }
  function guestShell(no) {
    const m = /^TerDPI-EL-\d{4}-M(\d{2})-/.exec(no);
    return pack("guest", {
      source: "format", no: no, lab: m ? Number(m[1]) : "", labTitle: m ? labTitle(Number(m[1])) : "",
      k: "M", noteKey: "cert_note_guest_noname"
    });
  }
  function findHere(no) { return findStored(no) || findGuest(no) || findLegacy(no) || findRecomputed(no); }
  /* yopilgan semestrlar: ELAB_AUTH ularni alohida yuklaydi (loadArchives) */
  function findAny(no) {
    let hit = findHere(no);
    if (hit && RANK[hit.status] >= RANK.revoked) return hit;
    const A = root.ELAB_AUTH;
    (A && A.archiveList ? A.archiveList() : []).forEach(a => {
      let row = null;
      closed = a;
      try { row = findHere(no); } finally { closed = null; }
      if (!row || !better(row, hit)) return;
      row.term = a.label;
      hit = row;
    });
    return hit;
  }
  /* aniq javob topildimi; topilmagan bo‘lsa, yopilgan semestrlarni ham yuklab qarash kerak */
  function settled(row) { return !!row && ["empty", "valid", "old", "revoked", "badcode"].indexOf(row.status) >= 0; }
  function lookup(raw) {
    const parsed = parseInput(raw);
    if (!parsed) return pack("empty", { noteKey: "cert_need" });
    const no = canonNo(parsed.no);
    if (no) {
      const hit = findAny(no);
      if (hit && parsed.payload && !(payloadOk(parsed.payload) && payloadHashOk(parsed.payload))) {
        return Object.assign({}, hit, { noteKey: "cert_note_qr_edited" });
      }
      if (hit) return applyCode(hit, parsed.code);
    }
    if (parsed.payload) {
      const pno = canonNo(parsed.payload.no);
      if (!payloadOk(parsed.payload) || !payloadHashOk(parsed.payload)) return pack("broken", { no: pno || no, noteKey: "cert_note_broken_qr" });
      if (parsed.payload.k === "M" || isGuestNo(pno)) return guestFromPayload(parsed.payload);
      return payloadMissing(parsed.payload);
    }
    const lab = labOfNo(no);
    const labInfo = lab ? { lab: lab, labTitle: labTitle(lab) } : {};
    if (isGuestNo(no)) return guestShell(no);
    if (isRegNo(no)) return pack("missing", Object.assign({ no: no, k: "R", via: VIA_SITE, noteKey: "cert_note_missing_reg" }, labInfo));
    if (isAppNo(no)) return pack("missing", Object.assign({ no: no, k: "R", via: VIA_APP, noteKey: "cert_note_missing_app" }, labInfo));
    return pack("missing", { no: parsed.no || "", noteKey: no ? "cert_note_missing" : "cert_note_format" });
  }
  function rows() {
    const seen = {};
    const out = [];
    const students = journalStudents().slice().sort((a, b) => (b.google ? 1 : 0) - (a.google ? 1 : 0));
    students.forEach(st => {
      Object.keys(st.labs || {}).forEach(id => {
        const lab = st.labs[id];
        const cert = certObj(lab && lab.cert);
        if (!cert || seen[canonNo(cert.no)]) return;
        seen[canonNo(cert.no)] = true;
        out.push(describeStored(st, lab, cert, false));
      });
    });
    guestList().forEach(g => {
      Object.keys(g.labs || {}).forEach(id => {
        const cert = certObj(g.labs[id] && g.labs[id].cert);
        const no = cert && canonNo(cert.no);
        if (!no || seen[no]) return;
        const row = findGuest(no);
        if (!row) return;
        seen[no] = true;
        out.push(row);
      });
    });
    out.sort((a, b) => (Number(b.t1) || 0) - (Number(a.t1) || 0));
    return out;
  }

  root.ELAB_CERT = {
    kind: kind, issue: issue, lookup: lookup, settled: settled, rows: rows, verifyUrl: U.verifyUrl,
    qrMatrix: U.qrMatrix, canonNo: canonNo, isOurs: raw => { const p = parseInput(raw); return !!(p && (canonNo(p.no) || p.payload)); }, checksum: checksum, isAppNo: isAppNo
  };
})();
