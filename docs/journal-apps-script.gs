/**
 * Elektronika platformasi — o‘qituvchi jurnali.
 * Shu skript o‘qituvchining o‘z Google jadvaliga biriktiriladi.
 * "Men sifatida bajarish" + "Hamma" qilib joylanadi.
 * Talaba o‘z tokeni bilan boshqa odamning Drive iga yozolmaydi;
 * yozishni shu skript o‘qituvchi nomidan bajaradi va Google ID tokenini tekshiradi.
 * Yo‘riqnoma: docs/google-setup-uz.md
 *
 * 2-versiya: Smartboard ilovasining nazorat bo‘limi (testlar, yozma ishlar, MT),
 * talaba profili (avatarka) va top-3 reyting. Eski amallar o‘zgarmagan.
 * 3-versiya: mustaqil taʼlim brigada ishi (brigade_items jadvali) — brigada aʼzolari
 * oʻz brigadasining yozuvlarini (qismlar, tekshiruv, xulosa, muhokama) koʻradi.
 *
 * Mehmonlar jurnali (2026-12): Google bilan kirmagan mehmon ism va o‘qituvchi kodini
 * yozsa, natijasi alohida «Mehmonlar» varag‘iga tushadi (tasdiqlanmagan). Mehmonlar
 * «Jurnal», reyting va sertifikatlarga qo‘shilmaydi. O‘qituvchi mehmonni jurnaldagi
 * Google talabaga biriktirishi mumkin (gmove).
 * Sertifikat tarixi (2026-12-14): talaba laboratoriyani qayta topshirsa yoki sertifikatni
 * qayta yuklasa, qator ustiga yoziladi; avvalgi sertifikat raqamlari lab.certHist ga
 * o‘tkaziladi, shunda eski (haqiqiy) raqam ham tekshiruvda topiladi.
 * 4-versiya (2026-12-26): reyting oʻrtachasi topshirilgan ishlar soniga emas, guruhda
 * boshlangan ishlar soniga boʻlinadi (rankList_) — kam ish bilan 1-oʻrin olib boʻlmaydi;
 * reyting oynasi uchun top-10 qaytariladi.
 * Yangilash: kodni almashtiring → Joylashtirish → Joylashtirishlarni boshqarish →
 * qalam → Versiya: «Yangi versiya» → Joylashtirish. /exec manzili o‘zgarmaydi.
 */
function doGet(e) {
  return out_(handle_(e.parameter || {}, null), e.parameter && e.parameter.callback);
}
function doPost(e) {
  var body = {};
  try { body = JSON.parse(e.postData && e.postData.contents || "{}"); } catch (err) { body = {}; }
  return out_(handle_(e.parameter || {}, body), null);
}

