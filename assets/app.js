/* Luz na Palavra — leitor do Novo Testamento */
(() => {
"use strict";

const BOOKS = [
  ["MAT","Mateus","Mt","matthew",["mt","mat","mateus"]],
  ["MRK","Marcos","Mc","mark",["mc","mr","mar","marcos"]],
  ["LUK","Lucas","Lc","luke",["lc","luc","lucas"]],
  ["JHN","João","Jo","john",["jo","joa","joao"]],
  ["ACT","Atos","At","acts",["at","atos"]],
  ["ROM","Romanos","Rm","romans",["rm","rom","romanos"]],
  ["1CO","1 Coríntios","1Co","1_corinthians",["1co","1cor","1corintios"]],
  ["2CO","2 Coríntios","2Co","2_corinthians",["2co","2cor","2corintios"]],
  ["GAL","Gálatas","Gl","galatians",["gl","gal","galatas"]],
  ["EPH","Efésios","Ef","ephesians",["ef","efe","efesios"]],
  ["PHP","Filipenses","Fp","philippians",["fp","fl","fil","filipenses"]],
  ["COL","Colossenses","Cl","colossians",["cl","col","colossenses"]],
  ["1TH","1 Tessalonicenses","1Ts","1_thessalonians",["1ts","1tes","1tessalonicenses"]],
  ["2TH","2 Tessalonicenses","2Ts","2_thessalonians",["2ts","2tes","2tessalonicenses"]],
  ["1TI","1 Timóteo","1Tm","1_timothy",["1tm","1tim","1timoteo"]],
  ["2TI","2 Timóteo","2Tm","2_timothy",["2tm","2tim","2timoteo"]],
  ["TIT","Tito","Tt","titus",["tt","tit","tito"]],
  ["PHM","Filemom","Fm","philemon",["fm","flm","filemom","filemon"]],
  ["HEB","Hebreus","Hb","hebrews",["hb","heb","hebreus"]],
  ["JAS","Tiago","Tg","james",["tg","tia","tiago"]],
  ["1PE","1 Pedro","1Pe","1_peter",["1pe","1ped","1pedro"]],
  ["2PE","2 Pedro","2Pe","2_peter",["2pe","2ped","2pedro"]],
  ["1JN","1 João","1Jo","1_john",["1jo","1joa","1joao"]],
  ["2JN","2 João","2Jo","2_john",["2jo","2joa","2joao"]],
  ["3JN","3 João","3Jo","3_john",["3jo","3joa","3joao"]],
  ["JUD","Judas","Jd","jude",["jd","jud","judas"]],
  ["REV","Apocalipse","Ap","revelation",["ap","apo","apocalipse"]],
];
const GROUPS = [["Evangelhos",0,3],["História da igreja",4,4],["Cartas de Paulo",5,17],["Cartas gerais",18,25],["Profecia",26,26]];
const BIDX = Object.fromEntries(BOOKS.map((b, i) => [b[0], i]));
const ALIAS = {};
BOOKS.forEach((b, i) => b[4].forEach(a => ALIAS[a] = i));

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const norm = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const esc = s => s.replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const safeHtml = s => esc(s).replace(/&lt;(\/?)i&gt;/g, "<$1i>");
const stripTags = s => s.replace(/<[^>]+>/g, "").replace(/\u0001/g, "");
const refStr = (bi, c, v, v2) => `${BOOKS[bi][2]} ${c}${v ? "." + v + (v2 && v2 !== v ? "-" + v2 : "") : ""}`;

/* ---------- storage ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem("lnp." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("lnp." + k, JSON.stringify(v)); } catch {} },
};
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("luz-na-palavra", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => {
    const t = db.transaction("kv", mode); const st = t.objectStore("kv"); const r = fn(st);
    t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); };
  return { get: k => tx("readonly", s => s.get(k)), set: (k, v) => tx("readwrite", s => s.put(v, k)), del: k => tx("readwrite", s => s.delete(k)) };
})();

const settings = Object.assign({ theme: "claro", fs: 19, nums: true, heads: true, foot: true, trans: "blivre" }, LS.get("settings", {}));
const marks = LS.get("marks", {});            // "MAT.5.39" -> color 1..3
const saveSettings = () => LS.set("settings", settings);

/* ---------- data ---------- */
const trans = {};      // id -> {name, abbr, books, credit}
const notesCache = {}; // book id -> {byVerse: Map(c.v -> [note]), list}
let guideIndex = null;
const cur = { bi: 0, c: 1, sel: null };

async function loadBlivre() {
  const r = await fetch("data/blivre-nt.json");
  trans.blivre = await r.json();
}
async function loadNvi() {
  try { const d = await idb.get("nvi"); if (d && d.books && d.books.length === 27) trans.nvi = d; } catch {}
}
function T() { return trans[settings.trans] || trans.blivre; }

async function notesFor(bi) {
  const id = BOOKS[bi][0];
  if (notesCache[id]) return notesCache[id];
  let list = [];
  try { const r = await fetch(`data/notas/${id}.json`); if (r.ok) list = await r.json(); } catch {}
  const byVerse = new Map(), starts = new Map();
  for (const n of list) {
    const m = n.ref.match(/^(\d+)\.(\d+)(?:-(\d+))?$/); if (!m) continue;
    n.c = +m[1]; n.v = +m[2]; n.v2 = m[3] ? +m[3] : n.v; n.bi = bi;
    for (let v = n.v; v <= n.v2; v++) { const k = n.c + "." + v; if (!byVerse.has(k)) byVerse.set(k, []); byVerse.get(k).push(n); }
    const k = n.c + "." + n.v; if (!starts.has(k)) starts.set(k, []); starts.get(k).push(n);
  }
  return (notesCache[id] = { list, byVerse, starts });
}

/* ---------- rendering ---------- */
const chapterEl = $("#chapter");
const chevron = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.style.setProperty("--fs", settings.fs + "px");
  const meta = $('meta[name="theme-color"]');
  meta.content = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || "#F2F4F1";
  chapterEl.classList.toggle("no-nums", !settings.nums);
  chapterEl.classList.toggle("no-heads", !settings.heads);
  chapterEl.classList.toggle("no-foot", !settings.foot);
}

function verseHtml(bi, c, v, notes, part) {
  // part: undefined = whole verse; "intro" = prose intro of a poetry verse; "poem" = the poetry remainder
  const key = `${BOOKS[bi][0]}.${c}.${v.v}`;
  let text = v.t, fi = 0;
  if (v.pi && part) {
    const cut = v.t.indexOf("\n\n");
    if (part === "intro") text = v.t.slice(0, cut);
    else { fi = (v.t.slice(0, cut).match(/\u0001/g) || []).length; text = v.t.slice(cut + 2); }
  }
  const fm = () => { const f = v.f && v.f[fi]; const letter = String.fromCharCode(97 + (cur.fcount++ % 26)); const html = f ? `<button class="fm" data-f="${fi}" aria-label="Nota de rodapé ${letter}">${letter}</button>` : ""; fi++; return html; };
  const poetry = v.q && part !== "intro";
  const hl = marks[key] ? ` hl${marks[key]}` : "";
  const st = notes.starts.get(c + "." + v.v);
  const showNum = part !== "poem";
  const showNt = st && part !== "intro";
  const nt = showNt ? `<button class="nt" data-c="${c}" data-v="${v.v}" aria-expanded="false" aria-label="Ver explicação de ${refStr(bi, c, v.v)}">${chevron}</button>` : "";
  const num = showNum ? `<span class="vn">${v.v}</span>` : "";
  const id = part === "poem" ? "" : ` id="v${v.v}"`;
  if (poetry) {
    const stanzas = text.split("\n\n").map(st2 => st2.split("\n").map(l => safeHtml(l).replace(/\u0001/g, fm)));
    const last = stanzas.length - 1, lastLn = stanzas[last].length - 1;
    const body = stanzas.map((lines, si) => lines.map((l, li) => `<span class="ln">${si === 0 && li === 0 ? num : ""}${l}${si === last && li === lastLn ? nt : ""}</span>`).join("")).join('<span class="st"></span>');
    return `<span class="v${hl}"${id} data-v="${v.v}">${body}</span>`;
  }
  return `<span class="v${hl}"${id} data-v="${v.v}">${num}${safeHtml(text).replace(/\u0001/g, fm)}</span>${nt} `;
}

async function render(bi, c, focusV, opts = {}) {
  const t = T();
  const book = t.books[bi];
  c = Math.max(1, Math.min(c, book.chapters.length));
  cur.bi = bi; cur.c = c; cur.fcount = 0;
  const notes = await notesFor(bi);
  const verses = book.chapters[c - 1];
  let html = c === 1 ? `<h1 class="book-title">${esc(BOOKS[bi][1])}</h1>` : `<h1 class="sr">${esc(BOOKS[bi][1])} ${c}</h1>`;
  let open = null; // 'p' | 'poem'
  const close = () => { if (open === "p") html += "</p>"; if (open === "poem") html += "</div>"; open = null; };
  verses.forEach((v) => {
    if (v.h) { close(); html += `<h2 class="sec-h">${esc(v.h)}</h2>` + (v.r ? `<span class="sec-r">${esc(v.r)}</span>` : ""); }
    if (v.q && v.pi) {
      if (open !== "p" || v.p) { close(); html += "<p>"; open = "p"; }
      html += verseHtml(bi, c, v, notes, "intro");
      close(); html += '<div class="poem">'; open = "poem";
      html += verseHtml(bi, c, v, notes, "poem");
      return;
    }
    const want = v.q ? "poem" : "p";
    if (open !== want || (v.p && want === "p")) { close(); html += want === "p" ? "<p>" : '<div class="poem">'; open = want; }
    html += verseHtml(bi, c, v, notes);
  });
  close();
  chapterEl.innerHTML = html;
  // chapter number must float beside the first lines of text, so move it to the first text block
  const firstBlock = $("p, .poem", chapterEl);
  if (firstBlock) firstBlock.insertAdjacentHTML("afterbegin", `<span class="chap-num" aria-hidden="true">${c}</span>`);

  $("#refLabel").textContent = `${BOOKS[bi][1]} ${c}`;
  document.title = `${BOOKS[bi][1]} ${c} — Luz na Palavra`;
  const prev = prevChap(), next = nextChap();
  $("#btnPrev").hidden = !prev; $("#btnNext").hidden = !next;
  if (prev) $("#prevLabel").textContent = `${BOOKS[prev[0]][2]} ${prev[1]}`;
  if (next) $("#nextLabel").textContent = `${BOOKS[next[0]][2]} ${next[1]}`;
  $("#credit").textContent = t.abbr === "NVI"
    ? "Texto: Nova Versão Internacional (NVI) © Biblica, Inc. Cópia pessoal importada neste aparelho; não faz parte do site."
    : (t.credit || "");
  LS.set("last", [BOOKS[bi][0], c]);
  hideVbar();
  if (!opts.keepHash) history.replaceState(null, "", `#/${BOOKS[bi][0]}/${c}${focusV ? "/" + focusV : ""}`);
  if (focusV) {
    const el = $("#v" + focusV);
    if (el) {
      el.scrollIntoView({ block: "center" });
      el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1900);
      if (opts.openNote) { const nt = notes.byVerse.get(c + "." + focusV); if (nt) toggleNotes(c, nt[0].v, nt.filter(n => n.v === nt[0].v)); }
    }
  } else if (!opts.keepScroll) window.scrollTo(0, 0);
}

