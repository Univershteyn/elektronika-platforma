/* Boş sahifadagi fasl manzarasi: bitta hovli, tört fasl.
   Fasl taşrif buyuruvçi qurilmasidagi sanadan olinadi. Köriş uçun: ?fasl=qish | bahor | yoz | kuz */
(function () {
  "use strict";
  var hero = document.querySelector(".h-hero");
  if (!hero) return;
  var FASL = ["qish", "qish", "bahor", "bahor", "bahor", "yoz", "yoz", "yoz", "kuz", "kuz", "kuz", "qish"];
  var ask = (/[?&]fasl=(qish|bahor|yoz|kuz)\b/.exec(location.search) || [])[1];
  var f = ask || FASL[new Date().getMonth()];
  var qish = f === "qish", bahor = f === "bahor", yoz = f === "yoz", kuz = f === "kuz";

  function c(x, y, r, fill, more) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (more || "") + "/>"; }
  function p(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more || "") + "/>"; }
  function line(d, w, col) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function svg(cls, w, h, inner, more) { return '<svg class="' + cls + '" viewBox="0 0 ' + w + " " + h + '"' + (more || "") + ">" + inner + "</svg>"; }

  /* ---------- daraxt: tanasi hamma faslda bir xil ---------- */
  var SHOX = [["M100 238C103 205 97 172 100 126", 13], ["M100 176C88 154 74 142 58 118", 8], ["M100 160C114 140 130 130 146 108", 8], ["M100 132C98 108 92 92 90 64", 6.5],
    ["M100 128C110 106 118 92 122 70", 5.5], ["M58 118C50 106 46 98 44 82", 4], ["M58 118C46 113 38 112 27 106", 3.5], ["M146 108C154 98 158 88 160 74", 4],
    ["M146 108C158 104 166 102 177 96", 3.5], ["M90 64C86 54 84 46 79 34", 3], ["M90 82C80 74 74 70 66 58", 3], ["M122 70C128 56 132 50 137 38", 3], ["M118 88C128 80 134 78 141 70", 3]];
  function shox(col, dy) { return '<g transform="translate(0 ' + (dy || 0) + ')">' + SHOX.map(function (s) { return line(s[0], s[1], col); }).join("") + "</g>"; }
  var BARG = [[42, 100, 29], [66, 72, 33], [104, 54, 36], [140, 72, 32], [163, 100, 27], [90, 98, 34], [126, 104, 31], [62, 122, 23], [147, 124, 21]];
  function barg(t) {
    return BARG.map(function (b) { return c(b[0], b[1] + 5, b[2], t[0]); }).join("") + BARG.map(function (b) { return c(b[0] - 3, b[1] - 1, b[2] * .84, t[1]); }).join("") +
      BARG.slice(0, 7).map(function (b) { return c(b[0] - b[2] * .28, b[1] - b[2] * .34, b[2] * .42, t[2]); }).join("");
  }
  var NUQTA = [[36, 92], [54, 62], [72, 88], [80, 52], [98, 36], [112, 70], [128, 52], [146, 62], [150, 92], [170, 98], [120, 106], [92, 110], [60, 118], [44, 112], [138, 120], [104, 88], [84, 74], [158, 78], [66, 104], [126, 84]];
  function gulcha(x, y, r, col, mid) {
    var s = ""; for (var i = 0; i < 5; i++) { var a = i * 1.2566 - 1.57; s += c((x + Math.cos(a) * r).toFixed(1), (y + Math.sin(a) * r).toFixed(1), (r * .72).toFixed(1), col); }
    return s + c(x, y, (r * .55).toFixed(1), mid);
  }
  function daraxt() {
    if (qish) return shox("#fff", -3.2) + shox("#5b4636");
    var s = shox(kuz ? "#6b4a33" : "#7a5638");
    if (bahor) return s + barg(["#e58fb4", "#f6b3cd", "#fddbe8"]) + NUQTA.map(function (n) { return gulcha(n[0], n[1], 3.3, "#fff", "#f0a13a"); }).join("");
    if (yoz) return s + barg(["#2f7d3b", "#43a04b", "#6fc26a"]) + NUQTA.filter(function (_, i) { return i % 2 === 0; }).map(function (n) { return c(n[0], n[1], 5, "#d8342c") + c(n[0] - 1.6, n[1] - 1.8, 1.4, "#ffb3a6"); }).join("");
    return s + barg(["#b9481b", "#e07a24", "#f6b23c"]) + NUQTA.map(function (n, i) { return c(n[0], n[1], 4.2, ["#f9cf5a", "#c83d1d", "#fbe08a"][i % 3]); }).join("");
  }
  function archa() {
    var q = [["M50 8L76 62Q50 72 24 62Z", "M50 8L63 35Q57 31 52 38Q46 31 38 34Z"], ["M50 38L86 104Q50 116 14 104Z", "M36 64Q24 84 20 93Q28 88 34 96Q40 88 46 92L50 70Z"], ["M50 78L96 150Q50 164 4 150Z", "M64 100Q82 128 88 138Q78 132 72 140Q64 130 56 136L54 112Z"]];
    return line("M50 148V172", 9, "#5b4636") + q.slice().reverse().map(function (x, i) { return p(x[0], ["#1f6b4a", "#257a55", "#2c8a60"][i]) + (qish ? p(x[1], "#fff") : ""); }).join("");
  }

  /* ---------- uy ---------- */
  function uy() {
    var yorug = qish || kuz, oyna = yorug ? "#ffd76a" : "#bfe6fb";
    function deraza(x) { return '<rect x="' + x + '" y="122" width="29" height="27" rx="2" fill="#7a4a2b"/><rect x="' + (x + 3) + '" y="125" width="23" height="21" fill="' + oyna + '"' + (yorug ? ' class="f-nur"' : "") + "/>" + line("M" + (x + 14.5) + " 125V146M" + (x + 3) + " 135.5H" + (x + 26), 2, "#7a4a2b") + (qish ? p("M" + (x - 2) + " 150q16 -6 33 0v3h-33z", "#fff") : ""); }
    return '<rect x="147" y="44" width="20" height="46" fill="#8f3f2b"/><rect x="144" y="40" width="26" height="7" rx="1.5" fill="#a94d35"/>' + (qish ? p("M143 41q14 -9 28 0v2h-28z", "#fff") : "") +
      '<rect x="40" y="98" width="140" height="88" fill="#f4dcb4"/><rect x="40" y="98" width="140" height="12" fill="#000" opacity=".12"/><rect x="40" y="174" width="140" height="12" fill="#c9a576"/>' +
      p("M20 106L110 38L200 106L190 112L110 52L30 112Z", "#8a3c28") + p("M30 108L110 48L190 108Z", "#b9543a") + line("M58 92H162M76 78H144M94 64H126", 1.6, "#9c4530") +
      (qish ? p("M14 106L110 31L206 106Q198 114 190 106Q181 116 172 105Q163 112 155 99Q146 104 139 90Q130 95 123 80Q116 84 110 72Q103 84 96 79Q90 95 81 90Q74 104 65 99Q57 112 48 105Q39 116 30 106Q22 114 14 106Z", "#fff") + p("M36 112l3 9 3-9zM176 111l3 10 3-10z", "#dff1ff") : "") +
      '<rect x="95" y="128" width="31" height="58" rx="3" fill="#7a4a2b"/><rect x="99" y="132" width="23" height="54" rx="2" fill="#96603a"/>' + c(117, 160, 2, "#ffd76a") + deraza(55) + deraza(137);
  }
  function tutun() { return '<span class="f-tutun" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'; }

  /* ---------- hovlidagi mayda narsalar ---------- */
  function lola(x, y, h, col) { return line("M" + x + " " + y + "V" + (y - h), 2.2, "#2f8f46") + p("M" + x + " " + y + "q-9 -5 -8 -15q7 4 8 15zM" + x + " " + y + "q9 -5 8 -13q-7 3 -8 13z", "#3ba856") + p("M" + (x - 6) + " " + (y - h - 9) + "l3 4 3-6 3 6 3-4q2 13 -6 13t-6 -13z", col); }
  function kungaboqar(x, y, h) { var s = line("M" + x + " " + y + "V" + (y - h), 3, "#2f7d3b") + p("M" + x + " " + (y - h * .4) + "q-14 -2 -15 -11q13 0 15 11zM" + x + " " + (y - h * .55) + "q14 -2 15 -11q-13 0 -15 11z", "#3f9a48"); for (var i = 0; i < 12; i++) s += '<ellipse cx="' + x + '" cy="' + (y - h - 9) + '" rx="2.8" ry="5.5" fill="#fbbf24" transform="rotate(' + i * 30 + " " + x + " " + (y - h) + ')"/>'; return s + c(x, y - h, 6, "#6b3f1d"); }
  function ot(x, y, col) { return line("M" + x + " " + y + "q-1 -8 -5 -12M" + x + " " + y + "v-14M" + x + " " + y + "q1 -8 6 -11", 1.8, col); }
  function qorbobo() {
    return '<ellipse cx="40" cy="106" rx="30" ry="5" fill="#8fb4d6" opacity=".5"/>' + c(40, 84, 22, "#fff") + c(40, 52, 16, "#fff") + c(40, 28, 11.5, "#fff") + p("M29 92q11 12 24 4q-4 10 -13 10t-11 -14z", "#dbeafe") +
      line("M25 50L8 38M10 40L6 46M55 50L72 36M70 38L75 43", 2.4, "#5b4636") + '<rect x="28" y="14" width="24" height="4" rx="1.5" fill="#1e293b"/><rect x="32" y="0" width="16" height="15" rx="1.5" fill="#1e293b"/><rect x="32" y="10" width="16" height="3.5" fill="#dc2626"/>' +
      c(36, 26, 1.7, "#1e293b") + c(44, 26, 1.7, "#1e293b") + p("M40 29L53 32L40 33.5Z", "#f97316") + line("M30 39Q40 45 50 39", 5, "#dc2626") + line("M47 41L50 55", 4.5, "#b91c1c") + c(40, 52, 1.8, "#1e293b") + c(40, 60, 1.8, "#1e293b");
  }
  function qovoq(x, y, r) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + r + '" ry="' + r * .78 + '" fill="#d9611a"/><ellipse cx="' + x + '" cy="' + y + '" rx="' + r * .55 + '" ry="' + r * .78 + '" fill="#f08a2c"/><ellipse cx="' + x + '" cy="' + y + '" rx="' + r * .2 + '" ry="' + r * .76 + '" fill="#f7a64a"/>' + line("M" + x + " " + (y - r * .74) + "q1 -5 5 -6", 2.6, "#4d7c2a"); }
  function xazon(x, y, n) { var k = ["#e07a24", "#f6b23c", "#c83d1d", "#f9cf5a"], s = ""; for (var i = 0; i < n; i++) s += '<ellipse cx="' + (x + (i * 37 % 60) - 30) + '" cy="' + (y + (i * 13 % 9) - 4) + '" rx="4.6" ry="2.6" fill="' + k[i % 4] + '" transform="rotate(' + (i * 47 % 90 - 45) + " " + (x + (i * 37 % 60) - 30) + " " + (y + (i * 13 % 9) - 4) + ')"/>'; return s; }
  function orta() {          /* 0 0 200 110 */
    if (qish) return '<g transform="translate(60 0)">' + qorbobo() + "</g>";
    if (bahor) return [[16, 104, 24, "#ef4444"], [34, 107, 30, "#facc15"], [52, 105, 22, "#f472b6"], [72, 107, 28, "#ef4444"], [92, 106, 24, "#fb923c"], [112, 107, 31, "#f472b6"], [132, 105, 23, "#facc15"], [152, 107, 28, "#ef4444"], [174, 105, 24, "#c084fc"]].map(function (t) { return lola.apply(0, t); }).join("");
    if (yoz) return ot(20, 106, "#2f7d3b") + kungaboqar(46, 107, 52) + ot(66, 107, "#3f9a48") + kungaboqar(88, 108, 66) + ot(108, 107, "#2f7d3b") + kungaboqar(130, 107, 48) + ot(154, 106, "#3f9a48") + ot(180, 107, "#2f7d3b");
    return xazon(40, 102, 12) + qovoq(92, 94, 16) + qovoq(118, 99, 11) + xazon(160, 102, 12);
  }
  var TEPA = { qish: ["#a9c6ea", "#dcebfa", "#ffffff"], bahor: ["#3f8f78", "#63b556", "#86cf5f"], yoz: ["#2c7a6b", "#3c9a48", "#5cb850"], kuz: ["#7a5a58", "#c08a35", "#dba94a"] }[f];
  function yer() {           /* toğ, orqa tepalik, oldingi tepalik */
    return p("M0 108L120 46L190 74L320 8L430 70L520 48L640 92L780 60L900 86L1020 28L1130 72L1260 16L1360 62L1440 40V161H0Z", TEPA[0], ' opacity=".46"') +
      (qish ? p("M320 8L364 36L343 33L326 44L305 31L282 29ZM1260 16L1304 42L1283 40L1264 51L1244 36L1222 39ZM1020 28L1052 48L1022 46L994 52Z", "#fff", ' opacity=".5"') : "") +
      p("M0 126C180 92 360 98 560 118S960 134 1140 108S1380 92 1440 100V161H0Z", TEPA[1]) + p("M0 140C220 116 420 128 640 137S1080 141 1220 126S1400 118 1440 122V161H0Z", TEPA[2]);
  }
  function bulut() { return p("M22 52q-20 0 -20 -16q0 -14 17 -15q4 -18 25 -18q17 0 23 14q6 -4 14 -2q12 3 12 14q14 1 14 12q0 11 -16 11z", "#fff"); }
  function kapalak(a, b) { return svg("f-kapalak", 30, 24, '<g class="f-qanot">' + p("M15 12C9 -2 0 0 2 9Q4 14 15 12Q3 14 6 20Q11 25 15 12Z", a) + p("M15 12C21 -2 30 0 28 9Q26 14 15 12Q27 14 24 20Q19 25 15 12Z", b) + "</g>" + line("M15 7V18", 1.8, "#1e293b")); }

  var sky = "";
  if (!yoz) sky += svg("f-bulut b1", 110, 54, bulut()) + svg("f-bulut b2", 110, 54, bulut()) + svg("f-bulut b3", 110, 54, bulut());
  if (yoz) { var r = ""; for (var i = 0; i < 12; i++) r += '<rect x="97.5" y="6" width="5" height="22" rx="2.5" fill="#fde047" transform="rotate(' + i * 30 + ' 100 100)"/>'; sky += svg("f-quyosh", 200, 200, '<g class="f-ray">' + r + "</g>" + c(100, 100, 56, "#fde047") + c(100, 100, 46, "#fef08a")) + svg("f-bulut b2", 110, 54, bulut()); }
  if (bahor) sky += svg("f-kamalak", 400, 200, ["#ef4444", "#fb923c", "#fde047", "#4ade80", "#38bdf8", "#818cf8"].map(function (k, i) { var q = 190 - i * 9; return '<path d="M' + (200 - q) + " 200A" + q + " " + q + " 0 0 1 " + (200 + q) + ' 200" fill="none" stroke="' + k + '" stroke-width="9.4"/>'; }).join(""));

  var el = document.createElement("div");
  el.className = "fasl"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = sky + '<div class="f-past" style="background:' + TEPA[2] + '"></div>' + svg("f-yer", 1440, 160, yer(), ' preserveAspectRatio="none"') +
    '<div class="f-chap">' + svg("f-archa", 100, 176, archa()) + svg("f-daraxt", 200, 242, daraxt()) + "</div>" +
    svg("f-orta", 200, 112, orta()) +
    '<div class="f-ong">' + svg("f-daraxt kichik", 200, 242, daraxt()) + '<div class="f-uy">' + (qish || kuz ? tutun() : "") + svg("", 220, 190, uy()) + "</div>" + svg("f-archa", 100, 176, archa()) + "</div>" +
    (bahor || yoz ? '<span class="f-uch u1">' + kapalak("#f59e0b", "#fbbf24") + '</span><span class="f-uch u2">' + kapalak("#a78bfa", "#c4b5fd") + "</span>" : "") + "<canvas></canvas>";
  hero.classList.add("fasl-bor", "fasl-" + f);
  hero.insertBefore(el, hero.firstChild);

  /* ---------- qor, gulbarg, xazon ---------- */
  if (yoz) return;
  var mx0 = 0, mx1 = 0, my1 = 0;   /* matn turgan joy: u yerda zarralar xira böladi */
  var cv = el.querySelector("canvas"), g = cv.getContext("2d"), W = 0, H = 0, D = 1, Z = [], on = false, last = 0;
  var kam = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var RANG = bahor ? ["#ffd9e7", "#fff", "#f9b4cf"] : ["#f6b23c", "#e07a24", "#c83d1d", "#f9cf5a"];
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function yangi(tepadan) {
    var k = Math.random();
    return { x: rnd(-20, W + 20), y: tepadan ? rnd(-30, -6) : rnd(0, H), k: k, r: qish ? 1.1 + k * k * 3 : 3.2 + k * 2.6, v: qish ? 16 + k * 34 : 20 + k * 22, s: rnd(0, 6.28), w: rnd(.5, 1.3), a: rnd(0, 6.28), c: RANG[Math.floor(Math.random() * RANG.length)] };
  }
  function olcham() {
    var b = hero.getBoundingClientRect(); if (!b.width) return;
    W = b.width; H = b.height; D = Math.min(1.5, window.devicePixelRatio || 1); cv.width = Math.round(W * D); cv.height = Math.round(H * D);
    var h = hero.querySelector("h1").getBoundingClientRect(), q = hero.querySelector(".facts").getBoundingClientRect();
    mx0 = h.left - b.left - 10; mx1 = h.right - b.left + 10; my1 = q.bottom - b.top + 6;
    var n = qish ? Math.min(190, W / 7 + 12) : Math.min(26, W / 46 + 5); if (kam) n *= .6; n = Math.round(n);
    while (Z.length < n) Z.push(yangi(false)); Z.length = n;
  }
  function kadr(t) {
    if (!on) return;
    var dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    for (var i = 0; i < Z.length; i++) {
      var z = Z[i]; z.s += dt * z.w; z.y += z.v * dt; z.x += Math.sin(z.s) * (qish ? 9 : 22) * dt + (qish ? 5 : 9) * dt;
      if (z.y > H + 8 || z.x > W + 30) { Z[i] = yangi(true); continue; }
      var xira = z.y < my1 && z.x > mx0 && z.x < mx1 ? .3 : 1;
      if (qish) { g.globalAlpha = (.45 + z.k * .5) * xira; g.fillStyle = "#fff"; g.beginPath(); g.arc(z.x, z.y, z.r, 0, 6.283); g.fill(); }
      else { z.a += dt * z.w * 1.4; g.globalAlpha = .92 * (xira < 1 ? .4 : 1); g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.scale(1, .35 + .65 * Math.abs(Math.cos(z.s * 1.3))); g.fillStyle = z.c; g.beginPath(); g.moveTo(-z.r * 1.3, 0); g.quadraticCurveTo(0, -z.r * 1.15, z.r * 1.3, 0); g.quadraticCurveTo(0, z.r * 1.15, -z.r * 1.3, 0); g.fill(); g.restore(); }
    }
    g.globalAlpha = 1; requestAnimationFrame(kadr);
  }
  function yoq(v) { v = v && !document.hidden; if (v === on) return; on = v; el.classList.toggle("toxta", !v); if (on) { last = performance.now(); requestAnimationFrame(kadr); } }
  var korin = true;
  olcham(); yoq(true);
  if (window.ResizeObserver) new ResizeObserver(olcham).observe(hero); else window.addEventListener("resize", olcham);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { korin = e[0].isIntersecting; yoq(korin); }).observe(hero);
  document.addEventListener("visibilitychange", function () { yoq(korin); });
})();