function handle_(q, body) {
  var p = body || {};
  Object.keys(q || {}).forEach(function (k) { if (p[k] == null) p[k] = q[k]; });
  var action = String(p.action || "");
  try {
    if (action === "setup") return setup_(p);
    if (action === "result") return result_(p);
    if (action === "get") return getOne_(p);
    if (action === "list") return list_(p);
    if (action === "whoami") return whoami_();
    if (action === "mark") return mark_(p);
    if (action === "note") return note_(p);
    if (action === "drop") return drop_(p);
    if (action === "version") return { ok: true, v: 4, guest: 1 };
    if (action === "guest") return guest_(p);
    if (action === "gget") return gGet_(p);
    if (action === "gdrop") return gDrop_(p);
    if (action === "gmove") return gMove_(p);
    if (action === "tlist") return tList_(p);
    if (action === "tput") return tPut_(p);
    if (action === "tpatch") return tPatch_(p);
    if (action === "tdel") return tDel_(p);
    if (action === "profile") return profile_(p);
    if (action === "mine") return mine_(p);
    if (action === "top") return top_(p);
    return { ok: false, error: "action" };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

function setup_(p) {
  var info = verify_(p.idToken, p.clientId);
  var code = norm_(p.code);
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error("code");
  var props = PropertiesService.getScriptProperties();
  var owner = props.getProperty("TEACHER_EMAIL");
  if (owner && owner !== info.email) throw new Error("owner");
  props.setProperty("CLIENT_ID", String(p.clientId || ""));
  props.setProperty("CODE", code);
  props.setProperty("TEACHER_EMAIL", info.email);
  props.setProperty("TEACHER_SUB", info.sub);
  sheet_();
  return { ok: true, email: info.email, code: code };
}

function result_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (norm_(p.code) !== props.getProperty("CODE")) throw new Error("code");
  var lab = p.lab || {};
  var labId = Number(lab.id);
  if (!labId) throw new Error("lab");
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_();
    var key = info.sub + "|" + labId;
    var values = sh.getDataRange().getValues();
    var rowNum = 0;
    for (var i = 1; i < values.length; i++) if (String(values[i][0]) === key) { rowNum = i + 1; break; }
    if (rowNum) {
      var prevLab = {};
      try { prevLab = JSON.parse(values[rowNum - 1][17] || "{}"); } catch (e0) { prevLab = {}; }
      certHist_(prevLab, lab);
      keepOverride_(prevLab, values[rowNum - 1], lab);
    }
    var row = [
      key, info.sub, info.email, String(p.ism || ""), String(p.familiya || ""),
      String(p.kurs || ""), String(p.guruh || ""), labId,
      new Date().toISOString(), lab.score == null ? "" : lab.score, lab.gradePoint == null ? (lab.grade == null ? "" : lab.grade) : lab.gradePoint,
      lab.step || "", lab.done ? 1 : 0, lab.preOk == null ? "" : lab.preOk, lab.postOk == null ? "" : lab.postOk,
      JSON.stringify(lab.calc || []), String(lab.concl || "").slice(0, 2000), JSON.stringify(lab),
      String(lab.gradeWord || ""), JSON.stringify(lab.criteria || lab.baho && lab.baho.items || []),
      lab.gradeOverride == null ? "" : lab.gradeOverride, lab.gradeAuto == null ? "" : lab.gradeAuto
    ];
    if (rowNum) sh.getRange(rowNum, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, sub: info.sub, lab: labId };
}

/** O‘qituvchi bahosi (gradeOverride) faqat mark_ orqali o‘zgaradi. Talaba saqlaganda yoki
    qayta yuborganda jadvaldagi baho (18-ustun JSON yoki 21-ustun) saqlanib qoladi;
    talaba brauzerida qolgan eski baho jadvaldagini almashtirmaydi. */
function keepOverride_(prev, v, lab) {
  if (!lab) return lab;
  var ov = Number(prev && prev.gradeOverride);
  if (!(ov >= 2 && ov <= 5) && v && v.length > 20 && v[20] !== "") ov = Number(v[20]);
  var had = lab.gradeOverride != null && lab.gradeOverride !== "";
  if (ov >= 2 && ov <= 5) lab.gradeOverride = ov;
  else if (had) delete lab.gradeOverride;
  else return lab;
  var point = lab.gradeOverride || Number(lab.gradeAuto);
  if (point >= 2 && point <= 5) {
    lab.gradePoint = point;
    lab.grade = 5 - point;
  }
  return lab;
}

/** Avvalgi sertifikat raqamlarini yangi yozuvning certHist iga qo‘shadi (oxirgi 10 tasi). */
function certHist_(prev, lab) {
  if (!prev || !lab) return lab;
  var seen = {}, out = [];
  var cur = lab.cert && (typeof lab.cert === "string" ? lab.cert : lab.cert.no);
  if (cur) seen[cur] = true;
  function add(c) {
    if (!c) return;
    if (typeof c === "string") c = { no: c };
    if (!c.no || seen[c.no]) return;
    seen[c.no] = true;
    out.push(c);
  }
  (lab.certHist instanceof Array ? lab.certHist : []).forEach(add);
  (prev.certHist instanceof Array ? prev.certHist : []).forEach(add);
  add(prev.cert);
  if (out.length) lab.certHist = out.slice(-10);
  return lab;
}

function getOne_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (norm_(p.code) !== props.getProperty("CODE")) throw new Error("code");
  var key = info.sub + "|" + Number(p.lab);
  var values = sheet_().getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === key) {
      var labRow = {};
      try { labRow = JSON.parse(values[i][17] || "{}"); } catch (e2) { labRow = {}; }
      var ov = labRow.gradeOverride;
      if ((ov == null || ov === "") && values[i].length > 20 && values[i][20] !== "") ov = values[i][20];
      return { ok: true, found: true, updated: values[i][8], score: values[i][9], gradePoint: values[i][10], gradeOverride: ov === "" ? null : ov };
    }
  }
  return { ok: true, found: false };
}

function list_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (info.email !== props.getProperty("TEACHER_EMAIL") && info.sub !== props.getProperty("TEACHER_SUB")) throw new Error("teacher");
  var values = sheet_().getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var lab = {};
    try { lab = JSON.parse(values[i][17] || "{}"); } catch (e) { lab = {}; }
    rows.push({
      sub: values[i][1], email: values[i][2], ism: values[i][3], familiya: values[i][4],
      kurs: values[i][5], guruh: values[i][6], lab: lab
    });
  }
  return { ok: true, rows: rows, marks: true, notes: notes_(), guests: guestRows_() };
}

/** Reestr egalikni shu bilan tekshiradi. Token shart emas: skript o‘qituvchi nomidan ishlaydi. */
function whoami_() {
  var email = "";
  try { email = Session.getEffectiveUser().getEmail() || ""; } catch (e) { email = ""; }
  if (!email) email = PropertiesService.getScriptProperties().getProperty("TEACHER_EMAIL") || "";
  if (!email) return { ok: false, error: "whoami" };
  return { ok: true, email: email };
}

function teacherOk_(info, props) {
  return info.email === props.getProperty("TEACHER_EMAIL") || info.sub === props.getProperty("TEACHER_SUB");
}