function prevChap() { if (cur.c > 1) return [cur.bi, cur.c - 1]; if (cur.bi > 0) return [cur.bi - 1, T().books[cur.bi - 1].chapters.length]; return null; }
function nextChap() { if (cur.c < T().books[cur.bi].chapters.length) return [cur.bi, cur.c + 1]; if (cur.bi < 26) return [cur.bi + 1, 1]; return null; }
function go(bi, c, v, opts) { return render(bi, c, v, opts); }

/* ---------- notes ---------- */
function linkRefs(s) {
  // [[Lc 6.29]] -> clickable reference
  return s.replace(/\[\[([^\]]+)\]\]/g, (_, r) => { const p = parseRef(r); return p ? `<a class="xref" href="#/${BOOKS[p.bi][0]}/${p.c}${p.v ? "/" + p.v : ""}">${esc(r)}</a>` : esc(r); });
}
function para(s) { return s.split(/\n\n+/).map(x => `<span class="n-p">${linkRefs(esc(x)).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</span>`).join(""); }
const TAGNAMES = { parabola: "Parábola", ensino: "Ensino de Jesus", dificil: "Passagem difícil", doutrina: "Doutrina", profecia: "Profecia", contexto: "Contexto" };

function noteHtml(n) {
  const bk = BOOKS[n.bi];
  const tags = (n.tags || []).map(t => `<span class="n-tag">${TAGNAMES[t] || esc(t)}</span>`).join("");
  const srcs = (n.src || []).map(s => `<li><a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a></li>`);
  srcs.push(`<li><a href="https://biblehub.com/commentaries/${bk[3]}/${n.c}-${n.v}.htm" target="_blank" rel="noopener">Comentários clássicos deste versículo (John Gill, batista; Matthew Henry; Albert Barnes), em inglês</a></li>`);
  return `<span class="note note-open" role="region" aria-label="Explicação de ${refStr(n.bi, n.c, n.v, n.v2)}">
    <span class="n-title">${esc(n.t)}</span>
    <span class="n-ref">${refStr(n.bi, n.c, n.v, n.v2)}</span>
    ${tags ? `<span class="n-tags">${tags}</span>` : ""}
    <span class="n-lab">O que significa</span>${para(n.s)}
    ${n.a ? `<span class="n-lab">Para a nossa vida</span>${para(n.a)}` : ""}
    ${n.e ? `<span class="n-lab">Exemplo</span><span class="n-ex">${para(n.e)}</span>` : ""}
    <span class="n-src">Para aprofundar<ul>${srcs.join("")}</ul></span>
  </span>`;
}

