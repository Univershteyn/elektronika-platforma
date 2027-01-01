/* Sayt hisoblagichi (2026-12 dan Google Apps Script; manba: site-stats/Kod.gs).
   Xatolar sahifani buzmasin: yutiladi, bir marta ogohlantiriladi. */
(function () {
  if (window.__elabHisoblagich) return;
  window.__elabHisoblagich = true;

  var ENDPOINT = "https://script.google.com/macros/s/AKfycbx7SGw8iuU3dhH-BQ1kR0D2k2z8IULE5ySVLgNO7ceVJeiY86C18q81_SEYopQ-PwA/exec";
  var REPO_API = "https://api.github.com/repos/Univershteyn/elektronika-platforma/releases?per_page=100";
  /* 2026-12-03 da o'chirilgan v1.0 relizining yuklab olishlari (GitHub hisobi bilan birga yo'qolgan). */
  var DL_BASE = { apk: 54, exe: 73 };
  var STORE = "elektronika_visitor_v1";
  var COUNTED = "elektronika_user_counted_v2";
  /* Bu ID yangi (Google) hisoblagich yaratganini bildiradi. Eski (Supabase) davridan qolgan ID li
     brauzer eski 130 foydalanuvchi ichida sanalgan, u qayta sanalmaydi. */
  var ID_V2 = "elektronika_id_v2";
  var LABS_SENT = "elektronika_lab_marks_v2";
  var DL_CACHE = "elektronika_downloads_v2";
  /* "Saytdaman" signali 5 daqiqada bir marta (avval har daqiqada edi: dars payti skriptni band qilardi).
     site-stats/Kod.gs dagi ONLINE_MS bundan uzunroq bo'lishi kerak. */
  var BEAT_MS = 300000;
  var CHECK_MS = 60000;
  var warned = {};

  function warn(scope, err) {
    if (warned[scope]) return;
    warned[scope] = true;
    try { console.warn("hisoblagiç:", scope, err && err.message ? err.message : err); } catch (e) {}
  }

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function randomId() {
    var bytes = new Uint8Array(16);
    try {
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
      else throw new Error("no crypto");
    } catch (e) {
      for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    var hex = "";
    for (var j = 0; j < bytes.length; j++) hex += ("0" + bytes[j].toString(16)).slice(-2);
    return hex;
  }

  function visitorId() {
    var id = lsGet(STORE) || "";
    if (/^[A-Za-z0-9_-]{8,64}$/.test(id)) return id;
    id = randomId();
    lsSet(STORE, id);
    lsSet(ID_V2, "1");
    return id;
  }

  function pageName() {
    var path = (location.pathname || "/").toLowerCase();
    if (path.indexOf("laboratoriya") !== -1) return "laboratoriya";
    if (path.indexOf("maruza") !== -1) return "maruza";
    if (path.indexOf("ilova") !== -1) return "ilova";
    return "boş";
  }

  function inLab() {
    try {
      if ((location.pathname || "").toLowerCase().indexOf("laboratoriya") === -1) return false;
      if (document.getElementById("gate")) return false;
      var S = window.ELAB && window.ELAB.S;
      return !!(S && S.student && S.labId);
    } catch (e) {
      return false;
    }
  }

  function call(params) {
    var q = [];
    for (var k in params) if (params[k] != null) q.push(encodeURIComponent(k) + "=" + encodeURIComponent(params[k]));
    var opts = { method: "GET", credentials: "omit", cache: "no-store" };
    try {
      if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") opts.signal = AbortSignal.timeout(15000);
    } catch (e) {}
    return fetch(ENDPOINT + "?" + q.join("&"), opts).then(function (res) {
      if (!res.ok) throw new Error(params.a + " HTTP " + res.status);
      return res.json();
    }).then(function (data) {
      if (!data || data.ok === false) throw new Error((data && data.error) || params.a);
      paint(data);
      return data;
    });
  }

  function num(v) {
    if (v == null || v === "") return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function fmtInt(v) {
    var n = num(v);
    if (n == null) return "—";
    var s = String(Math.round(n));
    return s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  }

  function fmtPct(v) {
    var n = num(v);
    if (n == null) return "—";
    var r = Math.round(n * 10) / 10;
    return (r % 1 === 0 ? String(r) : r.toFixed(1).replace(".", ",")) + "%";
  }

  function setText(key, text) {
    var root = document.getElementById("site-stats");
    if (!root) return;
    var el = root.querySelector('[data-k="' + key + '"]');
    if (el) el.textContent = text;
  }

  function paint(s) {
    if (!document.getElementById("site-stats") || !s) return;
    setText("visits", fmtInt(s.visits_total));
    setText("today", "bugun: " + fmtInt(s.visits_today));
    setText("users", fmtInt(s.users_total));
    setText("users-note", "turli brauzerlar");
    setText("lab", fmtInt(s.in_lab_now));
    setText("online", "saytda onlayn: " + fmtInt(s.online_now));
    var graded = num(s.labs_graded);
    setText("quality", graded ? fmtPct(s.lab_quality_pct) : "—");
    setText("graded", graded ? fmtInt(graded) + " ta iş, «4» va «5» uluşi" : "hali baholangan iş yöq");
    var web = s.pages && num(s.pages.ilova);
    setText("web", fmtInt(web || 0));
  }

  /* ---------- ilova yuklab olishlar (GitHub o'zi sanaydi) ---------- */
  function paintDownloads(d) {
    if (!d) return;
    setText("dl", fmtInt(d.apk + d.exe));
    setText("dl-note", "Android: " + fmtInt(d.apk) + " · Windows: " + fmtInt(d.exe));
  }

  function downloads() {
    if (!document.getElementById("site-stats")) return;
    var cached = null;
    try { cached = JSON.parse(lsGet(DL_CACHE) || "null"); } catch (e) {}
    if (cached) paintDownloads(cached);
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) return;
    fetch(REPO_API, { credentials: "omit", headers: { Accept: "application/vnd.github+json" } }).then(function (res) {
      if (!res.ok) throw new Error("github HTTP " + res.status);
      return res.json();
    }).then(function (list) {
      var d = { apk: DL_BASE.apk, exe: DL_BASE.exe, at: Date.now() };
      (list || []).forEach(function (r) {
        (r.assets || []).forEach(function (a) {
          var n = String(a.name || "").toLowerCase();
          if (/\.apk$/.test(n)) d.apk += a.download_count || 0;
          else if (/\.exe$/.test(n)) d.exe += a.download_count || 0;
        });
      });
      lsSet(DL_CACHE, JSON.stringify(d));
      paintDownloads(d);
    }).catch(function (e) {
      warn("downloads", e);
    });
  }

  /* ---------- laboratoriya natijasi: laboratoriya sahifasi chaqiradi ---------- */
  function fnv(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ("0000000" + h.toString(16)).slice(-8);
  }

  var labQueue = {};
  window.ELAB_STATS = {
    /* Bir talaba + bir laboratoriya = bitta ish. Baho o'zgarsa (o'qituvchi tuzatsa), eski baho almashtiriladi. */
    lab: function (labId, mark, student) {
      mark = Number(mark);
      if (!(mark >= 2 && mark <= 5) || !labId) return;
      var who = String(student || "").trim().toLowerCase().replace(/\s+/g, "") || visitorId();
      var key = "L" + labId + "-" + fnv(who + "|" + labId);
      var sent = {};
      try { sent = JSON.parse(lsGet(LABS_SENT) || "{}") || {}; } catch (e) {}
      if (sent[key] === mark || labQueue[key] === mark) return;
      labQueue[key] = mark;
      call({ a: "lab", k: key, m: mark, pm: sent[key] || "" }).then(function () {
        var now = {};
        try { now = JSON.parse(lsGet(LABS_SENT) || "{}") || {}; } catch (e) {}
        now[key] = mark;
        lsSet(LABS_SENT, JSON.stringify(now));
      }).catch(function (e) {
        warn("lab", e);
      }).then(function () {
        delete labQueue[key];
      });
    }
  };

  /* ---------- tashrif va onlayn ---------- */
  var visitor = "";
  var timer = 0;
  var lastBeat = 0;
  var lastLab = false;

  function visible() {
    return !document.visibilityState || document.visibilityState === "visible";
  }

  function beat() {
    if (!visible() || !visitor) return Promise.resolve();
    /* vaqti kelmagan bo'lsa yuborilmaydi; laboratoriyaga kirgan zahoti esa bildiriladi */
    var lab = inLab();
    if (Date.now() - lastBeat < BEAT_MS - 5000 && lab === lastLab) return Promise.resolve();
    lastBeat = Date.now();
    lastLab = lab;
    return call({ a: "beat", v: visitor, l: lab ? 1 : 0 }).catch(function (e) {
      warn("beat", e);
    });
  }

  function arm() {
    if (timer) clearInterval(timer);
    timer = 0;
    if (!visible()) return;
    timer = setInterval(beat, CHECK_MS);
  }

  function boot() {
    var hadOldId = /^[A-Za-z0-9_-]{8,64}$/.test(lsGet(STORE) || "") && !lsGet(ID_V2);
    visitor = visitorId();
    var isNew = !lsGet(COUNTED) && !hadOldId;
    lastBeat = Date.now(); /* tashrifning o'zi ham "onlayn" deb belgilaydi */
    if (hadOldId && !lsGet(COUNTED)) lsSet(COUNTED, "1");
    call({ a: "visit", v: visitor, p: pageName(), n: isNew ? 1 : 0 }).then(function () {
      if (isNew) lsSet(COUNTED, "1");
    }).catch(function (e) {
      warn("visit", e);
    });
    arm();
    downloads();
    document.addEventListener("visibilitychange", function () {
      if (visible()) beat();
      arm();
    });
  }

  try {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  } catch (e) {
    warn("boot", e);
  }
})();