function mark_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (!teacherOk_(info, props)) throw new Error("teacher");
  var sub = String(p.sub || "");
  var labId = Number(p.lab);
  if (!sub || !labId) throw new Error("lab");
  var key = sub + "|" + labId;
  var sh = sheet_();
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) !== key) continue;
    var lab = {};
    try { lab = JSON.parse(values[i][17] || "{}"); } catch (e) { lab = {}; }
    if (p.gradeOverride === "" || p.gradeOverride == null) delete lab.gradeOverride;
    else lab.gradeOverride = Number(p.gradeOverride);
    var point = lab.gradeOverride || lab.gradeAuto;
    if (point) {
      lab.gradePoint = point;
      lab.grade = point === 5 ? 0 : point === 4 ? 1 : point === 3 ? 2 : 3;
    }
    sh.getRange(i + 1, 18).setValue(JSON.stringify(lab));
    if (sh.getLastColumn() >= 21) sh.getRange(i + 1, 21).setValue(lab.gradeOverride == null ? "" : lab.gradeOverride);
    if (point && sh.getLastColumn() >= 11) sh.getRange(i + 1, 11).setValue(point);
    return { ok: true };
  }
  return { ok: false, error: "row" };
}

function note_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (!teacherOk_(info, props)) throw new Error("teacher");
  var sub = String(p.sub || "");
  if (!sub) throw new Error("sub");
  var text = String(p.note || "").slice(0, 2000);
  var sh = noteSheet_();
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === sub) {
      sh.getRange(i + 1, 2, 1, 2).setValues([[text, new Date().toISOString()]]);
      return { ok: true };
    }
  }
  sh.appendRow([sub, text, new Date().toISOString()]);
  return { ok: true };
}

function drop_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (!teacherOk_(info, props)) throw new Error("teacher");
  var sub = String(p.sub || "");
  if (!sub) throw new Error("sub");
  var sh = sheet_();
  var values = sh.getDataRange().getValues();
  for (var i = values.length - 1; i >= 1; i--) {
    if (String(values[i][1]) === sub) sh.deleteRow(i + 1);
  }
  var ns = noteSheet_();
  var notes = ns.getDataRange().getValues();
  for (var j = notes.length - 1; j >= 1; j--) {
    if (String(notes[j][0]) === sub) ns.deleteRow(j + 1);
  }
  return { ok: true };
}

function notes_() {
  var out = {};
  var sh = noteSheet_();
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) if (values[i][0]) out[String(values[i][0])] = String(values[i][1] || "");
  return out;
}

function noteSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName("Izoh");
  if (!sh) {
    sh = ss.insertSheet("Izoh");
    sh.appendRow(["sub", "note", "updated"]);
  }
  if (sh.getLastRow() < 1) sh.appendRow(["sub", "note", "updated"]);
  return sh;
}

function verify_(idToken, clientId) {
  if (!idToken) throw new Error("token");
  if (!clientId) throw new Error("config");
  var res = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error("token");
  var info = JSON.parse(res.getContentText());
  if (info.aud !== clientId && info.azp !== clientId) throw new Error("aud");
  if (String(info.email_verified) !== "true") throw new Error("email");
  if (info.exp && Number(info.exp) * 1000 < Date.now()) throw new Error("exp");
  return info;
}

function sheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName("Jurnal");
  if (!sh) sh = ss.insertSheet("Jurnal");
  var want = ["key", "sub", "email", "ism", "familiya", "kurs", "guruh", "lab", "updated", "score", "grade", "step", "done", "pre", "post", "calc", "concl", "labJson", "gradeWord", "criteria", "gradeOverride", "gradeAuto"];
  if (sh.getLastRow() < 1) sh.getRange(1, 1, 1, want.length).setValues([want]);
  else {
    var width = Math.max(sh.getLastColumn(), want.length);
    var header = sh.getRange(1, 1, 1, width).getValues()[0];
    for (var c = 0; c < want.length; c++) {
      if (!header[c]) sh.getRange(1, c + 1).setValue(want[c]);
    }
  }
  return sh;
}

function norm_(code) { return String(code || "").trim().toUpperCase(); }

function out_(obj, callback) {
  var json = JSON.stringify(obj).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  if (callback && /^[A-Za-z0-9_]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + "(" + json + ")").setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/* ───────────── 2-versiya: nazorat jadvallari ─────────────
 * Ilova nazorat yozuvlarini (quiz_results, lab_submissions, independent_submissions)
 * shu jadvalning «Nazorat» varag‘iga JSON ko‘rinishida yozadi. Katta yozuv (biriktirilgan
 * rasm) 45 000 belgidan bo‘laklarga bo‘linib, keyingi ustunlarga yoziladi.
 * Ruxsat: o‘qituvchi hammasini o‘qiydi va yozadi. Talaba faqat o‘z yozuvlarini va
 * o‘qituvchining umumiy yozuvlarini (nazorat muddatlari) ko‘radi.
 */
var T_TABLES_ = { quiz_results: 1, lab_submissions: 1, independent_submissions: 1, brigade_items: 1 };
var T_HEAD_ = ["table", "id", "owner", "created", "updated", "parts"];
var T_CHUNK_ = 45000;

function tSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName("Nazorat");
  if (!sh) sh = ss.insertSheet("Nazorat");
  if (sh.getLastRow() < 1) sh.getRange(1, 1, 1, T_HEAD_.length + 1).setValues([T_HEAD_.concat(["json"])]);
  return sh;
}