function toggleNotes(c, v, list) {
  const btn = $(`.nt[data-c="${c}"][data-v="${v}"]`);
  const existing = $(`.note-wrap[data-for="${v}"]`, chapterEl);
  if (existing) { existing.remove(); if (btn) btn.setAttribute("aria-expanded", "false"); return; }
  const wrap = document.createElement("span");
  wrap.className = "note-wrap"; wrap.dataset.for = v;
  wrap.innerHTML = list.map(noteHtml).join("");
  const anchor = btn || $("#v" + v);
  anchor.after(wrap);
  if (btn) btn.setAttribute("aria-expanded", "true");
}

/* ---------- reference parsing ---------- */
function parseRef(q) {
  const s = norm(q).replace(/\s+/g, " ").trim();
  const m = s.match(/^([123])?\s*([a-z]+)\.?\s*(\d+)?(?:\s*[.:,]\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
  if (!m) return null;
  const key = (m[1] || "") + m[2];
  let bi = ALIAS[key];
  if (bi == null) { // prefix match on full names
    const cands = BOOKS.map((b, i) => [norm(b[1]).replace(/\s/g, ""), i]).filter(([n]) => n.startsWith(key));
    if (cands.length === 1) bi = cands[0][1]; else return null;
  }
  const t = T(); const book = t.books[bi];
  let c = m[3] ? +m[3] : 1; if (c < 1 || c > book.chapters.length) return null;
  let v = m[4] ? +m[4] : null; if (v && v > book.chapters[c - 1].length) v = null;
  return { bi, c, v };
}

/* ---------- search ---------- */
let searchScope = "texto", lastResults = [], shown = 0;
let normCache = null;
function buildNorm() {
  const t = T(); const out = [];
  t.books.forEach((b, bi) => b.chapters.forEach((ch, ci) => ch.forEach(v => { const plain = stripTags(v.t).replace(/\n+/g, " "); out.push([bi, ci + 1, v.v, plain, norm(plain)]); })));
  normCache = { id: settings.trans, rows: out };
}
function terms(q) {
  const phrases = []; q = norm(q).replace(/"([^"]+)"/g, (_, p) => { phrases.push(p.trim()); return " "; });
  const words = q.split(/\s+/).filter(w => w.length > 1);
  return { phrases, words };
}
function highlight(text, tm) {
  const n = norm(text); const marksPos = [];
  for (const w of [...tm.phrases, ...tm.words.filter(x => x.length > 2 || tm.words.length === 1)]) { let i = 0; while ((i = n.indexOf(w, i)) !== -1) { marksPos.push([i, i + w.length]); i += w.length; } }
  marksPos.sort((a, b) => a[0] - b[0]);
  let out = "", last = 0;
  for (const [a, b] of marksPos) { if (a < last) continue; out += esc(text.slice(last, a)) + "<mark>" + esc(text.slice(a, b)) + "</mark>"; last = b; }
  return out + esc(text.slice(last));
}
async function doSearch(q) {
  const body = $("#searchBody");
  q = q.trim();
  if (!q) { body.innerHTML = `<p class="empty">Digite uma palavra ou frase, como <em>fé</em> ou <em>"pão da vida"</em>, ou uma referência, como <em>Jo 3.16</em> ou <em>Romanos 8</em>.</p>`; return; }
  let html = "";
  const r = parseRef(q);
  if (r) html += `<button class="jump" data-go="${r.bi},${r.c},${r.v || ""}">Abrir ${BOOKS[r.bi][1]} ${r.c}${r.v ? "." + r.v : ""}</button>`;
  const tm = terms(q);
  if (!tm.words.length && !tm.phrases.length) { body.innerHTML = html; return; }
  if (searchScope === "texto") {
    if (!normCache || normCache.id !== settings.trans) buildNorm();
    lastResults = normCache.rows.filter(row => tm.phrases.every(p => row[4].includes(p)) && tm.words.every(w => row[4].includes(w)));
  } else {
    await Promise.all(BOOKS.map((_, i) => notesFor(i)));
    lastResults = [];
    BOOKS.forEach((b, bi) => notesCache[b[0]].list.forEach(n => {
      const hay = norm([n.t, n.s, n.a, n.e].filter(Boolean).join(" "));
      if (tm.phrases.every(p => hay.includes(p)) && tm.words.every(w => hay.includes(w))) lastResults.push(["n", n]);
    }));
  }
  shown = 0;
  const countMsg = lastResults.length
    ? lastResults.length + (lastResults.length === 1 ? " resultado" : " resultados") + (searchScope === "notas" ? " nas explicações" : " no texto")
    : (r ? "" : "Nenhum resultado. Tente outra palavra ou confira a grafia.");
  body.innerHTML = html + (countMsg ? `<p class="res-count">${countMsg}</p>` : "") + `<div id="resList"></div>`;
  moreResults(tm);
}
function moreResults(tm) {
  tm = tm || terms($("#searchInput").value);
  const list = $("#resList"); if (!list) return;
  const slice = lastResults.slice(shown, shown + 60); shown += slice.length;
  list.insertAdjacentHTML("beforeend", slice.map(row => {
    if (row[0] === "n") { const n = row[1]; const plain = (n.s || "").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/\*\*/g, ""); const snippet = plain.slice(0, 180) + (plain.length > 180 ? "…" : "");
      return `<button class="res" data-go="${n.bi},${n.c},${n.v}" data-note="1"><div class="res-ref">${refStr(n.bi, n.c, n.v, n.v2)}</div><div class="res-title">${esc(n.t)}</div><div class="res-txt">${highlight(snippet, tm)}</div></button>`; }
    return `<button class="res" data-go="${row[0]},${row[1]},${row[2]}"><div class="res-ref">${BOOKS[row[0]][1]} ${row[1]}.${row[2]}</div><div class="res-txt">${highlight(row[3], tm)}</div></button>`;
  }).join(""));
  $("#moreBtn")?.remove();
  if (shown < lastResults.length) list.insertAdjacentHTML("afterend", `<button class="more" id="moreBtn">Mostrar mais</button>`);
}

