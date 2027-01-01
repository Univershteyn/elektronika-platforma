/**
 * elektronika-tdpi.uz — sayt statistikasi (Supabase o'rniga, 2026-12).
 * Mustaqil Google Apps Script, Web app: "Execute as: Me", "Who has access: Anyone".
 * Hech qanday ruxsat (scope) talab qilmaydi: faqat Properties, Cache va Lock xizmatlari.
 * Limit: Properties ga faqat tashrif va natija yozilganda murojaat qilinadi (har biri 2 ta amal),
 * onlayn signal va statistika keshdan o'qiladi.
 *
 * So'rovlar (GET):
 *   ?a=visit&v=<id>&p=<sahifa>&n=1   — tashrif (n=1: bu brauzer birinchi marta keldi)
 *   ?a=beat&v=<id>&l=1               — "men saytdaman" signali (l=1: laboratoriyada)
 *   ?a=lab&k=<kalit>&m=<baho>&pm=<oldingi baho>  — laboratoriya ishi yakunlandi
 *   ?a=stats                         — faqat statistika
 * Har bir javob statistikani qaytaradi.
 */
var TZ = 'Asia/Tashkent';
var ONLINE_MS = 390 * 1000; // so'nggi 6,5 daqiqada signal bergan = onlayn (sayt signalni 5 daqiqada bir yuboradi)
var PAGES = { bosh: 1, maruza: 1, laboratoriya: 1, ilova: 1 };

function doGet(e) {
  var p = (e && e.parameter) || {};
  var out;
  try {
    out = handle_(p);
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(p) {
  var a = String(p.a || 'stats');
  var v = String(p.v || '');
  var okId = /^[A-Za-z0-9_-]{8,64}$/.test(v);
  if (a === 'visit') {
    var page = PAGES[p.p] ? String(p.p) : 'bosh';
    withLock_(function () {
      var d = load_();
      var day = today_();
      d.visits++;
      d.days[day] = (d.days[day] || 0) + 1;
      d.pages[page] = (d.pages[page] || 0) + 1;
      if (p.n === '1' && okId) d.users++;
      pruneDays_(d);
      save_(d);
    });
    if (okId) mark_(v, false);
  } else if (a === 'beat') {
    if (okId) mark_(v, p.l === '1');
  } else if (a === 'lab') {
    var m = Number(p.m), pm = Number(p.pm);
    var k = String(p.k || '');
    if (m >= 2 && m <= 5 && /^[A-Za-z0-9_-]{4,80}$/.test(k)) {
      withLock_(function () {
        var d = load_();
        if (pm >= 2 && pm <= 5 && d.marks[pm] > 0) d.marks[pm]--;
        d.marks[m] = (d.marks[m] || 0) + 1;
        save_(d);
      });
    }
  }
  return stats_();
}

function stats_() {
  var d = loadCached_();
  var on = online_();
  var total = 0;
  for (var i = 2; i <= 5; i++) total += d.marks[i] || 0;
  return {
    ok: true,
    visits_total: d.visits,
    visits_today: d.days[today_()] || 0,
    users_total: d.users,
    online_now: on.all,
    in_lab_now: on.lab,
    labs_graded: total,
    lab_quality_pct: total ? Math.round(((d.marks[4] || 0) + (d.marks[5] || 0)) * 1000 / total) / 10 : null,
    marks: d.marks,
    pages: d.pages,
    since: d.since
  };
}

/* ---------- saqlash ---------- */
function load_() {
  var raw = PropertiesService.getScriptProperties().getProperty('stats');
  var d = raw ? JSON.parse(raw) : null;
  if (!d) d = { visits: 0, users: 0, days: {}, pages: {}, marks: { 2: 0, 3: 0, 4: 0, 5: 0 }, since: today_() };
  d.days = d.days || {};
  d.pages = d.pages || {};
  d.marks = d.marks || { 2: 0, 3: 0, 4: 0, 5: 0 };
  return d;
}
function save_(d) {
  var json = JSON.stringify(d);
  PropertiesService.getScriptProperties().setProperty('stats', json);
  CacheService.getScriptCache().put('statsP', json, 300);
}
/* Faqat o'qish uchun: Properties kunlik limiti (50 000) sarflanmasin, nusxa keshdan olinadi. */
function loadCached_() {
  var c = CacheService.getScriptCache();
  var raw = c.get('statsP');
  if (!raw) {
    raw = PropertiesService.getScriptProperties().getProperty('stats');
    if (raw) c.put('statsP', raw, 300);
  }
  var d = raw ? JSON.parse(raw) : null;
  if (!d) return load_();
  d.days = d.days || {};
  d.pages = d.pages || {};
  d.marks = d.marks || { 2: 0, 3: 0, 4: 0, 5: 0 };
  return d;
}
function today_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}
function pruneDays_(d) {
  var keys = Object.keys(d.days).sort();
  while (keys.length > 31) delete d.days[keys.shift()];
}
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    fn();
  } finally {
    lock.releaseLock();
  }
}

/* ---------- onlayn (kesh: { id: [vaqt, laboratoriyada] }) ---------- */
function mark_(id, inLab) {
  withLock_(function () {
    var c = CacheService.getScriptCache();
    var map = readOnline_(c);
    map[id] = [Date.now(), inLab ? 1 : 0];
    var ids = Object.keys(map);
    if (ids.length > 2500) {
      ids.sort(function (x, y) { return map[x][0] - map[y][0]; });
      for (var i = 0; i < ids.length - 2500; i++) delete map[ids[i]];
    }
    c.put('online', JSON.stringify(map), 600);
  });
}
function readOnline_(c) {
  var raw = c.get('online');
  var map = raw ? JSON.parse(raw) : {};
  var now = Date.now();
  for (var id in map) if (now - map[id][0] > ONLINE_MS) delete map[id];
  return map;
}
function online_() {
  var map = readOnline_(CacheService.getScriptCache());
  var all = 0, lab = 0;
  for (var id in map) {
    all++;
    if (map[id][1]) lab++;
  }
  return { all: all, lab: lab };
}