function who_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  var teacher = teacherOk_(info, props);
  if (!teacher && norm_(p.code) !== props.getProperty("CODE")) throw new Error("code");
  return { info: info, teacher: teacher, teacherSub: String(props.getProperty("TEACHER_SUB") || "") };
}

function tTable_(name) {
  name = String(name || "");
  if (!T_TABLES_[name]) throw new Error("table");
  return name;
}

function tAll_(sh) {
  var values = sh.getDataRange().getValues();
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var v = values[i];
    if (!v[0] || !v[1]) continue;
    out.push({ r: i + 1, table: String(v[0]), id: String(v[1]), owner: String(v[2] || ""), created: String(v[3] || ""), updated: String(v[4] || ""), parts: Number(v[5] || 1), v: v });
  }
  return out;
}

function tJson_(rec) {
  var text = "";
  for (var c = 0; c < rec.parts; c++) text += String(rec.v[6 + c] == null ? "" : rec.v[6 + c]);
  try { return JSON.parse(text || "{}"); } catch (e) { return {}; }
}

function tCanRead_(rec, json, w) {
  if (w.teacher) return true;
  var me = w.info.sub;
  if (rec.owner === me || String(json.user_id || "") === me) return true;
  return rec.owner === w.teacherSub && (!json.user_id || String(json.user_id) === w.teacherSub);
}

function tWrite_(sh, rec, table, id, owner, created, json) {
  var text = JSON.stringify(json);
  var chunks = [];
  for (var k = 0; k < text.length; k += T_CHUNK_) chunks.push(text.substring(k, k + T_CHUNK_));
  if (!chunks.length) chunks.push("{}");
  var row = [table, id, owner, created, new Date().toISOString(), chunks.length].concat(chunks);
  if (rec) {
    var width = Math.max(6 + rec.parts, row.length);
    while (row.length < width) row.push("");
    sh.getRange(rec.r, 1, 1, row.length).setValues([row]);
  } else {
    sh.appendRow(row);
  }
}

function tList_(p) {
  var w = who_(p);
  var table = tTable_(p.table);
  var ids = null;
  if (p.ids) { ids = {}; String(p.ids).split(",").forEach(function (x) { if (x) ids[x] = 1; }); }
  var since = String(p.since || "");
  var light = String(p.light || "") === "1";
  var rows = [];
  var all = tAll_(tSheet_());
  var crew = table === "brigade_items" && !w.teacher ? myBrigades_(all, w) : null;
  all.forEach(function (rec) {
    if (rec.table !== table) return;
    if (ids && !ids[rec.id]) return;
    if (since && !(rec.created > since)) return;
    var json = tJson_(rec);
    if (!tCanRead_(rec, json, w) && !(crew && json.brigade && crew[String(json.brigade)])) return;
    json.id = rec.id;
    json.created_at = rec.created;
    rows.push(light ? { id: rec.id, created_at: rec.created, user_id: json.user_id || null } : json);
  });
  return { ok: true, rows: rows, now: new Date().toISOString() };
}

/** 3-versiya: oʻqituvchi tuzgan roʻyxat (kind=roster) boʻyicha talaba aʼzo boʻlgan brigadalar. */
function myBrigades_(all, w) {
  var out = {};
  all.forEach(function (rec) {
    if (rec.table !== "brigade_items" || rec.owner !== w.teacherSub) return;
    var json = tJson_(rec);
    if (json.kind !== "roster" || !json.brigades) return;
    json.brigades.forEach(function (b) {
      (b.members || []).forEach(function (m) {
        if (String(m.sub) === w.info.sub) out[String(b.id)] = 1;
      });
    });
  });
  return out;
}

function tPut_(p) {
  var w = who_(p);
  var table = tTable_(p.table);
  var list = p.rows;
  if (typeof list === "string") { try { list = JSON.parse(list); } catch (e) { list = []; } }
  if (!list || !list.length) throw new Error("rows");
  var insert = String(p.mode || "") === "insert";
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var sh = tSheet_();
    var all = tAll_(sh);
    var index = {};
    all.forEach(function (rec) { if (rec.table === table) index[rec.id] = rec; });
    for (var a = 0; a < list.length; a++) {
      var id0 = String(list[a] && list[a].id || "");
      if (!id0 || id0.length > 200) throw new Error("id");
      var prev0 = index[id0];
      if (prev0 && insert) return { ok: false, error: "dup", code: "23505" };
      if (prev0 && !w.teacher && prev0.owner !== w.info.sub) return { ok: false, error: "owner", code: "42501" };
    }
    var saved = [];
    list.forEach(function (row) {
      var json = JSON.parse(JSON.stringify(row));
      var id = String(json.id);
      var prev = index[id];
      var owner = prev ? prev.owner : w.info.sub;
      if (!w.teacher) json.user_id = w.info.sub;
      var created = prev && prev.created ? prev.created : new Date().toISOString();
      delete json.created_at;
      tWrite_(sh, prev, table, id, owner, created, json);
      json.created_at = created;
      saved.push(json);
    });
    return { ok: true, rows: saved };
  } finally {
    lock.releaseLock();
  }
}