/* ---------- sheets ---------- */
let openSheet = null, lastFocus = null;
function showSheet(id) {
  closeSheet(true);
  lastFocus = document.activeElement;
  openSheet = $("#" + id); openSheet.hidden = false; $("#scrim").hidden = false;
  document.body.style.overflow = "hidden";
  const f = $("input, button:not(.close)", openSheet); setTimeout(() => (id === "sheetSearch" ? $("#searchInput") : f)?.focus(), 30);
}
function closeSheet(silent) {
  if (!openSheet) return;
  openSheet.hidden = true; $("#scrim").hidden = true; openSheet = null; document.body.style.overflow = "";
  if (!silent && lastFocus) lastFocus.focus();
}

function renderBooks(pickBi) {
  const body = $("#booksBody");
  if (pickBi != null) {
    const n = T().books[pickBi].chapters.length;
    body.innerHTML = `<div class="chap-pick"><h3><button class="back" data-back>Livros</button> / ${esc(BOOKS[pickBi][1])}</h3><div class="chap-grid">${
      Array.from({ length: n }, (_, i) => `<button data-go="${pickBi},${i + 1}," class="${pickBi === cur.bi && i + 1 === cur.c ? "cur" : ""}" aria-label="Capítulo ${i + 1}">${i + 1}</button>`).join("")}</div></div>`;
    $("#booksTitle").textContent = "Capítulo";
    return;
  }
  $("#booksTitle").textContent = "Livros";
  body.innerHTML = GROUPS.map(([g, a, z]) => `<div class="group"><h3>${g}</h3><ul class="book-list">${
    BOOKS.slice(a, z + 1).map((b, k) => `<li><button data-book="${a + k}" class="${a + k === cur.bi ? "cur" : ""}">${esc(b[1])}</button></li>`).join("")}</ul></div>`).join("");
}

