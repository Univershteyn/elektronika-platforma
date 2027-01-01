/* Google kirish, mehmon rejimi va o‘qituvchi Drive jurnali.
   Talaba o‘z tokeni bilan o‘qituvchi Drive iga yozolmaydi. Yozuv o‘qituvchi
   joylagan Apps Script orqali, uning jadvaliga tushadi. Qisqa kod reestrda
   shu manzilga bog‘lanadi. Kalit repoda yo‘q. */
(function () {
  "use strict";
  const CFG = window.ELAB_GOOGLE || { clientId: "", registryUrl: "", templateUrl: "" };
  const KEY = "elektronika_google_v1";
  const MOCK_KEY = "elektronika_drive_mock_v1";
  const MOCK = /(?:\?|&)googleMock=1(?:&|$)/.test(location.search);
  /* Sinov: eski jurnal skriptini (mehmonlarni qabul qilmaydigan) taqlid qilish. */
  const MOCK_LEGACY = MOCK && /(?:\?|&)guestLegacy=1(?:&|$)/.test(location.search);
  const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nid = s => String(s || "").trim().toLowerCase().replace(/\s+/g, "");

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; }
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }
  const U = window.ELAB_UMUMIY;
  let state = load();
  /* veb-ilovada (elektronika-tdpi.uz/ilova) kirilgan bo‘lsa, shu hisob bilan davom etiladi */
  const share = () => { if (!MOCK) U.shareSession("sayt", state); };
  if (!MOCK) { const from = U.takeSession("sayt", state); if (from) { Object.assign(state, from); save(state); } }
  let picking = false;
  let guestForm = false;

  function loadMock() {
    try { return JSON.parse(localStorage.getItem(MOCK_KEY) || "null") || { registry: {}, sheets: {} }; }
    catch (e) { return { registry: {}, sheets: {} }; }
  }
  function saveMock(m) { localStorage.setItem(MOCK_KEY, JSON.stringify(m)); }

  function makeCode() {
    const b = new Uint8Array(6);
    crypto.getRandomValues(b);
    let s = "";
    for (const n of b) s += ALPHA[n % ALPHA.length];
    return s;
  }
  function mailKey(s) {
    const e = String(s || "").trim().toLowerCase();
    const at = e.lastIndexOf("@");
    if (at < 1) return e;
    let user = e.slice(0, at);
    let host = e.slice(at + 1);
    if (host === "googlemail.com") host = "gmail.com";
    if (host === "gmail.com") {
      const plus = user.indexOf("+");
      if (plus >= 0) user = user.slice(0, plus);
      user = user.replace(/\./g, "");
    }
    return user + "@" + host;
  }
  function jwtPayload(token) {
    const p = String(token || "").split(".")[1] || "";
    const b = atob(p.replace(/-/g, "+").replace(/_/g, "/"));
    const json = decodeURIComponent([...b].map(c => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""));
    return JSON.parse(json);
  }
  function fakeJwt(payload) {
    const body = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    return "e30." + body + ".sig";
  }
  /* Jurnal skripti navbatda 20 soniyagaça kutadi: undan oldin «javob yöq» deb hisoblamaymiz. */
  const POST_MS = 50000;
  const RETRY_S = [12, 30, 60, 120, 240, 300, 300, 300];
  function validExec(url) {
    return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(url || "").trim());
  }

  /* Sörov fetch bilan ketadi va brauzerdagi Google cookie larini qöşmaydi: bir neçta
     Google hisobi oçiq bölsa, <script> usulida Google xato sahifa qaytarişi mumkin.
     fetch ötmasa, eski <script> usuli zaxira böladi. */
  async function jsonp(url, params) {
    const q = new URLSearchParams();
    Object.keys(params || {}).forEach(k => { if (params[k] != null) q.set(k, String(params[k])); });
    const ctl = new AbortController();
    let late = false;
    const timer = setTimeout(() => { late = true; ctl.abort(); }, 25000);
    try {
      const r = await fetch(url + (url.indexOf("?") >= 0 ? "&" : "?") + q.toString(), { credentials: "omit", cache: "no-store", signal: ctl.signal });
      return JSON.parse(await r.text());
    } catch (e) {
      if (late) throw new Error("Google javob bermadi");
    } finally { clearTimeout(timer); }
    return scriptTag(url, params);
  }
  function scriptTag(url, params) {
    return new Promise((resolve, reject) => {
      const cb = "elabCb" + Math.random().toString(36).slice(2, 10);
      const s = document.createElement("script");
      const timer = setTimeout(() => { cleanup(); reject(new Error("Google javob bermadi")); }, 25000);
      function cleanup() { clearTimeout(timer); try { delete window[cb]; } catch (e) { } s.remove(); }
      window[cb] = data => { cleanup(); resolve(data); };
      const q = new URLSearchParams();
      Object.keys(params || {}).forEach(k => { if (params[k] != null) q.set(k, String(params[k])); });
      q.set("callback", cb);
      s.src = url + (url.indexOf("?") >= 0 ? "&" : "?") + q.toString();
      s.onerror = () => { cleanup(); reject(new Error("Tarmoq xatosi")); };
      document.head.appendChild(s);
    });
  }
  async function postJson(url, obj, ms) {
    const join = url.indexOf("?") >= 0 ? "&" : "?", data = JSON.stringify(obj);
    const ctl = ms ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    let text;
    try {
      const r = await fetch(url + join + "action=" + encodeURIComponent(obj.action || ""), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: data,
        keepalive: data.length < 50000,
        signal: ctl ? ctl.signal : undefined
      });
      text = await r.text();
    } finally { clearTimeout(timer); }
    try { return JSON.parse(text); }
    catch (e) { throw new Error("javob"); }
  }

  const net = {
    async lookup(code) {
      if (!CFG.registryUrl) throw new Error("Sinf kodi hali ulanmagan. Sayt egasi reestrni qöyadi. Hozirça mehmon sifatida davom eting — natija jurnalga yozilmaydi.");
      const r = await jsonp(CFG.registryUrl, { action: "lookup", code: code });
      if (!r || !r.ok) throw new Error("Kod topilmadi");
      return r;
    },
    async register(code, url, token) {
      if (!CFG.registryUrl) throw new Error("Sinf kodi hali ulanmagan. Sayt egasi reestrni qöyadi. Laboratoriya va lokal jurnal işlaydi.");
      return postJson(CFG.registryUrl, { action: "register", code: code, url: url, idToken: token });
    },
    async setup(url, code, token) {
      return postJson(url, { action: "setup", code: code, idToken: token, clientId: CFG.clientId });
    },
    /* Skript yozib bölgaç özi javob beradi: bitta sörov yetadi. Avval «yozuv bormi» deb ikkinçi
       sörov ketardi va yangi natija yozilmay qolsa ham, eski yozuv turgani uçun «yozildi» çiqardi.
       check: javob qayta-qayta öqilmasa, jadvaldagi ball yuborilgan ball bilan solişitiriladi. */
    async result(url, body, check) {
      let ack = null;
      try { ack = await postJson(url, body, POST_MS); }
      catch (e) {
        if (!check) throw e;
        const got = await jsonp(url, { action: "get", code: body.code, lab: body.lab && body.lab.id, idToken: body.idToken });
        const score = body.lab && body.lab.score;
        if (!got || !got.ok || !got.found) throw e;
        if (got.done && (score == null || Number(got.score) > Number(score))) return Object.assign(got, { kept: true, best: { from: got.from, score: got.score, mark: got.gradePoint, t1: got.t1 } });
        if (score == null || String(got.score) !== String(score)) throw e;
        return got;
      }
      if (ack && ack.closed) throw Object.assign(new Error("Jurnal yopilgan"), { closed: String(ack.closed) });
      if (!ack || !ack.ok) throw Object.assign(new Error("Jurnal tasdiqlanmadi"), { code: String((ack && ack.error) || "") });
      return ack;
    },
    async list(url, token, arch) {
      const r = await jsonp(url, { action: "list", idToken: token, arch: arch });
      if (!r || !r.ok) throw new Error((r && r.error) || "Röyxat olinmadi");
      return r;
    },
    async teacher(token) {
      if (!CFG.registryUrl) return { ok: false, error: "none" };
      return postJson(CFG.registryUrl, { action: "teacher", idToken: token });
    },
    async link(code, token) {
      if (!CFG.registryUrl) throw new Error("Sinf kodi hali ulanmagan. Sayt egasi reestrni qöyadi.");
      return postJson(CFG.registryUrl, { action: "link", code: code, idToken: token });
    },
    async mark(url, token, sub, lab, gradeOverride) {
      const r = await jsonp(url, { action: "mark", idToken: token, sub: sub, lab: lab, gradeOverride: gradeOverride == null ? "" : gradeOverride });
      return r || { ok: false, error: "mark" };
    },
    async note(url, token, sub, note) {
      const r = await jsonp(url, { action: "note", idToken: token, sub: sub, note: note });
      return r || { ok: false, error: "note" };
    },
    async drop(url, token, sub) {
      const r = await jsonp(url, { action: "drop", idToken: token, sub: sub });
      return r || { ok: false, error: "drop" };
    },
    async gradeOf(url, token, code, lab) {
      return jsonp(url, { action: "get", code: code, lab: lab, idToken: token });
    },
    async version(url) {
      return jsonp(url, { action: "version" });
    },
    async top(url, token, code) {
      const r = await jsonp(url, { action: "top", code: code, idToken: token });
      if (!r || !r.ok) throw new Error((r && r.error) || "Reyting olinmadi");
      return r;
    },
    async guest(url, body) {
      const ack = await postJson(url, body, POST_MS);
      if (!ack || !ack.ok) {
        const err = new Error("Jurnal tasdiqlanmadi");
        err.code = (ack && ack.error) || "ack";
        throw err;
      }
      return ack;
    },
    async gdrop(url, token, gid) {
      const r = await jsonp(url, { action: "gdrop", idToken: token, gid: gid });
      return r || { ok: false, error: "gdrop" };
    },
    async gmove(url, token, gid, sub) {
      const r = await jsonp(url, { action: "gmove", idToken: token, gid: gid, sub: sub });
      return r || { ok: false, error: "gmove" };
    }
  };
  function mockExpired(token) {
    const info = jwtPayload(token);
    return !info || !info.exp || Number(info.exp) * 1000 < Date.now();
  }
  function mockTeacherSheet(m, token) {
    const info = jwtPayload(token);
    const code = Object.keys(m.sheets).find(c => m.sheets[c].email === info.email);
    return code ? m.sheets[code] : null;
  }
  const mock = {
    async lookup(code) {
      const m = loadMock();
      const row = m.registry[String(code || "").toUpperCase()];
      if (!row) throw new Error("Kod topilmadi");
      return { ok: true, code: code.toUpperCase(), url: row.url, teacherName: row.name, teacherEmail: row.email };
    },
    async register(code, url, token) {
      const info = jwtPayload(token);
      const m = loadMock();
      const prev = m.registry[code];
      if (prev && prev.email !== info.email) throw new Error("taken");
      Object.keys(m.registry).forEach(k => {
        if (m.registry[k].email === info.email && k !== code) delete m.registry[k];
      });
      m.registry[code] = { url: url, email: info.email, sub: info.sub, name: info.name || info.email };
      saveMock(m);
      return { ok: true, code: code, url: url };
    },
    async teacher(token) {
      const info = jwtPayload(token);
      if (!info || !info.exp || Number(info.exp) * 1000 < Date.now()) return { ok: false, error: "token" };
      const m = loadMock();
      const code = Object.keys(m.registry).find(c => {
        const row = m.registry[c];
        return row && ((row.sub && row.sub === info.sub) || (row.email && mailKey(row.email) === mailKey(info.email)));
      });
      if (!code) return { ok: false, error: "none" };
      const row = m.registry[code];
      if (!row.sub) { row.sub = info.sub; row.email = row.email || info.email; saveMock(m); }
      return { ok: true, code: code, url: row.url, teacherName: row.name, teacherEmail: row.email, sub: row.sub || info.sub };
    },
    async link(code, token) {
      const info = jwtPayload(token);
      const m = loadMock();
      code = String(code || "").toUpperCase();
      const row = m.registry[code];
      if (!row) return { ok: false, error: "code" };
      if (row.sub && row.sub === info.sub) return { ok: true, code: code, url: row.url, teacherName: row.name, teacherEmail: row.email, sub: row.sub };
      if (row.email && row.email === info.email) {
        row.sub = info.sub;
        saveMock(m);
        return { ok: true, code: code, url: row.url, teacherName: row.name, teacherEmail: row.email, sub: row.sub };
      }
      if (row.email && row.email !== info.email) return { ok: false, error: "taken" };
      const owner = m.sheets[code] && m.sheets[code].email;
      if (!owner) return { ok: false, error: "whoami" };
      if (owner !== info.email) return { ok: false, error: "owner" };
      row.email = info.email;
      row.sub = info.sub;
      row.name = info.name || row.name || info.email;
      saveMock(m);
      return { ok: true, code: code, url: row.url, teacherName: row.name, teacherEmail: row.email, sub: row.sub };
    },
    async setup(url, code, token) {
      const info = jwtPayload(token);
      const m = loadMock();
      let rows = {}, notes = {};
      Object.keys(m.sheets).forEach(c => {
        if (m.sheets[c].email === info.email) {
          Object.assign(rows, m.sheets[c].rows || {});
          Object.assign(notes, m.sheets[c].notes || {});
          delete m.sheets[c];
        }
      });
      m.sheets[code] = { email: info.email, clientId: CFG.clientId || "mock", rows: rows, notes: notes };
      saveMock(m);
      return { ok: true };
    },
    async result(url, body) {
      const code = String(body.code || "").toUpperCase();
      const info = jwtPayload(body.idToken);
      if (!info || !info.exp || Number(info.exp) * 1000 < Date.now()) throw new Error("Jurnal tasdiqlanmadi");
      const m = loadMock();
      const sh = m.sheets[code];
      if (!sh) throw new Error("Jurnal topilmadi");
      let lab = JSON.parse(JSON.stringify(body.lab || {}));
      const key = info.sub + "|" + lab.id, had = sh.rows[key];
      const m1 = U.mergeLab(had && had.lab, lab);
      lab = m1.lab;
      if (m1.kept) { had.lab = lab; saveMock(m); return { ok: true, sub: info.sub, lab: lab.id, kept: true, best: U.tryOf(lab) }; }
      if (had) keepOverride(had.lab, lab);
      sh.rows[key] = { sub: info.sub, email: info.email, ism: body.ism, familiya: body.familiya, kurs: body.kurs, guruh: body.guruh, lab: lab, updated: new Date().toISOString() };
      saveMock(m);
      return { ok: true, sub: info.sub, lab: lab.id, kept: false, best: U.labDone(lab) ? U.tryOf(lab) : null };
    },
    async top(url, token, code) {
      const m = loadMock(), sh = m.sheets[String(code || "").toUpperCase()], by = {};
      if (!sh) throw new Error("code");
      Object.values(sh.rows || {}).forEach(r => {
        const pt = Number(r.lab.gradeOverride) || Number(r.lab.gradePoint);
        if (!(pt >= 2 && pt <= 5)) return;
        const x = by[r.sub] = by[r.sub] || { sub: r.sub, name: U.person(r).name, kurs: r.kurs, guruh: r.guruh, marks: {}, pending: {}, scores: [] };
        x.marks["lab-" + r.lab.id] = pt;
        if (r.lab.score != null) x.scores.push(Number(r.lab.score));
      });
      const all = U.rankList(Object.values(by));
      return { ok: true, top: all.filter(x => x.rank <= 10).slice(0, 15), all: all, total: all.length };
    },
    async list(url, token) {
      const info = jwtPayload(token);
      const m = loadMock();
      const code = Object.keys(m.registry).find(c => {
        const row = m.registry[c];
        return row && (row.url === url || String(url).indexOf(c) >= 0) && (row.email === info.email || row.sub === info.sub);
      }) || Object.keys(m.sheets).find(c => m.sheets[c].email === info.email);
      if (!code || !m.sheets[code]) return MOCK_LEGACY ? { ok: true, rows: [], marks: true, notes: {} } : { ok: true, rows: [], marks: true, notes: {}, guests: [] };
      const pack = { ok: true, rows: Object.values(m.sheets[code].rows || {}), marks: true, notes: m.sheets[code].notes || {} };
      if (!MOCK_LEGACY) pack.guests = Object.values(m.sheets[code].guests || {});
      return pack;
    },
    async mark(url, token, sub, lab, gradeOverride) {
      if (mockExpired(token)) return { ok: false, error: "exp" };
      const info = jwtPayload(token);
      const m = loadMock();
      const code = Object.keys(m.sheets).find(c => m.sheets[c].email === info.email);
      if (!code) return { ok: false, error: "teacher" };
      const row = m.sheets[code].rows[sub + "|" + lab];
      if (!row || !row.lab) return { ok: false, error: "row" };
      if (gradeOverride === "" || gradeOverride == null) delete row.lab.gradeOverride;
      else row.lab.gradeOverride = Number(gradeOverride);
      const point = row.lab.gradeOverride || row.lab.gradeAuto;
      if (point) { row.lab.gradePoint = point; row.lab.grade = point === 5 ? 0 : point === 4 ? 1 : point === 3 ? 2 : 3; }
      saveMock(m);
      return { ok: true };
    },
    async note(url, token, sub, note) {
      if (mockExpired(token)) return { ok: false, error: "exp" };
      const info = jwtPayload(token);
      const m = loadMock();
      const code = Object.keys(m.sheets).find(c => m.sheets[c].email === info.email);
      if (!code) return { ok: false, error: "teacher" };
      m.sheets[code].notes = m.sheets[code].notes || {};
      m.sheets[code].notes[sub] = String(note || "").slice(0, 2000);
      saveMock(m);
      return { ok: true };
    },
    async drop(url, token, sub) {
      if (mockExpired(token)) return { ok: false, error: "exp" };
      const info = jwtPayload(token);
      const m = loadMock();
      const code = Object.keys(m.sheets).find(c => m.sheets[c].email === info.email);
      if (!code) return { ok: false, error: "teacher" };
      Object.keys(m.sheets[code].rows || {}).forEach(k => { if (k.indexOf(sub + "|") === 0) delete m.sheets[code].rows[k]; });
      if (m.sheets[code].notes) delete m.sheets[code].notes[sub];
      saveMock(m);
      return { ok: true };
    },
    async gradeOf(url, token, code, lab) {
      const info = jwtPayload(token);
      const m = loadMock();
      const sh = m.sheets[String(code || "").toUpperCase()];
      if (!sh) return { ok: false, error: "code" };
      const row = sh.rows[info.sub + "|" + lab];
      if (!row || !row.lab) return { ok: true, found: false };
      return { ok: true, found: true, score: row.lab.score, gradePoint: row.lab.gradePoint, gradeOverride: row.lab.gradeOverride == null ? null : row.lab.gradeOverride, from: U.labFrom(row.lab), done: U.labDone(row.lab), t1: row.lab.t1 || null };
    },
    async version(url) {
      return MOCK_LEGACY ? { ok: true, v: 2 } : { ok: true, v: 2, guest: 1 };
    },
    async guest(url, body) {
      if (MOCK_LEGACY) { const err = new Error("action"); err.code = "action"; throw err; }
      const m = loadMock();
      const sh = m.sheets[String(body.code || "").toUpperCase()];
      if (!sh) { const err = new Error("code"); err.code = "code"; throw err; }
      const lab = JSON.parse(JSON.stringify(body.lab || {}));
      delete lab.gradeOverride;
      delete lab.fromGuest;
      lab.guest = true;
      sh.guests = sh.guests || {};
      sh.guests[body.gid + "|" + lab.id] = { gid: body.gid, ism: body.ism, familiya: body.familiya, kurs: body.kurs, guruh: body.guruh, updated: new Date().toISOString(), lab: lab };
      saveMock(m);
      return { ok: true, found: true };
    },
    async gdrop(url, token, gid) {
      if (mockExpired(token)) return { ok: false, error: "exp" };
      const m = loadMock();
      const sh = mockTeacherSheet(m, token);
      if (!sh) return { ok: false, error: "teacher" };
      let n = 0;
      Object.keys(sh.guests || {}).forEach(k => { if (k.indexOf(gid + "|") === 0) { delete sh.guests[k]; n++; } });
      saveMock(m);
      return { ok: true, deleted: n };
    },
    async gmove(url, token, gid, sub) {
      if (mockExpired(token)) return { ok: false, error: "exp" };
      const m = loadMock();
      const sh = mockTeacherSheet(m, token);
      if (!sh) return { ok: false, error: "teacher" };
      const own = Object.values(sh.rows || {}).filter(r => r.sub === sub);
      if (!own.length) return { ok: false, error: "student" };
      const who = own[0];
      const moved = [], skipped = [];
      Object.keys(sh.guests || {}).forEach(k => {
        const g = sh.guests[k];
        if (g.gid !== gid) return;
        const labId = Number(g.lab.id);
        if (sh.rows[sub + "|" + labId]) { skipped.push(labId); return; }
        const lab = JSON.parse(JSON.stringify(g.lab));
        delete lab.guest;
        delete lab.gradeOverride;
        lab.fromGuest = { gid: gid, name: ((g.ism || "") + " " + (g.familiya || "")).trim(), at: new Date().toISOString() };
        sh.rows[sub + "|" + labId] = { sub: sub, email: who.email, ism: who.ism, familiya: who.familiya, kurs: who.kurs, guruh: who.guruh, lab: lab, updated: new Date().toISOString() };
        delete sh.guests[k];
        moved.push(labId);
      });
      saveMock(m);
      return { ok: true, moved: moved, skipped: skipped };
    }
  };
  const api = () => MOCK ? mock : net;

  /* Apps Script keepOverride_ nusxasi: o‘qituvchi bahosi talaba qayta yuborganda o‘chmaydi. */
  function keepOverride(prev, lab) {
    if (!lab) return lab;
    const ov = Number(prev && prev.gradeOverride);
    const had = lab.gradeOverride != null && lab.gradeOverride !== "";
    if (ov >= 2 && ov <= 5) lab.gradeOverride = ov;
    else if (had) delete lab.gradeOverride;
    else return lab;
    const point = lab.gradeOverride || Number(lab.gradeAuto);
    if (point >= 2 && point <= 5) { lab.gradePoint = point; lab.grade = 5 - point; }
    return lab;
  }
  function allowJournal() { return state.mode === "student" || state.mode === "teacher"; }

  function css() {
    if (document.getElementById("gCss")) return;
    const s = document.createElement("style");
    s.id = "gCss";
    s.textContent = `
#gOverlay{position:fixed;inset:0;z-index:2147483001;background:rgba(2,6,23,.72);display:flex;align-items:safe center;justify-content:center;padding:16px;overflow:auto}
#gOverlay[hidden]{display:none}
.gcard{width:min(460px,100%);background:#1e293b;color:#e2e8f0;border:1px solid #334155;border-radius:14px;padding:18px;box-shadow:0 24px 60px rgba(0,0,0,.45);margin:auto}
.gcard h2{margin:0 0 8px;font-size:20px}
.gcard p{color:#94a3b8;font-size:13.5px;line-height:1.45}
.gcard label{display:block;font-size:13px;margin:8px 0 4px}
.gcard input,.gcard select{width:100%;box-sizing:border-box}
.grow{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.gother{margin-top:16px;padding-top:12px;border-top:1px solid #334155}
.gother p{margin:0}.gother .grow{margin-top:8px}
.gbig{font-size:32px;letter-spacing:.18em;font-weight:800;color:#fde68a;margin:8px 0}
#gChip{font-size:12px;color:#cbd5e1;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gnote{margin:0 0 8px;font-size:13px;color:#fde68a}
.gdrive{border:1px solid #334155;border-radius:10px;padding:10px;margin:0 0 12px;background:#0f172a}
`;
    document.head.appendChild(s);
  }

  function overlay() {
    let el = document.getElementById("gOverlay");
    if (el) return el;
    el = document.createElement("div");
    el.id = "gOverlay";
    el.hidden = true;
    el.innerHTML = `
      <div class="gcard" id="gGate">
        <h2>Kim sifatida kirmoqçisiz?</h2>
        <p>Google hisobi natijani öqituvçi jurnaliga yuboradi. Mehmon ham öqituvçi kodini yozsa, natijasi jurnalning alohida «Mehmonlar» bölimiga tuşadi (tasdiqlanmagan).</p>
        <div id="gGoogleSlot"></div>
        <p id="gGateMsg"></p>
        <div class="grow"><button type="button" class="sec" id="gGuest">Mehmon sifatida davom etiş</button></div>
      </div>
      <div class="gcard" id="gRole" hidden>
        <h2>Hisobingiz</h2>
        <p id="gWho"></p>
        <div class="grow">
          <button type="button" id="gAsTeacher">Men öqituvçiman</button>
          <button type="button" class="sec" id="gAsStudent">Men talabaman</button>
        </div>
        <div class="gother">
          <p>Adaşib boşqa hisobni tanladingizmi?</p>
          <div class="grow">
            <button type="button" class="sec" id="gOther">Boşqa hisobdan kiriş</button>
            <button type="button" class="sec" id="gRoleGuest">Mehmon sifatida davom etiş</button>
          </div>
        </div>
      </div>
      <div class="gcard" id="gForm" hidden>
        <h2>Talaba ma’lumoti</h2>
        <p>Ism va familiya, kurs, guruh raqami va öqituvçi bergan integratsiya kodi.</p>
        <label for="gIsm">Ism</label><input id="gIsm" autocomplete="given-name">
        <label for="gFam">Familiya</label><input id="gFam" autocomplete="family-name">
        <label for="gKurs">Kurs</label>
        <select id="gKurs">${[1, 2, 3, 4].map(n => `<option value="${n}">${n}-kurs</option>`).join("")}</select>
        <label for="gGuruh">Guruh raqami</label>
        <select id="gGuruh">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${i + 1}-guruh</option>`).join("")}</select>
        <label for="gCode">Öqituvçi kodi</label><input id="gCode" maxlength="80" autocapitalize="characters" placeholder="Masalan K7M2QP">
        <p id="gFormMsg"></p>
        <div class="grow"><button type="button" id="gJoin">Jurnalga ulaniş</button><button type="button" class="sec" id="gBack">Orqaga</button></div>
      </div>
      <div class="gcard" id="gGuestForm" hidden>
        <h2>Mehmon sifatida kiriş</h2>
        <p>Öqituvçi kodini yozsangiz, natijangiz öqituvçi jurnalining alohida «Mehmonlar» bölimiga tuşadi. Google hisobi yöqligi uçun u «tasdiqlanmagan» deb belgilanadi. Kod yozmasangiz, natija hech qayerga yuborilmaydi.</p>
        <label for="gGIsm">Ism</label><input id="gGIsm" autocomplete="given-name" maxlength="60">
        <label for="gGFam">Familiya</label><input id="gGFam" autocomplete="family-name" maxlength="60">
        <label for="gGKurs">Kurs</label>
        <select id="gGKurs">${[1, 2, 3, 4].map(n => `<option value="${n}">${n}-kurs</option>`).join("")}</select>
        <label for="gGGuruh">Guruh raqami</label>
        <select id="gGGuruh">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}">${i + 1}-guruh</option>`).join("")}</select>
        <label for="gGCode">Öqituvçi kodi (ixtiyoriy)</label><input id="gGCode" maxlength="80" autocapitalize="characters" placeholder="Masalan K7M2QP">
        <p id="gGuestMsg"></p>
        <div class="grow"><button type="button" id="gGuestGo">Davom etiş</button><button type="button" class="sec" id="gGuestBack">Orqaga</button></div>
      </div>
      <div class="gcard" id="gAccount" hidden>
        <h2>Hisob</h2>
        <p id="gAccText"></p>
        <div class="grow"><button type="button" class="sec" id="gSignOut">Çiqiş</button><button type="button" id="gCloseAcc">Yopiş</button></div>
      </div>`;
    document.body.appendChild(el);
    document.getElementById("gGuest").onclick = () => { guestForm = true; paint(); };
    document.getElementById("gGuestGo").onclick = () => joinGuest();
    document.getElementById("gGuestBack").onclick = () => { guestForm = false; paint(); };
    document.getElementById("gAsTeacher").onclick = async () => {
      state.mode = "teacher";
      state.student = null;
      save(state);
      paint();
      await ensureTeacher();
      paint();
      if (window.TEACH && window.TEACH.Teacher) window.TEACH.Teacher.open();
    };
    document.getElementById("gAsStudent").onclick = () => { state.mode = "student"; save(state); paint(); };
    /* Adaşib tanlangan hisob unutiladi: boşqasi tanlanadi yoki hisobsiz (mehmon) davom etiladi. */
    document.getElementById("gOther").onclick = () => signOut();
    document.getElementById("gRoleGuest").onclick = () => { signOut(true); };
    document.getElementById("gBack").onclick = () => { state.mode = null; save(state); paint(); };
    document.getElementById("gJoin").onclick = () => joinStudent();
    document.getElementById("gSignOut").onclick = () => { picking = false; signOut(); };
    document.getElementById("gCloseAcc").onclick = () => { picking = false; paint(); };
    return el;
  }

  function paint() {
    css();
    const root = overlay();
    const dlg = document.getElementById("teacher");
    const showOverlay = (picking && state.mode) || (!state.mode && !state.account) || (state.account && !state.mode) || (state.mode === "student" && !state.student);
    if (showOverlay && dlg && dlg.open) dlg.close();
    const gate = document.getElementById("gGate");
    const role = document.getElementById("gRole");
    const form = document.getElementById("gForm");
    const acc = document.getElementById("gAccount");
    const gform = document.getElementById("gGuestForm");
    gate.hidden = role.hidden = form.hidden = acc.hidden = gform.hidden = true;
    if (picking && state.mode) {
      acc.hidden = false; root.hidden = false;
      document.getElementById("gAccText").textContent = noteText() || "Hisob tanlanmagan";
      return;
    }
    if (!state.mode && !state.account && guestForm) {
      gform.hidden = false; root.hidden = false;
      const last = state.lastGuest || {};
      const set = (id, v) => { const el = document.getElementById(id); if (el && !el.value && v) el.value = v; };
      set("gGIsm", last.ism); set("gGFam", last.familiya); set("gGCode", last.code);
      if (last.kurs) document.getElementById("gGKurs").value = last.kurs;
      if (last.guruh) document.getElementById("gGGuruh").value = last.guruh;
    }
    else if (!state.mode && !state.account) { gate.hidden = false; root.hidden = false; mountGoogleButton(); }
    else if (state.account && !state.mode) { role.hidden = false; root.hidden = false; document.getElementById("gWho").textContent = (state.account.name || "") + " · " + state.account.email; }
    else if (state.mode === "student" && !state.student) {
      form.hidden = false; root.hidden = false;
      const parts = String((state.account && state.account.name) || "").trim().split(/\s+/);
      const ism = document.getElementById("gIsm"), fam = document.getElementById("gFam");
      if (ism && !ism.value && parts[0]) ism.value = parts[0];
      if (fam && !fam.value && parts.length > 1) fam.value = parts.slice(1).join(" ");
    } else root.hidden = true;
    chip();
    if (window.ELAB && typeof window.ELAB.render === "function") { /* note is painted from wrapped render */ }
    const note = document.getElementById("gNote");
    if (note) note.textContent = noteText();
  }

  function noteText() {
    if (state.mode === "guest") return guestNote();
    if (state.mode === "student" && state.student) return "Öqituvçi jurnali: " + (state.student.teacherName || state.student.code) + " · kod " + state.student.code;
    if (state.mode === "teacher" && state.account) return "Öqituvçi · " + state.account.email + (state.teacher && state.teacher.code ? " · kod " + state.teacher.code : "");
    return "";
  }

  function guestNote() {
    const g = state.guest;
    if (!g || !g.code) return "Mehmon. Natija jurnalga yozilmaydi.";
    const who = "Mehmon · " + (g.teacherName ? g.teacherName + " · " : "") + "kod " + g.code + ". ";
    if (g.legacy) return who + "Öqituvçi jurnali mehmonlarni hali qabul qilmaydi (skript yangilanmagan). Natija hozirça yuborilmaydi.";
    let tail = "Natija öqituvçi jurnalining «Mehmonlar» bölimiga yoziladi (tasdiqlanmagan).";
    if (g.sync && g.sync.ok) tail += " Oxirgi yuboriş: " + hhmm(g.sync.at) + ".";
    else if (g.sync && !g.sync.ok) tail += g.sync.err === "code" ? " Kod endi işlamaydi — öqituvçidan yangi kod oling." : " Yuborilmadi. Keyingi saqlaşda qayta urinadi.";
    return who + tail;
  }

  function chip() {
    let el = document.getElementById("gChip");
    if (!el) {
      const who = document.getElementById("who");
      el = document.createElement("button");
      el.type = "button";
      el.id = "gChip";
      el.className = "sec";
      if (who && who.parentNode) who.parentNode.insertBefore(el, who.nextSibling);
      else document.querySelector("header") && document.querySelector("header").appendChild(el);
      el.onclick = () => { picking = true; paint(); };
    }
    if (state.mode === "guest") el.textContent = "Mehmon";
    else if (state.account) el.textContent = state.account.email;
    else el.textContent = "Google";
  }

  function mountGoogleButton() {
    const slot = document.getElementById("gGoogleSlot");
    if (!slot) return;
    slot.innerHTML = "";
    const msg = document.getElementById("gGateMsg");
    if (MOCK) {
      slot.innerHTML = `<p>Sinov rejimi: haqiqiy Google örniga sinov hisobi.</p><div class="grow"><button type="button" id="gMockT">Sinov: öqituvçi</button><button type="button" class="sec" id="gMockS">Sinov: talaba</button></div>`;
      document.getElementById("gMockT").onclick = () => signInMock({ sub: "teacher-sub-1", email: "oqituvchi.sinov@gmail.com", name: "Oromiddinov Sardorbek" });
      document.getElementById("gMockS").onclick = () => signInMock({ sub: "student-sub-1", email: "talaba.sinov@gmail.com", name: "Madina Aliyeva" });
    }
    if (!CFG.clientId) {
      if (!MOCK && msg) msg.textContent = "Google hali sozlanmagan. Mehmon sifatida davom eting — natija jurnalga yozilmaydi.";
      return;
    }
    if (!MOCK && msg && (!CFG.registryUrl || !CFG.templateUrl)) {
      msg.textContent = "Google bilan kiriş tayyor. Öqituvçi jurnali (namuna jadval va sinf kodi) hali ulanmagan. Mehmon sifatida davom etsangiz, natija jurnalga yozilmaydi.";
    }
    const holder = document.createElement("div");
    holder.id = "gBtn";
    slot.appendChild(holder);
    loadGis().then(() => {
      try {
        gisInit();
        google.accounts.id.renderButton(holder, { theme: "filled_blue", size: "large", text: "signin_with", shape: "rectangular", width: 320 });
      } catch (e) {
        if (msg) msg.textContent = "Google tugmasi oçilmadi. Mehmon sifatida kirişingiz mumkin — natija jurnalga yozilmaydi.";
      }
    }).catch(() => { if (msg) msg.textContent = "Google tugmasi yuklanmadi. Internetni tekşiring yoki mehmon sifatida kiring."; });
  }
  function loadGis() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("gis"));
      document.head.appendChild(s);
    });
  }
  function tokenStale(token) {
    try {
      const info = jwtPayload(token);
      if (!info || !info.exp) return true;
      return Number(info.exp) * 1000 < Date.now() + 120000;
    } catch (e) { return true; }
  }
  let credWait = null;
  function onCredential(resp) {
    if (!resp || !resp.credential) return;
    const info = jwtPayload(resp.credential);
    const keep = !!(credWait && credWait.keepMode);
    /* belgini yangilaşda boşqa hisob tanlansa, natija boşqa odamning nomiga ketib qolardi */
    if (keep && state.account && state.account.sub && info.sub !== state.account.sub) {
      const m = document.getElementById("gRenewMsg");
      if (m) m.textContent = "Bu boşqa hisob: " + info.email + ". Natija " + state.account.email + " hisobiga tegişli — şu hisobni tanlang. Hisobni almaştiriş uçun yuqoridagi hisob tugmasini bosib, «Çiqiş» ni tanlang.";
      return;
    }
    state.account = { sub: info.sub, email: info.email, name: info.name || info.email, token: resp.credential, tokenAt: Date.now() };
    if (!keep) state.mode = null;
    save(state);
    const waiting = credWait;
    credWait = null;
    if (waiting) waiting.resolve(resp.credential);
    if (keep) share();
    if (!keep) paint();
  }
  function gisInit() {
    if (!CFG.clientId || !window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({ client_id: CFG.clientId, callback: onCredential, auto_select: true, cancel_on_tap_outside: false });
  }
  function freshIdToken(force) {
    if (MOCK) {
      if (!force && state.account && state.account.token && !tokenStale(state.account.token)) return Promise.resolve(state.account.token);
      if (!force && localStorage.getItem("elab_mock_noprompt") === "1") return Promise.resolve(null);
      let old = {};
      try { if (state.account && state.account.token) old = jwtPayload(state.account.token) || {}; } catch (e) { old = {}; }
      const token = fakeJwt({
        sub: (state.account && state.account.sub) || old.sub,
        email: (state.account && state.account.email) || old.email,
        name: (state.account && state.account.name) || old.name,
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 3600
      });
      if (state.account) {
        state.account.token = token;
        state.account.tokenAt = Date.now();
        save(state);
      }
      return Promise.resolve(token);
    }
    if (!force && state.account && state.account.token && !tokenStale(state.account.token)) return Promise.resolve(state.account.token);
    return new Promise(resolve => {
      let settled = false;
      const finish = tok => { if (settled) return; settled = true; credWait = null; resolve(tok || null); };
      const timer = setTimeout(() => finish(null), 8000);
      credWait = { keepMode: true, resolve: tok => { clearTimeout(timer); finish(tok); } };
      loadGis().then(() => {
        gisInit();
        google.accounts.id.prompt(n => {
          const blocked = (n.isNotDisplayed && n.isNotDisplayed()) || (n.isSkippedMoment && n.isSkippedMoment());
          if (blocked) { clearTimeout(timer); finish(null); }
        });
      }).catch(() => { clearTimeout(timer); finish(null); });
    });
  }
  function signInMock(profile) {
    const token = fakeJwt({ sub: profile.sub, email: profile.email, name: profile.name, email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 });
    const same = state.keptTeacher && state.keptTeacher.email === profile.email ? state.keptTeacher.teacher : null;
    state.account = { sub: profile.sub, email: profile.email, name: profile.name, token: token, tokenAt: Date.now() };
    state.mode = null;
    state.student = null;
    state.teacher = same;
    picking = false;
    save(state);
    paint();
  }
  function signOut(asGuest) {
    state = { mode: null, account: null, student: null, teacher: null, keptTeacher: state.teacher && state.account ? { email: state.account.email, teacher: state.teacher } : (state.keptTeacher || null), lastGuest: state.lastGuest || null };
    picking = false;
    guestForm = asGuest === true;
    /* keyingi odamga oldingisining ismi yozilib qolmasin */
    ["gIsm", "gFam"].forEach(id => { const el = document.getElementById(id); if (el) el.value = ""; });
    ["gFormMsg", "gGuestMsg"].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = ""; });
    /* Google oldingi hisobni özi tanlab yubormasin */
    try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { }
    save(state);
    share();
    paint();
  }
  /* Bitta brauzerda hisob almaşsa, oldingi odamning işi yangisining nomidan ketib qolmasin: iş egasi
     bilan çetga olinadi, u qayta kirsa tiklanadi. Mehmon boşlagan iş esa keyin kirilgan hisobga ötadi. */
  function bindWork() {
    const S = window.ELAB && window.ELAB.S;
    if (!S) return false;
    const me = state.mode === "student" && state.student && state.account ? String(state.account.sub) : state.mode === "guest" ? "" : null;
    if (me === null) return false;
    const st = S.student, all = S.others || {}, key = me || "mehmon";
    const had = st ? String(st.sub || (/^\d{15,}$/.test(String(st.id || "")) ? st.id : "")) : "";
    let changed = false;
    if (st ? had !== me && (had || all[key]) : all[key]) {
      if (st) all[had || "mehmon"] = { student: st, labs: S.labs || {}, labId: S.labId || null, at: Date.now() };
      const mine = all[key] || {};
      delete all[key];
      S.student = mine.student || null;
      S.labs = mine.labs || {};
      S.labId = mine.student ? mine.labId || null : null;
      Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(12).forEach(k => delete all[k]);
      S.others = all;
      changed = true;
    }
    if (S.student && me && S.student.sub !== me) { S.student.sub = me; changed = true; }
    if (changed) try { localStorage.setItem("elektronika_lab_v1", JSON.stringify(S)); } catch (e) { console.warn(e); }
    return changed;
  }

  async function joinStudent() {
    const msg = document.getElementById("gFormMsg");
    const ism = document.getElementById("gIsm").value.trim();
    const familiya = document.getElementById("gFam").value.trim();
    const kurs = document.getElementById("gKurs").value;
    const guruh = document.getElementById("gGuruh").value;
    const code = document.getElementById("gCode").value.trim().toUpperCase();
    if (!ism || !familiya) { msg.textContent = "Ism va familiyani yozing."; return; }
    if (!/^[A-Z0-9]{6}$/.test(code)) { msg.textContent = "Kod 6 ta harf yoki raqam."; return; }
    msg.textContent = "Tekshirilmoqda…";
    try {
      const found = await api().lookup(code);
      state.mode = "student";
      state.student = { ism: ism, familiya: familiya, kurs: kurs, guruh: guruh, code: code, endpoint: found.url, teacherName: found.teacherName || found.teacherEmail || "", teacherEmail: found.teacherEmail || "" };
      save(state);
      share();
      bindWork();
      paint();
      if (window.ELAB && window.ELAB.render) window.ELAB.render();
    } catch (e) { msg.textContent = e.message || "Kod qabul qilinmadi"; }
  }

  function makeGid() {
    const b = new Uint8Array(11);
    crypto.getRandomValues(b);
    let s = "G";
    for (const n of b) s += ALPHA[n % ALPHA.length];
    return s;
  }
  async function joinGuest() {
    const msg = document.getElementById("gGuestMsg");
    const ism = document.getElementById("gGIsm").value.trim();
    const familiya = document.getElementById("gGFam").value.trim();
    const kurs = document.getElementById("gGKurs").value;
    const guruh = document.getElementById("gGGuruh").value;
    const code = document.getElementById("gGCode").value.trim().toUpperCase();
    const enter = guest => {
      state.mode = "guest";
      state.student = null;
      state.guest = guest;
      if (guest && guest.code) state.lastGuest = { ism: guest.ism, familiya: guest.familiya, kurs: guest.kurs, guruh: guest.guruh, code: guest.code, gid: guest.gid };
      guestForm = false;
      guestLast = {}; guestKey = "";
      save(state);
      bindWork();
      paint();
      if (window.ELAB && window.ELAB.render) window.ELAB.render();
    };
    if (!code) { enter(ism || familiya ? { ism: ism, familiya: familiya, kurs: kurs, guruh: guruh } : null); return; }
    if (!ism || !familiya) { msg.textContent = "Jurnalga yozilişi uçun ism va familiyani yozing."; return; }
    if (!/^[A-Z0-9]{6}$/.test(code)) { msg.textContent = "Kod 6 ta harf yoki raqam."; return; }
    msg.textContent = "Tekshirilmoqda…";
    try {
      const found = await api().lookup(code);
      let legacy = false;
      try { const v = await api().version(found.url); legacy = !(v && v.ok && v.guest); } catch (e) { legacy = false; }
      const last = state.lastGuest;
      const same = last && last.gid && last.code === code && nid(last.ism + last.familiya) === nid(ism + familiya);
      enter({ ism: ism, familiya: familiya, kurs: kurs, guruh: guruh, code: code, endpoint: found.url, teacherName: found.teacherName || found.teacherEmail || "", teacherEmail: found.teacherEmail || "", gid: same ? last.gid : makeGid(), legacy: legacy });
    } catch (e) { msg.textContent = e.message || "Kod qabul qilinmadi"; }
  }
  function guestReady() {
    return state.mode === "guest" && state.guest && state.guest.code && state.guest.endpoint && state.guest.gid;
  }
  let guestLast = {};
  let guestRecheck = false;
  async function pushGuest() {
    if (!guestReady()) return { skipped: true };
    const EL = window.ELAB;
    const S = EL && EL.S;
    if (!S || !S.labId || !window.TEACH || !window.TEACH.TJ) return { skipped: true };
    const L = EL.LABS.find(x => x.id === S.labId);
    const ld = S.labs && S.labs[S.labId];
    if (!L || !L.ready || !ld) return { skipped: true };
    const g = state.guest;
    if (g.legacy) {
      if (guestRecheck) return { legacy: true };
      guestRecheck = true;
      try { const v = await api().version(g.endpoint); if (!(v && v.ok && v.guest)) return { legacy: true }; } catch (e) { return { legacy: true }; }
      g.legacy = false;
    }
    const lab = window.TEACH.TJ.labSnap(L, ld);
    const sig = JSON.stringify(Object.assign({}, lab, { updated: 0 }));
    if (guestLast[lab.id] === sig) return { same: true };
    try {
      await api().guest(g.endpoint, { action: "guest", code: g.code, gid: g.gid, ism: g.ism, familiya: g.familiya, kurs: g.kurs, guruh: g.guruh, lab: lab });
      guestLast[lab.id] = sig;
      g.sync = { at: Date.now(), lab: lab.id, ok: true };
    } catch (e) {
      if (e && e.code === "action") g.legacy = true;
      g.sync = { at: Date.now(), lab: lab.id, ok: false, err: (e && e.code) || "net" };
    }
    save(state);
    const note = document.getElementById("gNote");
    if (note) note.textContent = noteText();
    return g.sync;
  }
  /* Mehmonda ham faqat bosqiç özgarganda yuboriladi, ötmasa özi qayta urinadi. */
  let guestTimer = null, guestKey = "", guestDue = false, guestTries = 0;
  function planGuest(ms) {
    clearTimeout(guestTimer);
    guestTimer = setTimeout(async () => {
      guestTimer = null; guestDue = false;
      let out = null;
      try { out = await pushGuest(); } catch (e) { console.warn(e); }
      if (out && out.ok === false && out.err !== "action" && guestTries < RETRY_S.length) planGuest(RETRY_S[guestTries++] * (600 + Math.random() * 800));
      else guestTries = 0;
    }, ms);
  }
  function queueGuest() {
    if (!guestReady()) return;
    const S = window.ELAB && window.ELAB.S, ld = S && S.labId && S.labs && S.labs[S.labId];
    if (!ld) return;
    const key = [state.guest.gid, S.labId, Number(ld.max) || 0, ld.t1 || 0, (ld.cert && ld.cert.no) || ""].join("|");
    if (key === guestKey) return;
    guestKey = key; guestDue = true; guestTries = 0;
    planGuest(ld.t1 ? 700 + Math.random() * 1300 : 1500 + Math.random() * 5500);
  }

  async function createCode(url) {
    if (!state.account || state.mode !== "teacher") throw new Error("Avval öqituvçi sifatida Google bilan kiring");
    if (!MOCK && !CFG.registryUrl) throw new Error("Sinf kodi hali ulanmagan. Sayt egasi reestrni qöyadi. Laboratoriya va lokal jurnal işlaydi.");
    const code = makeCode();
    const endpoint = MOCK ? ("mock://" + code) : String(url || "").trim();
    if (!MOCK && !validExec(endpoint)) throw new Error("Manzil https://script.google.com/macros/s/…/exec bölişi kerak");
    const token = await teacherToken();
    const set = await api().setup(endpoint, code, token).catch(() => null);
    /* Skript aniq rad etdi: heç narsa özgarmadi, eski kod işlayveradi. */
    if (set && set.ok === false) throw new Error(codeErrorText(set.error));
    let reg = null;
    if (set) reg = await api().register(code, endpoint, token).catch(() => null);
    if (!reg || reg.ok === false) {
      const real = await syncCode(token);
      if (real !== code) {
        const why = reg && reg.error ? codeErrorText(reg.error) : "Google bilan aloqa uzildi.";
        if (real) throw new Error("Yangi kod yozilmadi: " + why + " Amaldagi kod: " + real + ".");
        throw new Error(why + (state.codeCheck ? " Sahifani yangilab, kodni qayta tekşiring." : ""));
      }
    }
    state.codeCheck = false;
    state.teacher = { code: code, endpoint: endpoint, linked: true };
    save(state);
    share();
    return code;
  }
  async function teacherToken() {
    let token = await freshIdToken(false);
    if (!token && state.account && !tokenStale(state.account.token)) token = state.account.token;
    if (!token) throw new Error(lookupErrorText("exp") + " Sahifani yangilab, Google bilan qayta kiring.");
    return token;
  }
  function codeErrorText(code) {
    if (code === "token" || code === "exp" || code === "aud") return lookupErrorText(code);
    if (code === "owner") return "Bu jurnal boşqa Google hisobiga tegişli.";
    if (code === "taken") return "Bu kod band. Qayta urinib köring.";
    return "Google skripti rad etdi (" + (code || "javob") + ").";
  }
  /* Kod almaşişi yarim yölda uzilsa: haqiqiy kod — reestrdagisi. Jurnal skriptiga ham
     öşa kod yoziladi, aks holda talabalar natijasi qabul qilinmaydi. */
  async function syncCode(token) {
    state.codeCheck = true;
    save(state);
    let rec = null;
    try { rec = await api().teacher(token); } catch (e) { return ""; }
    if (rec && rec.error === "none") { state.codeCheck = false; save(state); return ""; }
    if (!rec || !rec.ok || !rec.code || !rec.url) return "";
    state.teacher = { code: rec.code, endpoint: rec.url, linked: true };
    save(state);
    try {
      const set = await api().setup(rec.url, rec.code, token);
      if (set && set.ok) { state.codeCheck = false; save(state); }
    } catch (e) { }
    return rec.code;
  }

  function linkText(error) {
    if (error === "whoami") return "Jurnal skriptida egasini tasdiqlaş (whoami) yöq. Öz jadval nusxangizda Kengaytmalar → Apps Script kodini yangi nusxa bilan almaştiring. Söng Joylaştiriş → Joylaştirişlarni boşqariş → qalamça → Yangi versiya → Joylaştiriş. Şundan keyin kodni şu yerga qayta yozing.";
    if (error === "taken" || error === "owner") return "Bu kod boşqa Google hisobiga tegişli.";
    if (error === "code") return "Kod topilmadi. 6 ta belgini tekşiring.";
    if (error === "action") return "Reestr skripti hali yangilanmagan. Sayt egasi docs/registry-apps-script.gs ni yangi versiya qilib joylaşi kerak. Şu brauzerda jurnal allaqaçon oçilgan bölsa, u saqlanadi.";
    return "Boğlanmadi. Qayta urinib köring.";
  }

  let teacherJob = null;
  function lookupErrorText(code) {
    if (code === "token" || code === "exp") return "Google belgisi eskirgan. Qayta urinib, hisobni yangilang.";
    if (code === "aud") return "Google belgisi bu sayt uçun emas.";
    if (code === "action") return "Reestr skripti yangilanmagan. Sayt egasi yangi nusxani joylaşi kerak.";
    if (code === "javob") return "Reestr javobini öqib bölmadi.";
    if (code === "none") return "Bu hisobda jurnal yöq.";
    return "Jurnalni olişda xato.";
  }
  async function ensureTeacher() {
    if (!state.account || state.mode !== "teacher") return state.teacher || null;
    if (!MOCK && !CFG.registryUrl) return state.teacher || null;
    if (teacherJob) return teacherJob;
    teacherJob = (async () => {
      state.lookup = { status: "loading", error: "" };
      let rec = null;
      try {
        let token = await freshIdToken(false);
        if (!token) token = state.account.token;
        rec = await api().teacher(token);
        if (rec && (rec.error === "token" || rec.error === "aud" || rec.error === "exp")) {
          const again = await freshIdToken(true);
          if (again) rec = await api().teacher(again);
        }
      } catch (e) {
        rec = { ok: false, error: e && e.message === "javob" ? "javob" : "javob" };
      }
      if (rec && rec.ok && rec.code && rec.url) {
        state.teacher = { code: rec.code, endpoint: rec.url, linked: true };
        state.lookup = { status: "ok", error: "" };
        state.syncMsg = "";
        save(state);
        share();
        if (state.codeCheck) { const tok = await freshIdToken(false); if (tok) await syncCode(tok); }
        try { await refreshDrive(); } catch (e) { state.syncMsg = e.message || "Jadval yangilanmadi"; save(state); }
        return state.teacher;
      }
      const err = (rec && rec.error) || "javob";
      state.lookup = { status: err === "none" ? "none" : "error", error: err };
      state.syncMsg = lookupErrorText(err);
      save(state);
      if (state.teacher && state.teacher.code && state.teacher.endpoint) {
        state.teacher.linked = true;
        save(state);
        return state.teacher;
      }
      return null;
    })();
    try { return await teacherJob; }
    finally { teacherJob = null; }
  }

  async function linkExisting(code) {
    if (!state.account || state.mode !== "teacher") throw new Error("Avval öqituvçi sifatida Google bilan kiring");
    const rec = await api().link(String(code || "").trim().toUpperCase(), state.account.token);
    if (!rec || !rec.ok) {
      const err = new Error(linkText(rec && rec.error));
      err.code = rec && rec.error;
      throw err;
    }
    state.teacher = { code: rec.code, endpoint: rec.url, linked: true };
    save(state);
    try { await refreshDrive(); } catch (e) { state.syncMsg = e.message || ""; }
    return rec.code;
  }

  function legacyScript(res) {
    return res && (res.error === "action" || res.ok === false && res.error === "action");
  }

  /* Google ID belgisi 1 soat yashaydi. Laboratoriya ko‘pincha undan uzoq davom etadi:
     eski belgi bilan yuborilgan natija (va sertifikat raqami) jurnalga yetmasdi.
     Endi har yuborishdan oldin belgi yangilanadi; yetmagan natija eslab qolinadi
     va keyingi saqlashda, sahifa qayta ochilganda yoki tugma bilan qayta yuboriladi. */
  let silentTried = false;
  async function studentToken(interactive) {
    const cur = state.account && state.account.token;
    if (cur && !tokenStale(cur)) return cur;
    if (!interactive && silentTried) return null;
    silentTried = true;
    const tok = await freshIdToken(false);
    if (tok || !interactive) return tok;
    return renewByButton();
  }
  function syncSet(labId, rec) {
    state.sync = state.sync || {};
    state.sync[labId] = Object.assign({ at: Date.now() }, rec);
    save(state);
    paintSync();
  }
  function studentRecord() {
    const S = window.ELAB && window.ELAB.S;
    const id = S && S.student && S.student.id ? S.student.id : (state.account && state.account.sub);
    return window.TEACH && window.TEACH.TJ ? window.TEACH.TJ.load().students[nid(id)] : null;
  }
  /* Jurnalga har bir bosişda emas, faqat ahvol özgarganda yuboriladi: yangi bosqiç oçildi, iş
     yakunlandi, sertifikat oldi yoki yakunlangan işning balli özgardi. Oraliqdagi işlar keyingi
     yuborişda birga ketadi (brauzerda saqlanib turadi). */
  function stageKey(labId) {
    const S = window.ELAB && window.ELAB.S;
    const ld = S && S.labs && S.labs[labId];
    if (!ld || !state.student) return "";
    const rec = studentRecord();
    const lab = (rec && rec.labs && rec.labs[labId]) || {};
    return [state.student.code, Number(ld.max) || 0, ld.t1 || 0, (ld.cert && ld.cert.no) || "", ld.t1 ? [lab.score, lab.gradePoint].join("/") : ""].join("|");
  }
  /* Yuborişlar navbat bilan ketadi: sekin ketgan eski natija yangisining ustiga yozilmasin. */
  let flight = Promise.resolve();
  function pushLab(labId, interactive, carry) {
    const run = flight.then(() => pushOne(labId, interactive, carry));
    flight = run.catch(() => { });
    return run;
  }
  async function pushOne(labId, interactive, carry) {
    if (state.mode !== "student" || !state.student || !state.account) return { skipped: true };
    const rec = studentRecord();
    const lab = rec && rec.labs && rec.labs[labId];
    if (!lab) return { skipped: true };
    const stage = stageKey(labId);
    const before = (state.sync || {})[labId] || {};
    if (!interactive && !carry && stage && before.ok && before.stage === stage) return { ok: true, lab: labId, same: true };
    const certNo = lab.cert && lab.cert.no ? lab.cert.no : "";
    const tries = Number(before.tries) || 0;
    syncSet(labId, { ok: false, busy: true, cert: certNo, tries: tries, tried: stage });
    const token = await studentToken(!!interactive);
    if (!token) { syncSet(labId, { ok: false, busy: false, err: "token", cert: certNo }); throw new Error("token"); }
    /* qayta yuborishda o‘qituvchi qo‘ygan bahoni o‘chirib yubormaslik */
    if (carry && (lab.gradeOverride == null || lab.gradeOverride === "")) {
      try {
        const cur = await api().gradeOf(state.student.endpoint, token, state.student.code, labId);
        const ov = cur && cur.found ? Number(cur.gradeOverride) : NaN;
        if (ov >= 2 && ov <= 5) lab.gradeOverride = ov;
      } catch (e) { }
    }
    let ack = null;
    try {
      ack = await api().result(state.student.endpoint, {
        action: "result", idToken: token, code: state.student.code,
        ism: state.student.ism, familiya: state.student.familiya, kurs: state.student.kurs, guruh: state.student.guruh, lab: lab
      }, tries > 0);
    } catch (e) {
      const why = e && e.closed ? "closed" : e && (e.code === "token" || e.code === "exp") ? "token" : "net";
      syncSet(labId, { ok: false, busy: false, err: why, closed: (e && e.closed) || "", cert: certNo, tries: tries + 1, tried: stage });
      if (why === "net") planRetry();
      throw e;
    }
    state.lastSync = Date.now();
    syncSet(labId, { ok: true, busy: false, err: "", cert: certNo, stage: stage, tries: 0, best: ack && ack.kept && ack.best ? ack.best : null });
    retryN = 0;
    return { ok: true, lab: labId };
  }

  /* Ötmagan natija özi qayta yuboriladi. Vaqtlar tasodifiy: butun guruh bir daqiqada urinib,
     jurnalni yana band qilmasin. Sahifa yopilsa, keyingi oçilişda yuboriladi. */
  let retryN = 0, retryTimer = null;
  function planRetry(soon) {
    if (retryTimer || state.mode !== "student") return;
    if (retryN >= RETRY_S.length) return;
    const s = soon ? 6 : RETRY_S[retryN++];
    retryTimer = setTimeout(async () => {
      retryTimer = null;
      try { await resendAll(false, true); } catch (e) { console.warn(e); }
      if (waiting().length) planRetry();
      paintSync();
    }, s * (600 + Math.random() * 800));
    paintSync();
  }
  /* özi yuborsa böladiganlari: Google muddati tugagan yoki semestr yopilgani tugma bilan */
  function waiting() {
    return unsent().filter(id => { const s = (state.sync || {})[id]; return !s || !s.err || s.err === "net"; });
  }
  async function pushNow(interactive) {
    const S = window.ELAB && window.ELAB.S;
    if (!S || !S.labId || !S.student) return { skipped: true };
    return pushLab(S.labId, interactive === true);
  }
  /* jurnalga yetmagan laboratoriyalar: xato bilan tugagan yoki sertifikati bor-u, yuborilgani tasdiqlanmagan */
  function unsent() {
    if (state.mode !== "student" || !state.student || !state.account) return [];
    const rec = studentRecord();
    if (!rec || !rec.labs) return [];
    const sync = state.sync || {};
    return Object.keys(rec.labs).filter(id => {
      const lab = rec.labs[id];
      const s = sync[id];
      if (s && s.busy && Date.now() - s.at < 60000) return false;
      if (s && !s.ok) return true;
      /* sahifa yuboriş ulgurmasdan yopilgan: keyingi bosqiç saqlangan, jurnalga ketmagan */
      if (s && s.stage && !pushDue[id] && stageKey(id) && s.stage !== stageKey(id)) return true;
      if (lab && lab.cert && lab.cert.no && lab.cert.k === "R") return !(s && s.ok && s.cert === lab.cert.no);
      return false;
    }).map(Number);
  }
  async function resendAll(interactive, auto) {
    const ids = auto ? waiting() : unsent();
    let ok = 0;
    for (const id of ids) {
      try { await pushLab(id, interactive, true); ok++; } catch (e) { if (auto || e && e.message === "token") break; }
    }
    return { ok: ok, total: ids.length };
  }
  function syncHtml(labId) {
    const s = (state.sync || {})[labId];
    const btn = ` <button type="button" class="sec" data-gresend="1">Jurnalga qayta yuboriş</button>`;
    if (!s || s.busy) return "Sertifikat öqituvçi jurnaliga yozilmoqda…";
    if (s.ok && s.best) return "✓ " + bestText(s.best) + " Sertifikat şu natija uçun beriladi (" + hhmm(s.at) + ").";
    if (s.ok) return "✓ Natija va sertifikat öqituvçi jurnaliga yozildi (" + hhmm(s.at) + ").";
    if (s.err === "closed") return `<span class="bad">⚠ «${esc(s.closed)}» yopilgan: bu kod bilan yangi natija qabul qilinmaydi. Öqituvçidan yangi kodni olib, hisobingizni şu kod bilan qayta ulang.</span>` + btn;
    const why = s.err === "token" ? "Google kiriş muddati tugagan." : "Internet yoki jurnal javob bermadi." + (retryTimer ? " Sahifa oçiq tursa, özi qayta yuboriladi." : "");
    return `<span class="bad">⚠ Natija öqituvçi jurnaliga yetib bormadi. ${why} Yuborilmaguniça öqituvçi bu sertifikatni tekşira olmaydi.</span>` + btn;
  }
  /* Bitta iş saytda ham, ilovada ham bajarilsa: jurnalda eng yaxşi natija qoladi */
  function bestText(b) {
    return "Jurnalda şu işning yuqoriroq natijasi turibdi: " + b.score + " ball" + (b.mark ? ", baho " + b.mark : "") + " (" + (b.from === "ilova" ? "ilovada" : "saytda") + " topşirilgan).";
  }
  function hhmm(t) { return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
  function paintSync() {
    const S = window.ELAB && window.ELAB.S;
    const el = document.getElementById("gCertSync");
    const ld = S && S.labId && S.labs && S.labs[S.labId];
    if (el && ld && ld.cert && ld.cert.k === "R") el.innerHTML = syncHtml(S.labId);
    const bar = document.getElementById("gSyncBar");
    if (!bar) return;
    const ids = unsent().filter(id => { const s = (state.sync || {})[id]; return s && !s.ok && !s.busy; });
    const now = S && S.labId && (state.sync || {})[S.labId], best = !ids.length && ld && now && now.ok && now.best;
    bar.hidden = !ids.length && !best;
    bar.innerHTML = best ? esc(bestText(best)) + (ld.t1 ? "" : " Işni qayta bajarsangiz, bahongiz pasaymaydi: eng yaxşi natija qoladi.") : ids.length ? `⚠ ${ids.map(id => id + "-laboratoriya").join(", ")} natijasi öqituvçi jurnaliga yetib bormagan${retryTimer ? ", özi qayta yuboriladi" : ""}. <button type="button" class="sec" data-gresend="1">Jurnalga qayta yuboriş</button>` : "";
  }
  /* Belgini jim yangilab bo‘lmasa: Google tugmasi bilan qayta tanlash (talaba holati saqlanadi) */
  function renewByButton() {
    return new Promise(resolve => {
      let box = document.getElementById("gRenew");
      if (box) box.remove();
      box = document.createElement("div");
      box.id = "gRenew";
      box.style.cssText = "position:fixed;inset:0;z-index:2147483002;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px";
      box.innerHTML = `<div class="gcard"><h2>Google hisobini yangilaş</h2><p>Natijani öqituvçi jurnaliga yuboriş uçun Google hisobingizni qayta tanlang (${esc(state.account && state.account.email)}). Laboratoriya ma’lumotlari saqlanadi.</p><div id="gRenewSlot"></div><p id="gRenewMsg"></p><div class="grow"><button type="button" class="sec" id="gRenewNo">Keyinroq</button></div></div>`;
      document.body.appendChild(box);
      const done = tok => { credWait = null; box.remove(); resolve(tok || null); };
      credWait = { keepMode: true, resolve: done };
      document.getElementById("gRenewNo").onclick = () => done(null);
      const slot = document.getElementById("gRenewSlot");
      if (MOCK) {
        slot.innerHTML = `<button type="button" id="gRenewMock">Sinov: hisobni yangilaş</button>`;
        document.getElementById("gRenewMock").onclick = () => onCredential({
          credential: fakeJwt({ sub: state.account.sub, email: state.account.email, name: state.account.name, email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 })
        });
        return;
      }
      loadGis().then(() => {
        gisInit();
        google.accounts.id.renderButton(slot, { theme: "filled_blue", size: "large", text: "continue_with", shape: "rectangular", width: 300 });
      }).catch(() => { const m = document.getElementById("gRenewMsg"); if (m) m.textContent = "Google tugmasi yuklanmadi. Internetni tekşiring."; });
    });
  }
  const pushDue = {};
  function queuePush() {
    if (state.mode !== "student") return;
    const S = window.ELAB && window.ELAB.S;
    const id = S && S.labId, key = id ? stageKey(id) : "";
    if (!key) return;
    const cur = (state.sync || {})[id];
    const due = pushDue[id];
    if (due ? due.key === key : cur && cur.ok && cur.stage === key) return;
    if (!due && cur && !cur.ok && cur.tried === key && (cur.busy || retryTimer)) return;
    if (due) clearTimeout(due.timer);
    /* bosqiçlar 1,5–7 soniya orasida tarqaladi, yakuniy natija tezroq ketadi */
    const last = S.labs[id].t1;
    const ms = last ? 700 + Math.random() * 1300 : 1500 + Math.random() * 5500;
    pushDue[id] = { key: key, timer: setTimeout(() => { delete pushDue[id]; pushLab(id).catch(e => console.warn(e)); }, ms) };
  }

  /* Yopilgan semestrlar (jurnal skripti 5-versiya) faqat sertifikat tekshiruvi uchun o‘qiladi.
     Ular o‘zgarmaydi: sahifa ochiq turganda bir marta yuklanadi, brauzerda saqlanmaydi va
     hozirgi jurnalga qo‘shilmaydi. */
  let terms = { endpoint: "", list: [] };
  const archives = {};
  const archKey = t => terms.endpoint + "|" + t.id;
  function closedTerms() { return state.teacher && state.teacher.endpoint === terms.endpoint ? terms.list : []; }
  function archivesLeft() { return closedTerms().filter(t => !archives[archKey(t)]).length; }
  function archiveList() { return closedTerms().map(t => archives[archKey(t)]).filter(Boolean); }
  function archiveOf(term, pack) {
    const out = { label: String(term.label || ""), students: {}, guests: {} };
    const put = (box, id, row, extra) => {
      if (!id || !row.lab || !row.lab.id) return;
      const rec = box[id] || (box[id] = Object.assign({
        name: U.person(row).name, ism: row.ism || "", familiya: row.familiya || "",
        group: (row.kurs ? row.kurs + "-kurs, " : "") + (row.guruh ? row.guruh + "-guruh" : ""), labs: {}
      }, extra));
      rec.labs[row.lab.id] = row.lab;
    };
    (pack.rows || []).forEach(row => { if (row) put(out.students, nid(row.sub), row, { id: row.sub, email: row.email, google: true }); });
    (pack.guests || []).forEach(row => { if (row) put(out.guests, row.gid, row, { gid: row.gid }); });
    return { label: out.label, students: Object.values(out.students), guests: Object.values(out.guests) };
  }
  async function loadArchives() {
    const need = closedTerms().filter(t => !archives[archKey(t)]);
    if (!need.length) return;
    const endpoint = terms.endpoint, token = await teacherToken();
    await Promise.all(need.map(async t => {
      const key = archKey(t);
      const pack = await api().list(endpoint, token, t.id);
      if (pack.arch !== t.id) throw new Error("Yopilgan semestr olinmadi");
      archives[key] = archiveOf(t, pack);
    }));
  }

  function applyRows(pack) {
    const TJ = window.TEACH && window.TEACH.TJ;
    if (!TJ) return 0;
    terms = { endpoint: (state.teacher && state.teacher.endpoint) || "", list: (pack && Array.isArray(pack.terms) && pack.terms) || [] };
    const rows = Array.isArray(pack) ? pack : ((pack && pack.rows) || []);
    const marks = !!(pack && pack.marks);
    const notes = (pack && pack.notes) || {};
    const j = TJ.load();
    if (marks) {
      Object.keys(j.students).forEach(id => { if (j.students[id] && j.students[id].google) delete j.students[id]; });
    }
    const seen = {};
    rows.forEach(row => {
      if (!row || !row.sub || !row.lab) return;
      const id = nid(row.sub);
      const rec = j.students[id] || { id: row.sub, first: Date.now(), labs: {}, ai: 0, note: "" };
      rec.name = U.person(row).name;
      rec.ism = row.ism || ""; rec.familiya = row.familiya || ""; rec.kurs = row.kurs; rec.guruh = row.guruh;
      rec.group = row.kurs + "-kurs, " + row.guruh + "-guruh";
      rec.email = row.email;
      rec.google = true;
      if (!marks) {
        const prevLab = rec.labs[row.lab.id];
        if (prevLab && prevLab.gradeOverride != null && row.lab.gradeOverride == null) row.lab.gradeOverride = prevLab.gradeOverride;
      }
      rec.labs[row.lab.id] = row.lab;
      rec.last = row.lab.updated || Date.now();
      if (notes[row.sub] != null) rec.note = notes[row.sub];
      j.students[id] = rec;
      seen[id] = true;
    });
    Object.keys(notes).forEach(sub => {
      const id = nid(sub);
      if (j.students[id]) j.students[id].note = notes[sub];
    });
    if (pack && !Array.isArray(pack)) {
      if (Array.isArray(pack.guests)) {
        const guests = {};
        pack.guests.forEach(row => {
          if (!row || !row.gid || !row.lab || !row.lab.id) return;
          const g = guests[row.gid] || { gid: row.gid, labs: {}, last: 0 };
          g.name = U.person(row).name;
          g.group = (row.kurs ? row.kurs + "-kurs, " : "") + (row.guruh ? row.guruh + "-guruh" : "");
          g.labs[row.lab.id] = row.lab;
          const t = Date.parse(row.updated || "") || row.lab.updated || 0;
          if (t > g.last) g.last = t;
          guests[row.gid] = g;
        });
        j.guests = guests;
        j.guestCaps = true;
      } else {
        j.guestCaps = false;
      }
    }
    TJ.save(j);
    state.journalMarks = marks;
    save(state);
    return Object.keys(seen).length;
  }
  async function refreshDrive() {
    if (!state.account || !state.teacher) throw new Error("Avval kod oling");
    let token = await freshIdToken(false);
    if (!token) token = state.account.token;
    let pack;
    try { pack = await api().list(state.teacher.endpoint, token); }
    catch (e) {
      const code = e && e.message;
      if (code === "token" || code === "exp" || code === "aud") throw new Error(lookupErrorText(code) + " Sahifani yangilab, Google hisobini qayta tanlang.");
      throw e;
    }
    const n = applyRows(pack);
    if (window.TEACH && window.TEACH.Teacher && window.TEACH.Teacher.auth) window.TEACH.Teacher.render();
    return n;
  }
  /* O‘qituvchi amallari: Google belgisi 1 soatda eskiradi, shuning uchun har amaldan oldin yangilanadi. */
  async function teacherCall(run) {
    if (!state.account || !state.teacher) return { skipped: true };
    let token = await freshIdToken(false);
    if (!token) token = state.account.token;
    const res = await run(token);
    if (legacyScript(res)) return { legacy: true };
    const code = res && res.ok === false && res.error;
    if (code === "token" || code === "exp" || code === "aud") return Object.assign({}, res, { message: lookupErrorText(code) });
    return res;
  }
  async function saveMark(sub, lab, gradeOverride) {
    return teacherCall(token => api().mark(state.teacher.endpoint, token, sub, lab, gradeOverride));
  }
  async function saveNote(sub, note) {
    return teacherCall(token => api().note(state.teacher.endpoint, token, sub, note));
  }
  /* Sertifikatda öqituvçi ismi ostida uning gmaili turadi. Avvalroq ulangan talabada gmail saqlanmagan —
     sinf kodi böyiça reestrdan bir marta olinadi (reestrga uni öqituvçining Google hisobi yozgan). */
  async function teacherInfo() {
    const who = state.mode === "guest" ? state.guest : state.mode === "student" ? state.student : null;
    if (!who || !who.code || who.teacherEmail) return;
    try {
      const r = await api().lookup(who.code);
      if (!r || !r.teacherEmail) return;
      who.teacherEmail = r.teacherEmail;
      if (r.teacherName) who.teacherName = r.teacherName;
      save(state);
    } catch (e) { }
  }
  async function gradeOf(labId) {
    if (!state.account || state.mode !== "student" || !state.student) return null;
    try { return await api().gradeOf(state.student.endpoint, (await studentToken(false)) || state.account.token, state.student.code, labId); }
    catch (e) { return null; }
  }
  /* Reytingni jurnal skripti hisoblaydi — ilovadagi bilan bir xil (laboratoriya + nazoratlar). */
  async function ranking() {
    if (!state.account || state.mode !== "teacher" || !state.teacher) return null;
    return api().top(state.teacher.endpoint, await teacherToken(), state.teacher.code);
  }
  async function dropGuest(gid) {
    const res = await teacherCall(token => api().gdrop(state.teacher.endpoint, token, gid));
    if (res && res.ok) { try { await refreshDrive(); } catch (e) { } }
    return res;
  }
  async function moveGuest(gid, sub) {
    const res = await teacherCall(token => api().gmove(state.teacher.endpoint, token, gid, sub));
    if (res && res.ok) { try { await refreshDrive(); } catch (e) { } }
    return res;
  }
  async function dropStudent(sub) {
    return teacherCall(token => api().drop(state.teacher.endpoint, token, sub));
  }

  function teacherCard() {
    if (!window.TEACH || !window.TEACH.Teacher || !window.TEACH.Teacher.auth) return;
    if (window.TEACH.Teacher.tab !== "journal" && window.TEACH.Teacher.tab !== "set") return;
    const pane = document.getElementById("tPane");
    if (!pane || document.getElementById("gDrive")) return;
    const linked = state.teacher && state.teacher.code && state.teacher.linked;
    const look = state.lookup || { status: state.mode === "teacher" && state.account && !linked ? "loading" : "", error: "" };
    const tpl = CFG.templateUrl ? `<a class="sec" style="display:inline-block;padding:7px 14px;border-radius:6px;text-decoration:none" target="_blank" rel="noopener" href="${esc(CFG.templateUrl)}">Jadval nusxasini oliş</a>` : `<span>Namuna jadval hali ulanmagan. Sayt egasi havolani qöygaç, şu yerda «Jadval nusxasini oliş» çiqadi. Hozirça lokal jurnal işlaydi.</span>`;
    const setup = `<p>Bu Google hisobida hali jurnal yöq. Birinçi marta şunday oçiladi.</p>
        <ol style="margin:8px 0 8px 18px;color:#cbd5e1;font-size:13.5px"><li>${tpl}</li><li>Nusxada: Kengaytmalar → Apps Script → Joylaştiriş → Veb-ilova. Bajariş: Men. Kiriş: Hamma.</li><li>…/exec manzilini quyiga qöying.</li></ol>
        ${MOCK ? "" : `<input id="gExec" placeholder="https://script.google.com/macros/s/…/exec">`}
        <div class="grow"><button type="button" id="gMint">${MOCK ? "Sinov kodini oliş" : "Kodni oliş"}</button></div>`;
    const advanced = `<details id="gAdv"><summary style="color:#64748b;font-size:12px">Qölda boğlaş</summary>
        <label for="gOldCode">Integratsiya kodi</label><input id="gOldCode" maxlength="12" autocapitalize="characters" placeholder="Masalan K7M2QP">
        <div class="grow"><button type="button" class="sec" id="gLink">Şu hisobga boğlaş</button></div></details>`;
    const errLine = look.error ? `<p style="color:#64748b;font-size:12px;margin:6px 0 0">reestr: ${esc(look.error)}</p>` : "";
    let body = "";
    if (linked) {
      body = `<div class="gbig" id="gCodeBig">${esc(state.teacher.code)}</div><p>Şu kodni talabalarga bering. Talabalar va baholar Google jadvalingizdan keladi — telefon va kompyuterda bir xil.</p><div class="grow"><button type="button" id="gCopy">Kodni nusxalaş</button><button type="button" class="sec" id="gPull">Jadvaldan yangilaş</button><button type="button" class="sec" id="gNew">Yangi kod</button></div><p id="gDriveMsg">${esc(state.syncMsg || "")}</p>`;
    } else if (look.status === "loading") {
      body = `<p id="gDriveMsg">Jurnal qidirilmoqda…</p>`;
    } else if (look.status === "none" && state.mode === "teacher" && state.account) {
      body = setup + advanced + `<p id="gDriveMsg"></p>` + errLine;
    } else if (state.mode === "teacher" && state.account) {
      body = `<p>${esc(lookupErrorText(look.error || "javob"))}</p><div class="grow"><button type="button" id="gRetry">Qayta uriniş</button></div>${errLine}${advanced}<p id="gDriveMsg"></p>`;
    } else {
      body = `<p>Kod oliş uçun avval Google bilan kiring va «Men öqituvçiman» ni tanlang. Google hisobi panel paroli örnini bosadi.</p><div class="grow"><button type="button" id="gOpenAuth">Google oynasini oçiş</button></div>`;
    }
    pane.insertAdjacentHTML("afterbegin", `<div class="gdrive" id="gDrive">
      <b>Google Drive jurnali</b>
      <p style="margin:6px 0;color:#94a3b8;font-size:13px">${state.account ? esc(state.account.email) : "Google bilan kirilmagan."} ${MOCK ? "· sinov rejimi (haqiqiy Drive emas)" : ""}</p>
      ${!MOCK && !CFG.registryUrl ? `<p>Sinf kodi hali ulanmagan. Sayt egasi reestrni qöyadi. Laboratoriya va lokal jurnal işlaydi.</p>` : ""}
      ${body}
    </div>`);
    const card = document.getElementById("gDrive");
    if (card && !document.getElementById("gToGuide")) {
      const bar = document.createElement("div");
      bar.className = "grow";
      bar.innerHTML = `<button type="button" class="sec" id="gToGuide">Yöriqnoma</button>`;
      card.appendChild(bar);
      document.getElementById("gToGuide").onclick = () => {
        window.TEACH.Teacher.tab = "guide";
        window.TEACH.Teacher.render();
      };
    }
    const open = document.getElementById("gOpenAuth");
    if (open) open.onclick = () => { state.mode = null; save(state); paint(); };
    const retry = document.getElementById("gRetry");
    if (retry) retry.onclick = async () => {
      const msg = document.getElementById("gDriveMsg");
      if (msg) msg.textContent = "Jurnal qidirilmoqda…";
      state.lookup = { status: "loading", error: "" };
      await ensureTeacher();
      window.TEACH.Teacher.render();
    };
    const linkBtn = document.getElementById("gLink");
    if (linkBtn) linkBtn.onclick = async () => {
      const msg = document.getElementById("gDriveMsg");
      const code = (document.getElementById("gOldCode").value || "").trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) { msg.textContent = "Kod 6 ta harf yoki raqam."; return; }
      msg.textContent = "Tekshirilmoqda…";
      try {
        await linkExisting(code);
        msg.textContent = "Boğlandi. Endi barça qurilmalarda şu jurnal oçiladi.";
        window.TEACH.Teacher.render();
      } catch (e) { msg.textContent = e.message || "Xato"; }
    };
    const mint = document.getElementById("gMint");
    if (mint) mint.onclick = async () => {
      const msg = document.getElementById("gDriveMsg");
      msg.textContent = "Yozilmoqda…";
      try {
        const code = await createCode(MOCK ? "" : document.getElementById("gExec").value);
        msg.textContent = "Tayyor: " + code;
        window.TEACH.Teacher.render();
      } catch (e) { msg.textContent = e.message || "Xato"; }
    };
    const copy = document.getElementById("gCopy");
    if (copy) copy.onclick = async () => {
      try { await navigator.clipboard.writeText(state.teacher.code); document.getElementById("gDriveMsg").textContent = "Nusxalandi"; }
      catch (e) { document.getElementById("gDriveMsg").textContent = state.teacher.code; }
    };
    const pull = document.getElementById("gPull");
    if (pull) pull.onclick = async () => {
      document.getElementById("gDriveMsg").textContent = "Yangilanmoqda…";
      try { const n = await refreshDrive(); state.syncMsg = n + " ta talaba yozuvi olindi"; }
      catch (e) { state.syncMsg = e.message || "Xato"; }
      save(state);
      /* refreshDrive panelni qayta çizadi, şuning uçun xabar yangi elementga yoziladi. */
      const msg = document.getElementById("gDriveMsg");
      if (msg) msg.textContent = state.syncMsg;
    };
    const newer = document.getElementById("gNew");
    if (newer) newer.onclick = async () => {
      const msg = document.getElementById("gDriveMsg");
      msg.textContent = "Yangi kod yozilmoqda…";
      newer.disabled = true;
      try {
        const code = await createCode(state.teacher.endpoint);
        state.syncMsg = "Yangi kod: " + code + ". Eski kod endi işlamaydi.";
      } catch (e) { state.syncMsg = e.message || "Xato"; }
      save(state);
      window.TEACH.Teacher.render();
    };
  }

  function prefill() {
    const panel = document.getElementById("panel");
    if (panel && !document.getElementById("gNote")) {
      const n = document.createElement("p");
      n.id = "gNote";
      n.className = "gnote";
      panel.prepend(n);
    }
    const note = document.getElementById("gNote");
    if (note) note.textContent = noteText();
    if (note && !document.getElementById("gSyncBar")) {
      const b = document.createElement("p");
      b.id = "gSyncBar";
      b.className = "gnote";
      b.hidden = true;
      note.after(b);
    }
    paintSync();
    if (state.mode === "guest" && state.guest && state.guest.ism) {
      const g = state.guest;
      const gn = document.getElementById("rn"), gg = document.getElementById("rg"), gi = document.getElementById("ri");
      if (gn && !gn.value) gn.value = (g.ism + " " + (g.familiya || "")).trim();
      if (gg && !gg.value && g.kurs) gg.value = g.kurs + "-kurs, " + g.guruh + "-guruh";
      if (gi && !gi.value && g.gid) gi.value = g.gid;
      return;
    }
    if (state.mode !== "student" || !state.student || !state.account) return;
    const rn = document.getElementById("rn"), rg = document.getElementById("rg"), ri = document.getElementById("ri");
    if (rn && !rn.value) rn.value = (state.student.ism + " " + state.student.familiya).trim();
    if (rg && !rg.value) rg.value = state.student.kurs + "-kurs, " + state.student.guruh + "-guruh";
    if (ri && !ri.value) ri.value = state.account.sub;
  }

  function boot() {
    css();
    const prev = window.ELAB_onSave;
    window.ELAB_onSave = function () {
      if (!allowJournal()) { queueGuest(); return; }
      if (prev) prev();
      queuePush();
    };
    if (window.ELAB && window.ELAB.render) {
      const r0 = window.ELAB.render;
      window.ELAB.render = function () { r0(); prefill(); };
    }
    if (window.TEACH && window.TEACH.Teacher) {
      const t0 = window.TEACH.Teacher.render.bind(window.TEACH.Teacher);
      window.TEACH.Teacher.render = function () { t0(); teacherCard(); };
    }
    window.ELAB_AUTH = {
      allowJournal, signInMock, signOut, createCode, pushNow, pushLab, resendAll, syncHtml, refreshDrive, joinStudent, ensureTeacher, linkExisting, saveMark, saveNote, dropStudent, gradeOf, teacherInfo,
      joinGuest, pushGuest, dropGuest, moveGuest, ranking, bindWork, archivesLeft, archiveList, loadArchives,
      openGate() { state.mode = null; picking = false; save(state); paint(); },
      get state() { return state; }, mock: MOCK
    };
    if (bindWork() && window.ELAB.render) window.ELAB.render();
    if (state.mode === "teacher" && state.account) ensureTeacher();
    document.addEventListener("click", ev => {
      const b = ev.target && ev.target.closest && ev.target.closest("[data-gresend]");
      if (!b) return;
      b.disabled = true;
      resendAll(true).catch(e => console.warn(e)).finally(() => { b.disabled = false; paintSync(); });
    });
    /* oldin yetmagan natijalar sahifa ochilganda jim qayta yuboriladi */
    if (state.mode === "student" && state.student && state.account) setTimeout(() => { if (unsent().length) resendAll(false).catch(e => console.warn(e)); }, 1500 + Math.random() * 4500);
    window.addEventListener("online", () => {
      clearTimeout(retryTimer); retryTimer = null; retryN = 0;
      if (waiting().length) planRetry(true);
      if (guestReady() && state.guest.sync && !state.guest.sync.ok) planGuest(4000);
    });
    /* sahifa yopilyapti: navbatda turgan natija kutmasdan ketadi */
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "hidden") return;
      Object.keys(pushDue).forEach(id => { clearTimeout(pushDue[id].timer); delete pushDue[id]; pushLab(Number(id)).catch(e => console.warn(e)); });
      if (guestTimer && guestDue) planGuest(0);
    });
    const start = () => {
      paint();
      try { prefill(); } catch (e) { }
      try {
        const q = sessionStorage.getItem("elab_cert_q");
        if (q && state.mode === "teacher" && state.account && window.TEACH && window.TEACH.Teacher) window.TEACH.Teacher.open();
      } catch (e) {}
    };
    if (document.getElementById("gate")) {
      const obs = new MutationObserver(() => { if (!document.getElementById("gate")) { obs.disconnect(); start(); } });
      obs.observe(document.body, { childList: true, subtree: true });
    } else start();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