function tPatch_(p) {
  var w = who_(p);
  var table = tTable_(p.table);
  var patch = p.patch;
  if (typeof patch === "string") { try { patch = JSON.parse(patch); } catch (e) { patch = {}; } }
  var ids = {};
  String(p.ids || "").split(",").forEach(function (x) { if (x) ids[x] = 1; });
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var sh = tSheet_();
    var saved = [];
    tAll_(sh).forEach(function (rec) {
      if (rec.table !== table || !ids[rec.id]) return;
      if (!w.teacher && rec.owner !== w.info.sub) return;
      var json = tJson_(rec);
      Object.keys(patch || {}).forEach(function (k) { if (k !== "id" && k !== "created_at") json[k] = patch[k]; });
      if (!w.teacher) json.user_id = w.info.sub;
      tWrite_(sh, rec, table, rec.id, rec.owner, rec.created, json);
      json.id = rec.id;
      json.created_at = rec.created;
      saved.push(json);
    });
    return { ok: true, rows: saved };
  } finally {
    lock.releaseLock();
  }
}

function tDel_(p) {
  var w = who_(p);
  var table = tTable_(p.table);
  var ids = {};
  String(p.ids || "").split(",").forEach(function (x) { if (x) ids[x] = 1; });
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var sh = tSheet_();
    var all = tAll_(sh);
    var n = 0;
    for (var i = all.length - 1; i >= 0; i--) {
      var rec = all[i];
      if (rec.table !== table || !ids[rec.id]) continue;
      if (!w.teacher) {
        if (rec.owner !== w.info.sub) continue;
        var json = tJson_(rec);
        if (String(json.date || "") !== "clock") continue;
      }
      sh.deleteRow(rec.r);
      n++;
    }
    return { ok: true, deleted: n };
  } finally {
    lock.releaseLock();
  }
}

/* ───────────── 2-versiya: profil, o‘z baholari, reyting ───────────── */

function profSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName("Talabalar");
  if (!sh) sh = ss.insertSheet("Talabalar");
  if (sh.getLastRow() < 1) sh.appendRow(["sub", "email", "ism", "familiya", "kurs", "guruh", "avatar", "updated"]);
  return sh;
}

function profiles_() {
  var out = {};
  var values = profSheet_().getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (!values[i][0]) continue;
    out[String(values[i][0])] = { ism: String(values[i][2] || ""), familiya: String(values[i][3] || ""), kurs: String(values[i][4] || ""), guruh: String(values[i][5] || ""), avatar: String(values[i][6] || "") };
  }
  return out;
}

function profile_(p) {
  var w = who_(p);
  var sub = w.info.sub;
  var avatar = String(p.avatar || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 24);
  var row = [sub, w.info.email, String(p.ism || "").slice(0, 60), String(p.familiya || "").slice(0, 60), String(p.kurs || "").slice(0, 4), String(p.guruh || "").slice(0, 10), avatar, new Date().toISOString()];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = profSheet_();
    var values = sh.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === sub) { sh.getRange(i + 1, 1, 1, row.length).setValues([row]); return { ok: true }; }
    }
    sh.appendRow(row);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function labPoint_(lab, v) {
  var ov = Number(lab.gradeOverride);
  if (!(ov >= 2 && ov <= 5) && v && v.length > 20 && v[20] !== "") ov = Number(v[20]);
  if (ov >= 2 && ov <= 5) return ov;
  var gp = Number(lab.gradePoint);
  if (gp >= 2 && gp <= 5) return gp;
  var b = lab.baho && typeof lab.baho === "object" ? Number(lab.baho.mark) : Number(lab.baho);
  if (b >= 2 && b <= 5) return b;
  var g = Number(lab.grade);
  if (lab.grade !== "" && lab.grade != null && g >= 0 && g <= 3) return 5 - g;
  return 0;
}

/** Talabaning o‘z laboratoriya baholari (o‘qituvchi o‘zgartirgani bilan). */
function mine_(p) {
  var w = who_(p);
  var values = sheet_().getDataRange().getValues();
  var labs = [];
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][1]) !== w.info.sub) continue;
    var lab = {};
    try { lab = JSON.parse(values[i][17] || "{}"); } catch (e) { lab = {}; }
    labs.push({ id: Number(values[i][7]), title: lab.title || "", score: values[i][9] === "" ? null : values[i][9], point: labPoint_(lab, values[i]) || null, override: lab.gradeOverride == null ? null : lab.gradeOverride, updated: values[i][8] });
  }
  return { ok: true, labs: labs };
}