let guideFilter = "parabola";
async function renderGuide() {
  const body = $("#guideBody");
  if (!guideIndex) { body.innerHTML = '<p class="loading">Carregando…</p>'; await Promise.all(BOOKS.map((_, i) => notesFor(i))); guideIndex = BOOKS.flatMap(b => notesCache[b[0]].list); }
  const tabs = [["parabola", "Parábolas"], ["ensino", "Ensinos de Jesus"], ["dificil", "Passagens difíceis"], ["doutrina", "Doutrinas"], ["todas", "Todas as explicações"]];
  const items = guideIndex.filter(n => guideFilter === "todas" || (n.tags || []).includes(guideFilter));
  body.innerHTML = `<p class="guide-intro">${guideIndex.length} explicações no Novo Testamento. Toque em uma para abrir o texto com a explicação aberta.</p>
    <div class="guide-tabs">${tabs.map(([k, l]) => `<button data-gf="${k}" aria-pressed="${k === guideFilter}">${l}</button>`).join("")}</div>
    ${items.map(n => `<button class="g-item" data-go="${n.bi},${n.c},${n.v}" data-note="1"><span class="t">${esc(n.t)}</span><span class="r">${refStr(n.bi, n.c, n.v, n.v2)}</span></button>`).join("") || '<p class="empty">Nenhuma explicação nesta categoria.</p>'}`;
}