/* ───────────── Reyting (4-versiya) ─────────────
 * O‘rtacha = talabaning baholari yig‘indisi / guruhida boshlangan ishlar soni. Guruhda kamida
 * bitta talaba baho olgan ish «boshlangan»; topshirilmagani 0 bo‘lib kiradi. Topshirilgan, lekin
 * o‘qituvchi hali tekshirmagan yozma ish o‘sha talabaning hisobiga kirmaydi.
 * Laboratoriya bahosi — o‘qituvchi o‘zgartirgani bilan, nazorat — har mavzuning eng yaxshisi.
 * Teng bo‘lsa — baholar soni, keyin o‘rtacha ball; hammasi teng bo‘lsa o‘rin bitta.
 * Ilovadagi src/lib/journal/ranking.ts bilan bir xil bo‘lishi kerak (tests/journal.test.ts).
 */
var RANK_GROUP_MIN_ = 3;
/** Reyting oynasida 1–10-o‘rinlar; o‘rin bo‘lishilganda ko‘pi bilan 15 talaba. */
var RANK_TOP_ = 10;
var RANK_TOP_MAX_ = 15;

/** Hammadan kutiladigan ishlar: 14 laboratoriya, 12 mavzu testi, oraliq, yakuniy. */
function rankWork_(id) {
  var m = /^(lab|lecture)-(\d+)$/.exec(id);
  if (m) return Number(m[2]) >= 1 && Number(m[2]) <= (m[1] === "lab" ? 14 : 12);
  return id === "oraliq-yozma" || id === "yakuniy";
}

/** «1», «1-guruh», «1 guruh» — bitta guruh. Guruhi yozilmagan bo‘lsa — bo‘sh matn. */
function rankGroup_(kurs, guruh) {
  var g = String(guruh || "").trim().toLowerCase().replace(/[-\s]*(guruh|группа|group)$/, "").trim();
  var k = String(kurs || "").trim().toLowerCase().replace(/[-\s]*(kurs|курс|course)$/, "").trim();
  return g ? k + "|" + g : "";
}

function rankPending_(json) {
  var m = /@@(?:yakuniy|oraliq)@@([\s\S]+)$/.exec(String(json.topic_title || ""));
  if (!m) return false;
  try { return JSON.parse(m[1]).status !== "graded"; } catch (e) { return false; }
}

/** people: [{sub, name, avatar, kurs, guruh, marks: {ish: baho}, pending: {ish: true}, scores: []}], members: [{sub, kurs, guruh}] */
function rankList_(people, members) {
  var groups = {};
  function group(x) {
    var key = rankGroup_(x.kurs, x.guruh);
    return groups[key] || (groups[key] = { key: key, subs: {}, works: {} });
  }
  members.forEach(function (x) { group(x).subs[x.sub] = true; });
  people.forEach(function (x) {
    var g = group(x);
    g.subs[x.sub] = true;
    Object.keys(x.marks).forEach(function (id) { if (rankWork_(id)) g.works[id] = true; });
  });
  function full(g) { return g.key !== "" && Object.keys(g.subs).length >= RANK_GROUP_MIN_; }
  var all = Object.keys(groups).map(function (k) { return groups[k]; });
  var big = all.filter(full);
  var most = {};
  (big.length ? big : all).forEach(function (g) {
    if (Object.keys(g.works).length > Object.keys(most).length) most = g.works;
  });
  var list = people.map(function (x) {
    var g = group(x);
    var base = full(g) ? g.works : most;
    var own = Object.keys(x.marks);
    var expected = own.length;
    Object.keys(base).forEach(function (id) { if (!x.marks[id] && !x.pending[id]) expected++; });
    var sum = 0;
    own.forEach(function (id) { sum += x.marks[id]; });
    var ssum = 0;
    x.scores.forEach(function (s) { ssum += s; });
    return {
      sub: x.sub, name: x.name, avatar: x.avatar, kurs: x.kurs, guruh: x.guruh,
      avg: expected ? Math.round(sum / expected * 100) / 100 : 0, count: own.length, expected: expected,
      score: x.scores.length ? Math.round(ssum / x.scores.length * 10) / 10 : 0
    };
  }).filter(function (x) { return x.count > 0; });
  list.sort(function (a, b) { return b.avg - a.avg || b.count - a.count || b.score - a.score || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); });
  list.forEach(function (x, i) {
    var p = list[i - 1];
    x.rank = p && p.avg === x.avg && p.count === x.count && p.score === x.score ? p.rank : i + 1;
  });
  return list;
}

/** Top-10 (teng o‘rindagilar bilan birga) va so‘ragan talabaning o‘rni. Email boshqalarga berilmaydi. */
function top_(p) {
  var w = who_(p);
  var people = {};
  function person(sub) { return people[sub] || (people[sub] = { sub: sub, marks: {}, pending: {}, scores: [], name: "", kurs: "", guruh: "" }); }
  var values = sheet_().getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    var sub = String(values[i][1] || "");
    if (!sub || sub === w.teacherSub) continue;
    var lab = {};
    try { lab = JSON.parse(values[i][17] || "{}"); } catch (e) { lab = {}; }
    var pt = labPoint_(lab, values[i]);
    if (!pt) continue;
    var who = person(sub);
    who.marks["lab-" + Number(values[i][7])] = pt;
    if (values[i][9] !== "") who.scores.push(Number(values[i][9]) || 0);
    if (!who.name) who.name = (String(values[i][4] || "") + " " + String(values[i][3] || "")).trim();
    who.kurs = who.kurs || String(values[i][5] || "");
    who.guruh = who.guruh || String(values[i][6] || "");
  }
  var best = {};
  tAll_(tSheet_()).forEach(function (rec) {
    if (rec.table !== "quiz_results") return;
    var json = tJson_(rec);
    var topic = String(json.topic_id || "");
    if (!topic || topic.indexOf("work-") === 0) return;
    var g = Number(json.grade);
    if (!(Number(json.total_questions) > 0) || !(g >= 2 && g <= 5)) return;
    var sub = String(json.user_id || rec.owner || "");
    if (!sub || sub === w.teacherSub) return;
    if (rankPending_(json)) { person(sub).pending[topic] = true; return; }
    var key = sub + "|" + topic;
    var pct = Number(json.percentage) || 0;
    if (!best[key] || g > best[key].g || (g === best[key].g && pct > best[key].pct)) best[key] = { sub: sub, topic: topic, g: g, pct: pct, name: String(json.student_name || "") };
  });
  Object.keys(best).forEach(function (k) {
    var b = best[k];
    var who = person(b.sub);
    who.marks[b.topic] = b.g;
    who.scores.push(b.pct);
    if (!who.name) who.name = b.name;
  });
  var prof = profiles_();
  var list = rankList_(Object.keys(people).map(function (sub) {
    var x = people[sub];
    var pr = prof[sub] || {};
    x.name = ((pr.familiya || "") + " " + (pr.ism || "")).trim() || x.name || "Talaba";
    x.avatar = pr.avatar || "";
    x.kurs = pr.kurs || x.kurs;
    x.guruh = pr.guruh || x.guruh;
    return x;
  }), Object.keys(prof).map(function (sub) { return { sub: sub, kurs: prof[sub].kurs, guruh: prof[sub].guruh }; }));
  var me = null;
  list.forEach(function (x) { if (x.sub === w.info.sub) me = { rank: x.rank, avg: x.avg, count: x.count, expected: x.expected }; });
  var top = list.filter(function (x) { return x.rank <= RANK_TOP_; }).slice(0, RANK_TOP_MAX_).map(function (x) {
    return { rank: x.rank, name: x.name, avatar: x.avatar, kurs: x.kurs, guruh: x.guruh, avg: x.avg, count: x.count, expected: x.expected, score: x.score, me: x.sub === w.info.sub };
  });
  return { ok: true, top: top, me: me, total: list.length };
}

/* ───────────── Mehmonlar jurnali ─────────────
 * Mehmon Google bilan kirmaydi, shuning uchun token yo‘q. Yozuv faqat to‘g‘ri sinf
 * kodi bilan qabul qilinadi va alohida «Mehmonlar» varag‘iga tushadi. Ism mehmonning
 * o‘zi yozgani — tasdiqlanmagan. Mehmon o‘qituvchi bahosini (gradeOverride) yubora olmaydi.
 */
var G_HEAD_ = ["key", "gid", "ism", "familiya", "kurs", "guruh", "lab", "updated", "score", "grade", "done", "labJson"];
var G_MAX_ROWS_ = 3000;

function gSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName("Mehmonlar");
  if (!sh) sh = ss.insertSheet("Mehmonlar");
  if (sh.getLastRow() < 1) sh.getRange(1, 1, 1, G_HEAD_.length).setValues([G_HEAD_]);
  return sh;
}

function gid_(v) {
  var g = String(v || "").trim().toUpperCase();
  if (!/^G[A-Z0-9]{8,20}$/.test(g)) throw new Error("gid");
  return g;
}