function renderMarks() {
  const body = $("#marksBody");
  const keys = Object.keys(marks).sort((a, b) => { const [ba, ca, va] = a.split("."), [bb, cb, vb] = b.split("."); return (BIDX[ba] - BIDX[bb]) || (ca - cb) || (va - vb); });
  if (!keys.length) { body.innerHTML = '<p class="empty">Você ainda não marcou nenhum versículo. Toque em um versículo durante a leitura e escolha uma cor para guardá-lo aqui.</p>'; return; }
  body.innerHTML = keys.map(k => { const [b, c, v] = k.split("."); const bi = BIDX[b]; const vv = T().books[bi].chapters[c - 1]?.find(x => x.v == v);
    return `<button class="mark-item c${marks[k]}" data-go="${bi},${c},${v}"><div class="res-ref">${BOOKS[bi][1]} ${c}.${v}</div><div class="res-txt">${vv ? esc(stripTags(vv.t).replace(/\n+/g, " ")) : ""}</div></button>`; }).join("");
}

function renderSettings() {
  const seg = $("#transSeg");
  seg.innerHTML = `<button role="radio" data-trans="blivre" aria-checked="${settings.trans === "blivre"}">Bíblia Livre</button>
    <button role="radio" data-trans="nvi" aria-checked="${settings.trans === "nvi"}" ${trans.nvi ? "" : "disabled"}>NVI</button>`;
  $("#transHint").textContent = trans.nvi
    ? "A NVI está salva só neste aparelho. Ela não é enviada para o site."
    : "A NVI não vem com o site, por direitos autorais. Se você tem o arquivo nvi-nt.json, importe aqui. Ele fica salvo só neste aparelho.";
  $("#removeNvi").hidden = !trans.nvi;
  $$("#themeSeg button").forEach(b => b.setAttribute("aria-checked", b.dataset.theme === settings.theme));
  $("#sizeRange").value = settings.fs;
  $("#optNums").checked = settings.nums; $("#optHeads").checked = settings.heads; $("#optFoot").checked = settings.foot;
}

/* ---------- verse selection ---------- */
function selectVerse(el) {
  $$(".v.sel", chapterEl).forEach(x => x.classList.remove("sel"));
  if (cur.sel === el) { hideVbar(); return; }
  cur.sel = el; el.classList.add("sel");
  $("#vbarRef").textContent = `${BOOKS[cur.bi][2]} ${cur.c}.${el.dataset.v}`;
  $("#vbar").hidden = false;
}
function hideVbar() { $("#vbar").hidden = true; if (cur.sel) cur.sel.classList.remove("sel"); cur.sel = null; }
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 2000); }
async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { const ta = document.createElement("textarea"); ta.value = text; document.body.append(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; } }

/* ---------- events ---------- */
function bind() {
  chapterEl.addEventListener("click", e => {
    const nt = e.target.closest(".nt");
    if (nt) { const c = +nt.dataset.c, v = +nt.dataset.v; toggleNotes(c, v, notesCache[BOOKS[cur.bi][0]].starts.get(c + "." + v)); return; }
    const fm = e.target.closest(".fm");
    if (fm) { e.stopPropagation(); const vEl = fm.closest(".v"); const vv = T().books[cur.bi].chapters[cur.c - 1].find(x => x.v == vEl.dataset.v); const f = vv.f[+fm.dataset.f];
      const ex = vEl.nextElementSibling?.classList.contains("foot-pop") ? vEl.nextElementSibling : null;
      if (ex && ex.dataset.f === fm.dataset.f) { ex.remove(); return; } ex?.remove();
      vEl.insertAdjacentHTML("afterend", `<span class="foot-pop" data-f="${fm.dataset.f}">${f.ref ? `<strong>${esc(f.ref)}</strong> ` : ""}${safeHtml(f.t)}</span>`); return; }
    if (e.target.closest(".note-wrap, a")) return;
    const v = e.target.closest(".v"); if (v && !getSelection().toString()) selectVerse(v);
  });
  $$(".vbar-colors button").forEach(b => b.addEventListener("click", () => {
    if (!cur.sel) return; const key = `${BOOKS[cur.bi][0]}.${cur.c}.${cur.sel.dataset.v}`; const c = +b.dataset.c;
    cur.sel.classList.remove("hl1", "hl2", "hl3");
    if (c) { marks[key] = c; cur.sel.classList.add("hl" + c); } else delete marks[key];
    LS.set("marks", marks); toast(c ? "Versículo marcado" : "Marcação removida"); hideVbar();
  }));
  $("#vbarCopy").addEventListener("click", async () => { if (!cur.sel) return; const vv = T().books[cur.bi].chapters[cur.c - 1].find(x => x.v == cur.sel.dataset.v);
    const ok = await copy(`“${stripTags(vv.t).replace(/\n+/g, " ").replace(/^[“"]|[”"]$/g, "")}” — ${BOOKS[cur.bi][1]} ${cur.c}.${vv.v} (${T().abbr})`); toast(ok ? "Versículo copiado" : "Não foi possível copiar"); hideVbar(); });
  $("#vbarLink").addEventListener("click", async () => { if (!cur.sel) return; const url = location.href.split("#")[0] + `#/${BOOKS[cur.bi][0]}/${cur.c}/${cur.sel.dataset.v}`; const ok = await copy(url); toast(ok ? "Link copiado" : "Não foi possível copiar"); hideVbar(); });
  $("#vbarClose").addEventListener("click", hideVbar);

  $("#btnPrev").addEventListener("click", () => { const p = prevChap(); if (p) go(p[0], p[1]); });
  $("#btnNext").addEventListener("click", () => { const n = nextChap(); if (n) go(n[0], n[1]); });
  $("#btnRef").addEventListener("click", () => { renderBooks(); showSheet("sheetBooks"); });
  $("#btnSearch").addEventListener("click", () => { showSheet("sheetSearch"); doSearch($("#searchInput").value); });
  $("#btnGuide").addEventListener("click", () => { showSheet("sheetGuide"); renderGuide(); });
  $("#btnMarks").addEventListener("click", () => { renderMarks(); showSheet("sheetMarks"); });
  $("#btnSettings").addEventListener("click", () => { renderSettings(); showSheet("sheetSettings"); });
  $("#scrim").addEventListener("click", () => closeSheet());
  $$("[data-close]").forEach(b => b.addEventListener("click", () => closeSheet()));

  document.addEventListener("click", e => {
    const g = e.target.closest("[data-go]");
    if (g && g.closest(".sheet")) { const [bi, c, v] = g.dataset.go.split(","); closeSheet(true); go(+bi, +c, v ? +v : null, { openNote: !!g.dataset.note }); return; }
    const bk = e.target.closest("[data-book]"); if (bk) { const bi = +bk.dataset.book; if (T().books[bi].chapters.length === 1) { closeSheet(true); go(bi, 1); } else renderBooks(bi); return; }
    if (e.target.closest("[data-back]")) { renderBooks(); return; }
    const gf = e.target.closest("[data-gf]"); if (gf) { guideFilter = gf.dataset.gf; renderGuide(); return; }
    if (e.target.id === "moreBtn") moreResults();
    const xr = e.target.closest(".xref"); if (xr) { e.preventDefault(); const p = xr.getAttribute("href").split("/"); go(BIDX[p[1]], +p[2], p[3] ? +p[3] : null); }
  });

  let st; $("#searchInput").addEventListener("input", e => { clearTimeout(st); st = setTimeout(() => doSearch(e.target.value), 180); });
  $("#searchForm").addEventListener("submit", e => { e.preventDefault(); const r = parseRef($("#searchInput").value); if (r) { closeSheet(true); go(r.bi, r.c, r.v); } else doSearch($("#searchInput").value); });
  $$("#searchScope button").forEach(b => b.addEventListener("click", () => { searchScope = b.dataset.scope; $$("#searchScope button").forEach(x => x.setAttribute("aria-checked", x === b)); doSearch($("#searchInput").value); }));

  $("#transSeg").addEventListener("click", e => { const b = e.target.closest("[data-trans]"); if (!b || b.disabled) return; settings.trans = b.dataset.trans; saveSettings(); renderSettings(); render(cur.bi, cur.c, null, { keepScroll: true }); });
  $("#themeSeg").addEventListener("click", e => { const b = e.target.closest("[data-theme]"); if (!b) return; settings.theme = b.dataset.theme; saveSettings(); applySettings(); renderSettings(); });
  const setFs = v => { settings.fs = Math.max(15, Math.min(26, v)); saveSettings(); applySettings(); $("#sizeRange").value = settings.fs; };
  $("#sizeRange").addEventListener("input", e => setFs(+e.target.value));
  $("#sizeDown").addEventListener("click", () => setFs(settings.fs - 1));
  $("#sizeUp").addEventListener("click", () => setFs(settings.fs + 1));
  [["optNums", "nums"], ["optHeads", "heads"], ["optFoot", "foot"]].forEach(([id, k]) => $("#" + id).addEventListener("change", e => { settings[k] = e.target.checked; saveSettings(); applySettings(); }));
  $("#importFile").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d.books || d.books.length !== 27 || !d.books[0].chapters) throw new Error("formato");
      d.abbr = "NVI"; d.name = d.name || "Nova Versão Internacional";
      await idb.set("nvi", d); trans.nvi = d; settings.trans = "nvi"; saveSettings(); normCache = null;
      renderSettings(); render(cur.bi, cur.c, null, { keepScroll: true }); toast("NVI importada neste aparelho");
    } catch { toast("Arquivo inválido. Use o nvi-nt.json gerado a partir do seu PDF."); }
    e.target.value = "";
  });
  $("#removeNvi").addEventListener("click", async () => { await idb.del("nvi"); delete trans.nvi; settings.trans = "blivre"; saveSettings(); normCache = null; renderSettings(); render(cur.bi, cur.c, null, { keepScroll: true }); toast("NVI removida deste aparelho"); });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { if (openSheet) closeSheet(); else hideVbar(); return; }
    if (openSheet || /input|textarea/i.test(document.activeElement.tagName)) return;
    if (e.key === "ArrowLeft") $("#btnPrev").click();
    else if (e.key === "ArrowRight") $("#btnNext").click();
    else if (e.key === "/") { e.preventDefault(); $("#btnSearch").click(); }
  });
  // swipe between chapters
  let sx = 0, sy = 0, stt = 0;
  chapterEl.addEventListener("touchstart", e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; stt = Date.now(); }, { passive: true });
  chapterEl.addEventListener("touchend", e => { const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Date.now() - stt < 600 && Math.abs(dx) > 90 && Math.abs(dy) < 45 && !getSelection().toString()) (dx < 0 ? $("#btnNext") : $("#btnPrev")).click(); }, { passive: true });
  // header behaviour on scroll
  let ly = 0; addEventListener("scroll", () => { const y = scrollY; const bar = $("#bar"); bar.classList.toggle("scrolled", y > 8); bar.classList.toggle("hide", y > ly && y > 200 && !openSheet); ly = y; }, { passive: true });
  addEventListener("hashchange", fromHash);
}

function fromHash() {
  const m = location.hash.match(/^#\/([1-3A-Z]{3})\/(\d+)(?:\/(\d+))?/);
  if (m && BIDX[m[1]] != null) { go(BIDX[m[1]], +m[2], m[3] ? +m[3] : null, { keepHash: true }); return true; }
  return false;
}

async function init() {
  applySettings();
  chapterEl.innerHTML = '<p class="loading">Abrindo o Novo Testamento…</p>';
  await Promise.all([loadBlivre(), loadNvi()]);
  if (settings.trans === "nvi" && !trans.nvi) settings.trans = "blivre";
  bind();
  if (!fromHash()) { const last = LS.get("last", ["MAT", 1]); go(BIDX[last[0]] ?? 0, last[1] || 1); }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
}
init();
})();