function guest_(p) {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("CODE") || norm_(p.code) !== props.getProperty("CODE")) throw new Error("code");
  var gid = gid_(p.gid);
  var lab = p.lab;
  if (typeof lab === "string") { try { lab = JSON.parse(lab); } catch (e) { lab = null; } }
  if (!lab || typeof lab !== "object") throw new Error("lab");
  var labId = Number(lab.id);
  if (!(labId >= 1 && labId <= 30) || Math.floor(labId) !== labId) throw new Error("lab");
  var ism = String(p.ism || "").trim().slice(0, 60);
  var familiya = String(p.familiya || "").trim().slice(0, 60);
  if (!ism || !familiya) throw new Error("name");
  delete lab.gradeOverride;
  delete lab.fromGuest;
  lab.guest = true;
  var json = JSON.stringify(lab);
  if (json.length > 40000) throw new Error("size");
  var score = Number(lab.score);
  var point = Number(lab.gradeAuto || lab.gradePoint);
  var row = [
    gid + "|" + labId, gid, ism, familiya, String(p.kurs || "").slice(0, 4), String(p.guruh || "").slice(0, 10), labId,
    new Date().toISOString(), lab.score == null || isNaN(score) ? "" : score, point >= 2 && point <= 5 ? point : "", lab.done ? 1 : 0, json
  ];
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = gSheet_();
    var values = sh.getDataRange().getValues();
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === row[0]) { sh.getRange(i + 1, 1, 1, row.length).setValues([row]); return { ok: true }; }
    }
    if (values.length > G_MAX_ROWS_) throw new Error("full");
    sh.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function gGet_(p) {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty("CODE") || norm_(p.code) !== props.getProperty("CODE")) throw new Error("code");
  var key = gid_(p.gid) + "|" + Number(p.lab);
  var values = gSheet_().getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === key) return { ok: true, found: true, updated: values[i][7], score: values[i][8], grade: values[i][9] };
  }
  return { ok: true, found: false };
}

function guestRows_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName("Mehmonlar");
  if (!sh) return [];
  var values = sh.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    if (!values[i][1]) continue;
    var lab = {};
    try { lab = JSON.parse(values[i][11] || "{}"); } catch (e) { lab = {}; }
    if (!lab.id) lab.id = Number(values[i][6]);
    rows.push({ gid: String(values[i][1]), ism: values[i][2], familiya: values[i][3], kurs: values[i][4], guruh: values[i][5], updated: values[i][7], lab: lab });
  }
  return rows;
}

function gDrop_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (!teacherOk_(info, props)) throw new Error("teacher");
  var gid = gid_(p.gid);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = gSheet_();
    var values = sh.getDataRange().getValues();
    var n = 0;
    for (var i = values.length - 1; i >= 1; i--) {
      if (String(values[i][1]) === gid) { sh.deleteRow(i + 1); n++; }
    }
    return { ok: true, deleted: n };
  } finally {
    lock.releaseLock();
  }
}

/** Mehmon natijalarini jurnaldagi Google talabaga ko‘chiradi. Talabada bor laboratoriya ustiga yozilmaydi. */
function gMove_(p) {
  var props = PropertiesService.getScriptProperties();
  var info = verify_(p.idToken, props.getProperty("CLIENT_ID"));
  if (!teacherOk_(info, props)) throw new Error("teacher");
  var gid = gid_(p.gid);
  var sub = String(p.sub || "");
  if (!sub) throw new Error("sub");
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var js = sheet_();
    var jv = js.getDataRange().getValues();
    var who = null;
    var has = {};
    for (var i = 1; i < jv.length; i++) {
      if (String(jv[i][1]) !== sub) continue;
      if (!who) who = { email: jv[i][2], ism: jv[i][3], familiya: jv[i][4], kurs: jv[i][5], guruh: jv[i][6] };
      has[Number(jv[i][7])] = true;
    }
    if (!who) throw new Error("student");
    var gs = gSheet_();
    var gv = gs.getDataRange().getValues();
    var moved = [], skipped = [], drop = [];
    for (var g = 1; g < gv.length; g++) {
      if (String(gv[g][1]) !== gid) continue;
      var labId = Number(gv[g][6]);
      if (has[labId]) { skipped.push(labId); continue; }
      var lab = {};
      try { lab = JSON.parse(gv[g][11] || "{}"); } catch (e) { lab = {}; }
      delete lab.guest;
      delete lab.gradeOverride;
      lab.id = labId;
      lab.fromGuest = { gid: gid, name: (String(gv[g][2] || "") + " " + String(gv[g][3] || "")).trim(), at: new Date().toISOString() };
      js.appendRow([
        sub + "|" + labId, sub, who.email, who.ism, who.familiya, who.kurs, who.guruh, labId,
        new Date().toISOString(), lab.score == null ? "" : lab.score, lab.gradePoint == null ? (lab.grade == null ? "" : lab.grade) : lab.gradePoint,
        lab.step || "", lab.done ? 1 : 0, lab.preOk == null ? "" : lab.preOk, lab.postOk == null ? "" : lab.postOk,
        JSON.stringify(lab.calc || []), String(lab.concl || "").slice(0, 2000), JSON.stringify(lab),
        String(lab.gradeWord || ""), JSON.stringify(lab.criteria || lab.baho && lab.baho.items || []),
        "", lab.gradeAuto == null ? "" : lab.gradeAuto
      ]);
      has[labId] = true;
      moved.push(labId);
      drop.push(g + 1);
    }
    for (var d = drop.length - 1; d >= 0; d--) gs.deleteRow(drop[d]);
    return { ok: true, moved: moved, skipped: skipped };
  } finally {
    lock.releaseLock();
  }
}
