"use strict";
// ================= CORE =================
const DB = window.HZ_DATA, STROKES = window.HZ_STROKES;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = (a, n) => shuffle(a).slice(0, n);
const uniq = a => [...new Set(a)];
const DAY = 864e5;
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isHz = c => /[一-鿿]/.test(c);
const W = {}; DB.words.forEach(w => W[w.id] = w);
const C = DB.chars, CP = DB.comps, CV = DB.compVi;
const LESSONS = DB.lessons; const LBYID = {}; LESSONS.forEach(l => LBYID[l.id] = l);
// first occurrence (textbook order) of each word
DB.words.forEach(w => { const o = w.occ.find(o => o.ls > 0) || w.occ[0]; w.lv = o.lv; w.ls = o.ls; w.type = o.type; w.pos = (w.occ.find(o => o.pos) || {}).pos || ''; w.lid = o.ls ? `hsk${o.lv}-${o.ls}` : null; });
DB.words.forEach(w => { if (!w.ex || !w.ex.t) w.ex = { t: [], p: [] }; w.exvi = w.exvi || ''; w.col = w.col || []; w.cpy = (w.cpy || []).filter(p => /[a-zü]/i.test(p)); });
[DB.chars, DB.comps].forEach(M => Object.values(M).forEach(r => { if (r.tree && (typeof r.tree !== 'object' || !Array.isArray(r.tree.k))) delete r.tree; }));
const CORE = DB.words.filter(w => w.occ.some(o => o.ls > 0));
const WBYHZ = {}; DB.words.forEach(w => (WBYHZ[w.w] = WBYHZ[w.w] || []).push(w));
const TYPE_VI = { core: 'Từ mới chính thức', proper: 'Danh từ riêng', beyond: 'Từ vượt cấp (超纲词, *)', oldnew: 'Từ mới ghép từ chữ cũ (旧字新词)', supp: 'Từ bổ sung (补充)', ext: 'Từ mở rộng (ngoài giáo trình)' };
// ---------- pinyin utils
const TONEMAP = { ā: 'a1', á: 'a2', ǎ: 'a3', à: 'a4', ē: 'e1', é: 'e2', ě: 'e3', è: 'e4', ī: 'i1', í: 'i2', ǐ: 'i3', ì: 'i4', ō: 'o1', ó: 'o2', ǒ: 'o3', ò: 'o4', ū: 'u1', ú: 'u2', ǔ: 'u3', ù: 'u4', ǖ: 'ü1', ǘ: 'ü2', ǚ: 'ü3', ǜ: 'ü4' };
const plain = s => String(s).toLowerCase().replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, c => TONEMAP[c][0]).replace(/ü/g, 'v').replace(/[^a-z]/g, '');
const toneOf = syl => { for (const c of syl) if (TONEMAP[c]) return +TONEMAP[c][1]; return 5; };
const vnPlain = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const TONEMARK = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', v: 'ǖǘǚǜ' };
function markSyl(base, t) { // base plain (v for ü), t 1-5
  base = base.replace(/ü/g, 'v'); if (t === 5) return base.replace(/v/g, 'ü');
  let i = base.search(/[ae]/); if (i < 0) i = base.indexOf('ou'); if (i < 0) { const idx = [...base].map((c, k) => 'iouv'.includes(c) ? k : -1).filter(k => k >= 0); i = idx[idx.length - 1]; }
  if (i == null || i < 0) return base;
  return (base.slice(0, i) + TONEMARK[base[i]][t - 1] + base.slice(i + 1)).replace(/v/g, 'ü');
}
const sylls = py => String(py).split(/[\s'’]+/).filter(Boolean);
const INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];
function splitIF(syl) { const p = plain(syl).replace(/v/g, 'ü'); for (const i of INITIALS) if (p.startsWith(i)) return [i, p.slice(i.length)]; return ['', p]; }
const TONE_VI = ['', 'Thanh 1 (ngang, cao)', 'Thanh 2 (đi lên)', 'Thanh 3 (xuống rồi lên)', 'Thanh 4 (đi xuống mạnh)', 'Thanh nhẹ'];
// ---------- storage
// ---------- accounts (local profiles; each has its own progress key)
const PKEY = 'hanziLab.profiles', CKEY = 'hanziLab.current';
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
let PROFILES = []; try { PROFILES = JSON.parse(lsGet(PKEY)) || []; } catch (e) { PROFILES = []; }
let CURP = lsGet(CKEY);
if (!PROFILES.length && lsGet('hanziLab.v1')) { const id = 'p' + Date.now().toString(36); PROFILES = [{ id, name: 'Người học 1', avatar: '🐼', created: Date.now() }]; lsSet('hanziLab.v1.' + id, lsGet('hanziLab.v1')); lsSet(PKEY, JSON.stringify(PROFILES)); CURP = id; lsSet(CKEY, id); }
if (!PROFILES.find(p => p.id === CURP)) CURP = PROFILES.length ? PROFILES[0].id : null;
const CLOUD_USER = window.HZCloud?.user || null;
if(CLOUD_USER)CURP='cloud-'+CLOUD_USER.id;
const PROFILE = CLOUD_USER ? {id:CURP,name:(CLOUD_USER.email||'Người học').split('@')[0],avatar:'☁️',auto:false} : PROFILES.find(p => p.id === CURP) || null;
const KEY = CLOUD_USER ? 'hanziLab.cloud.'+CLOUD_USER.id : CURP ? 'hanziLab.v1.' + CURP : 'hanziLab.guest';
const DEF = () => ({ v: 1, created: Date.now(), settings: { newPerDay: 10, maxReviews: 120, minutes: 15, level: 'hsk1', goal: 'Học xong HSK 1–2 theo giáo trình', showPy: true, showVi: true, prio: 'recog', detail: 'normal', theme: 'auto', reduceMotion: false, rate: 0.8, grid: 'tian' }, words: {}, log: {}, errors: [], tests: [], lessons: {}, notes: {}, cursor: { lesson: 'hsk1-1' } });
let S;
function load() { try { S = JSON.parse(localStorage.getItem(KEY)) || DEF(); } catch (e) { S = DEF(); } const d = DEF(); S.settings = { ...d.settings, ...S.settings }; for (const k of Object.keys(d)) if (S[k] == null) S[k] = d[k]; }
let saveT; function save() { clearTimeout(saveT); saveT = setTimeout(() => { S.updated = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); if (window.onSaved) onSaved(); } catch (e) { toast('Không lưu được tiến độ (trình duyệt chặn bộ nhớ cục bộ).'); } }, 120); }
load();
// ---------- SRS (published rules: see Settings → Quy tắc ôn tập)
const SKILLS = { recog: 'Nhận diện mặt chữ', meaning: 'Nhớ ý nghĩa → chữ', pinyin: 'Phát âm / Pinyin', listen: 'Nghe hiểu', write: 'Viết chữ', struct: 'Hiểu cấu tạo chữ', usage: 'Vận dụng trong câu' };
const IVL = [0, 1, 3, 7, 14, 30, 60]; // days by step; step 0 = same day (10 phút)
const LEVELS = ['Chưa học', 'Đã tiếp cận', 'Đang ghi nhớ', 'Biết vận dụng', 'Ghi nhớ ổn định'];
const ws = id => (S.words[id] = S.words[id] || { skills: {} });
function introduce(id) { const r = ws(id); if (!r.intro) { r.intro = Date.now(); const base = ['recog', 'meaning', 'pinyin']; if (S.settings.prio === 'listen') base.push('listen'); if (S.settings.prio === 'write') base.push('write'); base.forEach(k => r.skills[k] = r.skills[k] || { step: 0, due: Date.now(), reps: 0, lapses: 0 }); bump('new'); save(); } return r; }
function ivlDays(step) { return step <= 6 ? IVL[step] : Math.round(60 * Math.pow(1.5, step - 6)); }
function rate(id, skill, g, auto = false) { // g: 1 quên, 2 khó, 3 nhớ, 4 dễ
  const r = introduce(id); const s = r.skills[skill] = r.skills[skill] || { step: 0, due: Date.now(), reps: 0, lapses: 0 };
  const now = Date.now(); s.reps++; s.last = now; s.hist = (s.hist || []).slice(-19); s.hist.push([now, g]);
  if (g === 1) { s.step = 0; s.lapses++; s.due = now + 10 * 6e4; }
  else if (g === 2) { s.step = Math.max(1, s.step); s.due = now + Math.max(1, Math.round(ivlDays(s.step) * .5)) * DAY; }
  else { let ns = s.step + (g === 4 ? 2 : 1); if (auto) ns = Math.min(ns, Math.max(2, s.step)); s.step = ns; s.due = now + ivlDays(s.step) * DAY; }
  bump(g >= 3 ? 'ok' : 'bad'); save(); return s;
}
function bump(k) { const d = today(); const L = S.log[d] = S.log[d] || { n: 0, ok: 0, bad: 0, new: 0 }; if (k === 'new') L.new++; else { L.n++; L[k]++; } }
function level(id) {
  const r = S.words[id]; if (!r || !r.intro) return 0; const sk = r.skills; const reps = Object.values(sk).reduce((a, s) => a + s.reps, 0);
  if (!reps) return 1; const st = k => (sk[k] ? sk[k].step : 0);
  if (Math.min(st('recog'), st('meaning'), st('pinyin')) >= 5 && st('usage') >= 3) return 4;
  if (Math.min(st('recog'), st('meaning')) >= 3 && st('usage') >= 2) return 3; return 2;
}
function dueList(now = Date.now()) { const out = []; for (const [id, r] of Object.entries(S.words)) { if (!W[id] || !r.intro) continue; for (const [k, s] of Object.entries(r.skills)) if (s.due <= now) out.push({ id, skill: k, s, over: (now - s.due) / DAY }); } return out; }
function errCount(id) { return S.errors.filter(e => e.wid === id).reduce((a, e) => a + e.count, 0); }
// ---------- error notebook
function logError(o) { // {wid,char,ex,given,correct,cat,explain}
  const k = [o.wid, o.ex, o.correct, o.given].join('|'); let e = S.errors.find(x => x.k === k);
  if (e) { e.count++; e.t = Date.now(); } else { e = { k, ...o, count: 1, t: Date.now(), first: Date.now() }; S.errors.push(e); }
  if (o.wid && W[o.wid]) { const r = introduce(o.wid); const sk = o.skill || 'recog'; const s = r.skills[sk] = r.skills[sk] || { step: 0, due: 0, reps: 0, lapses: 0 }; s.due = Math.min(s.due || Infinity, Date.now()); r.hard = r.hard || e.count >= 2; }
  if (o.confWith) { e.confWith = o.confWith; } save(); return e;
}
// ---------- speech (Web Speech API, offline voice if installed)
let VOICES = [];
function loadVoices() { try { VOICES = speechSynthesis.getVoices().filter(v => /^zh(-|_)?(CN|Hans)?/i.test(v.lang) || /chinese|mandarin|普通话|中文/i.test(v.name)); } catch (e) { VOICES = []; } }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text, rate) {
  if (!('speechSynthesis' in window)) { toast('Trình duyệt không hỗ trợ đọc. Mở MDBG để nghe.'); return false; }
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/\|/g, '')); u.lang = 'zh-CN'; u.rate = rate || S.settings.rate; const v = VOICES.find(v => /zh-CN/i.test(v.lang)) || VOICES[0]; if (v) u.voice = v; else toast('Không thấy giọng tiếng Trung trên máy — trình duyệt sẽ thử giọng mặc định. Xem Phát âm → hướng dẫn cài giọng.'); speechSynthesis.speak(u); return true; } catch (e) { toast('Không phát được âm thanh.'); return false; }
}
const sayBtn = (t, label = '🔊', cls = 'btn sm ghost') => `<button class="${cls}" data-say="${esc(t)}" aria-label="Nghe ${esc(t)}" title="Nghe">${label === '🔊' ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 8a5 5 0 010 8M19 5a9 9 0 010 14"/></svg>' : label}</button>`;
const mdbg = w => `https://www.mdbg.net/chinese/dictionary?page=worddict&wdqb=${encodeURIComponent(w)}`;
// ---------- toast / modal
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2600); }
function confirmBox(msg, okLabel = 'Đồng ý') { return new Promise(res => { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><p>${msg}</p><div class="row" style="justify-content:flex-end"><button class="btn" data-x>Huỷ</button><button class="btn terra" data-ok>${okLabel}</button></div></div>`; document.body.appendChild(m); m.querySelector('[data-ok]').focus(); m.onclick = e => { if (e.target.closest('[data-ok]')) { m.remove(); res(true); } else if (e.target.closest('[data-x]') || e.target === m) { m.remove(); res(false); } }; }); }
// ---------- search over the whole course
function searchAll(q) {
  q = q.trim(); if (!q) return [];
  const qp = plain(q), qv = vnPlain(q), res = [];
  const lessonMatch = q.match(/^(?:hsk)?\s*([12])\s*[-.\/ ]\s*(\d{1,2})$/i) || q.match(/^bài\s*(\d{1,2})$/i);
  for (const w of DB.words) {
    let s = 0;
    if (w.w === q) s = 100; else if (w.w.includes(q)) s = 60;
    if (qp && plain(w.py) === qp) s = Math.max(s, 90); else if (qp.length > 1 && plain(w.py).startsWith(qp)) s = Math.max(s, 50);
    if (q !== qp && w.py.toLowerCase().replace(/\s/g, '') === q.toLowerCase().replace(/\s/g, '')) s = Math.max(s, 95);
    if (qv.length > 1 && vnPlain(w.vi).split(/[,;()\s/]+/).some(x => x && x === qv)) s = Math.max(s, 70); else if (qv.length > 2 && vnPlain(w.vi).includes(qv)) s = Math.max(s, 35);
    const hv = [...w.w].map(c => C[c] && C[c].hv ? vnPlain(C[c].hv) : '').join(' ');
    if (qv.length > 1 && hv && (hv === qv || hv.split(/[ /]/).includes(qv))) s = Math.max(s, 65);
    if ([...w.w].some(c => C[c] && (C[c].rad === q || (C[c].dec || '').includes(q)))) s = Math.max(s, 40);
    if (lessonMatch && w.lid) { const [a, b] = lessonMatch.length > 2 ? [lessonMatch[1], lessonMatch[2]] : [S.settings.level.slice(-1), lessonMatch[1]]; if (w.lid === `hsk${a}-${+b}`) s = Math.max(s, 80); }
    const L = w.lid && LBYID[w.lid]; if (L && qv.length > 2 && vnPlain(L.topic).includes(qv)) s = Math.max(s, 30);
    if (s) res.push({ w, s });
  }
  return res.sort((a, b) => b.s - a.s || (a.w.lv - b.w.lv) || (a.w.ls - b.w.ls)).map(r => r.w);
}
// ---------- router
const ROUTES = {}; let CUR = { v: 'dashboard', p: '' };
function go(v, p = '') { location.hash = p ? `${v}/${encodeURIComponent(p)}` : v; }
function parseHash() { const h = decodeURIComponent(location.hash.slice(1)); const i = h.indexOf('/'); return i < 0 ? { v: h || 'dashboard', p: '' } : { v: h.slice(0, i), p: h.slice(i + 1) }; }
function render() { refreshVocabulary();
  CUR = parseHash(); if (!ROUTES[CUR.v]) CUR = { v: 'dashboard', p: '' }; if (window.ROUTE_GUARD) CUR = ROUTE_GUARD(CUR) || CUR;
  $$('.nav a, .bnav a').forEach(a => a.classList.toggle('on', a.dataset.v === CUR.v || (a.dataset.alt || '').split(' ').includes(CUR.v)));
  const sr = $('#sres'); if (sr) sr.hidden = true; closeDrawer && $('#drawer') && closeDrawer();
  const main = $('#view'); main.innerHTML = ''; $('#right').innerHTML = ''; $('#crumb').innerHTML = '';
  try { ROUTES[CUR.v](main, CUR.p); } catch (e) { console.error(e); main.innerHTML = `<div class="empty">Đã xảy ra lỗi khi hiển thị trang này: ${esc(e.message)}</div>`; }
  $('#app').classList.toggle('noright', !$('#right').innerHTML.trim());
  window.scrollTo(0, 0); if (window.speechSynthesis) speechSynthesis.cancel();
}
const crumb = parts => { $('#crumb').innerHTML = parts.map(([t, h]) => h ? `<a href="#${h}">${esc(t)}</a>` : esc(t)).join(' / '); };
const lessonLabel = l => `HSK ${l.lv} · Bài ${l.n}`;
const wLink = (w, extra = '') => `<a href="#word/${encodeURIComponent(w.id)}" class="${extra}">${esc(w.w)}</a>`;
const stDot = id => { const lv = level(id); return `<span class="dot lv${lv}" title="${LEVELS[lv]}" aria-label="${LEVELS[lv]}"></span>`; };
function ruby(tokens, pys, link = true) {
  return tokens.map((t, i) => { if (!isHz(t)) return esc(t); const ws_ = WBYHZ[t]; const id = ws_ ? ws_[0].id : ''; const inner = `<ruby>${esc(t)}<rt>${esc(pys[i] || '')}</rt></ruby>`; return link ? `<span class="w" data-tok="${esc(t)}" ${id ? `data-wid="${esc(id)}"` : ''} tabindex="0">${inner}</span>` : inner; }).join('');
}

// ================= CHARACTER DNA ENGINE =================
const ROLE = { sem: ['Biểu nghĩa', 'var(--sem)', 'chip jade'], pho: ['Biểu âm', 'var(--pho)', 'chip gold'], pic: ['Tượng hình', 'var(--pic)', 'chip blue'], ideo: ['Góp nghĩa (hội ý)', 'var(--sem)', 'chip jade'], unk: ['Chưa xác định', 'var(--unk)', 'chip grey'] };
const crec = c => C[c] || CP[c] || null;
const leavesOf = t => typeof t === 'string' ? [t] : t.k.flatMap(leavesOf);
const nodeLabel = t => typeof t === 'string' ? t : leavesOf(t).filter(x => x !== '？').join('');
const cpy = c => { const r = crec(c); if (!r) return (CV[c] || {}).py || ''; return (r.pyUsed && r.pyUsed.length ? r.pyUsed : r.pyList || []).join(', '); };
const cvi = c => { const r = crec(c); if (CV[c]) return CV[c].mean; if (r && r.vi) return r.vi; if (r && r.def) return r.def + ' (EN)'; return ''; };
const cname = c => CV[c] ? CV[c].name : (crec(c) && crec(c).hv ? `Chữ ${crec(c).hv}` : '');
// FEATURED: hand-written multi-layer notes. Labels: v = đã kiểm chứng trong nguồn truy cập được; m = giải thích cấu tạo hiện đại; h = giả thuyết / các nguồn khác nhau; a = liên tưởng do AI tạo.
const FEAT = {
  '菜': { v: 'Make Me a Hanzi (đã truy cập): 菜 là chữ hình thanh — 艹 biểu nghĩa (thực vật), 采 biểu âm. Unihan/MMAH: 11 nét, bộ tra 艹.', m: '菜 = 艹 (trên) + 采 (dưới). 采 lại = 爫 (bàn tay úp xuống) + 木 (cây). Bản thân 采 nghĩa là “hái”; nhưng trong 菜, theo phân tích hình thanh, vai trò chính của 采 là gợi âm (cǎi → cài).', h: 'Việc 采 vừa gợi âm vừa “gợi nghĩa hái rau” là cách hiểu phổ biến khi dạy học; các nguồn cổ văn tự học xếp 菜 là hình thanh, không phải hội ý. Hãy coi phần “gợi nghĩa” của 采 là trợ nhớ.', a: 'Một bàn tay (爫) hái lá trên cây (木) — những thứ cỏ (艹) hái được để ăn chính là “rau, món ăn”.' },
  '青': { v: 'Make Me a Hanzi (đã truy cập): cấu tạo hiện đại ⿱龶月, 8 nét, bộ tra 青; MMAH không ghi loại chữ.', m: 'Phần trên viết như 龶 (biến thể dạng chữ 生), phần dưới hiện đại trông giống 月 nhưng KHÔNG nên hiểu là “mặt trăng”.', h: 'Theo các tài liệu cổ văn tự học được tóm tắt trong yêu cầu biên soạn: một số nguồn giải thích dạng cổ là 生 + 丹; một số phân tích cho rằng có thành phần liên quan đến 井 gợi âm. Phiên bản này CHƯA đối chiếu trực tiếp các nguồn đó (Dong Chinese, Outlier, CUHK không truy cập được trong phiên biên soạn) — hãy kiểm tra qua liên kết bên dưới.', a: 'Một mầm cây (生) xanh mướt mọc lên — màu “thanh” của lá non.' },
  '采': { v: 'Make Me a Hanzi: ⿱爫木.', m: '爫 (dạng bàn tay/móng vuốt ở phía trên) + 木 (cây). Đọc cǎi, nghĩa: hái, thu hái, lựa chọn.', h: 'Hình thức cổ thường được mô tả là bàn tay hái trên cây (hội ý) — chưa đối chiếu trực tiếp nguồn cổ văn tự trong bản này.', a: 'Tay úp xuống ngọn cây để hái quả.' },
  '好': { v: 'Make Me a Hanzi: hội ý, ⿰女子 — gợi ý “A woman 女 with a son 子”.', m: '女 (phụ nữ) bên trái + 子 (con) bên phải.', h: 'Cách giải thích “mẹ bế con = tốt” rất phổ biến, nhưng nghĩa gốc chính xác có các cách hiểu khác nhau giữa các nguồn.', a: 'Có mẹ (女) có con (子) — điều tốt đẹp.' },
  '我': { v: 'Make Me a Hanzi: ⿰扌戈, ghi loại hội ý với gợi ý “A hand 扌 holding a weapon 戈”.', m: 'Hình hiện đại trông như 扌 + 戈, nhưng phần trái không phải bộ 手 thực sự trong mọi phân tích.', h: 'Nhiều nguồn mô tả 我 vốn là hình một loại vũ khí có răng cưa, được mượn âm để chỉ “tôi” (giả tá). MMAH lại giải thích là hội ý — hai cách hiểu khác nhau, chưa đối chiếu trực tiếp trong bản này.', a: 'Tôi cầm vũ khí để bảo vệ “cái tôi”.' }
};
function rolesOf(c) {
  const r = crec(c); if (!r || !r.tree) return { op: null, parts: [{ node: c, ch: c, role: r && r.ety && r.ety.type === 'pictographic' ? 'pic' : 'unk' }] };
  const e = r.ety || {}; const kids = r.tree.k;
  const parts = kids.map(k => ({ node: k, ch: nodeLabel(k), lv: leavesOf(k) }));
  if (e.type === 'pictographic') parts.forEach(p => p.role = 'pic');
  else if (e.type === 'ideographic') parts.forEach(p => p.role = 'ideo');
  else if (e.type === 'pictophonetic') {
    parts.forEach(p => { if (p.ch === e.sem || p.lv.includes(e.sem)) p.role = 'sem'; else if (p.ch === e.pho || p.lv.includes(e.pho)) p.role = 'pho'; });
    const miss = parts.filter(p => !p.role);
    if (miss.length === 1 && parts.length === 2) { const has = parts.find(p => p.role); const want = has && has.role === 'sem' ? 'pho' : 'sem'; miss[0].role = want; miss[0].variant = want === 'pho' ? e.pho : e.sem; }
    parts.forEach(p => p.role = p.role || 'unk');
  } else parts.forEach(p => p.role = 'unk');
  return { op: r.tree.op, parts };
}
const OFF = { '⿰': [[-110, 0], [110, 0]], '⿲': [[-150, 0], [0, 0], [150, 0]], '⿱': [[0, -95], [0, 95]], '⿳': [[0, -130], [0, 0], [0, 130]], '⿴': [[-90, -90], [110, 110]], '⿵': [[0, -110], [0, 150]], '⿶': [[0, 120], [0, -140]], '⿷': [[-120, 0], [150, 0]], '⿸': [[-100, -100], [120, 120]], '⿹': [[100, -100], [-120, 120]], '⿺': [[-100, 100], [120, -120]], '⿻': [[-140, 0], [140, 0]] };
function charSVG(c, o = {}) {
  const sd = STROKES[c]; const r = crec(c);
  if (!sd) return `<svg viewBox="0 0 1024 1024" role="img" aria-label="${esc(c)}"><text x="512" y="720" text-anchor="middle" font-size="700" font-family="Noto Serif SC,serif" fill="currentColor">${esc(c)}</text></svg>`;
  const { op, parts } = rolesOf(c); const m = (r && r.matches) || [];
  const groups = parts.map(() => []), other = [];
  sd.strokes.forEach((d, i) => { const k = m[i] && m[i].length ? m[i][0] : null; (k != null && groups[k] ? groups[k] : other).push({ d, i, sub: m[i] && m[i][1] }); });
  const sub = o.sub; // highlight a component index
  const g = parts.map((p, k) => { const col = o.mono ? 'currentColor' : ROLE[p.role][1]; const off = o.explode && OFF[op] ? (OFF[op][k] || [0, 0]) : [0, 0];
    return `<g class="comp" data-k="${k}" style="transform:translate(${off[0]}px,${-off[1]}px);${sub != null && sub !== k ? 'opacity:.18' : ''}"><title>${esc(p.ch)} — ${ROLE[p.role][0]}</title>${groups[k].map(s => `<path d="${s.d}" fill="${col}"/>`).join('')}</g>`; }).join('');
  const rest = other.map(s => `<path d="${s.d}" fill="${o.mono ? 'currentColor' : 'var(--unk)'}"/>`).join('');
  const nums = o.nums ? sd.medians.map((md, i) => `<text class="snum" x="${md[0][0]}" y="${-md[0][1]}" transform="scale(1,-1)">${i + 1}</text>`).join('') : '';
  return `<svg viewBox="-60 -60 1144 1144" role="img" aria-label="Chữ ${esc(c)}"><g transform="translate(0,900) scale(1,-1)">${g}${rest}${nums}</g></svg>`;
}
function compBlurb(c, p, parent) {
  const pr = crec(parent); const e = (pr && pr.ety) || {}; const ch = p.ch; const role = p.role;
  const nm = cname(ch); const mean = cvi(ch); const py = cpy(ch);
  let why = '';
  if (role === 'sem') why = `Thành phần <b>biểu nghĩa</b>: gợi trường nghĩa “${esc(CV[ch] ? CV[ch].mean : mean)}” — liên quan tới nghĩa của ${esc(parent)} (${esc(cvi(parent))}).`;
  else if (role === 'pho') { const a = plain(String(py).split(',')[0]), b = plain(String(cpy(parent)).split(',')[0]); const sameS = a && a === b; why = `Thành phần <b>biểu âm</b>: ${esc(ch)} đọc <span class="py">${esc(py || '?')}</span>, ${esc(parent)} đọc <span class="py">${esc(cpy(parent))}</span> → ${sameS ? 'cùng âm tiết (thanh điệu có thể khác)' : 'âm gần giống/đã biến đổi qua lịch sử; không đảm bảo đọc giống hệt'}.`; if (p.variant && p.variant !== ch) why += ` Nguồn ghi thành phần biểu âm là <span class="hz">${esc(p.variant)}</span> — hình hiện đại ${esc(ch)} là dạng giản hoá/biến đổi.`; }
  else if (role === 'ideo') why = `Chữ hội ý: các thành phần cùng góp nghĩa. MMAH giải thích: <i>“${esc(e.hint || '')}”</i> (tiếng Anh, giữ nguyên nguồn).`;
  else if (role === 'pic') why = `Thuộc chữ tượng hình — cả chữ là một hình vẽ cách điệu.${e.hint ? ` MMAH: <i>“${esc(e.hint)}”</i>` : ''}`;
  else why = 'Nguồn dữ liệu chưa xác định chức năng của thành phần này — không suy đoán.';
  return `<div class="row" style="gap:8px"><span class="${ROLE[role][2]}">${ROLE[role][0]}</span>${nm ? `<b>${esc(nm)}</b>` : ''}${py ? `<span class="py">${esc(py)}</span>` : ''}</div><div class="small" style="margin-top:4px">${mean ? `Nghĩa: ${esc(mean)}. ` : ''}${why}</div>`;
}
function compTiles(c) {
  const { parts } = rolesOf(c); if (parts.length === 1 && parts[0].ch === c) return '';
  return parts.map((p, k) => `<button class="comptile" data-comp="${esc(p.ch)}" data-k="${k}" data-parent="${esc(c)}"><span class="hz role-${p.role === 'ideo' ? 'sem' : p.role}">${esc(p.ch.length > 1 ? p.ch : p.ch)}</span><span>${compBlurb(p.ch, p, c)}</span></button>`).join('');
}
function treeHTML(c, depth = 0, seen = new Set()) {
  const r = crec(c); if (!r || !r.tree || depth > 3 || seen.has(c)) return '';
  seen.add(c);
  const node = t => { if (typeof t === 'string') { if (t === '？') return `<li><span class="muted small">(nét/thành phần không tách được trong dữ liệu)</span></li>`; const inner = treeHTML(t, depth + 1, seen); return `<li><button data-comp="${esc(t)}" data-parent="${esc(c)}"><span class="hz">${esc(t)}</span> <span class="muted small">${esc(cname(t) || cvi(t) || '')}</span></button>${inner}</li>`; } return `<li><span class="chip">${esc(STRUCTNAME[t.op] || t.op)}</span><ul>${t.k.map(node).join('')}</ul></li>`; };
  return `<ul>${r.tree.k.map(node).join('')}</ul>`;
}
const STRUCTNAME = { '⿰': 'trái–phải', '⿱': 'trên–dưới', '⿲': 'trái–giữa–phải', '⿳': 'trên–giữa–dưới', '⿴': 'bao quanh', '⿵': 'bao 3 mặt', '⿶': 'bao 3 mặt', '⿷': 'bao 3 mặt', '⿸': 'bao nửa', '⿹': 'bao nửa', '⿺': 'bao nửa', '⿻': 'chồng nét' };
function charFacts(c) {
  const r = crec(c) || {}; const rad = r.rad; const radName = rad ? (CV[rad] ? CV[rad].name : (crec(rad) && crec(rad).hv ? 'bộ ' + crec(rad).hv : '')) : '';
  return `<table class="stack"><tbody>
  <tr><th>Pinyin</th><td><span class="py">${esc(cpy(c) || '—')}</span> ${sayBtn(c)}</td></tr>
  <tr><th>Âm Hán Việt</th><td>${esc(r.hv || '—')}</td></tr>
  <tr><th>Nghĩa cơ bản</th><td>${esc(r.vi || cvi(c) || '—')}</td></tr>
  <tr><th>Số nét</th><td>${r.sc || '—'} <span class="tiny muted">(đếm từ dữ liệu nét Hanzi Writer / MMAH)</span></td></tr>
  <tr><th>Bộ thủ tra cứu</th><td>${rad ? `<a href="#radicals/${encodeURIComponent(rad)}" class="hz" style="font-size:20px">${esc(rad)}</a> ${esc(radName)}` : '—'}</td></tr>
  <tr><th>Dạng cấu trúc</th><td>${esc(r.struct || 'Chữ độc thể')}${r.dec && r.dec !== '？' ? ` <span class="muted tiny">IDS: ${esc(r.dec)}</span>` : ''}</td></tr>
  <tr><th>Loại cấu tạo (theo MMAH)</th><td>${esc((r.ety && r.ety.typeVi) || 'Chưa có dữ liệu')}</td></tr>
  <tr><th>Phồn thể</th><td>${r.trad ? `<span class="hz" style="font-size:22px">${esc(r.trad)}</span> <span class="tiny muted">(Unihan kTraditionalVariant)</span>` : 'Giống giản thể'}</td></tr></tbody></table>`;
}
function srcLinks(c) {
  return `<div class="row small" style="gap:12px"><a href="https://www.dong-chinese.com/wiki/${encodeURIComponent(c)}" target="_blank" rel="noopener">Dong Chinese</a><a href="https://humanum.arts.cuhk.edu.hk/Lexis/lexi-mf/search.php?word=${encodeURIComponent(c)}" target="_blank" rel="noopener">漢語多功能字庫 (CUHK)</a><a href="${mdbg(c)}" target="_blank" rel="noopener">MDBG</a><a href="https://github.com/skishore/makemeahanzi" target="_blank" rel="noopener">Make Me a Hanzi</a><a href="https://en.wiktionary.org/wiki/${encodeURIComponent(c)}" target="_blank" rel="noopener">Wiktionary</a></div>`;
}
function layers(c, detail = S.settings.detail) {
  const r = crec(c) || {}; const F = FEAT[c]; const e = r.ety || {};
  const l4 = F ? `<span class="tag v">Nguồn đã truy cập</span><p class="small">${esc(F.v)}</p><span class="tag h">Giả thuyết / các nguồn khác nhau</span><p class="small">${esc(F.h)}</p>`
    : `<span class="tag v">Theo Make Me a Hanzi</span><p class="small">Loại: <b>${esc(e.typeVi || 'chưa có dữ liệu')}</b>${e.sem ? ` · biểu nghĩa <span class="hz">${esc(e.sem)}</span>` : ''}${e.pho ? ` · biểu âm <span class="hz">${esc(e.pho)}</span>` : ''}${e.hint ? `<br>Gợi ý của nguồn (EN): <i>“${esc(e.hint)}”</i>` : ''}</p>${r.trad ? `<p class="small">Dạng phồn thể <span class="hz" style="font-size:20px">${esc(r.trad)}</span> — giản thể đã rút gọn; một số thành phần biểu âm/biểu nghĩa chỉ thấy rõ ở dạng phồn thể.</p>` : ''}<p class="small muted">Ghi chú của MMAH mang tính giải thích phổ thông, có thể khác các nghiên cứu cổ văn tự. Bản này không có hình giáp cốt văn/kim văn/triện thư đã kiểm chứng, và không tự tạo hình chữ cổ — xem các nguồn dưới đây.</p>`;
  return `<div class="layer"><span class="tag m">Lớp 1 · Nhận diện chữ</span>${charFacts(c)}</div>
  <div class="layer"><span class="tag m">Lớp 2–3 · Thành phần & chức năng</span><div class="grid">${compTiles(c) || '<p class="small muted">Chữ độc thể — không tách thành phần trong dữ liệu nguồn.</p>'}</div>${F && F.m ? `<p class="small" style="margin-top:10px"><span class="tag m">Giải thích cấu tạo hiện đại</span><br>${esc(F.m)}</p>` : ''}</div>
  ${detail !== 'brief' ? `<div class="layer"><span class="tag v">Lớp 4 · Nguồn gốc & phát triển</span>${l4}${srcLinks(c)}</div>` : ''}
  <div class="layer"><span class="tag a">Lớp 5 · Liên tưởng do AI tạo (không phải lịch sử chữ)</span><p>${esc(F ? F.a : (r.mn || '—'))}</p></div>`;
}
// --------- DNA LAB VIEW
ROUTES.dna = (el, p) => {
  const trail = (p || '菜').split('>').filter(Boolean); const c = trail[trail.length - 1];
  const r = crec(c); crumb([['Character DNA Lab', 'dna'], ...trail.map((x, i) => [x, i < trail.length - 1 ? 'dna/' + trail.slice(0, i + 1).join('>') : null])]);
  if (!r) { el.innerHTML = `<div class="empty">Chưa có dữ liệu cho “${esc(c)}”.</div>`; return; }
  let mode = 'whole', sub = null;
  const sims = similarChars(c);
  el.innerHTML = `<div class="row"><h1 style="margin:0">汉字解构 <span class="muted" style="font-size:.6em">Character DNA Lab</span></h1><span class="sp"></span>
   <div class="row"><input id="dnaq" type="text" placeholder="Nhập một chữ, vd 清" style="width:150px" maxlength="2"><button class="btn sm" id="dnago">Mở</button></div></div>
   <div class="seg" id="dnamode" style="margin:12px 0"><button data-m="whole" class="on">Chữ hoàn chỉnh</button><button data-m="explode">Phân tích cấu tạo</button><button data-m="build">Tự ghép chữ</button><button data-m="nums">Thứ tự nét</button></div>
   <div class="dna"><div><div class="tzg" style="max-width:460px;margin:auto"><div class="dnastage" id="stage">${charSVG(c)}</div></div>
     <div class="legend" style="justify-content:center;margin-top:10px">${['sem', 'pho', 'pic', 'unk'].map(k => `<span><i style="background:${ROLE[k][1]}"></i>${ROLE[k][0]}</span>`).join('')}</div>
     <div class="row" style="justify-content:center;margin-top:10px">${sayBtn(c, 'Nghe', 'btn sm')}<a class="btn sm" href="#write/${encodeURIComponent(c)}">Luyện viết</a>${C[c] && C[c].words.length ? `<a class="btn sm" href="#word/${encodeURIComponent(C[c].words[0])}">Từ chứa chữ này</a>` : ''}</div>
     <div id="buildbox"></div></div>
   <div><div class="row" style="align-items:baseline"><span class="hz" style="font-size:56px">${esc(c)}</span><span class="py" style="font-size:20px">${esc(cpy(c))}</span><span class="muted">${esc(r.hv || '')} · ${esc(r.vi || cvi(c))}</span></div>
     <div class="tree card" style="margin-top:10px"><b class="small">Sơ đồ phân rã nhiều tầng</b>${treeHTML(c) || '<p class="small muted">Chữ độc thể.</p>'}</div>
     <div id="dnalayers">${layers(c)}</div>
     ${sims.length ? `<div class="layer"><span class="tag m">So sánh chữ tương tự</span><div class="row">${sims.map(s => `<a class="btn sm" href="#dna/${encodeURIComponent(s.c)}"><span class="hz" style="font-size:22px">${esc(s.c)}</span><span class="tiny muted">${esc(s.why)}</span></a>`).join('')}</div></div>` : ''}
   </div></div>`;
  const stage = $('#stage');
  const draw = () => { stage.innerHTML = charSVG(c, { explode: mode === 'explode', sub, nums: mode === 'nums', mono: mode === 'nums' }); };
  $('#dnamode').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; sub = null; $$('#dnamode button').forEach(x => x.classList.toggle('on', x === b)); $('#buildbox').innerHTML = ''; if (mode === 'build') buildGame(c, $('#buildbox'), stage); else { stage.innerHTML = charSVG(c); if (mode !== 'whole') requestAnimationFrame(() => requestAnimationFrame(draw)); } };
  el.addEventListener('mouseover', e => { const t = e.target.closest('.comptile'); if (t && t.dataset.parent === c && mode !== 'build') { sub = +t.dataset.k; draw(); } });
  el.addEventListener('mouseout', e => { const t = e.target.closest('.comptile'); if (t && mode !== 'build') { sub = null; draw(); } });
  el.addEventListener('click', e => { const t = e.target.closest('[data-comp]'); if (t && !e.target.closest('#drawer')) { e.preventDefault(); openComp(t.dataset.comp, t.dataset.parent || c, trail); } });
  stage.onclick = e => { const g = e.target.closest('g.comp'); if (!g) return; const p = rolesOf(c).parts[+g.dataset.k]; if (p) openComp(p.ch, c, trail); };
  $('#dnago').onclick = () => { const v = [...$('#dnaq').value.trim()].find(isHz); if (v) go('dna', v); };
  $('#dnaq').onkeydown = e => { if (e.key === 'Enter') $('#dnago').click(); };
  rightPanelChar(c);
};
function openComp(ch, parent, trail) {
  const r = crec(ch); const info = CV[ch];
  const inWords = Object.values(C).filter(x => x.c !== ch && (x.dec || '').includes(ch)).slice(0, 24);
  drawer(`<div class="row"><span class="hz" style="font-size:64px">${esc(ch)}</span><div><div class="py">${esc(cpy(ch))}</div><b>${esc(info ? info.name : (r && r.hv ? 'Chữ ' + r.hv : ''))}</b><div class="small muted">${esc(cvi(ch))}</div></div></div>
  ${info ? `<p class="small">Vị trí thường gặp: <b>${esc(info.pos)}</b> · Chức năng thường gặp: ${esc(info.func)}</p>` : ''}
  ${STROKES[ch] ? `<div class="tzg" style="width:180px">${charSVG(ch)}</div>` : ''}
  ${r && r.tree ? `<p><a class="btn pri" href="#dna/${encodeURIComponent((trail || [parent]).concat(ch).join('>'))}">Phân rã tiếp ${esc(ch)} →</a></p>` : ''}
  <h3>Chữ trong khoá học có thành phần ${esc(ch)}</h3><div class="row">${inWords.map(x => `<a class="btn sm" href="#dna/${encodeURIComponent(x.c)}"><span class="hz" style="font-size:20px">${esc(x.c)}</span></a>`).join('') || '<span class="muted small">Không có.</span>'}</div>
  <p class="tiny muted" style="margin-top:14px">Nguồn cấu tạo: Make Me a Hanzi (decomposition/etymology). Tên gọi & chức năng thường gặp: biên soạn bằng tiếng Việt.</p>`);
}
function similarChars(c) {
  const r = crec(c); if (!r) return []; const out = [];
  for (const k of DB.conf) if (k.set.includes(c) && k.kind !== 'meaning') [...k.set].filter(x => isHz(x) && x !== c && crec(x)).forEach(x => out.push({ c: x, why: k.kind === 'phonetic' ? 'chung biểu âm' : k.kind.includes('sound') ? 'âm gần' : 'hình gần' }));
  const ph = r.ety && r.ety.pho; if (ph) Object.values(C).filter(x => x.c !== c && x.ety && x.ety.pho === ph).slice(0, 6).forEach(x => out.push({ c: x.c, why: 'cùng biểu âm ' + ph }));
  return out.filter((x, i, a) => a.findIndex(y => y.c === x.c) === i).slice(0, 10);
}
function buildGame(c, box, stage) {
  const { parts } = rolesOf(c); if (parts.length < 2) { box.innerHTML = '<p class="small muted">Chữ độc thể — không có thành phần để ghép.</p>'; return; }
  const pool = shuffle(uniq(parts.map(p => p.ch).concat(pick(Object.keys(CV).filter(x => !parts.some(p => p.ch === x)), Math.max(2, 6 - parts.length)))));
  const need = parts.map(p => p.ch); let got = [];
  stage.innerHTML = charSVG(c, { explode: true, sub: -1 });
  box.innerHTML = `<p class="small">Chọn ${need.length} thành phần tạo nên chữ (theo thứ tự viết: ${esc(STRUCTNAME[rolesOf(c).op] || '')}).</p><div class="row" id="bpool">${pool.map(x => `<button class="tok" data-x="${esc(x)}">${esc(x)}</button>`).join('')}</div><p id="bmsg" class="small"></p>`;
  $('#bpool').onclick = e => { const b = e.target.closest('button'); if (!b) return; const x = b.dataset.x; const k = got.length;
    if (need[k] === x) { got.push(x); b.classList.add('used'); stage.innerHTML = charSVG(c, { explode: true }); $$('g.comp', stage).forEach((g, i) => g.style.opacity = i < got.length ? 1 : .15); if (got.length === need.length) { setTimeout(() => { stage.innerHTML = charSVG(c, { explode: true }); requestAnimationFrame(() => requestAnimationFrame(() => { stage.innerHTML = charSVG(c); })); }, 250); $('#bmsg').innerHTML = `<b style="color:var(--primary)">Đúng!</b> ${need.map(esc).join(' + ')} → <span class="hz">${esc(c)}</span>`; } }
    else { $('#bmsg').innerHTML = `<span style="color:var(--terra)">Chưa đúng — ${esc(x)} ${need.includes(x) ? 'có trong chữ nhưng chưa đến lượt (xếp theo vị trí trên→dưới / trái→phải)' : 'không thuộc chữ này'}.</span>`; } };
}
function rightPanelChar(c) {
  const r = crec(c); if (!r) return; const rad = r.rad;
  const fam = r.ety && r.ety.pho ? Object.values(C).filter(x => x.ety && x.ety.pho === r.ety.pho && x.c !== c) : [];
  const sameRad = rad ? Object.values(C).filter(x => x.rad === rad && x.c !== c).slice(0, 14) : [];
  $('#right').innerHTML = `<h3>Bộ thủ</h3>${rad ? `<a href="#radicals/${encodeURIComponent(rad)}" class="row" style="text-decoration:none;color:inherit"><span class="hz" style="font-size:40px">${esc(rad)}</span><span class="small">${esc(cname(rad) || '')}<br><span class="muted">${esc(cvi(rad))}</span></span></a>` : '—'}
  ${sameRad.length ? `<h3>Cùng bộ ${esc(rad)}</h3><div class="row">${sameRad.map(x => `<a class="hz" style="font-size:24px;text-decoration:none" href="#dna/${encodeURIComponent(x.c)}">${esc(x.c)}</a>`).join('')}</div>` : ''}
  ${fam.length ? `<h3>Cùng thành phần biểu âm ${esc(r.ety.pho)}</h3><div class="row">${fam.map(x => `<a class="btn sm" href="#dna/${encodeURIComponent(x.c)}"><span class="hz">${esc(x.c)}</span> <span class="py tiny">${esc(cpy(x.c))}</span></a>`).join('')}</div><p class="tiny muted">Cùng thành phần biểu âm không đảm bảo cùng âm/thanh điệu.</p>` : ''}
  <h3>Ghi chú cá nhân</h3><textarea id="cnote" placeholder="Ghi chú của bạn về chữ ${esc(c)}…">${esc(S.notes['c:' + c] || '')}</textarea>`;
  $('#cnote').oninput = e => { S.notes['c:' + c] = e.target.value; save(); };
}
// --------- RADICAL & COMPONENT LIBRARY
ROUTES.radicals = (el, p) => {
  crumb([['Bộ thủ & thành phần', 'radicals']]);
  const radsTaught = []; LESSONS.forEach(l => [...(l.rad || '')].forEach(x => radsTaught.push({ x, l })));
  const usage = {}; Object.values(C).forEach(r => { (r.dec ? leavesOf(r.tree || r.c) : []).forEach(x => { (usage[x] = usage[x] || new Set()).add(r.c); }); if (r.rad) (usage[r.rad] = usage[r.rad] || new Set()).add(r.c); });
  const list = Object.keys(CV).map(x => ({ x, n: usage[x] ? usage[x].size : 0 })).sort((a, b) => b.n - a.n);
  if (p) { const x = p; const info = CV[x]; const chars = [...(usage[x] || [])].filter(c => C[c]);
    const asRad = Object.values(C).filter(r => r.rad === x).map(r => r.c);
    el.innerHTML = `<a href="#radicals" class="small">← Thư viện</a><div class="hero" style="margin-top:8px"><div><span class="bigchar">${esc(x)}</span><h2>${esc(info ? info.name : cname(x) || x)}</h2><p><span class="py">${esc(info ? info.py : cpy(x))}</span> · ${esc(info ? info.mean : cvi(x))}</p>${info ? `<p class="small">Vị trí thường gặp: <b>${esc(info.pos)}</b><br>Chức năng thường gặp: ${esc(info.func)}</p>` : ''}
      ${radsTaught.filter(t => t.x === x).map(t => `<span class="chip jade">Giới thiệu ở ${lessonLabel(t.l)}</span>`).join(' ')}</div><div class="tzg" style="max-width:260px">${charSVG(x, { mono: true })}</div></div>
      <h3 style="margin-top:20px">Chữ đã học có thành phần ${esc(x)} (${chars.length})</h3><div class="row">${chars.map(c => `<a class="btn sm" href="#dna/${encodeURIComponent(c)}"><span class="hz" style="font-size:22px">${esc(c)}</span><span class="tiny py">${esc(cpy(c))}</span></a>`).join('') || '<span class="muted">—</span>'}</div>
      <h3 style="margin-top:16px">Chữ tra từ điển theo bộ ${esc(x)} (${asRad.length})</h3><div class="row">${asRad.map(c => `<a class="hz" style="font-size:24px;text-decoration:none" href="#dna/${encodeURIComponent(c)}">${esc(c)}</a>`).join(' ') || '<span class="muted small">Không có chữ nào trong khoá học tra theo bộ này.</span>'}</div>
      <div class="card" style="margin-top:18px" id="radq"></div>`;
    radQuiz($('#radq'), x, chars); return; }
  el.innerHTML = `<h1>部首与部件 <span class="muted" style="font-size:.6em">Bộ thủ & thành phần</span></h1>
  <div class="note src small"><b>Bộ thủ tra cứu</b> (部首) là một thành phần được chọn để xếp chữ trong từ điển — mỗi chữ chỉ có một. <b>Thành phần cấu tạo</b> (部件) là mọi bộ phận tạo nên chữ, có thể biểu nghĩa, biểu âm hoặc chỉ là hình dạng. Ví dụ 想: bộ tra là 心, nhưng 相 cũng là thành phần (biểu âm). Không cần học thuộc 214 bộ trước — học các thành phần xuất hiện trong HSK 1–2 dưới đây là đủ để nhận diện phần lớn chữ.</div>
  <h2 style="margin-top:18px">Bộ thủ được giới thiệu trong giáo trình</h2><div class="timeline">${radsTaught.map(t => `<a class="node" href="#radicals/${encodeURIComponent(t.x)}"><div class="n">${lessonLabel(t.l)}</div><div class="hz" style="font-size:40px">${esc(t.x)}</div><div class="small">${esc(CV[t.x] ? CV[t.x].name : cname(t.x))}</div></a>`).join('')}</div>
  <h2>Thư viện thành phần (${list.length}) — xếp theo số chữ đã học có chứa</h2><div class="wcards">${list.map(o => `<a class="wcard" href="#radicals/${encodeURIComponent(o.x)}"><span class="hz">${esc(o.x)}</span><b class="small">${esc(CV[o.x].name)}</b><span class="vi">${esc(CV[o.x].mean)}</span><span class="tiny muted">${o.n} chữ</span></a>`).join('')}</div>`;
};
function radQuiz(box, x, chars) {
  const others = Object.values(C).filter(r => !chars.includes(r.c) && STROKES[r.c]).map(r => r.c);
  if (!chars.length) { box.innerHTML = ''; return; }
  const yes = pick(chars, Math.min(3, chars.length)), no = pick(others, 6 - yes.length), opts = shuffle(yes.concat(no)); const chosen = new Set();
  box.innerHTML = `<b>Bài tập nhận diện</b><p class="small">Chọn tất cả các chữ có chứa thành phần <span class="hz">${esc(x)}</span>.</p><div class="row" id="rq">${opts.map(c => `<button class="tok" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div><p><button class="btn sm pri" id="rqc">Kiểm tra</button></p><p id="rqm" class="small"></p>`;
  $('#rq').onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = b.dataset.c; chosen.has(c) ? chosen.delete(c) : chosen.add(c); b.style.borderColor = chosen.has(c) ? 'var(--primary)' : ''; b.style.background = chosen.has(c) ? 'var(--soft)' : ''; };
  $('#rqc').onclick = () => { const miss = yes.filter(c => !chosen.has(c)), wrong = [...chosen].filter(c => !yes.includes(c)); $('#rqm').innerHTML = !miss.length && !wrong.length ? '<b style="color:var(--primary)">Chính xác!</b>' : `${miss.length ? `Còn thiếu: <span class="hz">${miss.join(' ')}</span>. ` : ''}${wrong.length ? `Không chứa ${esc(x)}: <span class="hz">${wrong.join(' ')}</span>.` : ''}`; if (miss.length || wrong.length) [...miss, ...wrong].forEach(c => { const w = C[c] && C[c].words[0]; if (w) logError({ wid: w, char: c, ex: 'Nhận diện thành phần', given: [...chosen].join(''), correct: yes.join(''), cat: 'Nhầm bộ thủ / thành phần', explain: `Thành phần ${x}`, skill: 'struct' }); }); };
}
function drawer(html) { $('#drawer').innerHTML = `<button class="btn sm" data-close style="float:right">Đóng ✕</button>${html}`; $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); $('#drawer').focus(); }
function closeDrawer() { $('#drawer').classList.remove('open'); $('#scrim').classList.remove('open'); }

// ================= MAIN VIEWS =================
const ICON = { '猫': '🐱', '狗': '🐶', '茶': '🍵', '水': '💧', '米饭': '🍚', '苹果': '🍎', '水果': '🍉', '杯子': '🥤', '书': '📖', '电脑': '💻', '电视': '📺', '电影': '🎬', '飞机': '✈️', '出租车': '🚕', '飞机场': '🛫', '医院': '🏥', '医生': '🧑‍⚕️', '学校': '🏫', '学生': '🧑‍🎓', '老师': '🧑‍🏫', '饭店': '🍽️', '商店': '🏬', '衣服': '👕', '椅子': '🪑', '桌子': '🛋️', '下雨': '🌧️', '天气': '⛅', '冷': '🥶', '热': '🥵', '钱': '💰', '块': '💴', '火车站': '🚉', '手机': '📱', '手表': '⌚', '咖啡': '☕', '牛奶': '🥛', '鸡蛋': '🥚', '鱼': '🐟', '羊肉': '🍖', '面条': '🍜', '西瓜': '🍉', '报纸': '📰', '雪': '❄️', '晴': '☀️', '阴': '☁️', '眼睛': '👁️', '身体': '🧍', '生病': '🤒', '药': '💊', '跑步': '🏃', '游泳': '🏊', '踢足球': '⚽', '打篮球': '🏀', '旅游': '🧳', '唱歌': '🎤', '跳舞': '💃', '睡觉': '😴', '起床': '⏰', '生日': '🎂', '门': '🚪', '房间': '🛏️', '路': '🛣️', '船': '⛴️', '公共汽车': '🚌', '公司': '🏢', '家': '🏠', '儿子': '👦', '女儿': '👧', '妈妈': '👩', '爸爸': '👨', '朋友': '🤝', '中国': '🇨🇳', '北京': '🏙️', '雨': '🌧️', '花': '🌸', '电话': '☎️', '看病': '🩺', '笑': '😄', '红': '🟥', '白': '⬜', '黑': '⬛', '青菜': '🥬', '菜': '🥬', '题': '📝', '考试': '📝', '票': '🎫', '东西': '📦', '妻子': '👰', '丈夫': '🤵', '孩子': '🧒', '哥哥': '👦', '姐姐': '👧', '弟弟': '👦', '妹妹': '👧' };
// Common measure words — compiled for learners (general usage, not taken from the textbook)
const MW = { '书': '本', '杯子': '个', '茶': '杯', '水': '杯 / 瓶', '猫': '只', '狗': '只', '电脑': '台', '电影': '部', '椅子': '把', '桌子': '张', '衣服': '件', '出租车': '辆', '飞机': '架', '房间': '个 / 间', '学生': '个 / 位', '老师': '个 / 位', '医生': '个 / 位', '朋友': '个 / 位', '饭店': '家', '商店': '家', '医院': '家', '苹果': '个', '米饭': '碗', '面条': '碗', '鱼': '条', '路': '条', '报纸': '份 / 张', '手机': '部 / 个', '手表': '块', '票': '张', '鸡蛋': '个', '西瓜': '个', '咖啡': '杯', '牛奶': '杯 / 瓶', '门': '扇 / 个', '题': '道', '电视': '台', '公司': '家', '学校': '所', '孩子': '个', '人': '个 / 口 (người trong nhà)', '东西': '个 / 件', '字': '个', '汉字': '个', '问题': '个', '事情': '件', '船': '条 / 艘', '公共汽车': '辆', '雨伞': '把', '课': '节 / 门', '生日': '个', '菜': '个 / 道 / 盘', '青菜': '盘 / 斤' };
const ANT = [['大', '小'], ['多', '少'], ['来', '去'], ['买', '卖'], ['上', '下'], ['前面', '后面'], ['左边', '右边'], ['冷', '热'], ['早上', '晚上'], ['快', '慢'], ['新', '旧'], ['贵', '便宜'], ['高', '矮'], ['长_cháng', '短'], ['远', '近'], ['男', '女'], ['对', '错'], ['开', '关'], ['哭', '笑'], ['好', '坏'], ['忙', '空'], ['白', '黑'], ['问', '回答'], ['先', '最后'], ['东', '西'], ['里', '外'], ['进', '出'], ['到', '离'], ['哥哥', '弟弟'], ['姐姐', '妹妹'], ['儿子', '女儿'], ['丈夫', '妻子'], ['起床', '睡觉'], ['昨天', '明天'], ['上午', '下午'], ['晴', '阴']];
const SYN = [['喜欢', '爱'], ['看', '看见'], ['会', '能', '可以'], ['二', '两'], ['认识', '知道'], ['漂亮', '好看'], ['非常', '很', '太'], ['东西', '事情'], ['时候', '时间'], ['再见', '拜拜'], ['觉得', '想'], ['告诉', '说'], ['旁边', '边']];
const findW = k => (k.includes('_') ? W[k] : (WBYHZ[k] || [])[0]);
function relatedSets(w, list) { return list.filter(s => s.some(k => { const x = findW(k); return x && x.id === w.id; })).flatMap(s => s.map(findW).filter(x => x && x.id !== w.id)); }
const wordChars = w => [...w.w].filter(isHz);
const hvOf = w => wordChars(w).map(c => (C[c] && C[c].hv) || '?').join(' ');
const iconOf = w => ICON[w.w] || '';
function typeChip(w) { const t = w.type; const cls = { core: 'jade', supp: 'gold', beyond: 'terra', oldnew: 'blue', proper: 'grey', ext: 'grey' }[t] || 'grey'; return `<span class="chip ${cls}" title="${esc(TYPE_VI[t])}">${esc(TYPE_VI[t])}${w.occ.find(o => o.beyondLevel) ? ' · HSK ' + w.occ.find(o => o.beyondLevel).beyondLevel : ''}</span>`; }
const wordLoc = w => w.lid ? `<a href="#lesson/${w.lid}">${lessonLabel(LBYID[w.lid])}</a>` : `HSK ${w.lv} · ${w.type === 'supp' ? 'phần 补充 (bổ sung)' : 'ngoài danh sách bài'}`;
function wcard(w) { return `<a class="wcard" href="#word/${encodeURIComponent(w.id)}"><span class="st">${stDot(w.id)}</span><span class="hz">${esc(w.w)}</span><span class="py">${esc(w.py)}</span><span class="vi">${esc(w.vi)}</span><span class="tiny muted">${w.lid ? lessonLabel(LBYID[w.lid]) : 'HSK ' + w.lv + ' · ' + (w.type === 'supp' ? 'bổ sung' : 'mở rộng')}</span></a>`; }
function streak() { let n = 0; const d = new Date(); if (!S.log[today(d)]) d.setDate(d.getDate() - 1); while (S.log[today(d)] && (S.log[today(d)].n || S.log[today(d)].new)) { n++; d.setDate(d.getDate() - 1); } return n; }
function heatmap(weeks = 18) { const d = new Date(); d.setDate(d.getDate() - (weeks * 7 - 1) - d.getDay()); let h = ''; for (let i = 0; i < weeks * 7; i++) { const k = today(d); const L = S.log[k]; const n = L ? L.n + L.new : 0; const c = n === 0 ? '' : n < 10 ? 'h1' : n < 30 ? 'h2' : n < 60 ? 'h3' : 'h4'; h += `<i class="${c}" title="${k}: ${n} lượt"></i>`; d.setDate(d.getDate() + 1); } return `<div class="heat" role="img" aria-label="Lịch hoạt động ${weeks} tuần">${h}</div>`; }
const ring = (p, label) => `<div class="ring" style="--p:${Math.round(p)}" role="img" aria-label="${label}: ${Math.round(p)}%"><b>${Math.round(p)}%</b></div>`;
function lessonProgress(l) { const ids = l.words; const intro = ids.filter(id => S.words[id] && S.words[id].intro).length; return { n: ids.length, intro, pct: ids.length ? intro / ids.length * 100 : 0 }; }
function nextLesson() { return LESSONS.find(l => lessonProgress(l).intro < l.words.length) || LESSONS[LESSONS.length - 1]; }
function newCandidates(n = S.settings.newPerDay) { if(/^hsk[3-6]$/.test(S.settings.level))return DB.words.filter(w=>levelMatch(w,+S.settings.level.slice(-1))&&!S.words[w.id]?.intro).slice(0,n).map(w=>w.id); const lv = S.settings.level; const order = LESSONS.filter(l => lv === 'all' || l.id.startsWith(lv)).concat(LESSONS); const out = []; for (const l of order) for (const id of l.words) if (!(S.words[id] && S.words[id].intro) && !out.includes(id)) out.push(id); return out.slice(0, n); }
const newToday = () => (S.log[today()] || {}).new || 0;
// --------- DASHBOARD
ROUTES.dashboard = el => {
  crumb([['Hôm nay', null]]);
  const due = dueList(); const dueW = uniq(due.map(d => d.id)); const intro = Object.values(S.words).filter(r => r.intro).length;
  const hard = Object.entries(S.words).filter(([id, r]) => r.hard && W[id]).map(([id]) => W[id]);
  const L = S.log[today()] || { n: 0, ok: 0, bad: 0, new: 0 }; const nl = nextLesson(); const lp = lessonProgress(nl);
  const lvStats = [1, 2].map(lv => { const ws_ = CORE.filter(w => w.lv === lv && w.lid); const i = ws_.filter(w => S.words[w.id] && S.words[w.id].intro).length; const st = ws_.filter(w => level(w.id) >= 4).length; return { lv, n: ws_.length, i, st }; });
  const dist = [0, 0, 0, 0, 0]; CORE.forEach(w => dist[level(w.id)]++);
  const remainNew = Math.max(0, S.settings.newPerDay - newToday());
  const skillAgg = Object.keys(SKILLS).map(k => { let n = 0, sum = 0; Object.values(S.words).forEach(r => { if (r.skills && r.skills[k]) { n++; sum += Math.min(r.skills[k].step, 6); } }); return { k, n, avg: n ? sum / n : 0 }; });
  const first = !intro && !Object.keys(S.log).length; const hc = (nl.words.length ? W[nl.words[0]].w : '学')[0];
  const sugg = newCandidates(remainNew || 0);
  el.innerHTML = `<section class="hero card"><span class="deco float" style="top:18px;right:44%">🚀</span><span class="deco float d1" style="bottom:22px;left:46%;font-size:34px">💬</span>
   <div><span class="chip">${PROFILE ? esc(PROFILE.avatar + ' ' + PROFILE.name) + ' · ' : ''}今日学习 · ${new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    <h1 style="margin-top:14px;font-size:clamp(32px,4.4vw,54px)">${first ? 'Học chữ Hán theo <span class="accent">cách của bạn</span>' : 'Hôm nay học gì <span class="accent">tiếp theo?</span>'}</h1>
    <p class="muted" style="font-size:17px;max-width:46ch">${first ? 'Bắt đầu với bài 1 — mỗi bước đều có hướng dẫn. Số liệu chỉ tăng khi bạn thực sự học.' : `Còn <b>${dueW.length}</b> từ cần ôn và <b>${remainNew}</b> từ mới cho hôm nay.`}</p>
    <div class="row" style="margin-top:18px"><a class="btn pri" href="#guided/${nl.id}">▶ ${lp.intro ? 'Tiếp tục' : 'Bắt đầu'} ${lessonLabel(nl)}</a>${dueW.length ? `<a class="btn" href="#flash">Ôn ${dueW.length} từ</a>` : `<a class="btn" href="#quick">⚡ Học nhanh 5 phút</a>`}</div></div>
   <div class="heroviz">
    <div class="tzg float hvchar" style="background:#fff"><span class="bigchar" style="color:var(--ink)">${esc(hc)}</span></div>
    <div class="statpill float d1 p1"><span class="ico">复</span><div><b data-count="${dueW.length}">${dueW.length}</b><span>Đến hạn ôn</span></div></div>
    <div class="statpill float d2 p2"><span class="ico" style="background:linear-gradient(135deg,#FF4D8D,#FF8A3D)">新</span><div><b data-count="${L.new}">${L.new}</b><span>Từ mới hôm nay</span></div></div>
    <div class="statpill float p3"><span class="ico" style="background:linear-gradient(135deg,#0FA87A,#3DD6A3)">火</span><div><b data-count="${streak()}">${streak()}</b><span>Ngày liên tiếp</span></div></div>
   </div></section>
  <div class="hub" style="margin-top:22px">
   <a class="hubcard big" href="#guided/${nl.id}"><span class="ico">${esc(nl.zh[0])}</span><b>${lessonLabel(nl)}</b><span>${esc(nl.zh)} · ${esc(nl.vi)}</span><div class="bar" style="margin-top:8px;background:rgba(255,255,255,.25)"><i style="width:${lp.pct}%;background:#fff"></i></div><span>${lp.intro}/${lp.n} từ đã tiếp cận</span></a>
   <a class="hubcard" href="#flash">${dueW.length ? `<span class="cnt">${dueW.length}</span>` : ''}<span class="ico">卡</span><b>Ôn tập flashcard</b><span>Lật thẻ, tự đánh giá Quên / Khó / Nhớ / Dễ</span></a>
   <a class="hubcard" href="#practice"><span class="ico" style="background:linear-gradient(135deg,#FF4D8D,#FF8A3D)">练</span><b>Bài tập</b><span>12 dạng: ghép chữ, nghe, sắp xếp câu…</span></a>
   <a class="hubcard" href="#dna/${encodeURIComponent(hc)}"><span class="ico" style="background:linear-gradient(135deg,#0FA87A,#3DD6A3)">解</span><b>Phân tích chữ ${esc(hc)}</b><span>Tách chữ thành các thành phần có màu</span></a>
  </div>
  <div class="bento" style="margin-top:22px">
   <div class="card s3"><h3>Tiến độ theo giáo trình</h3>${lvStats.map(s => `<div class="special" style="margin:14px 0">${ring(s.n ? s.i / s.n * 100 : 0, 'HSK ' + s.lv)}<div><b style="font-size:18px">HSK ${s.lv}</b><div class="small muted">${s.i}/${s.n} từ đã tiếp cận · ${s.st} ghi nhớ ổn định</div></div></div>`).join('')}</div>
   <div class="card s3"><h3>Mức ghi nhớ <span class="muted small">(${CORE.length} từ trong bài)</span></h3>${LEVELS.map((n, i) => `<div class="row small" style="margin:9px 0;flex-wrap:nowrap"><span class="dot lv${i}"></span><span style="width:120px">${n}</span><div class="bar" style="flex:1"><i style="width:${dist[i] / CORE.length * 100}%"></i></div><b class="num" style="width:36px;text-align:right">${dist[i]}</b></div>`).join('')}<p class="tiny muted">Một câu trắc nghiệm đúng không bao giờ đưa từ lên “ổn định”. <a href="#settings">Quy tắc ôn tập</a></p></div>
   <div class="card s4"><h3>Lịch hoạt động</h3>${heatmap()}<div class="legend tiny" style="margin-top:10px"><span><i style="background:var(--surface2)"></i>0</span><span><i style="background:color-mix(in srgb,var(--primary) 30%,var(--surface2))"></i>1–9</span><span><i style="background:color-mix(in srgb,var(--primary) 60%,var(--surface2))"></i>10–29</span><span><i style="background:var(--primary)"></i>30–59</span><span><i style="background:var(--deep)"></i>60+ lượt</span></div><p class="small muted" style="margin:10px 0 0">Hôm nay: ${L.n} lượt ôn (${L.ok} nhớ · ${L.bad} quên/khó) · ${S.errors.length} lỗi trong <a href="#errors">错题本</a></p></div>
   <div class="card s2"><h3>7 kỹ năng</h3>${skillAgg.map(s => `<div class="small" style="margin:6px 0">${esc(SKILLS[s.k])}<div class="bar"><i style="width:${s.avg / 6 * 100}%"></i></div></div>`).join('')}</div>
   ${hard.length ? `<div class="card s6"><h3>Từ khó cần chú ý</h3><div class="wcards">${hard.slice(0, 12).map(wcard).join('')}</div></div>` : ''}
  </div>`;
  $('#right').innerHTML = `<h3>Từ mới gợi ý hôm nay</h3>${sugg.length ? sugg.map(id => `<a class="special" href="#word/${encodeURIComponent(id)}" style="text-decoration:none;color:inherit;margin:10px 0"><span class="num hz" style="font-size:20px;font-weight:500">${esc(W[id].w.length > 2 ? W[id].w[0] : W[id].w)}</span><div><b>${esc(W[id].w)}</b> <span class="py small">${esc(W[id].py)}</span><div class="tiny muted">${esc(W[id].vi)}</div></div></a>`).join('') : '<p class="small muted">Đã đủ giới hạn từ mới hôm nay 🎉</p>'}
  <h3>Mục tiêu</h3><p class="small">${esc(S.settings.goal)}</p><p class="tiny muted">${S.settings.newPerDay} từ mới/ngày · ${S.settings.minutes} phút/ngày · <a href="#settings">đổi</a></p>`;
};
// --------- ROADMAP
ROUTES.roadmap = (el, p) => {
  crumb([['学习路线 · Lộ trình', null]]); const mode = p || 'timeline';
  const lnode = l => { const pr = lessonProgress(l); return `<a class="node" href="#lesson/${l.id}"><div class="row"><span class="n">${lessonLabel(l)}</span><span class="sp"></span>${pr.intro === pr.n ? '<span class="chip jade">Đã tiếp cận hết</span>' : pr.intro ? `<span class="chip gold">${Math.round(pr.pct)}%</span>` : ''}</div><div class="t">${esc(l.zh)}</div><div class="small">${esc(l.vi)}</div><div class="tiny muted">${esc(l.topic)} · ${l.words.length} từ · tr. ${l.page}${l.rad ? ` · bộ <span class="hz">${esc(l.rad)}</span>` : ''}</div><div class="bar" style="margin-top:8px"><i style="width:${pr.pct}%"></i></div></a>`; };
  let body = '';
  if (mode === 'timeline') body = [1, 2].map(lv => `<h2 style="margin-top:12px">HSK ${lv}</h2><div class="timeline">${LESSONS.filter(l => l.lv === lv).map(lnode).join('')}</div>`).join('');
  else if (mode === 'grid') body = [1, 2].map(lv => `<h2 style="margin-top:12px">HSK ${lv}</h2><div class="grid g3">${LESSONS.filter(l => l.lv === lv).map(lnode).join('')}</div>`).join('');
  else body = knowledgeMap();
  el.innerHTML = `<div class="row"><h1 style="margin:0">学习路线 <span class="muted" style="font-size:.6em">Lộ trình theo giáo trình</span></h1><span class="sp"></span><div class="seg">${[['timeline', 'Timeline'], ['grid', 'Lưới'], ['map', 'Bản đồ kiến thức']].map(([k, t]) => `<button class="${k === mode ? 'on' : ''}" onclick="location.hash='roadmap/${k}'">${t}</button>`).join('')}</div></div>
  <p class="small muted">Thứ tự 30 bài đúng theo mục lục hai giáo trình. Số từ = từ trong danh sách 生词 của bài (kể cả danh từ riêng/超纲词/旧字新词), đã đối chiếu với bảng 词语总表.</p>${body}`;
  if (mode === 'map') bindMap(el);
};
function knowledgeMap() {
  const W_ = 1000, cols = 5, gx = 180, gy = 120, nodes = LESSONS.map((l, i) => { const r = Math.floor(i / cols), c = r % 2 ? cols - 1 - (i % cols) : i % cols; return { l, x: 100 + c * gx, y: 70 + r * gy }; });
  const charsOf = l => new Set(l.words.flatMap(id => wordChars(W[id])));
  const edges = []; nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => { const A = charsOf(a.l), B = charsOf(b.l); const sh = [...B].filter(x => A.has(x)); if (sh.length >= 2 && b.l.lv === a.l.lv + (b.l.n < a.l.n ? 1 : 0) || sh.length >= 3) edges.push({ a, b, sh }); }));
  const H = 70 + Math.ceil(LESSONS.length / cols) * gy;
  return `<div class="card" style="margin-top:12px"><div class="legend small"><span><i style="background:var(--primary)"></i>Đường học chính (theo thứ tự bài)</span><span><i style="background:var(--gold)"></i>Hai bài dùng chung ≥ 3 chữ Hán (chữ cũ quay lại trong từ mới)</span></div>
  <svg class="mapsvg" viewBox="0 0 ${W_} ${H}" role="img" aria-label="Bản đồ kiến thức 30 bài">
   ${edges.filter(e => e.sh.length >= 3).map(e => `<path d="M${e.a.x} ${e.a.y} Q ${(e.a.x + e.b.x) / 2} ${Math.min(e.a.y, e.b.y) - 40} ${e.b.x} ${e.b.y}" stroke="var(--gold)" stroke-opacity=".35" fill="none" stroke-width="${Math.min(4, e.sh.length - 1)}"><title>${lessonLabel(e.a.l)} ↔ ${lessonLabel(e.b.l)}: ${e.sh.join(' ')}</title></path>`).join('')}
   <polyline points="${nodes.map(n => n.x + ',' + n.y).join(' ')}" fill="none" stroke="var(--primary)" stroke-width="4" stroke-linejoin="round"/>
   ${nodes.map(n => { const pr = lessonProgress(n.l); return `<a href="#lesson/${n.l.id}" data-lid="${n.l.id}"><circle cx="${n.x}" cy="${n.y}" r="30" fill="var(--surface)" stroke="${n.l.lv === 1 ? 'var(--primary)' : 'var(--terra)'}" stroke-width="3"/><circle cx="${n.x}" cy="${n.y}" r="30" fill="none" stroke="var(--good)" stroke-width="6" stroke-dasharray="${pr.pct / 100 * 188.5} 188.5" transform="rotate(-90 ${n.x} ${n.y})"/><text x="${n.x}" y="${n.y + 7}" text-anchor="middle" font-size="19" font-weight="600" fill="var(--ink)" style="font-family:var(--ui)">${n.l.lv}·${n.l.n}</text><text x="${n.x}" y="${n.y + 50}" text-anchor="middle" font-size="13" fill="var(--ink2)" style="font-family:var(--ui)">${esc(n.l.topic.length > 20 ? n.l.topic.slice(0, 19) + '…' : n.l.topic)}</text><title>${lessonLabel(n.l)}: ${esc(n.l.zh)} — ${Math.round(pr.pct)}%</title></a>`; }).join('')}
  </svg><p class="tiny muted">Vòng xanh đậm quanh mỗi nút = tỉ lệ từ của bài đã tiếp cận. Viền xanh: HSK 1; viền đỏ đất: HSK 2. Rê chuột lên đường vàng để xem các chữ dùng chung.</p></div>`;
}
function bindMap() { }
// --------- LESSON
ROUTES.lesson = (el, id) => {
  const l = LBYID[id] || LESSONS[0]; S.cursor.lesson = l.id; save();
  const bookUrl = DB.course.find(c => c.id === 'hsk' + l.lv).url;
  crumb([['Lộ trình', 'roadmap'], [lessonLabel(l), null]]);
  const ws_ = l.words.map(i => W[i]); const groups = {}; ws_.forEach(w => { const t = w.occ.find(o => o.lv === l.lv && o.ls === l.n); const ty = t ? t.type : w.type; (groups[ty] = groups[ty] || []).push(w); });
  const pr = lessonProgress(l); const idx = LESSONS.indexOf(l); const prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
  el.innerHTML = `<div class="hero card"><div><span class="chip jade">${lessonLabel(l)}</span> <span class="chip">${esc(l.topic)}</span><h1 class="hz" style="margin-top:10px;font-size:clamp(34px,5vw,54px)">${esc(l.zh)}</h1><p style="font-size:18px">${esc(l.vi)}</p>
   <p class="small muted">Giáo trình HSK ${l.lv}, bắt đầu trang ${l.page} (trang ảnh ${l.img} trên FlipHTML5) · <a href="${bookUrl}#p=${l.img}" target="_blank" rel="noopener">Mở trang sách gốc ↗</a></p>
   <div class="row"><a class="btn pri" href="#guided/${l.id}">Học có hướng dẫn (10 bước)</a><a class="btn" href="#flash/lesson:${l.id}">Flashcard bài này</a><a class="btn" href="#practice/lesson:${l.id}">Bài tập</a><a class="btn ghost" href="#reading/${l.id}">Hội thoại</a></div></div>
   <div class="row" style="justify-content:center">${ring(pr.pct, 'Tiến độ bài')}<div class="small"><b>${pr.intro}/${pr.n}</b> từ đã tiếp cận</div></div></div>
  <div class="grid g3" style="margin-top:14px"><div class="card"><h3>Mục tiêu</h3><ul class="small">${l.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ul></div>
   <div class="card"><h3>${l.grammar.length ? 'Ngữ pháp / điểm chú ý' : 'Ngữ âm'}</h3><ul class="small">${(l.grammar.length ? l.grammar : l.pinyin).map(g => `<li>${esc(g)}</li>`).join('')}</ul>${l.grammar.length && l.pinyin.length ? `<b class="small">Ngữ âm</b><ul class="small">${l.pinyin.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : ''}<p class="tiny muted">Tóm tắt bằng lời của người biên soạn — không chép nguyên văn giáo trình.</p></div>
   <div class="card"><h3>Chữ Hán & bộ thủ của bài</h3>${l.single ? `<p class="small">Chữ học riêng (认读/汉字): <span class="hz" style="font-size:22px">${[...l.single].map(c => `<a href="#dna/${encodeURIComponent(c)}" style="text-decoration:none">${esc(c)}</a>`).join(' ')}</span></p>` : ''}${l.rad ? `<p class="small">Bộ thủ giới thiệu: ${[...l.rad].map(r => `<a class="hz" style="font-size:28px;text-decoration:none" href="#radicals/${encodeURIComponent(r)}">${esc(r)}</a> <span class="muted">${esc(CV[r] ? CV[r].name : '')}</span>`).join(' · ')}</p>` : '<p class="small muted">Bài này không có mục bộ thủ riêng.</p>'}</div></div>
  ${Object.entries(groups).map(([t, a]) => `<h2 style="margin-top:22px">${esc(TYPE_VI[t])} <span class="muted small">(${a.length})</span></h2><div class="wcards">${a.map(wcard).join('')}</div>`).join('')}
  <h2 style="margin-top:22px">Hội thoại tóm lược</h2><div class="card"><div class="row" style="margin-bottom:10px"><label class="row small"><input type="checkbox" id="lpy" ${S.settings.showPy ? 'checked' : ''}> Pinyin</label><label class="row small"><input type="checkbox" id="ltr" ${S.settings.showVi ? 'checked' : ''}> Bản dịch</label><a class="btn sm" href="#reading/${l.id}">Mở Reading Lab</a></div><div id="ldlg" class="dlg ${S.settings.showPy ? '' : 'hidepy'} ${S.settings.showVi ? '' : 'hidetr'}">${l.dlg.map(d => `<div class="line"><span class="who">${esc(d.s)}</span><div><div class="sent">${ruby(d.t, d.p)} ${sayBtn(d.t.join(''))}</div><div class="tr">${esc(d.vi)}</div></div></div>`).join('')}</div><p class="tiny muted" style="margin-top:8px">Hội thoại được rút gọn/biên soạn lại từ tình huống của bài để luyện tập, không sao chép nguyên văn sách.</p></div>
  <div class="row" style="margin-top:20px">${prev ? `<a class="btn" href="#lesson/${prev.id}">← ${lessonLabel(prev)}</a>` : ''}<span class="sp"></span>${next ? `<a class="btn" href="#lesson/${next.id}">${lessonLabel(next)} →</a>` : ''}</div>`;
  $('#lpy').onchange = e => $('#ldlg').classList.toggle('hidepy', !e.target.checked);
  $('#ltr').onchange = e => $('#ldlg').classList.toggle('hidetr', !e.target.checked);
  $('#right').innerHTML = `<h3>Tất cả bài HSK ${l.lv}</h3>${LESSONS.filter(x => x.lv === l.lv).map(x => `<a href="#lesson/${x.id}" class="row small" style="text-decoration:none;color:inherit;padding:4px 0;${x === l ? 'font-weight:700' : ''}"><span class="muted" style="width:22px">${x.n}</span><span class="hz">${esc(x.zh)}</span><span class="sp"></span><span class="tiny muted">${Math.round(lessonProgress(x).pct)}%</span></a>`).join('')}`;
};
// --------- EXPLORER
ROUTES.explore = (el, p) => {
  crumb([['Từ vựng', null]]);
  const f = Object.assign({ q: '', lv: '', ls: '', type: '', st: '', view: 'grid' }, Object.fromEntries(new URLSearchParams(p || '')));
  const quick = [['', 'Tất cả'], ...[1,2,3,4,5,6].map(n=>['lv'+n,'HSK '+n]), ['due', 'Đến hạn ôn'], ['hard', 'Từ khó'], ['new', 'Chưa học']];
  el.innerHTML = `<div class="row" style="align-items:flex-end"><div><h1 style="margin:0">Kho <span class="accent">từ vựng</span></h1><p class="muted" style="margin:4px 0 0">${DB.words.length} hồ sơ từ · HSK 1–6 và từ mở rộng · nhấn một thẻ để mở</p></div></div>
  <div class="bigsearch" style="margin:18px 0 12px"><input id="xq" type="text" value="${esc(f.q)}" placeholder="Gõ chữ Hán, pinyin (hao / hǎo), Hán Việt (hảo), nghĩa (tốt), bộ thủ (女)…" aria-label="Tìm từ"></div>
  <div class="row"><div class="filters" id="xquick">${quick.map(([k, t]) => `<button data-k="${k}">${t}</button>`).join('')}</div><span class="sp"></span><select id="xls" style="width:auto;min-height:40px" aria-label="Bài"><option value="">Mọi bài</option>${LESSONS.map(l => `<option value="${l.id}">${lessonLabel(l)} · ${esc(l.zh)}</option>`).join('')}</select><div class="seg" id="xview"><button data-v="grid" title="Thẻ">▦</button><button data-v="table" title="Bảng">☰</button></div></div>
  <details style="margin-top:10px"><summary class="small">Bộ lọc nâng cao</summary><div class="grid g2" style="margin-top:8px;max-width:620px"><div><label class="lbl" for="xty">Loại từ trong giáo trình</label><select id="xty"><option value="">Tất cả</option>${Object.entries(TYPE_VI).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></div><div><label class="lbl" for="xst">Mức ghi nhớ</label><select id="xst"><option value="">Tất cả</option>${LEVELS.map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select></div></div></details>
  <p class="small muted" id="xcount" style="margin:14px 0 10px"></p><div id="xres"></div>`;
  const qk = () => f.st === 'due' ? 'due' : f.st === 'hard' ? 'hard' : f.st === '0' && !f.lv ? 'new' : f.lv ? 'lv' + f.lv : '';
  $('#xls').value = f.ls; $('#xty').value = f.type; $('#xst').value = /^[0-4]$/.test(f.st) ? f.st : '';
  const draw = () => {
    f.q = $('#xq').value; f.ls = $('#xls').value; f.type = $('#xty').value;
    $$('#xquick button').forEach(b => b.classList.toggle('on', b.dataset.k === qk())); $$('#xview button').forEach(b => b.classList.toggle('on', b.dataset.v === f.view));
    let list = f.q.trim() ? searchAll(f.q) : DB.words.slice().sort((a, b) => a.lv - b.lv || (a.ls || 99) - (b.ls || 99));
    const dueIds = f.st === 'due' ? new Set(dueList().map(d => d.id)) : null;
    list = list.filter(w => (!f.lv || levelMatch(w,f.lv)) && (!f.ls || LBYID[f.ls].words.includes(w.id)) && (!f.type || w.occ.some(o => o.type === f.type)) && (!f.st || (f.st === 'hard' ? S.words[w.id] && S.words[w.id].hard : f.st === 'due' ? dueIds.has(w.id) : level(w.id) == f.st)));
    $('#xcount').textContent = `${list.length} từ`;
    $('#xres').innerHTML = !list.length ? '<div class="empty">Không tìm thấy. Thử pinyin không dấu (vd “xiexie”) hoặc nghĩa tiếng Việt.</div>' : f.view === 'grid' ? `<div class="wcards">${list.slice(0, 400).map(wcard).join('')}</div>`
      : `<div class="card scroll"><table class="stack"><thead><tr><th></th><th>Từ</th><th>Pinyin</th><th>Hán Việt</th><th>Nghĩa</th><th>Vị trí</th></tr></thead><tbody>${list.map(w => `<tr><td>${stDot(w.id)}</td><td class="hz" style="font-size:22px">${wLink(w)}</td><td class="py">${esc(w.py)}</td><td>${esc(hvOf(w))}</td><td>${esc(w.vi)}</td><td class="small">${wordLoc(w)}</td></tr>`).join('')}</tbody></table></div>`;
    history.replaceState(null, '', '#explore/' + encodeURIComponent(new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'view' && v === 'grid'))).toString()));
  };
  let t; $('#xq').oninput = () => { clearTimeout(t); t = setTimeout(draw, 150); }; ['#xls', '#xty'].forEach(s => $(s).onchange = draw);
  $('#xst').onchange = e => { f.st = e.target.value; draw(); };
  $('#xquick').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; f.lv = ''; f.st = ''; if (/^lv[1-6]$/.test(k)) f.lv = k.slice(2); else if (k === 'due' || k === 'hard') f.st = k; else if (k === 'new') f.st = '0'; $('#xst').value = /^[0-4]$/.test(f.st) ? f.st : ''; draw(); };
  $('#xview').onclick = e => { const b = e.target.closest('button'); if (b) { f.view = b.dataset.v; draw(); } };
  draw();
};
// --------- WORD DETAIL
function sandhiNotes(w) {
  const cs = wordChars(w), ps = w.cpy || [], out = [];
  ps.forEach((p, i) => { const t = toneOf(p), nx = ps[i + 1], tn = nx ? toneOf(nx) : 0;
    if (t === 3 && tn === 3) out.push(`${cs[i]} (${p}) + ${cs[i + 1]} (${nx}): hai thanh 3 liền nhau → thanh 3 đầu đọc gần như <b>thanh 2</b>: <span class="py">${markSyl(plain(p), 2)} ${nx}</span>. Pinyin vẫn viết dấu gốc.`);
    if (t === 3 && tn && tn !== 3 && tn !== 5) out.push(`${cs[i]} (${p}) đứng trước thanh ${tn}: thường đọc <b>nửa thanh 3</b> (chỉ phần trầm xuống, không lên lại).`);
    if (cs[i] === '一' && nx) out.push(`一: đứng trước thanh 4 đọc <b>yí</b>, trước thanh 1/2/3 đọc <b>yì</b>; đứng một mình, đếm số hoặc cuối từ đọc <b>yī</b>.`);
    if (cs[i] === '不' && nx) out.push(`不: trước thanh 4 đọc <b>bú</b> (vd 不是 bú shì); các trường hợp khác đọc <b>bù</b>.`);
    if (t === 5) out.push(`${cs[i]} (${p}) đọc <b>thanh nhẹ</b>: ngắn, nhẹ, cao độ phụ thuộc âm tiết trước.`); });
  return uniq(out);
}
function pronBlock(w) {
  const cs = wordChars(w), ps = w.cpy || [];
  return `<div class="grid g3">${cs.map((c, i) => { const p = ps[i] || cpy(c); const [ini, fin] = splitIF(p); const t = toneOf(p); return `<div class="card" style="text-align:center"><div class="hz" style="font-size:48px">${esc(c)}</div><div class="py" style="font-size:22px">${esc(p)}</div><div class="small">Thanh mẫu <b>${esc(ini || '∅ (không có)')}</b> · Vận mẫu <b>${esc(fin)}</b></div><div class="small">${TONE_VI[t]}</div>${toneSVG(t)}<div class="row" style="justify-content:center">${sayBtn(c)}<button class="btn sm ghost" data-say="${esc(c)}" data-rate="0.5">Chậm</button></div></div>`; }).join('')}</div>`;
}
function toneSVG(t) { const P = { 1: 'M10 12 L90 12', 2: 'M10 34 L90 8', 3: 'M10 22 L45 42 L90 14', 4: 'M10 8 L90 42', 5: 'M45 30 L55 30' }; return `<svg viewBox="0 0 100 50" width="100" height="50" aria-hidden="true"><path d="M5 4H95M5 46H95" stroke="var(--border)"/><path d="${P[t]}" stroke="var(--terra)" stroke-width="${t === 5 ? 8 : 4}" stroke-linecap="round" fill="none"/></svg>`; }
function examplesFor(w) {
  const out = w.ex.t.length ? [{ t: w.ex.t, p: w.ex.p, vi: w.exvi, src: 'Câu ví dụ biên soạn' }] : [];
  LESSONS.forEach(l => l.dlg.forEach(d => { if (d.t.includes(w.w)) out.push({ t: d.t, p: d.p, vi: d.vi, src: `Hội thoại ${lessonLabel(l)}` }); }));
  DB.words.forEach(o => { if (o.id !== w.id && o.ex.t.includes(w.w)) out.push({ t: o.ex.t, p: o.ex.p, vi: o.exvi, src: `Ví dụ của từ ${o.w}` }); });
  return out.filter((x, i, a) => a.findIndex(y => y.t.join('') === x.t.join('')) === i).slice(0, 8);
}
const sentHTML = x => `<div style="margin:10px 0"><div class="sent">${ruby(x.t, x.p)} ${sayBtn(x.t.join(''))}</div><div class="tr">${esc(x.vi)}</div><div class="tiny muted">${esc(x.src)}</div></div>`;
ROUTES.word = (el, id) => {
  const w = W[id] || (WBYHZ[id] || [])[0]; if (!w) { el.innerHTML = `<div class="empty">Không tìm thấy từ “${esc(id)}”. <a href="#explore">Về kho từ</a></div>`; return; }
  const cs = wordChars(w);
  crumb([['Từ vựng', 'explore'], ...(w.lid ? [[lessonLabel(LBYID[w.lid]), 'lesson/' + w.lid]] : []), [w.w, null]]);
  const tabs = [['learn', 'Hiểu từ'], ['chars', 'Chữ & cách viết'], ['pr', 'Phát âm'], ['rel', 'Từ liên quan'], ['qz', 'Tự kiểm tra']];
  const trad = w.trad || cs.map(c => (C[c] && C[c].trad) || c).join('');
  const sib = w.lid ? LBYID[w.lid].words : null; const si = sib ? sib.indexOf(w.id) : -1;
  el.innerHTML = `<section class="hero card"><div><div class="row">${typeChip(w)}<span class="chip">${wordLoc(w)}</span>${w.pos ? `<span class="chip">${esc(w.pos)}</span>` : ''}</div>
    <div class="row" style="align-items:center;margin-top:14px;gap:16px"><span class="bigchar">${esc(w.w)}</span>${iconOf(w) ? `<span class="float" style="font-size:56px;filter:drop-shadow(0 10px 14px rgba(0,0,0,.25))" aria-hidden="true">${iconOf(w)}</span>` : ''}</div>
    <div class="row" style="margin-top:6px"><span class="py" style="font-size:28px">${esc(w.py)}</span>${sayBtn(w.w, '🔊 Nghe', 'btn sm')}<button class="btn sm" data-say="${esc(w.w)}" data-rate="0.5">🐢 Chậm</button></div>
    <p style="font-size:24px;font-weight:700;margin:10px 0 2px">${esc(w.vi)}</p><p class="muted small" style="margin:0">Hán Việt <b>${esc(hvOf(w))}</b> · Phồn thể <span class="hz" style="font-size:18px">${esc(trad)}</span>${trad === w.w ? ' (giống giản thể)' : ''}</p></div>
   <div><div style="display:grid;gap:14px;grid-template-columns:repeat(${Math.min(cs.length, 4)},minmax(0,1fr));max-width:${cs.length > 1 ? 380 : 240}px;margin:0 auto">${cs.map((c, i) => `<a class="tzg float ${i % 2 ? 'd1' : ''}" style="text-decoration:none" href="#dna/${encodeURIComponent(c)}" title="Phân tích chữ ${esc(c)}"><div class="dnastage" style="width:86%">${charSVG(c)}</div></a>`).join('')}</div>
    <div class="legend tiny" style="justify-content:center;color:#fff;margin-top:14px">${['sem', 'pho', 'pic', 'unk'].map(k => `<span><i style="background:${ROLE[k][1]};outline:2px solid #fff"></i>${ROLE[k][0]}</span>`).join('')}</div></div></section>
  <div class="wact" id="wact"></div><div class="row" style="margin-top:6px"><div class="tabs" role="tablist">${tabs.map(([k, t], i) => `<button role="tab" data-t="${k}" class="${i ? '' : 'on'}">${t}</button>`).join('')}</div><span class="sp"></span>
   ${si >= 0 ? `${si > 0 ? `<a class="btn sm" href="#word/${encodeURIComponent(sib[si - 1])}" title="Từ trước">←</a>` : ''}<span class="small muted">${si + 1}/${sib.length}</span>${si < sib.length - 1 ? `<a class="btn sm" href="#word/${encodeURIComponent(sib[si + 1])}" title="Từ sau">→</a>` : ''}` : ''}</div><div id="wtab"></div>`;
  const show = k => { $$('.tabs button', el).forEach(b => b.classList.toggle('on', b.dataset.t === k)); const box = $('#wtab'); box.innerHTML = TAB[k](w); if (TAB[k + 'Bind']) TAB[k + 'Bind'](w, box); };
  $('.tabs', el).onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.t); };
  show('learn'); rightPanelWord(w);
};
const TAB = {
  learn: w => { const conf = DB.conf.filter(k => wordChars(w).some(c => k.set.includes(c)) || k.set.includes(w.w)); const exs = examplesFor(w);
    return `<div class="grid g2"><div class="card"><h3>📖 Ví dụ</h3>${exs.length ? exs.slice(0, 3).map(sentHTML).join('') : '<p class="small muted">Chưa có câu ví dụ cho từ bổ sung này.</p>'}${exs.length > 3 ? `<details><summary class="small">Thêm ${exs.length - 3} câu trong khoá học</summary>${exs.slice(3).map(sentHTML).join('')}</details>` : ''}</div>
    <div class="card"><h3>🧩 Chữ tạo thành từ</h3>${formation(w)}</div>
    <div class="card"><h3>🔗 Kết hợp thường gặp</h3>${w.col.length ? w.col.map(c => `<div class="row" style="margin:8px 0"><span class="hz" style="font-size:22px">${esc(c.zh)}</span><span class="py small">${esc(c.py)}</span><span class="small">— ${esc(c.vi)}</span>${sayBtn(c.zh)}</div>`).join('') : '<p class="small muted">Chưa biên soạn.</p>'}${MW[w.w] ? `<p class="small" style="margin-top:12px">Lượng từ thường dùng: <span class="hz" style="font-size:20px">${esc(MW[w.w])}</span> <span class="tiny muted">(biên soạn)</span></p>` : ''}</div>
    <div class="card"><h3>💡 Ghi nhớ cách dùng</h3>${w.note ? `<div class="note">${esc(w.note)}</div>` : '<p class="small muted">Xem các câu ví dụ để thấy vị trí của từ trong câu.</p>'}${conf.length ? `<h3 style="margin-top:16px">⚠️ Dễ nhầm</h3>${conf.map(k => `<div class="note warn" style="margin:8px 0"><span class="hz" style="font-size:22px">${[...k.set].map(esc).join(' · ')}</span><br><span class="small">${esc(k.note)}</span></div>`).join('')}` : ''}
     <details style="margin-top:12px"><summary class="small">Thông tin trong giáo trình</summary><table style="margin-top:6px"><tbody>${w.occ.map(x => `<tr><th>${x.ls ? `HSK ${x.lv} · Bài ${x.ls}` : 'HSK ' + x.lv}</th><td class="small">${esc(TYPE_VI[x.type])}${x.pos ? ' · ' + esc(x.pos) : ''}${x.gloss ? `<br><span class="tiny muted">Chú giải trong bảng từ: ${esc(x.gloss)}</span>` : ''}${x.inNotes ? '<br><span class="tiny">(ở phần chú thích của bài)</span>' : ''}${x.beyondLevel ? `<br><span class="tiny">Từ vượt cấp — thuộc HSK ${esc(x.beyondLevel)}</span>` : ''}</td></tr>`).join('')}</tbody></table><p class="tiny muted">Nguồn: ${esc(w.src)}. ${w.meaningVi === '' ? 'Nghĩa EN tham chiếu, chưa dịch Việt.' : w.personal ? 'Thông tin có thể do người học bổ sung.' : 'Nghĩa tiếng Việt do người biên soạn dịch.'}</p></details></div></div>`; },
  chars: w => wordChars(w).map((c, i) => { const r = rolesOf(c); return `<div class="card" style="margin-bottom:16px"><div class="dna"><div style="text-align:center"><div class="wstage" style="width:min(260px,70vw)"><div class="tzg ${S.settings.grid === 'mi' ? 'mi' : ''}" id="wwr${i}"></div></div><div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm" data-anim="${i}">▶ Xem cách viết</button><a class="btn sm pri" href="#write/${encodeURIComponent(c)}">✍ Luyện viết</a></div><p class="small muted">${(C[c] && C[c].sc) || '?'} nét · bộ <a href="#radicals/${encodeURIComponent((C[c] || {}).rad || '')}" class="hz">${esc((C[c] || {}).rad || '—')}</a></p></div>
    <div><div class="row"><span class="hz" style="font-size:48px">${esc(c)}</span><div><span class="py">${esc(w.cpy[i] || cpy(c))}</span> · <b>${esc((C[c] && C[c].hv) || '')}</b><div class="small muted">${esc(cvi(c))}</div></div></div>
     ${r.parts.length > 1 ? `<p style="font-size:20px;margin:10px 0"><span class="hz">${esc(c)}</span> = ${r.parts.map(p => `<span class="hz role-${p.role === 'ideo' ? 'sem' : p.role}" style="font-size:24px">${esc(p.ch)}</span>`).join(' + ')} <span class="chip">${esc(((C[c] || {}).ety || {}).typeVi || 'chưa rõ loại')}</span></p><div class="grid">${compTiles(c)}</div>` : '<p class="small muted">Chữ độc thể — không tách thành phần trong dữ liệu nguồn.</p>'}
     <div class="note ai small" style="margin-top:12px"><span class="tag a">Liên tưởng do AI tạo — không phải lịch sử chữ</span><br>${esc((FEAT[c] && FEAT[c].a) || (C[c] && C[c].mn) || '—')}</div>
     <details style="margin-top:12px"><summary class="small">Phân tích đầy đủ 5 lớp & nguồn gốc</summary>${layers(c)}</details>
     <a class="btn sm" style="margin-top:10px" href="#dna/${encodeURIComponent(c)}">Mở trong Phân tích chữ →</a></div></div></div>`; }).join(''),
  charsBind: (w, box) => { const ws_ = wordChars(w).map((c, i) => mkWriter($('#wwr' + i, box), c, { size: 240 })); box.onclick = e => { const b = e.target.closest('[data-anim]'); if (b && ws_[+b.dataset.anim]) ws_[+b.dataset.anim].animateCharacter(); }; if (ws_[0]) setTimeout(() => ws_[0].animateCharacter(), 300); },
  pr: w => `${pronBlock(w)}<div class="card" style="margin-top:16px"><h3>Biến điệu & lưu ý</h3>${sandhiNotes(w).map(x => `<p class="small">• ${x}</p>`).join('') || '<p class="small muted">Không có biến điệu đặc biệt trong từ này.</p>'}<p class="small">Âm thanh dùng giọng tiếng Trung (zh-CN) có sẵn trên thiết bị. Không có giọng? Nghe tại <a href="${mdbg(w.w)}" target="_blank" rel="noopener">MDBG ↗</a>.</p><a class="btn sm" href="#pron/${encodeURIComponent(w.id)}">Ghi âm & tự so sánh →</a></div>`,
  rel: w => { const share = DB.words.filter(o => o.id !== w.id && wordChars(o).some(c => w.w.includes(c))); const ant = relatedSets(w, ANT), syn = relatedSets(w, SYN); const rads = uniq(wordChars(w).map(c => C[c] && C[c].rad).filter(Boolean)); const sameRad = DB.words.filter(o => o.id !== w.id && wordChars(o).some(c => C[c] && rads.includes(C[c].rad))).slice(0, 12);
    const sec = (t, a, n = '') => a.length ? `<div class="card"><h3>${t}</h3>${n ? `<p class="tiny muted">${n}</p>` : ''}<div class="wcards">${a.map(wcard).join('')}</div></div>` : '';
    return `<div class="grid">${sec('Có chung chữ Hán', share)}${sec('Trái nghĩa', ant, 'Cặp do người biên soạn chọn, trong phạm vi khoá học.')}${sec('Gần nghĩa / cần phân biệt', syn, 'Gần nghĩa không có nghĩa là thay thế được trong mọi câu.')}${sec('Chữ cùng bộ thủ', sameRad)}${!share.length && !ant.length && !syn.length && !sameRad.length ? '<div class="empty">Chưa có từ liên quan trong khoá học.</div>' : ''}<a class="btn" href="#graph/${encodeURIComponent(w.id)}">Xem biểu đồ quan hệ →</a></div>`; },
  qz: w => `<div class="card"><div id="wq"></div><p class="tiny muted" style="text-align:center;margin-top:12px">Trả lời đúng tự động chỉ đẩy lịch ôn tối đa 3 ngày — cần ôn lại nhiều lần mới đạt “ghi nhớ ổn định”.</p></div>`,
  qzBind: (w, box) => runQuiz($('#wq', box), ['meaning', 'pinyin', 'recall', 'listen'].map(t => genQ(t, w.id)).filter(Boolean), { title: 'Kiểm tra từ ' + w.w })
};
function formation(w) {
  const cs = wordChars(w);
  if (cs.length === 1) { const c = cs[0]; return `<p>Từ một chữ: <span class="hz" style="font-size:24px">${esc(c)}</span> (${esc((C[c] && C[c].hv) || '')}) — ${esc(cvi(c))}.</p><p class="small"><a href="#dna/${encodeURIComponent(c)}">Xem phân tích cấu tạo →</a></p>`; }
  return `<div class="row" style="gap:6px;align-items:stretch">${cs.map((c, i) => `${i ? '<span style="align-self:center;font-size:22px">+</span>' : ''}<a class="card" style="padding:10px;text-align:center;text-decoration:none;color:inherit" href="#dna/${encodeURIComponent(c)}"><div class="hz" style="font-size:34px">${esc(c)}</div><div class="py small">${esc(w.cpy[i] || cpy(c))}</div><div class="tiny"><b>${esc((C[c] && C[c].hv) || '')}</b></div><div class="tiny muted">${esc(cvi(c))}</div></a>`).join('')}<span style="align-self:center;font-size:22px">→</span><div class="card" style="padding:10px;text-align:center;background:var(--soft)"><div class="hz" style="font-size:34px">${esc(w.w)}</div><div class="small">${esc(w.vi)}</div></div></div>
  <p class="small" style="margin-top:8px">Ghép nghĩa từng chữ giúp đoán nghĩa từ, nhưng nghĩa của từ không phải lúc nào cũng bằng tổng nghĩa các chữ — hãy ghi nhớ cả từ.</p>${w.type === 'supp' && w.note ? `<p class="small">Cách ghép (theo mục 补充 của sách, diễn giải lại): ${esc(w.note)}</p>` : ''}`;
}
function rightPanelWord(w) {
  const r = S.words[w.id]; const lv = level(w.id);
  const acts = sfx => `${r && r.intro ? '<span class="chip jade">✓ Trong lịch ôn</span>' : `<button class="btn sm pri" data-wintro>＋ Thêm vào ôn tập</button>`}<button class="btn sm" data-whard>${r && r.hard ? '★ Bỏ đánh dấu khó' : '☆ Đánh dấu khó'}</button>`;
  $('#right').innerHTML = `<h3>Trạng thái</h3><div class="special"><span class="num"><span class="dot lv${lv}" style="width:16px;height:16px"></span></span><div><b>${LEVELS[lv]}</b><div class="tiny muted">${r && r.intro ? 'Đã đưa vào lịch ôn' : 'Chưa học'}</div></div></div>
  <div class="row" style="margin-top:12px">${acts()}</div>
  ${errCount(w.id) ? `<p class="small" style="color:var(--terra)">${errCount(w.id)} lỗi đã ghi trong <a href="#errors">错题本</a></p>` : ''}
  <details style="margin-top:14px"><summary class="small">Chi tiết 7 kỹ năng</summary><table style="margin-top:6px"><tbody>${Object.entries(SKILLS).map(([k, n]) => { const s = r && r.skills[k]; return `<tr><td class="small">${n}</td><td class="tiny num">${s ? `bước ${s.step} · ${s.due <= Date.now() ? '<b style="color:var(--orange)">đến hạn</b>' : new Date(s.due).toLocaleDateString('vi-VN')}` : '<span class="muted">—</span>'}</td></tr>`; }).join('')}</tbody></table></details>
  <h3>Ghi chú của bạn</h3><textarea id="wnote" placeholder="Mẹo nhớ của riêng bạn…">${esc(S.notes['w:' + w.id] || '')}</textarea>
  <h3>Tra thêm</h3><div class="small"><a href="${mdbg(w.w)}" target="_blank" rel="noopener">MDBG ↗</a></div>`;
  const wa = $('#wact'); if (wa) wa.innerHTML = `<span class="dot lv${lv}"></span><b class="small">${LEVELS[lv]}</b><span class="sp"></span>${acts()}`;
  $$('[data-wintro]').forEach(b => b.onclick = () => { introduce(w.id); toast('Đã thêm vào lịch ôn.'); celebrate(); rightPanelWord(w); });
  $$('[data-whard]').forEach(b => b.onclick = () => { const x = introduce(w.id); x.hard = !x.hard; save(); rightPanelWord(w); toast(x.hard ? 'Đã đánh dấu khó.' : 'Đã bỏ đánh dấu.'); });
  $('#wnote').oninput = e => { S.notes['w:' + w.id] = e.target.value; save(); };
}

// ================= WRITING STUDIO (Hanzi Writer, embedded stroke data) =================
const cssVar = n => { const e = document.createElement('span'); e.style.color = `var(${n})`; e.style.display = 'none'; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c || '#347C65'; };
function mkWriter(el, c, o = {}) {
  if (!el) return null; el.innerHTML = '';
  if (!window.HanziWriter || !STROKES[c]) { el.innerHTML = `<span class="hz" style="font-size:${(o.size || 300) * .7}px;color:var(--ink2)">${esc(c)}</span>`; if (!STROKES[c]) el.insertAdjacentHTML('beforeend', '<span class="tiny muted" style="position:absolute;bottom:4px">Không có dữ liệu nét</span>'); return null; }
  const size = o.size || Math.max(200, Math.min(el.clientWidth || 300, 360));
  const ink = cssVar('--ink'), prim = cssVar('--primary'), outl = cssVar('--border');
  try {
    return HanziWriter.create(el, c, Object.assign({ width: size, height: size, padding: 14, showOutline: true, strokeColor: ink, radicalColor: prim, outlineColor: outl, drawingColor: cssVar('--terra'), highlightColor: cssVar('--gold'), strokeAnimationSpeed: 1, delayBetweenStrokes: 250, renderer: 'svg', charDataLoader: (ch, done) => done(STROKES[ch]), onLoadCharDataError: () => { el.textContent = c; } }, o.hw || {}));
  } catch (e) { console.error(e); el.textContent = c; return null; }
}
ROUTES.write = (el, p) => {
  const pool = uniq(DB.words.flatMap(w => wordChars(w))).filter(c => STROKES[c]);
  let c = p && STROKES[p] ? p : (pool.find(x => !(S.notes['wr:' + x])) || '你');
  crumb([['汉字书写 · Luyện viết', 'write'], [c, null]]);
  const lessonOf = x => { const w = DB.words.find(w => w.lid && w.w.includes(x)); return w ? w.lid : ''; };
  let speed = 1, grid = S.settings.grid, mode = 'watch', writer = null, stroke = 0, perStroke = [];
  const sc = STROKES[c].strokes.length;
  el.innerHTML = `<div class="row"><h1 style="margin:0">汉字书写 <span class="muted" style="font-size:.6em">Writing Studio</span></h1><span class="sp"></span><select id="wrl" style="width:auto">${LESSONS.map(l => `<option value="${l.id}">${lessonLabel(l)} ${esc(l.zh)}</option>`).join('')}</select></div>
  <div class="row" id="wrpool" style="margin:10px 0;gap:6px"></div>
  <div class="dna"><div><div class="seg" id="wrmode" style="margin-bottom:10px"><button data-m="watch" class="on">Xem mẫu</button><button data-m="trace">Tô theo nét mờ</button><button data-m="hint">Viết có gợi ý</button><button data-m="blind">Viết không nhìn</button></div>
    <div class="wstage"><div class="tzg ${grid === 'mi' ? 'mi' : ''}" id="wrbox"></div></div>
    <div class="row" style="justify-content:center;margin-top:12px" id="wrctl"></div>
    <div class="row" style="justify-content:center;margin-top:6px"><div class="seg" id="wrgrid"><button data-g="tian">田字格</button><button data-g="mi">米字格</button></div><label class="small row">Tốc độ <input type="range" id="wrspd" min="0.25" max="3" step="0.25" value="1" style="width:110px"></label></div>
    <p id="wrmsg" class="small" style="text-align:center;min-height:2em"></p></div>
   <div><div class="row" style="align-items:baseline"><span class="hz" style="font-size:56px">${esc(c)}</span><span class="py" style="font-size:20px">${esc(cpy(c))}</span>${sayBtn(c)}<span class="muted">${esc((C[c] && C[c].hv) || '')} · ${esc(cvi(c))}</span></div>
    <div class="card"><b class="small">Thứ tự nét (${sc} nét) — số đánh ở điểm bắt đầu mỗi nét</b><div class="tzg" style="max-width:240px;margin-top:8px"><div class="dnastage" style="width:88%">${charSVG(c, { nums: true, mono: true })}</div></div>
     <div class="row" style="margin-top:10px"><button class="btn sm" id="wrprev">← Nét trước</button><span class="small" id="wrn">Nét 0/${sc}</span><button class="btn sm" id="wrnext">Nét tiếp →</button></div></div>
    <div class="card" style="margin-top:12px"><b class="small">Kết quả từng nét (lần viết gần nhất)</b><div id="wrres" class="small muted">Chọn chế độ “Tô”, “Gợi ý” hoặc “Không nhìn” rồi viết bằng chuột/ngón tay/bút trong ô.</div></div>
    <div class="note small" style="margin-top:12px">Cách chấm: Hanzi Writer so sánh <b>từng nét bạn vẽ</b> với nét chuẩn (hướng, vị trí, hình dạng) theo đúng thứ tự. Đây <b>không phải</b> nhận dạng chữ viết tay tự do — chỉ kiểm tra bạn có viết đúng nét kế tiếp hay không. Nét sai bị bỏ qua và tính là một lỗi.</div>
    <p class="small"><a href="#dna/${encodeURIComponent(c)}">Phân tích cấu tạo ${esc(c)} →</a>${lessonOf(c) ? ` · <a href="#lesson/${lessonOf(c)}">${lessonLabel(LBYID[lessonOf(c)])}</a>` : ''}</p></div></div>`;
  const drawPool = lid => { const l = LBYID[lid]; const cs = uniq(l.words.flatMap(id => wordChars(W[id]))).filter(x => STROKES[x]); $('#wrpool').innerHTML = cs.map(x => `<a class="btn sm" href="#write/${encodeURIComponent(x)}" style="${x === c ? 'border-color:var(--primary);background:var(--soft)' : ''}"><span class="hz" style="font-size:20px">${esc(x)}</span>${S.notes['wr:' + x] ? '<span class="dot lv3" title="Đã viết xong ít nhất 1 lần"></span>' : ''}</a>`).join(''); };
  $('#wrl').value = lessonOf(c) || S.cursor.lesson; drawPool($('#wrl').value); $('#wrl').onchange = e => drawPool(e.target.value);
  const box = $('#wrbox');
  const setup = () => {
    if (writer && writer.cancelQuiz) try { writer.cancelQuiz(); } catch (e) { }
    box.className = 'tzg ' + (grid === 'mi' ? 'mi' : '');
    writer = mkWriter(box, c, { size: Math.min(360, box.clientWidth || 320), hw: { strokeAnimationSpeed: speed, delayBetweenStrokes: 250 / speed, showCharacter: mode === 'watch', showOutline: mode !== 'blind', showHintAfterMisses: mode === 'hint' ? 1 : mode === 'trace' ? 2 : 3, highlightOnComplete: true } });
    $$('#wrgrid button').forEach(b => b.classList.toggle('on', b.dataset.g === grid));
    if (!writer) return;
    if (mode === 'watch') { $('#wrctl').innerHTML = `<button class="btn sm pri" id="wplay">▶ Phát</button><button class="btn sm" id="wpause">⏸ Tạm dừng</button><button class="btn sm" id="wresume">⏯ Tiếp</button><button class="btn sm" id="wloop">🔁 Lặp</button><button class="btn sm" id="wreset">⏮ Về đầu</button>`;
      $('#wplay').onclick = () => writer.animateCharacter(); $('#wpause').onclick = () => writer.pauseAnimation(); $('#wresume').onclick = () => writer.resumeAnimation(); $('#wloop').onclick = () => writer.loopCharacterAnimation(); $('#wreset').onclick = () => { writer.hideCharacter(); stroke = 0; $('#wrn').textContent = `Nét 0/${sc}`; };
      $('#wrmsg').textContent = 'Nhấn ▶ để xem cách viết. Dùng “Nét tiếp” để xem từng nét.'; }
    else { $('#wrctl').innerHTML = `<button class="btn sm" id="wagain">↺ Viết lại</button><button class="btn sm" id="whint">Gợi ý nét kế tiếp</button>`; $('#wagain').onclick = setup; $('#whint').onclick = () => { const n = perStroke.length; if (n < sc) writer.highlightStroke(n); };
      perStroke = []; $('#wrmsg').textContent = mode === 'blind' ? 'Viết toàn bộ chữ từ trí nhớ. Sau 3 lần sai một nét sẽ hiện gợi ý.' : 'Viết từng nét theo đúng thứ tự.';
      writer.quiz({ onMistake: d => { perStroke[d.strokeNum] = d.mistakesOnStroke; $('#wrmsg').innerHTML = `<span style="color:var(--terra)">Nét ${d.strokeNum + 1} chưa đúng (lần sai thứ ${d.mistakesOnStroke}).</span>`; },
        onCorrectStroke: d => { perStroke[d.strokeNum] = d.mistakesOnStroke; $('#wrmsg').innerHTML = `Nét ${d.strokeNum + 1} ✓ — còn ${d.strokesRemaining} nét.`; },
        onComplete: sm => { const bad = perStroke.map((m, i) => ({ i, m: m || 0 })).filter(x => x.m > 0);
          $('#wrres').innerHTML = `<b>Hoàn thành ${esc(sm.character)}</b> — tổng ${sm.totalMistakes} lần sai.<div class="row" style="margin-top:6px">${perStroke.map((m, i) => `<span class="chip ${m ? 'terra' : 'jade'}">Nét ${i + 1}: ${m ? m + ' sai' : '✓'}</span>`).join('')}</div>`;
          S.notes['wr:' + c] = (S.notes['wr:' + c] || 0) + 1; const wid = (C[c] && C[c].words[0]) || null;
          if (wid) rate(wid, 'write', sm.totalMistakes === 0 ? 3 : sm.totalMistakes <= 2 ? 2 : 1, true);
          if (wid && sm.totalMistakes >= 2) logError({ wid, char: c, ex: 'Luyện viết (' + mode + ')', given: bad.map(x => 'nét ' + (x.i + 1)).join(', '), correct: c + ' — ' + sc + ' nét', cat: 'Sai thứ tự / hình dạng nét', explain: 'Các nét sai: ' + bad.map(x => x.i + 1).join(', '), skill: 'write' });
          if (!sm.totalMistakes) celebrate(); $('#wrmsg').innerHTML = sm.totalMistakes ? 'Xong! Xem nét nào còn sai ở bảng bên.' : '<b style="color:var(--primary)">Hoàn hảo — không sai nét nào.</b>'; } });
    }
  };
  $('#wrmode').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; $$('#wrmode button').forEach(x => x.classList.toggle('on', x === b)); setup(); };
  $('#wrgrid').onclick = e => { const b = e.target.closest('button'); if (!b) return; grid = b.dataset.g; S.settings.grid = grid; save(); box.className = 'tzg ' + (grid === 'mi' ? 'mi' : ''); $$('#wrgrid button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#wrspd').onchange = e => { speed = +e.target.value; setup(); };
  const step = d => { if (!writer || mode !== 'watch') { mode = 'watch'; $$('#wrmode button').forEach(x => x.classList.toggle('on', x.dataset.m === 'watch')); setup(); } if (!writer) return; stroke = Math.max(0, Math.min(sc, stroke + d)); writer.showCharacter(); if (stroke > 0) writer.highlightStroke(stroke - 1); $('#wrn').textContent = `Nét ${stroke}/${sc}`; $('#wrmsg').textContent = stroke ? `Nét ${stroke} được tô sáng (xem số ${stroke} ở hình bên).` : ''; };
  $('#wrprev').onclick = () => step(-1); $('#wrnext').onclick = () => step(1);
  setup();
};
// ================= PRONUNCIATION LAB =================
const TONEPATH = { 1: [[0, 5], [1, 5]], 2: [[0, 3], [1, 5]], 3: [[0, 2], [.45, 1], [1, 4]], 4: [[0, 5], [1, 1]] };
function toneChart() {
  const X = x => 70 + x * 120, Y = l => 250 - l * 44; const cols = ['var(--primary)', 'var(--gold)', 'var(--blue)', 'var(--terra)'];
  return `<svg class="tonechart" viewBox="0 0 640 290" role="img" aria-label="Biểu đồ 4 thanh điệu theo thang 5 độ"><g font-family="var(--ui)" font-size="13" fill="var(--ink2)">${[1, 2, 3, 4, 5].map(l => `<line x1="40" x2="620" y1="${Y(l)}" y2="${Y(l)}" stroke="var(--border)"/><text x="16" y="${Y(l) + 4}">${l}</text>`).join('')}</g>
  ${[1, 2, 3, 4].map((t, i) => { const pts = TONEPATH[t].map(([x, l]) => `${X(x) + i * 140},${Y(l)}`).join(' '); return `<polyline points="${pts}" fill="none" stroke="${cols[i]}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><text x="${X(.5) + i * 140}" y="282" text-anchor="middle" font-size="15" fill="var(--ink)" font-family="var(--ui)">Thanh ${t}: ${['55', '35', '214', '51'][i]}</text>`; }).join('')}</svg>`;
}
ROUTES.pron = (el, p) => {
  crumb([['发音练习 · Phát âm', null]]);
  const focus = W[p] || null;
  const tw = t => CORE.filter(w => w.cpy.length === 1 && toneOf(w.cpy[0]) === t).slice(0, 8);
  const pairs = {}; CORE.forEach(w => { if (w.cpy.length === 2) { const k = w.cpy.map(toneOf).join('-'); (pairs[k] = pairs[k] || []).push(w); } });
  const sand = [['你好', '3+3 → 2+3'], ['可以', '3+3 → 2+3'], ['很好', '3+3 → 2+3'], ['不是', '不 + thanh 4 → bú'], ['不客气', '不 + thanh 4 → bú'], ['不买', '不 + thanh 3 → bù'], ['一个', '一 + thanh 4 (个 gốc gè) → yí'], ['一起', '一 + thanh 3 → yì'], ['一点儿', '一 + thanh 3 → yì'], ['谢谢', 'âm tiết lặp → thanh nhẹ'], ['妈妈', 'âm tiết lặp → thanh nhẹ'], ['桌子', 'hậu tố 子 → thanh nhẹ']].filter(([x]) => WBYHZ[x] || [...x].every(c => C[c]));
  el.innerHTML = `<h1>发音练习 <span class="muted" style="font-size:.6em">Pronunciation Lab</span></h1>
  ${focus ? `<div class="card" style="margin-bottom:14px"><div class="row"><span class="hz" style="font-size:44px">${esc(focus.w)}</span><span class="py" style="font-size:22px">${esc(focus.py)}</span>${sayBtn(focus.w)}<a class="btn sm" href="#word/${encodeURIComponent(focus.id)}">Hồ sơ từ</a></div>${pronBlock(focus)}${sandhiNotes(focus).map(x => `<p class="small">• ${x}</p>`).join('')}</div>` : ''}
  <div class="grid g2"><div class="card"><h2>Bốn thanh điệu</h2>${toneChart()}<p class="small">Thang 5 độ (1 = thấp nhất, 5 = cao nhất). Thanh 3 đọc đầy đủ (214) khi đứng một mình hoặc cuối câu; trong lời nói thường chỉ đọc nửa (21).</p>
    ${[1, 2, 3, 4].map(t => `<div class="row" style="margin:6px 0"><b style="width:66px">Thanh ${t}</b>${tw(t).map(w => `<button class="btn sm" data-say="${esc(w.w)}"><span class="hz">${esc(w.w)}</span> <span class="py tiny">${esc(w.py)}</span></button>`).join('')}</div>`).join('')}
    <p class="tiny muted">Ví dụ lấy từ từ vựng của khoá học.</p></div>
   <div class="card"><h2>Biến điệu (变调) & thanh nhẹ</h2><table><thead><tr><th>Từ</th><th>Quy tắc</th><th></th></tr></thead><tbody>${sand.map(([x, r]) => `<tr><td class="hz" style="font-size:22px">${WBYHZ[x] ? wLink(WBYHZ[x][0]) : esc(x)}</td><td class="small">${esc(r)}</td><td>${sayBtn(x)}</td></tr>`).join('')}</tbody></table>
    <ul class="small"><li><b>3 + 3</b>: thanh 3 đầu → thanh 2 (你好 ní hǎo).</li><li><b>一</b>: trước thanh 4 → yí; trước thanh 1/2/3 → yì; một mình/đếm/số thứ tự → yī.</li><li><b>不</b>: trước thanh 4 → bú; còn lại bù.</li><li><b>Thanh nhẹ</b>: trợ từ (的, 了, 吗, 呢), hậu tố (子), âm tiết lặp (妈妈) — ngắn và nhẹ.</li></ul>
    <p class="tiny muted">Giáo trình HSK 1 ghi pinyin theo thanh gốc; trong phần pinyin câu ví dụ của app, 一 và 不 đã được ghi theo biến điệu thực tế.</p></div></div>
  <div class="card" style="margin-top:14px"><h2>Luyện cặp thanh điệu</h2><p class="small">Chọn một tổ hợp, nghe và đoán thanh — hoặc làm <a href="#practice/tone">Tone Challenge</a>.</p><div class="row" id="pairs">${Object.keys(pairs).sort().map(k => `<button class="btn sm" data-k="${k}">${k.replace(/5/g, 'nhẹ')}</button>`).join('')}</div><div id="pairw" class="row" style="margin-top:10px"></div></div>
  <div class="card" style="margin-top:14px"><h2>Ghi âm & tự so sánh</h2>
   <p class="small">Ghi âm giọng bạn rồi nghe lại cạnh giọng mẫu. <b>Ứng dụng không chấm điểm phát âm</b> — không có công nghệ chấm điểm đáng tin cậy chạy offline trong trình duyệt. Bản ghi chỉ nằm trong bộ nhớ trang này, <b>không lưu và không gửi đi đâu</b>; tải lại trang là mất.</p>
   <div class="row"><input type="text" id="rtxt" value="${esc(focus ? focus.w : '你好')}" style="width:200px" aria-label="Câu luyện"><button class="btn" id="rmodel">🔊 Mẫu</button><button class="btn pri" id="rrec">● Ghi âm</button><button class="btn" id="rstop" disabled>■ Dừng</button><label class="btn ghost">Hoặc chọn tệp âm thanh<input type="file" accept="audio/*" id="rfile" hidden></label></div>
   <div id="rout" style="margin-top:10px"></div>
   <details class="small" style="margin-top:10px"><summary>Tự đánh giá</summary><p>Nghe lần lượt mẫu và bản ghi, tự kiểm tra: ☐ Đúng thanh điệu từng âm tiết ☐ Biến điệu 3+3 / 一 / 不 ☐ Thanh mẫu zh/ch/sh/r vs z/c/s ☐ Vận mẫu ü, -n / -ng ☐ Thanh nhẹ ngắn.</p></details></div>
  <div class="card" style="margin-top:14px"><h2>Không nghe được âm thanh?</h2><p class="small">Âm thanh dùng Web Speech API với giọng <b>zh-CN</b> cài trên thiết bị (${VOICES.length ? `tìm thấy ${VOICES.length} giọng: ${esc(VOICES.slice(0, 3).map(v => v.name).join(', '))}` : 'hiện <b>không tìm thấy giọng tiếng Trung</b>'}). Windows: Cài đặt → Thời gian & ngôn ngữ → Giọng nói → thêm “Chinese (Simplified)”. macOS/iOS: Cài đặt → Trợ năng → Nội dung được đọc → Giọng → Tiếng Trung. Android: cài gói giọng Google TTS tiếng Trung. Hoặc nghe tại <a href="https://www.mdbg.net" target="_blank" rel="noopener">MDBG ↗</a>.</p></div>`;
  $('#pairs').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#pairw').innerHTML = pairs[b.dataset.k].slice(0, 14).map(w => `<button class="btn sm" data-say="${esc(w.w)}"><span class="hz">${esc(w.w)}</span> <span class="py tiny">${esc(w.py)}</span></button>`).join(''); };
  $('#rmodel').onclick = () => speak($('#rtxt').value);
  let rec, chunks = [], stream;
  const showAudio = (url, label) => { $('#rout').insertAdjacentHTML('afterbegin', `<div class="row" style="margin:6px 0"><span class="small" style="width:150px">${esc(label)}</span><audio controls src="${url}"></audio><button class="btn sm" data-say="${esc($('#rtxt').value)}">So với mẫu</button></div>`); };
  $('#rrec').onclick = async () => {
    if (!navigator.mediaDevices || !window.MediaRecorder) { toast('Trình duyệt không hỗ trợ ghi âm — hãy chọn tệp âm thanh.'); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { toast('Không truy cập được micro (bị từ chối hoặc không có). Bạn có thể chọn tệp âm thanh thay thế.'); return; }
    chunks = []; rec = new MediaRecorder(stream); rec.ondataavailable = e => chunks.push(e.data);
    rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); showAudio(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })), 'Bản ghi ' + new Date().toLocaleTimeString('vi-VN')); $('#rrec').disabled = false; $('#rstop').disabled = true; };
    rec.start(); $('#rrec').disabled = true; $('#rstop').disabled = false; toast('Đang ghi âm…');
  };
  $('#rstop').onclick = () => rec && rec.state !== 'inactive' && rec.stop();
  $('#rfile').onchange = e => { const f = e.target.files[0]; if (f) showAudio(URL.createObjectURL(f), f.name); };
};
// ================= WORD RELATIONSHIP GRAPH =================
const REL = { char: ['Chung chữ Hán', 'var(--primary)'], rad: ['Chung bộ thủ', 'var(--blue)'], ant: ['Trái nghĩa', 'var(--terra)'], syn: ['Gần nghĩa', 'var(--gold)'], conf: ['Dễ nhầm', 'var(--orange)'], lesson: ['Cùng bài', 'var(--grey)'] };
ROUTES.graph = (el, p) => {
  const w = W[p] || (WBYHZ[p] || [])[0] || W['好_hǎo'] || CORE[0]; crumb([['词汇关系图 · Quan hệ từ', null], [w.w, null]]);
  const on = Object.fromEntries(Object.keys(REL).map(k => [k, k !== 'lesson' && k !== 'rad']));
  el.innerHTML = `<div class="row"><h1 style="margin:0">词汇关系图 <span class="muted" style="font-size:.6em">Word Graph</span></h1><span class="sp"></span><input id="gq" type="text" placeholder="Nhập từ, vd 学生" style="width:170px"><button class="btn sm" id="ggo">Vẽ</button></div>
  <div class="row" style="margin:10px 0" id="gf">${Object.entries(REL).map(([k, [n, c]]) => `<label class="chip" style="cursor:pointer"><input type="checkbox" data-k="${k}" ${on[k] ? 'checked' : ''}><i style="width:14px;height:4px;background:${c};display:inline-block"></i>${n}</label>`).join('')}</div>
  <svg class="graph" id="gsvg" role="img" aria-label="Biểu đồ quan hệ của từ ${esc(w.w)}"></svg><p class="small muted">Nhấn một nút để vẽ lại biểu đồ quanh từ đó; mở hồ sơ từ ở bảng bên dưới (hoặc chọn nút bằng Tab rồi nhấn Enter). Kéo để di chuyển nút. Mỗi loại quan hệ có màu và nhãn riêng — không gộp chung.</p><div id="glist"></div>`;
  const build = () => {
    const edges = [], add = (o, k, why) => { if (o && o.id !== w.id && !edges.some(e => e.o.id === o.id && e.k === k)) edges.push({ o, k, why }); };
    if (on.char) DB.words.forEach(o => { const sh = wordChars(o).filter(c => w.w.includes(c)); if (sh.length) add(o, 'char', sh.join('')); });
    if (on.ant) relatedSets(w, ANT).forEach(o => add(o, 'ant', ''));
    if (on.syn) relatedSets(w, SYN).forEach(o => add(o, 'syn', ''));
    if (on.conf) DB.conf.forEach(k => { if (wordChars(w).some(c => k.set.includes(c))) [...k.set].forEach(c => (WBYHZ[c] || []).forEach(o => add(o, 'conf', k.set))); });
    if (on.rad) { const rads = wordChars(w).map(c => C[c] && C[c].rad).filter(Boolean); DB.words.filter(o => wordChars(o).some(c => C[c] && rads.includes(C[c].rad))).slice(0, 14).forEach(o => add(o, 'rad', '')); }
    if (on.lesson && w.lid) LBYID[w.lid].words.forEach(id => add(W[id], 'lesson', ''));
    return edges.slice(0, 40);
  };
  const svg = $('#gsvg');
  const draw = () => {
    const edges = build(); const Wd = svg.clientWidth || 800, H = svg.clientHeight || 560; svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`);
    const N = [{ o: w, x: Wd / 2, y: H / 2, fx: 1 }].concat(edges.map((e, i) => { const a = i / edges.length * Math.PI * 2; const r = Math.min(Wd, H) * .36; return { o: e.o, e, x: Wd / 2 + Math.cos(a) * r, y: H / 2 + Math.sin(a) * r }; }));
    for (let it = 0; it < 160; it++) { for (const a of N) for (const b of N) if (a !== b) { let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1; if (d < 90) { const f = (90 - d) / d * .25; if (!a.fx) { a.x += dx * f; a.y += dy * f; } } } N.forEach(n => { if (n.fx) return; n.x = Math.max(40, Math.min(Wd - 40, n.x)); n.y = Math.max(40, Math.min(H - 40, n.y)); }); }
    const c0 = N[0];
    svg.innerHTML = N.slice(1).map(n => `<line x1="${c0.x}" y1="${c0.y}" x2="${n.x}" y2="${n.y}" stroke="${REL[n.e.k][1]}" stroke-width="2.5" ${n.e.k === 'conf' ? 'stroke-dasharray="6 4"' : n.e.k === 'ant' ? 'stroke-dasharray="2 4"' : ''}><title>${REL[n.e.k][0]}${n.e.why ? ': ' + esc(n.e.why) : ''}</title></line>`).join('')
      + N.map((n, i) => `<g class="gn" data-i="${i}" transform="translate(${n.x},${n.y})" style="cursor:pointer" tabindex="0"><circle r="${i ? 28 : 40}" fill="var(--surface)" stroke="${i ? REL[n.e.k][1] : 'var(--jade-dark)'}" stroke-width="${i ? 2 : 4}"/><text text-anchor="middle" y="${i ? 7 : 10}" font-size="${i ? (n.o.w.length > 2 ? 14 : 19) : 26}" fill="var(--ink)">${esc(n.o.w)}</text><text text-anchor="middle" y="${i ? 44 : 58}" font-size="11" fill="var(--ink2)" style="font-family:var(--ui)">${esc(n.o.py)}</text><title>${esc(n.o.w)} ${esc(n.o.py)} — ${esc(n.o.vi)}${i ? ' · ' + REL[n.e.k][0] : ''}</title></g>`).join('');
    $('#glist').innerHTML = `<div class="card scroll" style="margin-top:12px"><table><thead><tr><th>Từ</th><th>Quan hệ</th><th>Ghi chú</th></tr></thead><tbody>${edges.map(e => `<tr><td class="hz" style="font-size:20px">${wLink(e.o)}</td><td><span class="chip" style="border-color:${REL[e.k][1]}">${REL[e.k][0]}</span></td><td class="small">${esc(e.o.vi)}${e.why ? ' · ' + esc(e.why) : ''}</td></tr>`).join('') || '<tr><td colspan=3 class="muted">Không có quan hệ nào với bộ lọc hiện tại.</td></tr>'}</tbody></table></div>`;
    let drag = null, moved = false;
    svg.onpointerdown = e => { const g = e.target.closest('.gn'); if (!g) return; drag = { g, n: N[+g.dataset.i] }; moved = false; svg.setPointerCapture(e.pointerId); };
    svg.onpointermove = e => { if (!drag) return; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(svg.getScreenCTM().inverse()); drag.n.x = q.x; drag.n.y = q.y; drag.g.setAttribute('transform', `translate(${q.x},${q.y})`); moved = true; const i = +drag.g.dataset.i; if (i) { const ln = svg.querySelectorAll('line')[i - 1]; ln.setAttribute('x2', q.x); ln.setAttribute('y2', q.y); } };
    svg.onpointerup = () => { if (drag && !moved) { const n = drag.n; if (n.o.id !== w.id) go('graph', n.o.id); } drag = null; };
    svg.ondblclick = e => { const g = e.target.closest('.gn'); if (g) go('word', N[+g.dataset.i].o.id); };
    svg.onkeydown = e => { const g = e.target.closest('.gn'); if (g && e.key === 'Enter') go('word', N[+g.dataset.i].o.id); };
  };
  $('#gf').onchange = e => { on[e.target.dataset.k] = e.target.checked; draw(); };
  $('#ggo').onclick = () => { const q = $('#gq').value.trim(); const r = searchAll(q)[0]; if (r) go('graph', r.id); else toast('Không tìm thấy từ.'); };
  $('#gq').onkeydown = e => { if (e.key === 'Enter') $('#ggo').click(); };
  requestAnimationFrame(draw);
};

// ================= QUESTION GENERATORS (12 exercise types + basic MCQ) =================
const EXTYPES = {
  builder: ['Character Builder', 'Ghép thành phần thành chữ', 'struct'], detective: ['Character Detective', 'Tìm thành phần biểu nghĩa / biểu âm', 'struct'],
  missing: ['Missing Component', 'Điền thành phần còn thiếu', 'struct'], match: ['Word Matching', 'Nối từ với nghĩa', 'meaning'],
  tone: ['Tone Challenge', 'Chọn thanh điệu đúng', 'pinyin'], listen: ['Listening', 'Nghe và chọn từ', 'listen'],
  order: ['Sentence Builder', 'Sắp xếp câu', 'usage'], fill: ['Fill in the Blank', 'Điền từ vào câu', 'usage'],
  confuse: ['Confusing Characters', 'Phân biệt chữ dễ nhầm', 'recog'], recall: ['Việt → Trung', 'Nhớ lại từ tiếng Trung', 'meaning'],
  explain: ['Explain the Character', 'Tự giải thích cấu tạo chữ', 'struct'], mini: ['Mini Test', 'Bài kiểm tra trộn 10 câu', 'recog']
};
const BASICQ = { meaning: 'recog', pinyin: 'pinyin' };
function distract(w, n, key = 'vi', pool) {
  pool = pool || DB.words.filter(o => o.id !== w.id && o.w !== w.w && o[key] !== w[key]);
  const near = pool.filter(o => o.lv === w.lv && Math.abs((o.ls || 0) - (w.ls || 0)) <= 3 && o.w.length === w.w.length);
  return uniq(pick(near.length >= n ? near : pool, n * 2).map(o => o)).filter((o, i, a) => a.findIndex(x => x[key] === o[key]) === i).slice(0, n);
}
const hzOpt = o => `<span class="hz">${esc(o.w)}</span>`;
function compChoices(parts, n) { const have = parts.map(p => p.ch); return shuffle(have.concat(pick(Object.keys(CV).filter(x => !have.includes(x)), n))); }
function genQ(type, wid) {
  const w = W[wid]; if (!w) return null; const cs = wordChars(w);
  const mcq = (o) => Object.assign({ kind: 'mcq', type, wid, skill: EXTYPES[type] ? EXTYPES[type][2] : BASICQ[type] || 'recog' }, o);
  switch (type) {
    case 'meaning': { const ds = distract(w, 3); return mcq({ prompt: `<div class="hz" style="font-size:64px">${esc(w.w)}</div><p class="muted">Từ này nghĩa là gì?</p>`, options: shuffle([w, ...ds]).map(o => ({ html: esc(o.vi), ok: o.id === w.id, w: o })), cat: 'Nhầm nghĩa', skill: 'recog' }); }
    case 'pinyin': { const ds = distract(w, 3, 'py'); const fake = cs.length === 1 && ds.length < 3 ? [] : []; return mcq({ prompt: `<div class="hz" style="font-size:64px">${esc(w.w)}</div><p class="muted">Pinyin đúng là?</p>`, options: shuffle([w, ...ds, ...fake]).map(o => ({ html: `<span class="py" style="font-size:20px">${esc(o.py)}</span>`, ok: o.py === w.py, w: o })), cat: 'Nhầm pinyin / thanh điệu', skill: 'pinyin' }); }
    case 'listen': { const ds = distract(w, 3, 'w'); return mcq({ say: w.w, prompt: `<button class="btn pri" data-say="${esc(w.w)}">🔊 Nghe lại</button> <button class="btn sm ghost" data-say="${esc(w.w)}" data-rate="0.5">Chậm</button><p class="muted">Bạn nghe thấy từ nào?</p><p class="tiny muted">Cần giọng tiếng Trung trên thiết bị — nếu không nghe được, xem hướng dẫn ở Phát âm.</p>`, options: shuffle([w, ...ds]).map(o => ({ html: hzOpt(o), ok: o.id === w.id, w: o })), cat: 'Nghe nhầm' }); }
    case 'recall': return { kind: 'input', type, wid, skill: 'meaning', prompt: `<p style="font-size:22px"><b>${esc(w.vi)}</b></p><p class="muted">Viết từ tiếng Trung (gõ chữ Hán bằng bộ gõ, hoặc pinyin — dấu thanh không bắt buộc).</p>${w.lid ? `<p class="tiny muted">${lessonLabel(LBYID[w.lid])}</p>` : ''}`, check: v => { v = v.trim(); return v === w.w || (plain(v) && plain(v) === plain(w.py)); }, answer: `<span class="hz">${esc(w.w)}</span> <span class="py">${esc(w.py)}</span>`, cat: 'Không nhớ ra từ', toneWarn: v => /[1-4āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(v) ? '' : 'Bạn chưa ghi thanh điệu — hãy kiểm tra lại dấu: ' + w.py };
    case 'tone': { if(!w.cpy.length)return null;const right = w.cpy.map(toneOf); const fakes = []; for (let k = 0; fakes.length < 3 && k < 40; k++) { const f = right.map(t => Math.random() < .6 ? t : 1 + Math.floor(Math.random() * 4)); const key = f.join('-'); if (key !== right.join('-') && !fakes.includes(key)) fakes.push(key); } const lab = k => k.split('-').map(t => t == 5 ? 'nhẹ' : t).join(' – ');
      return mcq({ prompt: `<div class="hz" style="font-size:56px">${esc(w.w)}</div><p class="py" style="font-size:20px">${esc(plain(w.py))}</p><button class="btn sm" data-say="${esc(w.w)}">🔊 Nghe</button><p class="muted">Thanh điệu của từng âm tiết (theo pinyin gốc)?</p>`, options: shuffle([right.join('-'), ...fakes]).map(k => ({ html: 'Thanh ' + lab(k), ok: k === right.join('-') })), cat: 'Nhầm pinyin / thanh điệu', explain: `${esc(w.py)} = ${lab(right.join('-'))}` }); }
    case 'fill': { const ex = w.ex; const i = ex.t.indexOf(w.w); if (i < 0) return null; const ds = distract(w, 3, 'w', CORE.filter(o => o.id !== w.id && o.w !== w.w && o.pos === w.pos)); if (ds.length < 2) return null;
      return mcq({ prompt: `<div class="sent">${ex.t.map((t, k) => k === i ? '<span class="tok" style="min-width:60px;display:inline-block">＿＿</span>' : esc(t)).join('')}</div><p class="tr">${esc(w.exvi)}</p><p class="muted">Chọn từ thích hợp.</p>`, options: shuffle([w, ...ds]).map(o => ({ html: hzOpt(o) + ` <span class="py tiny">${esc(o.py)}</span>`, ok: o.w === w.w, w: o })), cat: 'Dùng sai từ trong câu', skill: 'usage' }); }
    case 'order': { const ex = w.ex; const toks = ex.t.filter(t => isHz(t)); if (toks.length < 3) return null; return { kind: 'order', type, wid, skill: 'usage', toks: ex.t.filter(t => !/^[。！？，,.!?]$/.test(t)), end: ex.t[ex.t.length - 1], vi: w.exvi, prompt: `<p>Sắp xếp thành câu: <b>${esc(w.exvi)}</b></p>`, answer: ex.t.join(''), cat: 'Sai trật tự câu' }; }
    case 'confuse': { const sets = DB.conf.filter(k => cs.some(c => k.set.includes(c)) && k.kind !== 'meaning'); if (!sets.length) return null; const k = sets[0]; const c = cs.find(x => k.set.includes(x)); const opts = [...k.set].filter(isHz);
      return mcq({ prompt: `<p>Từ <b>${esc(w.vi)}</b> (<span class="py">${esc(w.py)}</span>) viết là:</p><div class="sent">${cs.map(x => x === c ? '<span class="tok">？</span>' : esc(x)).join('')}</div>`, options: shuffle(opts).map(x => ({ html: `<span class="hz">${esc(x)}</span>`, ok: x === c })), cat: 'Nhầm chữ gần giống', explain: esc(k.note), confWith: k.set, skill: 'recog' }); }
    default: return charQ(type, w);
  }
}
function charQ(type, w) {
  const cs = wordChars(w).filter(c => C[c] && C[c].tree && STROKES[c]);
  const c = cs.find(x => rolesOf(x).parts.length >= 2); if (!c) return null; const { parts, op } = rolesOf(c);
  const base = { type, wid: w.id, skill: 'struct', char: c, cat: 'Nhầm bộ thủ / thành phần' };
  if (type === 'builder') return Object.assign(base, { kind: 'build', need: parts.map(p => p.ch), pool: compChoices(parts, 4), prompt: `<p>Ghép chữ có nghĩa <b>${esc(cvi(c))}</b> (<span class="py">${esc(cpy(c))}</span>), trong từ <span class="hz">${esc(w.w)}</span>.</p><p class="tiny muted">Cấu trúc ${esc(STRUCTNAME[op] || '')} — chọn thành phần theo thứ tự trên→dưới / trái→phải / ngoài→trong.</p>` });
  if (type === 'missing') { const k = Math.floor(Math.random() * parts.length); const svg = charSVG(c).replace(`data-k="${k}" style="`, `data-k="${k}" style="opacity:0;`); return Object.assign(base, { kind: 'mcq', prompt: `<div class="tzg" style="width:200px;margin:auto"><div class="dnastage" style="width:88%">${svg}</div></div><p>Chữ <b>${esc(cvi(c))}</b> (<span class="py">${esc(cpy(c))}</span>) còn thiếu thành phần nào?</p>`, options: shuffle([parts[k].ch, ...pick(Object.keys(CV).filter(x => !parts.some(p => p.ch === x)), 3)]).map(x => ({ html: `<span class="hz">${esc(x)}</span> <span class="tiny muted">${esc(CV[x] ? CV[x].name : '')}</span>`, ok: x === parts[k].ch })), explain: `${esc(c)} = ${parts.map(p => esc(p.ch)).join(' + ')}` }); }
  if (type === 'detective') { const pc = cs.map(x => [x, rolesOf(x)]).find(([x, r]) => r.parts.some(p => p.role === 'sem') && r.parts.some(p => p.role === 'pho')); if (!pc) return null; const [ch, r] = pc; const want = Math.random() < .5 ? 'sem' : 'pho'; const right = r.parts.find(p => p.role === want);
    return Object.assign(base, { char: ch, kind: 'mcq', prompt: `<div class="hz" style="font-size:72px">${esc(ch)}</div><p class="py">${esc(cpy(ch))} · ${esc(cvi(ch))}</p><p>Thành phần nào là <b>${want === 'sem' ? 'biểu nghĩa (gợi nghĩa)' : 'biểu âm (gợi cách đọc)'}</b>?</p><p class="tiny muted">Theo phân tích hình thanh của Make Me a Hanzi.</p>`, options: shuffle(r.parts.map(p => p.ch).concat(pick(Object.keys(CV).filter(x => !r.parts.some(p => p.ch === x)), 1))).map(x => ({ html: `<span class="hz">${esc(x)}</span>`, ok: x === right.ch })), explain: r.parts.map(p => `${esc(p.ch)}: ${ROLE[p.role][0]}`).join(' · ') }); }
  if (type === 'explain') return Object.assign(base, { kind: 'self', prompt: `<div class="hz" style="font-size:72px">${esc(c)}</div><p>Hãy tự giải thích: chữ <span class="hz">${esc(c)}</span> gồm những thành phần nào, mỗi phần có chức năng gì, và liên hệ thế nào với nghĩa <b>${esc(cvi(c))}</b>?</p>`, model: `${esc(c)} (${esc(cpy(c))}, ${esc((C[c] || {}).hv || '')}) — cấu trúc ${esc(STRUCTNAME[op] || '')}: ${parts.map(p => `<span class="hz">${esc(p.ch)}</span> (${ROLE[p.role][0].toLowerCase()}${cvi(p.ch) ? ', ' + esc(cvi(p.ch)) : ''})`).join(' + ')}. Loại chữ theo MMAH: ${esc(((C[c] || {}).ety || {}).typeVi || 'chưa có dữ liệu')}.`, checklist: ['Nêu đúng số lượng và vị trí thành phần', 'Gọi đúng tên thành phần / bộ thủ', 'Nói đúng thành phần nào gợi nghĩa, thành phần nào gợi âm (nếu có)', 'Liên hệ được với nghĩa của chữ', 'Không nhầm liên tưởng (mẹo nhớ) với nguồn gốc lịch sử'] });
  return null;
}
// ================= QUIZ RUNNER =================
function runQuiz(box, qs, opt = {}) {
  qs = qs.filter(Boolean); if (!qs.length) { box.innerHTML = '<div class="empty">Không tạo được câu hỏi cho lựa chọn này — hãy chọn phạm vi khác.</div>'; return; }
  let i = 0, score = 0, t0 = Date.now(); const res = [];
  const end = () => { const pct = Math.round(score / qs.length * 100); if (opt.test) { S.tests.push({ t: Date.now(), name: opt.title, n: qs.length, score, scope: opt.scope || '' }); save(); }
    box.innerHTML = `<div class="q" style="text-align:center"><h2>${esc(opt.title || 'Hoàn thành')}</h2>${ring(pct, 'Điểm')}<p><b>${score}/${qs.length}</b> câu đúng · ${Math.round((Date.now() - t0) / 1000)} giây</p>${res.filter(r => !r.ok).length ? `<h3>Cần xem lại</h3><div class="wcards" style="text-align:left">${uniq(res.filter(r => !r.ok).map(r => r.wid)).map(id => wcard(W[id])).join('')}</div>` : '<p>Không sai câu nào. Từ vẫn sẽ được ôn lại theo lịch để chắc chắn ghi nhớ lâu.</p>'}<div class="row" style="justify-content:center;margin-top:14px">${opt.again ? '<button class="btn pri" id="qagain">Làm lại bộ mới</button>' : ''}<a class="btn" href="#errors">Mở 错题本</a></div></div>`;
    if (opt.again) $('#qagain', box).onclick = opt.again; if (opt.onEnd) opt.onEnd(score, qs.length); };
  const record = (q, ok, given, correct) => { res.push({ wid: q.wid, ok }); if (ok) { score++; celebrate(); }
    if (q.kind !== 'self') rate(q.wid, q.skill, ok ? 3 : 1, true);
    if (!ok) logError({ wid: q.wid, char: q.char || '', ex: (EXTYPES[q.type] || [q.type === 'meaning' ? 'Chọn nghĩa' : q.type === 'pinyin' ? 'Chọn pinyin' : q.type])[0], given, correct, cat: q.cat, explain: q.explain || '', skill: q.skill, confWith: q.confWith }); };
  const next = () => { i++; if (i >= qs.length || (opt.until && Date.now() > opt.until)) end(); else show(); };
  const fb = (ok, html) => `<div class="fb ${ok ? 'ok' : 'bad'}" role="status"><b>${ok ? 'Đúng!' : 'Chưa đúng.'}</b> ${html || ''}</div><div class="row" style="justify-content:flex-end;margin-top:10px"><a class="btn sm ghost" href="#word/${encodeURIComponent(qs[i].wid)}" target="_self">Xem hồ sơ từ</a><button class="btn pri" id="qnext">Tiếp (Enter)</button></div>`;
  const show = () => {
    const q = qs[i]; const w = W[q.wid];
    box.innerHTML = `<div class="q"><div class="row small muted"><span>${esc((EXTYPES[q.type] || [q.type === 'meaning' ? 'Nghĩa' : q.type === 'pinyin' ? 'Pinyin' : q.type])[0])}</span><span class="sp"></span><span>Câu ${i + 1}/${qs.length}</span>${opt.until ? `<span id="qtime"></span>` : ''}</div><div class="bar" style="margin:6px 0 16px"><i style="width:${i / qs.length * 100}%"></i></div><div style="text-align:center">${q.prompt}</div><div id="qbody"></div><div id="qfb"></div></div>`;
    const body = $('#qbody', box), fbx = $('#qfb', box); const done = (ok, given, correct, extra) => { record(q, ok, given, correct); fbx.innerHTML = fb(ok, (ok ? '' : `Đáp án: ${correct}. `) + (q.explain ? `<br><span class="small">${q.explain}</span>` : '') + (extra || '') + (!ok ? `<br><span class="small">${esc(w.w)} <span class="py">${esc(w.py)}</span> — ${esc(w.vi)}</span>` : '')); $('#qnext', box).onclick = next; $('#qnext', box).focus(); };
    if (q.say) speak(q.say);
    if (q.kind === 'mcq') { body.innerHTML = `<div class="opts">${q.options.map((o, k) => `<button class="opt" data-k="${k}"><span class="kbd">${k + 1}</span> ${o.html}</button>`).join('')}</div>`;
      body.onclick = e => { const b = e.target.closest('.opt'); if (!b || body.dataset.done) return; body.dataset.done = 1; const o = q.options[+b.dataset.k]; const right = q.options.find(x => x.ok); $$('.opt', body).forEach((x, k) => { if (q.options[k].ok) x.classList.add('ok'); }); if (!o.ok) b.classList.add('bad'); done(o.ok, b.textContent.trim().slice(1).trim(), right.html.replace(/<[^>]+>/g, ' ').trim()); }; }
    else if (q.kind === 'input') { body.innerHTML = `<div class="row" style="justify-content:center;margin-top:12px"><input type="text" id="qin" style="max-width:280px" autocomplete="off" aria-label="Câu trả lời"><button class="btn pri" id="qok">Kiểm tra</button><button class="btn ghost" id="qskip">Không nhớ</button></div>`; $('#qin', box).focus();
      const chk = skip => { if (body.dataset.done) return; body.dataset.done = 1; const v = skip ? '' : $('#qin', box).value; const ok = !skip && q.check(v); done(ok, v || '(bỏ qua)', q.answer, ok && q.toneWarn && /^[a-z\s]+$/i.test(v) ? `<br><span class="small">${esc(q.toneWarn(v))}</span>` : ''); };
      $('#qok', box).onclick = () => chk(false); $('#qskip', box).onclick = () => chk(true); $('#qin', box).onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); chk(false); } }; }
    else if (q.kind === 'order') { let got = []; const pool = shuffle(q.toks.map((t, k) => ({ t, k })));
      const paint = () => { body.innerHTML = `<div class="tokens sent" id="qline" aria-label="Câu của bạn">${got.map((g, k) => `<button class="tok" data-r="${k}">${esc(g.t)}</button>`).join('')}<span>${esc(q.end)}</span></div><div class="row" style="margin-top:10px;justify-content:center">${pool.map((p, k) => `<button class="tok ${got.includes(p) ? 'used' : ''}" data-p="${k}">${esc(p.t)}</button>`).join('')}</div><div class="row" style="justify-content:center;margin-top:10px"><button class="btn pri" id="qok" ${got.length < q.toks.length ? 'disabled' : ''}>Kiểm tra</button><button class="btn ghost" id="qclr">Xoá</button></div>`;
        $('#qclr', box).onclick = () => { got = []; paint(); }; $('#qok', box).onclick = () => { const s = got.map(g => g.t).join('') + q.end; const ok = s === q.answer; body.querySelectorAll('button').forEach(b => b.disabled = true); done(ok, s, q.answer); }; };
      body.onclick = e => { const b = e.target.closest('button'); if (!b || body.dataset.done) return; if (b.dataset.p != null) { got.push(pool[+b.dataset.p]); paint(); } else if (b.dataset.r != null) { got.splice(+b.dataset.r, 1); paint(); } }; paint(); }
    else if (q.kind === 'build') { let got = []; const stage = document.createElement('div');
      body.innerHTML = `<div class="tzg" style="width:200px;margin:10px auto"><div class="dnastage" style="width:88%" id="qst">${charSVG(q.char, { explode: true, sub: -1 })}</div></div><div class="row" style="justify-content:center">${q.pool.map(x => `<button class="tok" data-x="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
      body.onclick = e => { const b = e.target.closest('button[data-x]'); if (!b || body.dataset.done) return; const x = b.dataset.x; if (x === q.need[got.length]) { got.push(x); b.classList.add('used'); $$('#qst g.comp', box).forEach((g, k) => g.style.opacity = k < got.length ? 1 : .15); if (got.length === q.need.length) { body.dataset.done = 1; $('#qst', box).innerHTML = charSVG(q.char); done(true, got.join('+'), q.need.join(' + '), ` <span class="hz" style="font-size:26px">${esc(q.need.join(' + '))} → ${esc(q.char)}</span>`); } } else { body.dataset.done = 1; done(false, x, q.need.join(' + ')); } }; }
    else if (q.kind === 'self') { body.innerHTML = `<textarea id="qtxt" placeholder="Viết lời giải thích của bạn…" style="margin-top:12px"></textarea><div class="row" style="justify-content:center;margin-top:8px"><button class="btn pri" id="qshow">Xem đáp án mẫu</button></div>`;
      $('#qshow', box).onclick = () => { body.innerHTML += `<div class="card" style="margin-top:12px;text-align:left"><span class="tag v">Đáp án mẫu (từ dữ liệu MMAH + biên soạn)</span><p>${q.model}</p><b class="small">Tự kiểm tra bài của bạn:</b>${q.checklist.map((c, k) => `<label class="row small" style="margin:4px 0"><input type="checkbox" data-c="${k}"> ${esc(c)}</label>`).join('')}<p class="tiny muted">Không có chấm điểm tự động bằng AI — bạn tự đối chiếu.</p><div class="row"><button class="btn pri" id="qself">Ghi nhận</button></div></div>`; $('#qshow', box).remove();
        $('#qself', box).onclick = () => { const n = $$('[data-c]:checked', box).length; const ok = n >= 4; S.notes['explain:' + q.char] = $('#qtxt', box) ? $('#qtxt', box).value : ''; rate(q.wid, 'struct', n >= 5 ? 3 : n >= 3 ? 2 : 1); res.push({ wid: q.wid, ok }); if (ok) score++; next(); }; }; }
    if (opt.until) { const tick = () => { const el = $('#qtime', box); if (!el) return; const s = Math.max(0, Math.round((opt.until - Date.now()) / 1000)); el.textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s > 0) setTimeout(tick, 1000); }; tick(); }
  };
  box.onkeydown = null; show();
}
document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const q = $('.q'); if (q && document.body.contains(q)) { if (/^[1-6]$/.test(e.key)) { const o = $$('.opt', q)[+e.key - 1]; if (o) { o.click(); e.preventDefault(); } } else if (e.key === 'Enter') { const n = $('#qnext'); if (n) { n.click(); e.preventDefault(); } } }
});
// ================= PRACTICE HUB =================
function scopeWords(scope) {
  if (!scope || scope === 'all') return DB.words;
  if (scope.startsWith('lesson:')) return LBYID[scope.slice(7)].words.map(id => W[id]);
  if (scope.startsWith('level:')) return DB.words.filter(w => levelMatch(w,scope.slice(6))); if(scope==='personal')return DB.words.filter(w=>w.personal);
  if (scope === 'learned') return Object.keys(S.words).filter(id => W[id] && S.words[id].intro).map(id => W[id]);
  if (scope === 'hard') return Object.keys(S.words).filter(id => W[id] && S.words[id].hard).map(id => W[id]);
  if (scope === 'errors') return uniq(S.errors.map(e => e.wid)).filter(id => W[id]).map(id => W[id]);
  if (scope === 'due') return uniq(dueList().map(d => d.id)).map(id => W[id]);
  if (scope === 'confusable') return DB.words.filter(w => DB.conf.some(k => k.kind !== 'meaning' && wordChars(w).some(c => k.set.includes(c))));
  return CORE;
}
function makeSet(type, words, n = 10) {
  if (type === 'mini') { const types = ['meaning', 'pinyin', 'listen', 'fill', 'tone', 'missing', 'recall', 'order', 'detective', 'confuse']; return shuffle(words).flatMap((w, k) => [genQ(types[k % types.length], w.id) || genQ('meaning', w.id)]).filter(Boolean).slice(0, 10); }
  if (type === 'match') return [matchQ(words)];
  const out = []; for (const w of shuffle(words)) { const q = genQ(type, w.id); if (q) out.push(q); if (out.length >= n) break; } return out;
}
function matchQ(words) { const ws_ = pick(words.filter(w => w.vi), 5); return { kind: 'match', type: 'match', wid: ws_[0].id, ws: ws_, skill: 'meaning', prompt: '<p>Nối mỗi từ với nghĩa đúng: chọn một từ, rồi chọn nghĩa.</p>', cat: 'Nhầm nghĩa' }; }
ROUTES.practice = (el, p) => {
  crumb([['练习 · Bài tập', 'practice'], ...(p ? [[p, null]] : [])]);
  const [t0, sc0] = (p || '').split('|'); let type = EXTYPES[t0] ? t0 : (t0 === 'confuse' ? 'confuse' : null); let scope = sc0 || (t0 && t0.startsWith('lesson:') ? t0 : (type === 'confuse' ? 'confusable' : (Object.keys(S.words).length >= 8 ? 'learned' : 'lesson:' + S.cursor.lesson)));
  el.innerHTML = `<h1>练习 <span class="muted" style="font-size:.6em">12 dạng bài tập</span></h1>
  <div class="card"><div class="row"><label class="lbl" for="psc" style="margin:0">Phạm vi:</label><select id="psc" style="width:auto"><option value="learned">Từ đã tiếp cận</option><option value="due">Từ đến hạn ôn</option><option value="hard">Từ đánh dấu khó</option><option value="errors">Từ trong 错题本</option><option value="confusable">Từ có chữ dễ nhầm</option><option value="level:1">Toàn bộ HSK 1</option><option value="level:2">Toàn bộ HSK 2</option><option value="level:3">HSK 3</option><option value="level:4">HSK 4</option><option value="level:5">HSK 5</option><option value="level:6">HSK 6</option><option value="personal">Kho cá nhân</option>${LESSONS.map(l => `<option value="lesson:${l.id}">${lessonLabel(l)} ${esc(l.zh)}</option>`).join('')}</select><span class="small muted" id="pcount"></span></div></div>
  <div class="grid g4" style="margin-top:14px" id="ptypes">${Object.entries(EXTYPES).map(([k, [n, d]]) => `<button class="node" data-t="${k}"><div class="n">${esc(n)}</div><div class="small">${esc(d)}</div><div class="tiny muted">Kỹ năng: ${esc(SKILLS[EXTYPES[k][2]])}</div></button>`).join('')}</div>
  <div id="pbox" style="margin-top:18px"></div>`;
  $('#psc').value = scope; if (!$('#psc').value) { $('#psc').value = 'level:1'; scope = 'level:1'; }
  const cnt = () => { const n = scopeWords(scope).length; $('#pcount').textContent = `${n} từ`; return n; };
  const start = t => { type = t; const ws_ = scopeWords(scope); if (ws_.length < 4) { $('#pbox').innerHTML = `<div class="empty">Phạm vi này có ${ws_.length} từ — cần ít nhất 4. Hãy chọn một bài hoặc “Toàn bộ HSK 1”.</div>`; return; }
    history.replaceState(null, '', `#practice/${encodeURIComponent(t + '|' + scope)}`);
    const run = () => runQuiz($('#pbox'), makeSet(t, ws_), { title: EXTYPES[t][0], test: t === 'mini', scope, again: run }); run(); $('#pbox').scrollIntoView({ behavior: S.settings.reduceMotion ? 'auto' : 'smooth' }); };
  $('#psc').onchange = e => { scope = e.target.value; cnt(); if (type) start(type); };
  $('#ptypes').onclick = e => { const b = e.target.closest('[data-t]'); if (b) start(b.dataset.t); };
  cnt(); if (type) start(type);
  $('#right').innerHTML = `<h3>Lịch sử Mini Test</h3>${S.tests.length ? `<table><tbody>${S.tests.slice(-10).reverse().map(t => `<tr><td class="tiny">${new Date(t.t).toLocaleDateString('vi-VN')}</td><td class="tiny">${esc(t.scope)}</td><td class="num">${t.score}/${t.n}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Chưa làm bài kiểm tra nào.</p>'}<h3>Gợi ý</h3><p class="small">Xen kẽ nhiều dạng bài (interleaving) giúp nhớ lâu hơn làm một dạng liên tục. Mini Test tự trộn 10 dạng.</p>`;
};
// match kind handled by a small extension of runQuiz
const _runQuiz = runQuiz;
runQuiz = function (box, qs, opt = {}) {
  qs = qs.filter(Boolean); const mi = qs.findIndex(q => q.kind === 'match'); if (mi < 0) return _runQuiz(box, qs, opt);
  const q = qs[mi]; const left = shuffle(q.ws), right = shuffle(q.ws); let sel = null, done = 0, wrong = 0;
  box.innerHTML = `<div class="q"><div class="small muted">Word Matching</div>${q.prompt}<div class="grid g2"><div id="ml">${left.map(w => `<button class="opt" data-id="${esc(w.id)}" style="width:100%;margin:4px 0"><span class="hz">${esc(w.w)}</span> <span class="py tiny">${S.settings.showPy ? esc(w.py) : ''}</span></button>`).join('')}</div><div id="mr">${right.map(w => `<button class="opt" data-id="${esc(w.id)}" style="width:100%;margin:4px 0">${esc(w.vi)}</button>`).join('')}</div></div><div id="mfb"></div></div>`;
  $('#ml', box).onclick = e => { const b = e.target.closest('.opt'); if (!b || b.disabled) return; $$('#ml .opt', box).forEach(x => x.style.outline = ''); sel = b; b.style.outline = '3px solid var(--primary)'; };
  $('#mr', box).onclick = e => { const b = e.target.closest('.opt'); if (!b || !sel || b.disabled) return; const ok = b.dataset.id === sel.dataset.id; const w = W[sel.dataset.id];
    if (ok) { [b, sel].forEach(x => { x.classList.add('ok'); x.disabled = true; x.style.outline = ''; }); rate(w.id, 'meaning', 3, true); done++; } else { wrong++; b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 600); logError({ wid: w.id, ex: 'Word Matching', given: b.textContent, correct: w.vi, cat: 'Nhầm nghĩa', skill: 'meaning' }); }
    sel = null; if (done === q.ws.length) { $('#mfb', box).innerHTML = `<div class="fb ${wrong ? 'bad' : 'ok'}"><b>Xong!</b> ${wrong} lần nối sai.</div><div class="row" style="justify-content:flex-end;margin-top:10px">${opt.again ? '<button class="btn pri" id="qagain">Bộ mới</button>' : ''}</div>`; if (opt.again) $('#qagain', box).onclick = opt.again; } };
};
// ================= FLASHCARD STUDIO =================
const FCMODES = { recog: ['Chữ → nghĩa', 'recog'], meaning: ['Nghĩa → chữ', 'meaning'], pinyin: ['Chữ → pinyin', 'pinyin'], listen: ['Nghe → từ', 'listen'], py2hz: ['Pinyin → chữ', 'recog'], comp: ['Thành phần → chữ', 'struct'], cloze: ['Câu điền từ', 'usage'], write: ['Nhớ cách viết', 'write'] };
function fcFront(m, w) {
  if (m === 'cloze' && !w.ex.t.includes(w.w)) m = 'meaning';
  const c0 = wordChars(w).find(c => C[c] && C[c].tree) || wordChars(w)[0];
  switch (m) {
    case 'recog': return `<span class="hz big">${esc(w.w)}</span><span class="muted">Nghĩa là gì?</span>`;
    case 'meaning': return `<b style="font-size:24px">${esc(w.vi)}</b><span class="muted">${esc(w.pos)} — viết / nói từ tiếng Trung</span>`;
    case 'pinyin': return `<span class="hz big">${esc(w.w)}</span><span class="muted">Đọc thế nào? (đọc to trước khi lật)</span>`;
    case 'listen': return `<button class="btn pri" data-say="${esc(w.w)}">🔊 Nghe</button><span class="muted">Nghe và nhớ lại từ + nghĩa</span>`;
    case 'py2hz': return `<span class="py" style="font-size:36px">${esc(w.py)}</span><span class="muted">Chữ Hán nào? Nghĩa gì?</span>`;
    case 'comp': { const r = rolesOf(c0); return `<div class="row" style="justify-content:center">${r.parts.map(p => `<span class="hz role-${p.role === 'ideo' ? 'sem' : p.role}" style="font-size:54px">${esc(p.ch)}</span>`).join('<span style="font-size:30px">+</span>')}</div><span class="muted">${esc(STRUCTNAME[r.op] || 'Chữ độc thể')} → chữ nào? (trong từ “${esc(w.vi)}”)</span>`; }
    case 'cloze': { const i = w.ex.t.indexOf(w.w); return `<div class="sent">${w.ex.t.map((t, k) => k === i ? '＿＿' : esc(t)).join('')}</div><span class="tr">${esc(w.exvi)}</span>`; }
    case 'write': return `<b style="font-size:22px">${esc(w.vi)}</b><span class="py">${esc(w.py)}</span><span class="muted">Viết ra giấy hoặc bằng ngón tay, rồi lật để so thứ tự nét</span>`;
  }
}
function fcBack(m, w) { return `<span class="hz big" style="font-size:clamp(56px,12vw,90px)">${esc(w.w)}</span><span class="py" style="font-size:22px">${esc(w.py)}</span><b>${esc(w.vi)}</b><span class="small muted">${esc(hvOf(w))} · ${esc(w.pos)}</span>${m === 'write' ? `<div class="tzg" style="width:150px">${charSVG(wordChars(w)[0], { nums: true, mono: true })}</div>` : `<div class="small">${ruby(w.ex.t, w.ex.p, false)}</div>`}`; }
ROUTES.flash = (el, p) => {
  crumb([['Flashcard Studio', null]]);
  const [src0, mode0] = (p || '').split('|'); let src = src0 || 'auto', mode = FCMODES[mode0] ? mode0 : 'recog';
  const build = () => { let ids;
    if (src === 'auto') { const d = dueList().filter(x => x.skill === FCMODES[mode][1] || !S.words[x.id].skills[FCMODES[mode][1]]); ids = uniq(d.sort((a, b) => b.over - a.over).map(x => x.id)); const room = Math.max(0, S.settings.newPerDay - newToday()); ids = ids.concat(newCandidates(room).filter(id => !ids.includes(id))); if (!ids.length) ids = uniq(dueList().map(x => x.id)); }
    else ids = scopeWords(src).map(w => w.id);
    return ids.filter(id => W[id]).slice(0, S.settings.maxReviews); };
  let deck = build(), i = 0, flipped = false, stats = { 1: 0, 2: 0, 3: 0, 4: 0 };
  el.innerHTML = `<div class="row"><h1 style="margin:0">Flashcard Studio</h1><span class="sp"></span><select id="fsrc" style="width:auto"><option value="auto">Hôm nay: đến hạn + từ mới</option><option value="due">Chỉ từ đến hạn</option><option value="hard">Từ khó</option><option value="errors">Từ trong 错题本</option><option value="learned">Mọi từ đã tiếp cận</option><option value="level:1">HSK 1</option><option value="level:2">HSK 2</option><option value="level:3">HSK 3</option><option value="level:4">HSK 4</option><option value="level:5">HSK 5</option><option value="level:6">HSK 6</option><option value="personal">Kho cá nhân</option>${LESSONS.map(l => `<option value="lesson:${l.id}">${lessonLabel(l)} ${esc(l.zh)}</option>`).join('')}</select></div>
  <div class="seg" id="fmode" style="margin:12px 0">${Object.entries(FCMODES).map(([k, [n]]) => `<button data-m="${k}" class="${k === mode ? 'on' : ''}">${n}</button>`).join('')}</div><div id="fstage"></div>`;
  $('#fsrc').value = src; if (!$('#fsrc').value) { $('#fsrc').value = 'auto'; src = 'auto'; }
  const card = () => {
    const box = $('#fstage');
    if (!deck.length) { box.innerHTML = `<div class="empty">Không có thẻ nào trong phạm vi này. ${src === 'auto' ? 'Bạn đã ôn hết thẻ đến hạn và đủ từ mới hôm nay 🎉 — có thể chọn một bài cụ thể để luyện thêm.' : ''}</div>`; return; }
    if (i >= deck.length) { box.innerHTML = `<div class="card" style="text-align:center"><h2>Xong ${deck.length} thẻ</h2><p>Quên ${stats[1]} · Khó ${stats[2]} · Nhớ ${stats[3]} · Dễ ${stats[4]}</p><div class="row" style="justify-content:center"><button class="btn pri" id="frs">Học lại bộ này</button><a class="btn" href="#practice">Làm bài tập</a></div></div>`; $('#frs').onclick = () => { i = 0; stats = { 1: 0, 2: 0, 3: 0, 4: 0 }; deck = shuffle(deck); card(); }; return; }
    const w = W[deck[i]]; flipped = false; const sk = FCMODES[mode][1]; const s = S.words[w.id] && S.words[w.id].skills[sk];
    const nx = g => { const st = s ? s.step : 0; if (g === 1) return '10 phút'; if (g === 2) return Math.max(1, Math.round(ivlDays(Math.max(1, st)) * .5)) + ' ngày'; return ivlDays(st + (g === 4 ? 2 : 1)) + ' ngày'; };
    box.innerHTML = `<div class="row small muted" style="max-width:560px;margin:0 auto 8px"><span>Thẻ ${i + 1}/${deck.length}</span><span class="sp"></span>${stDot(w.id)} ${LEVELS[level(w.id)]}${S.words[w.id] && S.words[w.id].hard ? ' · <span style="color:var(--terra)">khó</span>' : ''}</div>
    <div class="fcwrap"><div class="fc" id="fc" tabindex="0" role="button" aria-label="Thẻ — nhấn Space để lật"><div class="face">${fcFront(mode, w)}</div><div class="face back">${fcBack(mode, w)}</div></div></div>
    <div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" id="fflip">Hiện đáp án <span class="kbd">Space</span></button><button class="btn" id="fhard">${S.words[w.id] && S.words[w.id].hard ? 'Bỏ đánh dấu khó' : 'Đánh dấu khó'} <span class="kbd">H</span></button><button class="btn" id="fana">Xem phân tích <span class="kbd">A</span></button>${sayBtn(w.w)}</div>
    <div class="rate" id="frate" style="visibility:hidden"><button class="r1" data-g="1">Quên<small>${nx(1)} · 1</small></button><button class="r2" data-g="2">Khó<small>${nx(2)} · 2</small></button><button class="r3" data-g="3">Nhớ<small>${nx(3)} · 3</small></button><button class="r4" data-g="4">Dễ<small>${nx(4)} · 4</small></button></div>
    <p class="tiny muted" style="text-align:center;margin-top:10px">Vuốt trái = Quên, vuốt phải = Nhớ (sau khi lật). Khoảng thời gian dự kiến hiển thị dưới mỗi nút.</p>`;
    const fc = $('#fc'); const flip = () => { flipped = !flipped; fc.classList.toggle('flip', flipped); $('#frate').style.visibility = flipped ? 'visible' : 'hidden'; if (flipped && (mode === 'pinyin' || mode === 'py2hz' || mode === 'recog')) speak(w.w); };
    fc.onclick = e => { if (e.target.closest('[data-say]')) return; flip(); }; $('#fflip').onclick = flip;
    $('#fhard').onclick = () => { const r = introduce(w.id); r.hard = !r.hard; save(); toast(r.hard ? 'Đã đánh dấu khó' : 'Đã bỏ đánh dấu'); $('#fhard').firstChild.textContent = r.hard ? 'Bỏ đánh dấu khó ' : 'Đánh dấu khó '; };
    $('#fana').onclick = () => drawer(`<h2><span class="hz">${esc(w.w)}</span> <span class="py">${esc(w.py)}</span></h2><p>${esc(w.vi)}</p>${formation(w)}${wordChars(w).map(c => `<div class="tzg" style="width:160px;margin-top:10px"><div class="dnastage" style="width:88%">${charSVG(c)}</div></div><div class="grid" style="margin-top:8px">${compTiles(c)}</div>`).join('')}<p><a class="btn pri" href="#word/${encodeURIComponent(w.id)}">Mở hồ sơ từ</a></p>`);
    $('#frate').onclick = e => { const b = e.target.closest('[data-g]'); if (b) grade(+b.dataset.g); };
    if (mode === 'listen') setTimeout(() => speak(w.w), 200);
    let x0 = null; fc.ontouchstart = e => x0 = e.touches[0].clientX; fc.ontouchend = e => { if (x0 == null || !flipped) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 70) grade(dx < 0 ? 1 : 3); x0 = null; };
    fc.focus({ preventScroll: true });
  };
  const grade = g => { if (!flipped) return; const w = W[deck[i]]; if (g >= 3) celebrate(undefined, undefined, g === 4 ? 30 : 14); rate(w.id, FCMODES[mode][1], g); stats[g]++; if (g === 1) { logError({ wid: w.id, ex: 'Flashcard: ' + FCMODES[mode][0], given: '(quên)', correct: `${w.w} ${w.py} — ${w.vi}`, cat: 'Không nhớ ra từ', skill: FCMODES[mode][1] }); deck.push(w.id); } i++; card(); };
  const keyh = e => { if (!$('#fc') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (e.key === ' ') { e.preventDefault(); $('#fflip').click(); } else if (/^[1-4]$/.test(e.key)) grade(+e.key); else if (e.key.toLowerCase() === 'h') $('#fhard').click(); else if (e.key.toLowerCase() === 'a') $('#fana').click(); };
  document.addEventListener('keydown', keyh); window.addEventListener('hashchange', () => document.removeEventListener('keydown', keyh), { once: true });
  $('#fsrc').onchange = e => { src = e.target.value; deck = build(); i = 0; card(); };
  $('#fmode').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; $$('#fmode button').forEach(x => x.classList.toggle('on', x === b)); if (src === 'auto') deck = build(); i = 0; card(); };
  card();
};
// ================= REVIEW CENTER =================
ROUTES.review = el => {
  crumb([['Ôn tập', null]]); const due = dueList(); const dueW = uniq(due.map(d => d.id));
  const bySkill = {}; due.forEach(d => bySkill[d.skill] = (bySkill[d.skill] || 0) + 1);
  const upcoming = [1, 2, 3, 7].map(d => ({ d, n: uniq(dueList(Date.now() + d * DAY).map(x => x.id)).length }));
  el.innerHTML = `<h1>复习 <span class="muted" style="font-size:.6em">Review Center</span></h1>
  <div class="bento"><div class="card s2 stat"><b>${dueW.length}</b><span>từ đến hạn hôm nay</span></div><div class="card s4"><h3>Theo kỹ năng</h3><div class="row">${Object.entries(bySkill).map(([k, n]) => `<span class="chip">${esc(SKILLS[k])}: <b>${n}</b></span>`).join('') || '<span class="small muted">Không có lượt nào đến hạn.</span>'}</div><p class="tiny muted" style="margin-top:8px">Sắp tới: ${upcoming.map(u => `${u.d} ngày nữa ≈ ${u.n} từ`).join(' · ')}</p></div></div>
  <div class="card" style="margin-top:14px"><h2>Tạo phiên ôn</h2><div class="grid g3"><div><span class="lbl">Thời lượng</span><div class="seg" id="rdur">${[5, 15, 30].map(m => `<button data-m="${m}" class="${m === 15 ? 'on' : ''}">${m} phút</button>`).join('')}</div></div>
   <div><label class="lbl" for="rsc">Phạm vi</label><select id="rsc"><option value="due">Từ đến hạn (khuyên dùng)</option><option value="learned">Ngẫu nhiên — mọi từ đã học</option><option value="hard">Từ khó</option><option value="errors">Từ trong 错题本</option><option value="level:1">Cả cấp HSK 1</option><option value="level:2">Cả cấp HSK 2</option><option value="level:3">HSK 3</option><option value="level:4">HSK 4</option><option value="level:5">HSK 5</option><option value="level:6">HSK 6</option><option value="personal">Kho cá nhân</option>${LESSONS.map(l => `<option value="lesson:${l.id}">${lessonLabel(l)}</option>`).join('')}</select></div>
   <div><span class="lbl">Hình thức</span><div class="seg" id="rkind"><button data-k="mix" class="on">Câu hỏi trộn</button><button data-k="fc">Thẻ tự đánh giá</button></div></div></div>
   <div class="row" style="margin-top:14px"><button class="btn pri" id="rgo">Bắt đầu</button><span class="small muted">Câu hỏi trộn: xen kẽ nghĩa, pinyin, nghe, điền từ, cấu tạo (interleaving). Trả lời đúng tự động chỉ đẩy lịch tối đa 3 ngày; dùng thẻ tự đánh giá để tiến xa hơn.</span></div></div>
  <div id="rbox" style="margin-top:16px"></div>`;
  let dur = 15, kind = 'mix';
  $('#rdur').onclick = e => { const b = e.target.closest('button'); if (b) { dur = +b.dataset.m; $$('#rdur button').forEach(x => x.classList.toggle('on', x === b)); } };
  $('#rkind').onclick = e => { const b = e.target.closest('button'); if (b) { kind = b.dataset.k; $$('#rkind button').forEach(x => x.classList.toggle('on', x === b)); } };
  $('#rgo').onclick = () => { const sc = $('#rsc').value; if (kind === 'fc') { go('flash', sc + '|recog'); return; }
    let items = sc === 'due' ? due.sort((a, b) => b.over - a.over).map(d => ({ id: d.id, skill: d.skill })) : scopeWords(sc).map(w => ({ id: w.id, skill: pick(['recog', 'pinyin', 'meaning', 'usage', 'listen', 'struct'], 1)[0] }));
    if (!items.length) { $('#rbox').innerHTML = '<div class="empty">Không có từ nào trong phạm vi này. Hãy học từ mới trước hoặc chọn phạm vi khác.</div>'; return; }
    if (sc !== 'due') items = shuffle(items);
    const map = { recog: ['meaning', 'confuse'], meaning: ['recall', 'meaning'], pinyin: ['pinyin', 'tone'], listen: ['listen'], usage: ['fill', 'order'], struct: ['missing', 'detective', 'builder'], write: ['meaning'] };
    const qs = items.slice(0, dur * 4).map(it => { for (const t of shuffle(map[it.skill] || ['meaning'])) { const q = genQ(t, it.id); if (q) { q.skill = it.skill; return q; } } return genQ('meaning', it.id); }).filter(Boolean);
    runQuiz($('#rbox'), qs, { title: `Phiên ôn ${dur} phút`, until: Date.now() + dur * 6e4 }); $('#rbox').scrollIntoView(); };
};
// ================= ERROR NOTEBOOK =================
ROUTES.errors = el => {
  crumb([['错题本 · Sổ lỗi sai', null]]);
  const cats = uniq(S.errors.map(e => e.cat)); let f = '';
  const draw = () => { const list = S.errors.filter(e => !f || e.cat === f).sort((a, b) => b.count - a.count || b.t - a.t);
    $('#elist').innerHTML = list.length ? `<div class="card scroll"><table class="stack"><thead><tr><th>Từ</th><th>Bài tập</th><th>Bạn trả lời</th><th>Đáp án</th><th>Loại lỗi</th><th class="num">Số lần</th><th></th></tr></thead><tbody>${list.map(e => { const w = W[e.wid]; return `<tr><td>${w ? `<span class="hz" style="font-size:22px">${wLink(w)}</span>` : esc(e.char)}</td><td class="small">${esc(e.ex)}</td><td class="small" style="color:var(--terra)">${esc(e.given)}</td><td class="small">${esc(e.correct)}</td><td><span class="chip">${esc(e.cat)}</span>${e.explain ? `<div class="tiny muted">${esc(e.explain)}</div>` : ''}${e.confWith ? `<div class="tiny">Nhầm trong nhóm: <span class="hz">${esc(e.confWith)}</span></div>` : ''}</td><td class="num">${e.count}<div class="tiny muted">${new Date(e.t).toLocaleDateString('vi-VN')}</div></td><td><button class="btn sm ghost" data-del="${esc(e.k)}" title="Đánh dấu đã khắc phục">✓ Đã hiểu</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Chưa có lỗi nào được ghi. Lỗi từ bài tập, flashcard (Quên) và luyện viết sẽ tự động vào đây.</div>'; };
  el.innerHTML = `<h1>错题本 <span class="muted" style="font-size:.6em">Error Notebook</span></h1><p class="small muted">Học từ lỗi sai: mỗi lỗi được phân loại; từ bị sai được đưa về đầu lịch ôn. Lỗi lặp lại ≥ 2 lần → từ tự động đánh dấu khó.</p>
  <div class="row" style="margin-bottom:12px"><div class="seg" id="ecat"><button data-c="" class="on">Tất cả (${S.errors.length})</button>${cats.map(c => `<button data-c="${esc(c)}">${esc(c)} (${S.errors.filter(e => e.cat === c).length})</button>`).join('')}</div><span class="sp"></span><a class="btn pri" href="#practice/mini|errors">Ôn lại các lỗi</a><button class="btn ghost" id="eclr">Xoá các lỗi đã hiểu hết</button></div><div id="elist"></div>`;
  $('#ecat').onclick = e => { const b = e.target.closest('button'); if (!b) return; f = b.dataset.c; $$('#ecat button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#elist').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; S.errors = S.errors.filter(x => x.k !== b.dataset.del); save(); draw(); toast('Đã chuyển lỗi khỏi sổ.'); };
  $('#eclr').onclick = async () => { if (!S.errors.length) return; if (await confirmBox(`Xoá toàn bộ ${S.errors.length} lỗi khỏi sổ? (Lịch ôn của từ không bị ảnh hưởng.)`, 'Xoá')) { S.errors = []; save(); render(); } };
  draw();
};
// ================= READING LAB =================
ROUTES.reading = (el, id) => {
  const l = LBYID[id] || LBYID[S.cursor.lesson] || LESSONS[0]; crumb([['Context & Reading Lab', 'reading'], [lessonLabel(l), null]]);
  let py = S.settings.showPy, tr = S.settings.showVi;
  const allTok = l.dlg.flatMap(d => d.t.filter(isHz)); const fillLine = l.dlg.map((d, k) => ({ d, k })).filter(x => x.d.t.filter(t => isHz(t) && WBYHZ[t]).length >= 2);
  el.innerHTML = `<div class="row"><h1 style="margin:0">阅读 <span class="muted" style="font-size:.6em">Reading Lab</span></h1><span class="sp"></span><select id="rdl" style="width:auto">${LESSONS.map(x => `<option value="${x.id}">${lessonLabel(x)} ${esc(x.zh)}</option>`).join('')}</select></div>
  <div class="card" style="margin-top:12px"><div class="row"><b class="hz" style="font-size:22px">${esc(l.zh)}</b><span class="muted">${esc(l.vi)}</span><span class="sp"></span><label class="row small"><input type="checkbox" id="rpy" ${py ? 'checked' : ''}>Pinyin</label><label class="row small"><input type="checkbox" id="rtr" ${tr ? 'checked' : ''}>Bản dịch</label><button class="btn sm" id="rall">🔊 Nghe cả đoạn</button></div>
   <div class="dlg ${py ? '' : 'hidepy'} ${tr ? '' : 'hidetr'}" id="rd" style="margin-top:12px">${l.dlg.map((d, k) => `<div class="line"><span class="who">${esc(d.s)}</span><div><div class="sent">${ruby(d.t, d.p)} ${sayBtn(d.t.join(''))}</div><div class="tr">${esc(d.vi)}</div></div></div>`).join('')}</div><p class="tiny muted" style="margin-top:8px">Nhấn vào một từ để xem nghĩa. Hội thoại được biên soạn lại theo tình huống của bài, không chép nguyên văn.</p></div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><h2>Câu hỏi đọc hiểu</h2><div id="rq">${l.qs.map((q, k) => `<div style="margin:10px 0"><p><b>${k + 1}.</b> ${esc(q[0])}</p><div class="row">${q[1].map((o, j) => `<button class="opt" data-q="${k}" data-j="${j}" style="min-height:44px">${isHz(o[0]) ? `<span class="hz">${esc(o)}</span>` : esc(o)}</button>`).join('')}</div></div>`).join('')}</div></div>
   <div class="card"><h2>Điền từ</h2><div id="rfill"></div><h2 style="margin-top:18px">Sắp xếp lại câu</h2><div id="rord"></div></div></div>
  <div class="note warn small" style="margin-top:14px">Video: phiên bản này <b>không gắn link video</b> vì người biên soạn chưa kiểm chứng được nguồn video hợp lệ cho từng bài. Hãy dùng audio của giáo trình gốc nếu bạn có.</div>`;
  $('#rdl').value = l.id; $('#rdl').onchange = e => go('reading', e.target.value);
  $('#rpy').onchange = e => { $('#rd').classList.toggle('hidepy', !e.target.checked); }; $('#rtr').onchange = e => { $('#rd').classList.toggle('hidetr', !e.target.checked); };
  $('#rall').onclick = () => { if (!('speechSynthesis' in window)) return speak(''); speechSynthesis.cancel(); l.dlg.forEach(d => { const u = new SpeechSynthesisUtterance(d.t.join('')); u.lang = 'zh-CN'; u.rate = S.settings.rate; const v = VOICES.find(v => /zh-CN/i.test(v.lang)) || VOICES[0]; if (v) u.voice = v; speechSynthesis.speak(u); }); };
  $('#rq').onclick = e => { const b = e.target.closest('.opt'); if (!b) return; const q = l.qs[+b.dataset.q]; const ok = +b.dataset.j === q[2]; $$(`#rq [data-q="${b.dataset.q}"]`).forEach(x => { x.classList.remove('ok', 'bad'); if (+x.dataset.j === q[2] && ok) x.classList.add('ok'); }); b.classList.add(ok ? 'ok' : 'bad'); };
  if (fillLine.length) { const x = pick(fillLine, 1)[0]; const cands = x.d.t.map((t, k) => ({ t, k })).filter(o => isHz(o.t) && WBYHZ[o.t]); const gap = pick(cands, 1)[0]; const opts = shuffle(uniq([gap.t, ...pick(uniq(allTok.filter(t => t !== gap.t && WBYHZ[t])), 3)]));
    $('#rfill').innerHTML = `<div class="sent">${x.d.t.map((t, k) => k === gap.k ? '<span class="tok">＿＿</span>' : esc(t)).join('')}</div><p class="tr">${esc(x.d.vi)}</p><div class="row">${opts.map(o => `<button class="opt" data-o="${esc(o)}"><span class="hz">${esc(o)}</span></button>`).join('')}</div>`;
    $('#rfill').onclick = e => { const b = e.target.closest('.opt'); if (!b) return; const ok = b.dataset.o === gap.t; b.classList.add(ok ? 'ok' : 'bad'); if (!ok) logError({ wid: WBYHZ[gap.t][0].id, ex: 'Reading: điền từ', given: b.dataset.o, correct: gap.t, cat: 'Dùng sai từ trong câu', skill: 'usage' }); else rate(WBYHZ[gap.t][0].id, 'usage', 3, true); }; }
  else $('#rfill').innerHTML = '<p class="small muted">Hội thoại quá ngắn.</p>';
  const ol = l.dlg.filter(d => d.t.filter(isHz).length >= 3); if (ol.length) { const d = pick(ol, 1)[0]; const toks = d.t.filter(t => !/^[。！？，,.!?]$/.test(t)); const end = d.t[d.t.length - 1]; let got = []; const pool = shuffle(toks.map((t, k) => ({ t, k })));
    const paint = () => { $('#rord').innerHTML = `<p class="tr" style="display:block">${esc(d.vi)}</p><div class="tokens sent">${got.map((g, k) => `<button class="tok" data-r="${k}">${esc(g.t)}</button>`).join('')}${esc(end)}</div><div class="row" style="margin-top:8px">${pool.map((p, k) => `<button class="tok ${got.includes(p) ? 'used' : ''}" data-p="${k}">${esc(p.t)}</button>`).join('')}</div><div class="row" style="margin-top:8px"><button class="btn sm pri" id="rok">Kiểm tra</button><span id="rom" class="small"></span></div>`;
      $('#rok').onclick = () => { const s = got.map(g => g.t).join('') + end; $('#rom').innerHTML = s === d.t.join('') ? '<b style="color:var(--primary)">Đúng!</b>' : `<span style="color:var(--terra)">Chưa đúng.</span> Đáp án: <span class="hz">${esc(d.t.join(''))}</span>`; }; };
    $('#rord').onclick = e => { const b = e.target.closest('.tok'); if (!b) return; if (b.dataset.p != null) got.push(pool[+b.dataset.p]); else if (b.dataset.r != null) got.splice(+b.dataset.r, 1); else return; paint(); }; paint(); }
};

// ================= ACCOUNTS: local profiles + optional GitHub Gist sync =================
const AVATARS = ['🐼', '🦊', '🐯', '🐰', '🐨', '🐸', '🦁', '🐧', '🐙', '🦄', '🐲', '🌸', '🍵', '🚀', '⭐', '🎋'];
const saveProfiles = () => lsSet(PKEY, JSON.stringify(PROFILES));
const isGuest = () => !PROFILE && sessionStorage.getItem('hanziLab.guestOk') === '1';
let LOCKED = !!(PROFILE && PROFILE.pin && sessionStorage.getItem('hanziLab.unlocked') !== CURP);
window.ROUTE_GUARD = cur => window.HZCloud?.recovery && CLOUD_USER ? {v:'cloud',p:''} : ((!PROFILE && !isGuest()) || LOCKED) && !['welcome', 'sources', 'cloud'].includes(cur.v) ? { v: 'welcome', p: '' } : cur;
async function hashPin(pin, id) { const txt = 'hanzi-lab|' + id + '|' + pin; try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { let h = 5381; for (const c of txt) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return 'd' + h.toString(16); } }
function profileStats(p) { try { const d = JSON.parse(lsGet('hanziLab.v1.' + p.id)) || {}; const n = CORE.filter(w => d.words && d.words[w.id] && d.words[w.id].intro).length; return { n, pct: Math.round(n / CORE.length * 100), last: d.updated || 0 }; } catch (e) { return { n: 0, pct: 0, last: 0 }; } }
function switchProfile(id) { lsSet(CKEY, id); sessionStorage.removeItem('hanziLab.unlocked'); location.hash = 'dashboard'; location.reload(); }
function avatarPicker(cur) { return `<div class="filters" id="avpick" role="radiogroup" aria-label="Chọn biểu tượng">${AVATARS.map(a => `<button type="button" data-av="${a}" class="${a === cur ? 'on' : ''}" style="font-size:22px;padding:4px 10px" aria-label="${a}">${a}</button>`).join('')}</div>`; }
function bindAvatar(onPick) { let cur = $('#avpick .on') ? $('#avpick .on').dataset.av : AVATARS[0]; $('#avpick').onclick = e => { const b = e.target.closest('[data-av]'); if (!b) return; cur = b.dataset.av; $$('#avpick button').forEach(x => x.classList.toggle('on', x === b)); if (onPick) onPick(cur); }; return () => cur; }
ROUTES.welcome = el => {
  crumb([['Hồ sơ học tập', null]]); const lockedP = LOCKED ? PROFILE : null;
  el.innerHTML = `<section class="hero card" style="grid-template-columns:1fr"><div style="text-align:center"><span class="chip">汉字学习空间</span><h1 style="margin-top:12px;font-size:clamp(30px,4.4vw,52px)">${lockedP ? `Mở khoá hồ sơ <span class="accent">${esc(lockedP.name)}</span>` : PROFILES.length ? 'Ai đang <span class="accent">học hôm nay?</span>' : 'Chào mừng đến <span class="accent">HANZI LAB</span>'}</h1>
   <p class="muted" style="max-width:60ch;margin:0 auto">Mỗi người dùng một hồ sơ riêng: tiến độ, lịch ôn, sổ lỗi sai và ghi chú được tách biệt. Hồ sơ lưu trên trình duyệt này; có thể bật đồng bộ GitHub để dùng cùng tài khoản trên nhiều thiết bị.</p></div></section>
  ${lockedP ? `<div class="card" style="max-width:420px;margin:22px auto;text-align:center"><div style="font-size:64px">${lockedP.avatar}</div><h2>${esc(lockedP.name)}</h2><input type="password" inputmode="numeric" id="pinin" placeholder="Nhập mã PIN" maxlength="8" style="text-align:center;font-size:22px;letter-spacing:.3em" aria-label="Mã PIN"><div class="row" style="justify-content:center;margin-top:12px"><button class="btn pri" id="pinok">Mở khoá</button></div><p id="pinmsg" class="small" style="color:var(--terra)"></p></div>` : ''}
  <h2 style="margin-top:26px">${lockedP ? 'Hoặc chọn hồ sơ khác' : 'Chọn hồ sơ'}</h2>
  <div class="hub" id="plist">${PROFILES.filter(p => !lockedP || p.id !== lockedP.id).map(p => { const st = profileStats(p); return `<button class="hubcard" data-pid="${p.id}" style="text-align:left;cursor:pointer;font:inherit"><span style="font-size:52px;line-height:1">${p.avatar}</span><b>${esc(p.name)} ${p.pin ? '🔒' : ''}</b><span>${st.n} từ đã học · ${st.pct}%${p.ghLogin ? ' · ☁️ ' + esc(p.ghLogin) : ''}</span><div class="bar" style="margin-top:6px"><i style="width:${st.pct}%"></i></div></button>`; }).join('')}
   <button class="hubcard" id="pnew" style="text-align:left;cursor:pointer;font:inherit;border:2px dashed var(--border)"><span class="ico">＋</span><b>Tạo hồ sơ mới</b><span>Tên, biểu tượng và mã PIN (tuỳ chọn)</span></button></div>
  <div class="card" id="pform" style="margin-top:20px;max-width:640px" hidden><h2>Hồ sơ mới</h2><label class="lbl" for="pname">Tên hiển thị</label><input type="text" id="pname" maxlength="30" placeholder="vd: Lan, Minh, Bé Na…">
   <span class="lbl" style="margin-top:12px">Biểu tượng</span>${avatarPicker(AVATARS[PROFILES.length % AVATARS.length])}
   <label class="lbl" for="ppin" style="margin-top:12px">Mã PIN 4–8 số (tuỳ chọn — để người khác dùng chung máy không mở nhầm)</label><input type="password" inputmode="numeric" id="ppin" maxlength="8" placeholder="Bỏ trống nếu không cần">
   <p class="tiny muted">Mã PIN chỉ là khoá đơn giản trên thiết bị dùng chung, không phải bảo mật mạnh: ai có quyền vào trình duyệt vẫn có thể đọc bộ nhớ cục bộ.</p>
   <div class="row"><button class="btn pri" id="pcreate">Tạo và bắt đầu học</button><button class="btn ghost" id="pcancel">Huỷ</button></div></div>
  ${!PROFILES.length && !isGuest() ? `<p class="small muted" style="margin-top:16px;text-align:center"><button class="btn sm ghost" id="pguest">Dùng thử không cần hồ sơ</button> — tiến độ dùng thử lưu riêng và có thể bị ghi đè.</p>` : ''}`;
  const pick = bindAvatar();
  $('#pnew').onclick = () => { $('#pform').hidden = false; $('#pname').focus(); $('#pform').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  $('#pcancel').onclick = () => { $('#pform').hidden = true; };
  $('#pcreate').onclick = async () => { const name = $('#pname').value.trim(); const pin = $('#ppin').value.trim(); if (!name) { toast('Hãy nhập tên hồ sơ.'); $('#pname').focus(); return; } if (pin && !/^\d{4,8}$/.test(pin)) { toast('Mã PIN gồm 4–8 chữ số.'); return; } if (PROFILES.some(p => p.name.toLowerCase() === name.toLowerCase())) { toast('Đã có hồ sơ trùng tên.'); return; }
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); const p = { id, name, avatar: pick(), created: Date.now() }; if (pin) p.pin = await hashPin(pin, id);
    if (!PROFILES.length && isGuest() && Object.keys(S.words).length && await confirmBox('Chuyển tiến độ dùng thử vào hồ sơ mới?', 'Chuyển')) lsSet('hanziLab.v1.' + id, JSON.stringify(S));
    PROFILES.push(p); saveProfiles(); sessionStorage.setItem('hanziLab.unlocked', id); lsSet(CKEY, id); celebrate(innerWidth / 2, innerHeight / 2, 40); setTimeout(() => { location.hash = 'dashboard'; location.reload(); }, 500); };
  $('#plist').onclick = e => { const b = e.target.closest('[data-pid]'); if (b) switchProfile(b.dataset.pid); };
  const g = $('#pguest'); if (g) g.onclick = () => { sessionStorage.setItem('hanziLab.guestOk', '1'); go('dashboard'); };
  if (lockedP) { const tryPin = async () => { const h = await hashPin($('#pinin').value.trim(), lockedP.id); if (h === lockedP.pin) { sessionStorage.setItem('hanziLab.unlocked', lockedP.id); LOCKED = false; celebrate(); ghAutoStart(); go('dashboard'); } else { $('#pinmsg').textContent = 'Mã PIN không đúng.'; $('#pinin').select(); } }; $('#pinok').onclick = tryPin; $('#pinin').onkeydown = e => { if (e.key === 'Enter') tryPin(); }; setTimeout(() => $('#pinin').focus(), 50); }
};
// ---------- GitHub Gist sync (opt-in; token stays in this browser, never in the page source)
const GH = 'https://api.github.com', GFILE = 'hanzi-lab-progress.json';
const tokKey = () => 'hanziLab.tok.' + (CURP || 'guest'), gistKey = () => 'hanziLab.gist.' + (CURP || 'guest');
const ghTok = () => CLOUD_USER ? null : lsGet(tokKey());
let SYNCST = { st: 'off', msg: '' }, pushT;
function setSync(st, msg = '') { SYNCST = { st, msg, t: Date.now() }; const b = $('#syncdot'); if (b) { b.textContent = st === 'ok' ? '☁️' : st === 'err' ? '⚠️' : st === 'busy' ? '⏳' : ''; b.title = st === 'ok' ? 'Đã đồng bộ GitHub' : st === 'err' ? 'Lỗi đồng bộ: ' + msg : st === 'busy' ? 'Đang đồng bộ…' : ''; } if (CUR.v === 'account') { const s = $('#syncst'); if (s) s.innerHTML = syncStatusHTML(); } }
async function gh(path, opt = {}) {
  const r = await fetch(GH + path, Object.assign({}, opt, { headers: Object.assign({ Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + ghTok(), 'X-GitHub-Api-Version': '2022-11-28' }, opt.body ? { 'Content-Type': 'application/json' } : {}), body: opt.body ? JSON.stringify(opt.body) : undefined }));
  if (!r.ok) { let m = ''; try { m = (await r.json()).message; } catch (e) { } throw new Error(r.status === 401 ? 'Token không hợp lệ hoặc đã hết hạn (401)' : r.status === 404 ? 'Không tìm thấy (404) — token có thiếu quyền Gist không?' : `${r.status} ${m || ''}`); }
  return r.status === 204 ? null : r.json();
}
const syncPayload = () => JSON.stringify({ app: 'hanzi-lab', format: 1, profile: PROFILE ? { name: PROFILE.name, avatar: PROFILE.avatar } : null, data: S });
async function ghConnect(tok) {
  lsSet(tokKey(), tok); setSync('busy');
  try { const u = await gh('/user'); let found = null;
    for (let page = 1; page <= 5 && !found; page++) { const gs = await gh(`/gists?per_page=100&page=${page}`); found = gs.find(g => g.files && g.files[GFILE]); if (gs.length < 100) break; }
    if (found) lsSet(gistKey(), found.id); if (PROFILE) { PROFILE.ghLogin = u.login; PROFILE.auto = PROFILE.auto !== false; saveProfiles(); }
    return { login: u.login, found: !!found };
  } catch (e) { try { localStorage.removeItem(tokKey()); } catch (x) { } setSync('err', e.message); throw e; }
}
async function ghPush() {
  if (!ghTok()) throw new Error('Chưa kết nối GitHub'); setSync('busy');
  const body = { description: 'HANZI LAB — tiến độ học chữ Hán (đồng bộ tự động, không chỉnh sửa tay)', files: { [GFILE]: { content: syncPayload() } } };
  const id = lsGet(gistKey()); if (id) await gh('/gists/' + id, { method: 'PATCH', body }); else { body.public = false; const g = await gh('/gists', { method: 'POST', body }); lsSet(gistKey(), g.id); }
  if (PROFILE) { PROFILE.lastSync = Date.now(); saveProfiles(); } setSync('ok');
}
async function ghPull() {
  const id = lsGet(gistKey()); if (!id) return null; const g = await gh('/gists/' + id); const f = g.files && g.files[GFILE]; if (!f) return null;
  const txt = f.truncated ? await (await fetch(f.raw_url)).text() : f.content; const o = JSON.parse(txt); if (!o || o.app !== 'hanzi-lab' || !o.data || !o.data.settings) throw new Error('Dữ liệu trên GitHub không đúng định dạng HANZI LAB'); return o.data;
}
function adoptRemote(r) { lsSet('hanziLab.backup.' + (CURP || 'guest'), JSON.stringify(S)); S = Object.assign(DEF(), r, { settings: Object.assign(DEF().settings, r.settings) }); lsSet(KEY, JSON.stringify(S)); applyTheme(); }
async function ghAutoStart() {
  if (!ghTok() || LOCKED) return;
  try { setSync('busy'); const r = await ghPull();
    if (r && (r.updated || 0) > (S.updated || 0) + 2000) { adoptRemote(r); toast('Đã tải tiến độ mới hơn từ GitHub ☁️'); render(); }
    else if (!r || (S.updated || 0) > (r.updated || 0) + 2000) await ghPush();
    if (PROFILE) { PROFILE.lastSync = Date.now(); saveProfiles(); } setSync('ok');
  } catch (e) { setSync('err', e.message); }
}
window.onSaved = () => { if(CLOUD_USER){window.HZCloud.queue(S);return;} if (PROFILE && PROFILE.auto && ghTok() && !LOCKED) { clearTimeout(pushT); pushT = setTimeout(() => ghPush().catch(e => setSync('err', e.message)), 15000); } };
window.addEventListener('beforeunload', () => { if (pushT && PROFILE && PROFILE.auto && ghTok()) { clearTimeout(pushT); try { fetch(GH + '/gists/' + lsGet(gistKey()), { method: 'PATCH', keepalive: true, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + ghTok(), 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [GFILE]: { content: syncPayload() } } }) }); } catch (e) { } } });
function syncStatusHTML() { const id = lsGet(gistKey()); return ghTok() ? `<div class="special"><span class="num" style="font-size:24px">${SYNCST.st === 'err' ? '⚠️' : SYNCST.st === 'busy' ? '⏳' : '☁️'}</span><div><b>Đã kết nối: ${esc((PROFILE && PROFILE.ghLogin) || 'GitHub')}</b><div class="small muted">${SYNCST.st === 'err' ? `<span style="color:var(--terra)">Lỗi: ${esc(SYNCST.msg)}</span>` : PROFILE && PROFILE.lastSync ? 'Đồng bộ lần cuối: ' + new Date(PROFILE.lastSync).toLocaleString('vi-VN') : 'Chưa đồng bộ lần nào'}${id ? ` · <a href="https://gist.github.com/${esc(id)}" target="_blank" rel="noopener">xem gist ↗</a>` : ''}</div></div></div>` : '<p class="small muted">Chưa kết nối.</p>'; }
ROUTES.account = el => {
  crumb([['Tài khoản & đồng bộ', null]]);
  if (!PROFILE) { el.innerHTML = `<div class="empty">Bạn đang dùng thử không có hồ sơ. <a class="btn pri" href="#welcome">Tạo hồ sơ</a></div>`; return; }
  const st = profileStats(PROFILE);
  el.innerHTML = `<section class="hero card" style="grid-template-columns:auto 1fr"><div style="font-size:84px;line-height:1" class="float">${PROFILE.avatar}</div><div><span class="chip">Hồ sơ học tập</span><h1 style="margin:10px 0 4px">${esc(PROFILE.name)}</h1><p class="muted" style="margin:0">${st.n}/${CORE.length} từ đã học · tạo ngày ${new Date(PROFILE.created).toLocaleDateString('vi-VN')}${PROFILE.ghLogin ? ' · ☁️ ' + esc(PROFILE.ghLogin) : ''}</p><div class="row" style="margin-top:14px"><a class="btn" href="#welcome">🔄 Đổi hồ sơ</a>${PROFILES.length < 2 ? '' : ''}</div></div></section>
  <div class="grid g2" style="margin-top:20px"><div class="card"><h2>Thông tin hồ sơ</h2><label class="lbl" for="aname">Tên hiển thị</label><input type="text" id="aname" maxlength="30" value="${esc(PROFILE.name)}"><span class="lbl" style="margin-top:12px">Biểu tượng</span>${avatarPicker(PROFILE.avatar)}
    <div class="row" style="margin-top:14px"><button class="btn pri" id="asave">Lưu</button></div>
    <h3 style="margin-top:22px">Mã PIN</h3><p class="small muted">${PROFILE.pin ? 'Hồ sơ đang có mã PIN.' : 'Chưa đặt mã PIN.'}</p><div class="row"><input type="password" inputmode="numeric" id="apin" maxlength="8" placeholder="PIN mới (4–8 số)" style="max-width:200px"><button class="btn" id="apinset">${PROFILE.pin ? 'Đổi PIN' : 'Đặt PIN'}</button>${PROFILE.pin ? '<button class="btn ghost" id="apinrm">Bỏ PIN</button>' : ''}</div>
    <h3 style="margin-top:22px">Xoá hồ sơ</h3><p class="small muted">Xoá vĩnh viễn tiến độ của hồ sơ này trên trình duyệt (bản trên GitHub, nếu có, vẫn giữ nguyên).</p><button class="btn terra" id="adel">Xoá hồ sơ “${esc(PROFILE.name)}”</button></div>
   <div class="card"><h2>☁️ Đồng bộ bằng tài khoản GitHub</h2><div id="syncst">${syncStatusHTML()}</div>
    ${ghTok() ? `<div class="row" style="margin-top:14px"><button class="btn pri" id="gpush">⬆ Đẩy lên ngay</button><button class="btn" id="gpull">⬇ Tải về từ GitHub</button></div><label class="row small" style="margin-top:12px"><input type="checkbox" id="gauto" ${PROFILE.auto !== false ? 'checked' : ''}> Tự động đồng bộ (tải về khi mở trang, đẩy lên 15 giây sau mỗi thay đổi)</label><button class="btn ghost sm" id="gdis" style="margin-top:12px">Ngắt kết nối trên trình duyệt này</button>`
    : `<p class="small">Đăng nhập bằng tài khoản GitHub để mang tiến độ sang máy khác: tiến độ được lưu vào một <b>secret gist</b> trong tài khoản GitHub <b>của chính bạn</b>. HANZI LAB không có máy chủ riêng và không nhận dữ liệu của bạn.</p>
      <ol class="small"><li>Mở <a href="https://github.com/settings/tokens/new?scopes=gist&description=HANZI%20LAB" target="_blank" rel="noopener">GitHub → tạo token</a> (Personal access token, classic), <b>chỉ tích quyền “gist”</b>, chọn thời hạn.</li><li>Sao chép token và dán vào ô dưới, bấm Kết nối.</li><li>Trên máy khác: mở trang, tạo hồ sơ, kết nối bằng token (có thể tạo token khác) → tiến độ tự tải về.</li></ol>
      <div class="row"><input type="password" id="gtok" placeholder="ghp_… hoặc github_pat_…" autocomplete="off" style="flex:1;min-width:220px" aria-label="GitHub token"><button class="btn pri" id="gcon">Kết nối</button></div>`}
    <div class="note warn small" style="margin-top:16px"><b>Lưu ý quyền riêng tư:</b> token chỉ lưu trong bộ nhớ của trình duyệt này (không nằm trong mã trang, không có trong tệp xuất JSON) và chỉ được gửi tới api.github.com. Secret gist không hiện công khai trong hồ sơ GitHub, nhưng <b>ai có đường link gist vẫn xem được</b> — đừng chia sẻ link. Ngắt kết nối sẽ xoá token khỏi trình duyệt; để thu hồi hẳn, xoá token trong cài đặt GitHub.</div></div></div>`;
  const pick = bindAvatar();
  $('#asave').onclick = () => { const n = $('#aname').value.trim(); if (!n) return toast('Tên không được để trống.'); PROFILE.name = n; PROFILE.avatar = pick(); saveProfiles(); toast('Đã lưu hồ sơ.'); render(); };
  $('#apinset').onclick = async () => { const v = $('#apin').value.trim(); if (!/^\d{4,8}$/.test(v)) return toast('Mã PIN gồm 4–8 chữ số.'); PROFILE.pin = await hashPin(v, PROFILE.id); saveProfiles(); sessionStorage.setItem('hanziLab.unlocked', PROFILE.id); toast('Đã đặt mã PIN.'); render(); };
  const rm = $('#apinrm'); if (rm) rm.onclick = () => { delete PROFILE.pin; saveProfiles(); toast('Đã bỏ mã PIN.'); render(); };
  $('#adel').onclick = async () => { if (!await confirmBox(`Xoá vĩnh viễn hồ sơ <b>${esc(PROFILE.name)}</b> và toàn bộ tiến độ trên trình duyệt này?`, 'Xoá')) return; ['hanziLab.v1.', 'hanziLab.tok.', 'hanziLab.gist.', 'hanziLab.backup.'].forEach(k => { try { localStorage.removeItem(k + PROFILE.id); } catch (e) { } }); PROFILES = PROFILES.filter(p => p.id !== PROFILE.id); saveProfiles(); try { localStorage.removeItem(CKEY); } catch (e) { } location.hash = 'welcome'; location.reload(); };
  const con = $('#gcon'); if (con) con.onclick = async () => { const t = $('#gtok').value.trim(); if (!/^(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,}$/.test(t)) return toast('Token không đúng dạng (bắt đầu bằng ghp_ hoặc github_pat_).'); con.disabled = true; con.textContent = 'Đang kết nối…';
    try { const r = await ghConnect(t); if (r.found) { const remote = await ghPull(); if (remote && await confirmBox(`Đã tìm thấy tiến độ HANZI LAB trong tài khoản <b>${esc(r.login)}</b> (cập nhật ${remote.updated ? new Date(remote.updated).toLocaleString('vi-VN') : 'không rõ'}). Dùng tiến độ đó cho hồ sơ này? (Tiến độ hiện tại được sao lưu.)`, 'Dùng bản GitHub')) { adoptRemote(remote); setSync('ok'); } else await ghPush(); } else await ghPush(); toast('Đã kết nối GitHub ☁️'); celebrate(); render(); }
    catch (e) { toast('Không kết nối được: ' + e.message); con.disabled = false; con.textContent = 'Kết nối'; } };
  const gp = $('#gpush'); if (gp) gp.onclick = async () => { try { await ghPush(); toast('Đã đẩy tiến độ lên GitHub.'); } catch (e) { toast('Lỗi: ' + e.message); } };
  const gl = $('#gpull'); if (gl) gl.onclick = async () => { try { const r = await ghPull(); if (!r) return toast('Chưa có dữ liệu trên GitHub.'); if (await confirmBox(`Thay tiến độ trên trình duyệt bằng bản GitHub (cập nhật ${r.updated ? new Date(r.updated).toLocaleString('vi-VN') : 'không rõ'})? Bản hiện tại được sao lưu, khôi phục được ở Cài đặt.`, 'Tải về')) { adoptRemote(r); setSync('ok'); toast('Đã tải tiến độ từ GitHub.'); render(); } } catch (e) { toast('Lỗi: ' + e.message); } };
  const ga = $('#gauto'); if (ga) ga.onchange = e => { PROFILE.auto = e.target.checked; saveProfiles(); toast(e.target.checked ? 'Đã bật tự động đồng bộ.' : 'Đã tắt tự động đồng bộ.'); };
  const gd = $('#gdis'); if (gd) gd.onclick = async () => { if (!await confirmBox('Ngắt kết nối GitHub trên trình duyệt này? (Gist trên GitHub không bị xoá.)', 'Ngắt kết nối')) return; ['hanziLab.tok.', 'hanziLab.gist.'].forEach(k => { try { localStorage.removeItem(k + PROFILE.id); } catch (e) { } }); delete PROFILE.ghLogin; delete PROFILE.lastSync; saveProfiles(); setSync('off'); render(); };
};
function gate() { if(CLOUD_USER){if(window.HZCloud.dirty&&!window.HZCloud.conflict)window.HZCloud.flush().catch(()=>{});}else if (PROFILE && !LOCKED) ghAutoStart(); render(); }

// ================= GUIDED LEARNING (10 steps) =================
const GSTEPS = ['Mục tiêu', 'Nghe & nhìn', 'Phân tích chữ', 'Mạng lưới chữ', 'Phát âm', 'Ngữ cảnh', 'Gợi nhớ chủ động', 'Luyện viết', 'Bài tập xen kẽ', 'Tổng kết'];
ROUTES.guided = (el, p) => {
  const [lid, st] = (p || '').split('|'); const l = LBYID[lid] || nextLesson(); const g = S.lessons[l.id] = S.lessons[l.id] || { step: 0, done: [] };
  let k = st != null && st !== '' ? +st : g.step; k = Math.max(0, Math.min(9, k)); g.step = k; save();
  crumb([['Lộ trình', 'roadmap'], [lessonLabel(l), 'lesson/' + l.id], ['Học có hướng dẫn', null]]);
  const ws_ = l.words.map(id => W[id]); const chars = uniq(ws_.flatMap(wordChars)).filter(c => C[c]);
  const keyChars = chars.filter(c => C[c].tree && STROKES[c]).slice(0, 6);
  const earlier = new Set(LESSONS.slice(0, LESSONS.indexOf(l)).flatMap(x => x.words.flatMap(id => wordChars(W[id]))));
  const reused = chars.filter(c => earlier.has(c)), fresh = chars.filter(c => !earlier.has(c));
  const body = [
    () => `<h2>Bước 1 · Mục tiêu bài “${esc(l.zh)}”</h2><p>${esc(l.vi)} — chủ đề <b>${esc(l.topic)}</b>.</p><ul>${l.goals.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${l.grammar.length ? `<p class="small"><b>Ngữ pháp:</b> ${l.grammar.map(esc).join(' · ')}</p>` : ''}${l.pinyin.length ? `<p class="small"><b>Ngữ âm:</b> ${l.pinyin.map(esc).join(' · ')}</p>` : ''}<div class="note">Bài có <b>${ws_.length}</b> từ, <b>${fresh.length}</b> chữ Hán mới và <b>${reused.length}</b> chữ đã gặp ở bài trước. Thời gian dự kiến: 25–40 phút. Có thể dừng bất cứ lúc nào — bước hiện tại được lưu.</div>`,
    () => `<h2>Bước 2 · Nghe & nhìn từ mới</h2><p class="small muted">Nghe từng từ, nhìn chữ và đoán nghĩa trước khi đọc nghĩa (dual coding: hình chữ + âm + nghĩa). Các từ được thêm vào lịch ôn khi bạn sang bước tiếp.</p><div class="grid g2">${ws_.map(w => `<div class="card row" style="align-items:center"><span class="hz" style="font-size:40px">${esc(w.w)}</span>${iconOf(w) ? `<span style="font-size:30px">${iconOf(w)}</span>` : ''}<div style="flex:1"><div class="py">${esc(w.py)}</div><details><summary class="small">Hiện nghĩa</summary><b>${esc(w.vi)}</b> <span class="tiny muted">${esc(hvOf(w))}</span></details></div>${sayBtn(w.w)}</div>`).join('')}</div>`,
    () => `<h2>Bước 3 · Phân tích chữ</h2><p class="small muted">Những chữ có cấu tạo nhiều thành phần. Nhấn để mở DNA Lab đầy đủ.</p><div class="grid g3">${keyChars.map(c => `<a class="card" href="#dna/${encodeURIComponent(c)}" style="text-decoration:none;color:inherit"><div class="tzg" style="max-width:160px;margin:auto"><div class="dnastage" style="width:88%">${charSVG(c)}</div></div><p class="small" style="margin-top:8px"><span class="hz" style="font-size:22px">${esc(c)}</span> = ${rolesOf(c).parts.map(p => `<span class="hz role-${p.role === 'ideo' ? 'sem' : p.role}">${esc(p.ch)}</span>`).join(' + ')} · ${esc((C[c].ety || {}).typeVi || '')}</p><p class="tiny"><span class="tag a">Liên tưởng AI</span> ${esc(C[c].mn || '')}</p></a>`).join('') || '<p class="muted">Các chữ của bài đều là chữ độc thể.</p>'}</div><div class="legend" style="margin-top:10px">${['sem', 'pho', 'pic', 'unk'].map(x => `<span><i style="background:${ROLE[x][1]}"></i>${ROLE[x][0]}</span>`).join('')}</div>`,
    () => `<h2>Bước 4 · Mạng lưới chữ</h2><p>Chữ cũ xuất hiện lại: ${reused.map(c => `<a class="hz" style="font-size:24px;text-decoration:none" href="#dna/${encodeURIComponent(c)}">${esc(c)}</a>`).join(' ') || '—'}</p><p>Chữ mới: ${fresh.map(c => `<a class="hz" style="font-size:24px;text-decoration:none" href="#dna/${encodeURIComponent(c)}">${esc(c)}</a>`).join(' ')}</p>${l.rad ? `<p>Bộ thủ của bài: ${[...l.rad].map(r => `<a href="#radicals/${encodeURIComponent(r)}" class="hz" style="font-size:28px;text-decoration:none">${esc(r)}</a> ${esc(CV[r] ? CV[r].name : '')}`).join(' · ')}</p>` : ''}<div class="grid g2">${fresh.slice(0, 8).map(c => { const fam = Object.values(C).filter(x => x.c !== c && C[c].rad && x.rad === C[c].rad).slice(0, 6); return fam.length ? `<div class="card small"><span class="hz" style="font-size:26px">${esc(c)}</span> cùng bộ <span class="hz">${esc(C[c].rad)}</span> với: ${fam.map(x => `<span class="hz" style="font-size:20px">${esc(x.c)}</span>`).join(' ')}</div>` : ''; }).join('')}</div>`,
    () => `<h2>Bước 5 · Phát âm</h2>${ws_.map(w => `<div class="row" style="margin:6px 0"><span class="hz" style="font-size:26px;width:90px">${esc(w.w)}</span><span class="py" style="width:130px">${esc(w.py)}</span>${sayBtn(w.w)}<span class="small muted">${w.cpy.map(p => TONE_VI[toneOf(p)].split(' (')[0]).join(' + ')}</span></div>${sandhiNotes(w).map(x => `<p class="tiny" style="margin:0 0 0 100px">• ${x}</p>`).join('')}`).join('')}<p><a href="#pron">Mở Pronunciation Lab để ghi âm tự so sánh →</a></p>`,
    () => `<h2>Bước 6 · Ngữ cảnh</h2><div class="dlg">${l.dlg.map(d => `<div class="line"><span class="who">${esc(d.s)}</span><div><div class="sent">${ruby(d.t, d.p)} ${sayBtn(d.t.join(''))}</div><details class="small"><summary>Bản dịch</summary>${esc(d.vi)}</details></div></div>`).join('')}</div>`,
    () => `<h2>Bước 7 · Gợi nhớ chủ động</h2><p class="small muted">Nhìn nghĩa, tự nói ra từ tiếng Trung, rồi mới mở đáp án. Tự đánh giá trung thực.</p><div class="grid g2" id="gar">${shuffle(ws_).map(w => `<div class="card"><b>${esc(w.vi)}</b><details><summary class="small">Đáp án</summary><span class="hz" style="font-size:30px">${esc(w.w)}</span> <span class="py">${esc(w.py)}</span><div class="row" style="margin-top:6px"><button class="btn sm" data-g="1" data-id="${esc(w.id)}">Quên</button><button class="btn sm" data-g="2" data-id="${esc(w.id)}">Khó</button><button class="btn sm" data-g="3" data-id="${esc(w.id)}">Nhớ</button></div></details></div>`).join('')}</div>`,
    () => `<h2>Bước 8 · Luyện viết</h2><p class="small muted">Viết 2–3 chữ mới quan trọng nhất. Bấm để mở Writing Studio.</p><div class="row">${fresh.filter(c => STROKES[c]).slice(0, 10).map(c => `<a class="btn" href="#write/${encodeURIComponent(c)}"><span class="hz" style="font-size:26px">${esc(c)}</span><span class="tiny">${C[c].sc} nét</span>${S.notes['wr:' + c] ? ' ✓' : ''}</a>`).join('')}</div>`,
    () => `<h2>Bước 9 · Bài tập xen kẽ</h2><div id="gq"></div>`,
    () => `<h2>Bước 10 · Tổng kết</h2><p>Đã tiếp cận <b>${lessonProgress(l).intro}/${l.words.length}</b> từ của bài. Tất cả từ đã vào lịch ôn: lần ôn tới theo quy tắc 0 → 1 → 3 → 7 → 14 → 30 → 60 ngày.</p><div class="wcards">${ws_.map(wcard).join('')}</div><div class="row" style="margin-top:14px"><a class="btn pri" href="#flash/lesson:${l.id}">Ôn bằng flashcard</a>${LESSONS[LESSONS.indexOf(l) + 1] ? `<a class="btn" href="#guided/${LESSONS[LESSONS.indexOf(l) + 1].id}|0">Bài tiếp theo →</a>` : ''}</div>`
  ];
  el.innerHTML = `<div class="row"><h1 style="margin:0">Học có hướng dẫn · <span class="hz">${esc(l.zh)}</span></h1><span class="sp"></span><a class="btn sm ghost" href="#lesson/${l.id}">Trang bài</a></div>
  <div class="steps" role="tablist">${GSTEPS.map((n, i) => `<button class="${i === k ? 'on' : g.done.includes(i) ? 'done' : ''}" data-s="${i}">${i + 1}. ${n}</button>`).join('')}</div>
  <div class="card">${body[k]()}</div><div class="row" style="margin-top:14px">${k ? `<button class="btn" data-s="${k - 1}">← Bước trước</button>` : ''}<span class="sp"></span>${k < 9 ? `<button class="btn pri" data-s="${k + 1}" data-next>Hoàn thành bước ${k + 1} →</button>` : `<a class="btn pri" href="#dashboard">Xong</a>`}</div>`;
  el.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { if (b.dataset.next != null) { if (!g.done.includes(k)) g.done.push(k); if (k === 1) l.words.forEach(introduce); } save(); go('guided', l.id + '|' + b.dataset.s); return; }
    const r = e.target.closest('#gar [data-g]'); if (r) { introduce(r.dataset.id); rate(r.dataset.id, 'meaning', +r.dataset.g); r.parentElement.innerHTML = `<span class="chip ${+r.dataset.g === 1 ? 'terra' : 'jade'}">Đã ghi nhận</span>`; } };
  if (k === 8) runQuiz($('#gq'), makeSet('mini', ws_), { title: 'Bài tập của ' + lessonLabel(l), test: true, scope: l.id });
  if (k === 9 && !g.done.includes(9)) { g.done.push(9); l.words.forEach(introduce); save(); }
};
ROUTES.quick = el => {
  crumb([['Học nhanh 5 phút', null]]);
  const ids = uniq(dueList().map(d => d.id)).slice(0, 4).concat(newCandidates(Math.min(3, Math.max(0, S.settings.newPerDay - newToday())))); let i = 0;
  if (!ids.length) { el.innerHTML = '<div class="empty">Không còn từ đến hạn và đã đủ giới hạn từ mới hôm nay. <a href="#practice">Làm bài tập thêm</a></div>'; return; }
  const show = () => { if (i >= ids.length) { el.innerHTML = `<h1>Học nhanh — kiểm tra</h1><div id="qq"></div>`; runQuiz($('#qq'), shuffle(ids.flatMap(id => [genQ('meaning', id), genQ('listen', id)])).slice(0, 8), { title: 'Học nhanh' }); return; }
    const w = W[ids[i]]; const isRev = !!(S.words[w.id] && S.words[w.id].intro); introduce(w.id);
    el.innerHTML = `<div class="row small muted"><span>Học nhanh · từ ${i + 1}/${ids.length}</span><span class="sp"></span><span>${isRev ? 'ôn lại' : 'từ mới'}</span></div><div class="card hero" style="margin-top:8px"><div><span class="bigchar">${esc(w.w)}</span><div class="row"><span class="py" style="font-size:24px">${esc(w.py)}</span>${sayBtn(w.w)}</div><p style="font-size:20px">${esc(w.vi)}</p><p class="small muted">${esc(hvOf(w))} · ${wordLoc(w)}</p><div class="sent" style="font-size:22px">${ruby(w.ex.t, w.ex.p)}</div><p class="tr">${esc(w.exvi)}</p></div><div>${formation(w)}</div></div><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn pri" id="qn">Tiếp →</button></div>`;
    speak(w.w); $('#qn').onclick = () => { i++; show(); }; $('#qn').focus(); };
  show();
};
// ================= SETTINGS, EXPORT / IMPORT =================
function fileOut(name, text, mime) {
  let ok = false; try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); ok = true; } catch (e) { }
  drawer(`<h2>Xuất dữ liệu</h2><p class="small">${ok ? `Đã yêu cầu trình duyệt tải tệp <b>${esc(name)}</b>.` : ''} Nếu trình duyệt chặn tải xuống (ví dụ khi xem trong khung nhúng), hãy sao chép nội dung dưới đây và lưu thành tệp <b>${esc(name)}</b>.</p><textarea id="outtxt" style="min-height:300px;font:12px ui-monospace,monospace" readonly>${esc(text)}</textarea><div class="row" style="margin-top:8px"><button class="btn pri" id="outcp">Sao chép</button></div>`);
  $('#outcp').onclick = async () => { const t = $('#outtxt'); try { await navigator.clipboard.writeText(t.value); toast('Đã sao chép.'); } catch (e) { t.select(); document.execCommand && document.execCommand('copy'); toast('Đã chọn nội dung — nhấn Ctrl/Cmd+C.'); } };
}
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
function exportCSV() { const rows = [['hanzi', 'pinyin', 'han_viet', 'nghia', 'tu_loai', 'cap', 'bai', 'loai', 'muc_ghi_nho', 'kho', 'so_loi']].concat(DB.words.map(w => [w.w, w.py, hvOf(w), w.vi, w.pos, 'HSK' + w.lv, w.ls || '', TYPE_VI[w.type], LEVELS[level(w.id)], S.words[w.id] && S.words[w.id].hard ? 1 : 0, errCount(w.id)])); fileOut('hanzi-lab-tu-vung.csv', '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv'); }
function exportAnki(scope) { const ws_ = scope === 'learned' ? DB.words.filter(w => S.words[w.id] && S.words[w.id].intro) : DB.words; const clean = s => String(s).replace(/[\t\n]/g, ' ');
  const lines = ['#separator:tab', '#html:true', '#tags column:3', '#notetype:Basic', '#deck:Hanzi Lab'].concat(ws_.map(w => [clean(w.w), clean(`${w.py}<br>${w.vi}<br><small>${hvOf(w)} · ${w.pos}</small>${w.ex.t.length ? `<br>${w.ex.t.join('')}<br><small>${w.exvi}</small>` : ''}`), `HSK${w.lv}${w.ls ? '::Bai' + w.ls : ''} ${w.type}`].join('\t')));
  fileOut('hanzi-lab-anki.txt', lines.join('\n'), 'text/plain'); }
const BACKUP = 'hanziLab.backup.' + (CURP || 'guest');
ROUTES.settings = el => {
  crumb([['Cài đặt & dữ liệu', null]]); const st = S.settings;
  el.innerHTML = `<h1>Cài đặt</h1><div class="grid g2"><div class="card"><h2>Mục tiêu & cá nhân hoá</h2>
   <label class="lbl" for="sgoal">Mục tiêu</label><input type="text" id="sgoal" value="${esc(st.goal)}">
   <div class="grid g2" style="margin-top:10px"><div><label class="lbl" for="snew">Từ mới mỗi ngày</label><input type="number" id="snew" min="0" max="60" value="${st.newPerDay}"></div><div><label class="lbl" for="smax">Lượt ôn tối đa / phiên</label><input type="number" id="smax" min="10" max="500" value="${st.maxReviews}"></div>
   <div><label class="lbl" for="smin">Phút học mỗi ngày</label><input type="number" id="smin" min="5" max="180" value="${st.minutes}"></div><div><label class="lbl" for="slv">Cấp độ đang học</label><select id="slv"><option value="hsk1">HSK 1</option><option value="hsk2">HSK 2</option><option value="hsk3">HSK 3</option><option value="hsk4">HSK 4</option><option value="hsk5">HSK 5</option><option value="hsk6">HSK 6</option><option value="all">Tất cả</option></select></div>
   <div><label class="lbl" for="sprio">Ưu tiên kỹ năng</label><select id="sprio"><option value="recog">Nhận diện & nghĩa</option><option value="listen">Nghe</option><option value="write">Viết</option></select></div><div><label class="lbl" for="sdet">Mức chi tiết giải thích chữ</label><select id="sdet"><option value="brief">Ngắn gọn</option><option value="normal">Tiêu chuẩn</option><option value="full">Đầy đủ</option></select></div>
   <div><label class="lbl" for="srate">Tốc độ đọc (giọng máy)</label><input type="range" id="srate" min="0.4" max="1.2" step="0.1" value="${st.rate}"></div><div><label class="lbl" for="sgrid">Ô luyện viết</label><select id="sgrid"><option value="tian">田字格</option><option value="mi">米字格</option></select></div></div>
   <div class="row" style="margin-top:10px"><label class="row small"><input type="checkbox" id="spy" ${st.showPy ? 'checked' : ''}> Hiện pinyin mặc định</label><label class="row small"><input type="checkbox" id="svi" ${st.showVi ? 'checked' : ''}> Hiện bản dịch mặc định</label></div></div>
  <div class="card"><h2>Giao diện</h2><span class="lbl">Chế độ màu</span><div class="seg" id="stheme">${[['auto', 'Theo hệ thống'], ['light', 'Sáng'], ['dark', 'Tối']].map(([k, n]) => `<button data-t="${k}" class="${st.theme === k ? 'on' : ''}">${n}</button>`).join('')}</div>
   <div class="row" style="margin-top:12px"><label class="row small"><input type="checkbox" id="srm" ${st.reduceMotion ? 'checked' : ''}> Giảm chuyển động</label><label class="row small"><input type="checkbox" id="sfont" ${st.webfont !== false ? 'checked' : ''}> Tải phông Noto/Be Vietnam Pro từ Google Fonts</label></div>
   <p class="tiny muted">Tắt phông web thì ứng dụng không kết nối Google Fonts và dùng phông có sẵn của máy. Áp dụng khi tải lại trang.</p>
   <button class="btn" id="sfocus" style="margin-top:8px">Bật/tắt chế độ tập trung <span class="kbd">F</span></button>
   <h2 style="margin-top:18px">Dữ liệu học tập</h2><p class="small">Tiến độ của hồ sơ <b>${esc(PROFILE ? PROFILE.name : "dùng thử")}</b> lưu trong <b>localStorage</b> của trình duyệt này, tách riêng với các hồ sơ khác. Không có máy chủ riêng; chỉ khi bạn tự bật <a href="#account">đồng bộ GitHub</a> thì tiến độ mới được gửi tới tài khoản GitHub của bạn.</p>
   <div class="row"><button class="btn" id="xjson">Xuất tiến độ (JSON)</button><label class="btn">Nhập tiến độ<input type="file" id="ijson" accept=".json,application/json" hidden></label><button class="btn" id="ipaste">Dán JSON</button></div>
   <div class="row" style="margin-top:8px"><button class="btn" id="xcsv">Xuất từ vựng CSV</button><button class="btn" id="xanki">Xuất Anki (tất cả)</button><button class="btn" id="xanki2">Xuất Anki (từ đã học)</button></div>
   <div class="row" style="margin-top:8px"><button class="btn terra" id="sreset">Đặt lại toàn bộ tiến độ</button><button class="btn" id="srestore" ${localStorage.getItem(BACKUP) ? '' : 'disabled'}>Khôi phục bản sao lưu trước khi đặt lại</button></div>
   <p class="tiny muted">Tệp Anki: văn bản phân tách bằng tab, có dòng tiêu đề <code>#separator:tab</code> — dùng File → Import trong Anki 2.1.54 trở lên.</p></div></div>
  <div class="card" style="margin-top:14px" id="rules"><h2>Quy tắc ôn tập (công khai)</h2>
   <ol class="small"><li>Mỗi từ được theo dõi riêng cho <b>7 kỹ năng</b>: ${Object.values(SKILLS).join(', ')}. Từ mới bắt đầu với 3 kỹ năng (nhận diện, nghĩa, pinyin) + kỹ năng bạn ưu tiên.</li>
   <li>Khoảng ôn theo bước: <b>${IVL.join(' → ')}</b> ngày (bước 0 = ôn lại sau 10 phút). Sau bước 6: 60 × 1,5^(bước−6) ngày.</li>
   <li><b>Quên</b> → về bước 0, ôn lại sau 10 phút, ghi vào 错题本. <b>Khó</b> → giữ bước (tối thiểu 1), hẹn ½ khoảng hiện tại (≥ 1 ngày). <b>Nhớ</b> → +1 bước. <b>Dễ</b> → +2 bước.</li>
   <li>Câu trả lời <b>chấm tự động</b> (trắc nghiệm, nối, sắp xếp) chỉ đưa kỹ năng tối đa tới bước 2 (3 ngày) — một câu trắc nghiệm đúng không bao giờ làm từ thành “ghi nhớ ổn định”. Sai → bước 0.</li>
   <li>Mức ghi nhớ của từ: <b>Chưa học</b> (chưa mở) → <b>Đã tiếp cận</b> (đã giới thiệu, chưa ôn) → <b>Đang ghi nhớ</b> (đã ôn) → <b>Biết vận dụng</b> (nhận diện & nghĩa ≥ bước 3 và vận dụng ≥ bước 2) → <b>Ghi nhớ ổn định</b> (nhận diện, nghĩa, pinyin ≥ bước 5 — tức ≥ 30 ngày — và vận dụng ≥ bước 3).</li>
   <li>Sai cùng một lỗi ≥ 2 lần → từ được đánh dấu khó. Mọi lỗi đưa kỹ năng liên quan về hạn ôn ngay.</li>
   <li>Luyện viết: 0 lỗi = Nhớ, 1–2 lỗi = Khó, ≥ 3 lỗi = Quên (chấm tự động, giới hạn như mục 4).</li></ol></div>`;
  const bind = (id, k, f = v => v) => $(id).onchange = e => { st[k] = f(e.target.type === 'checkbox' ? e.target.checked : e.target.value); save(); toast('Đã lưu.'); };
  $('#slv').value = st.level; $('#sprio').value = st.prio; $('#sdet').value = st.detail; $('#sgrid').value = st.grid;
  bind('#sgoal', 'goal'); bind('#snew', 'newPerDay', v => Math.max(0, Math.min(60, +v || 0))); bind('#smax', 'maxReviews', v => Math.max(10, +v || 120)); bind('#smin', 'minutes', v => +v || 15); bind('#slv', 'level'); bind('#sprio', 'prio'); bind('#sdet', 'detail'); bind('#srate', 'rate', v => +v); bind('#sgrid', 'grid'); bind('#spy', 'showPy'); bind('#svi', 'showVi'); bind('#sfont', 'webfont');
  $('#srm').onchange = e => { st.reduceMotion = e.target.checked; save(); applyTheme(); };
  $('#stheme').onclick = e => { const b = e.target.closest('button'); if (!b) return; st.theme = b.dataset.t; save(); applyTheme(); $$('#stheme button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#sfocus').onclick = () => document.body.classList.toggle('focus');
  $('#xjson').onclick = () => fileOut(`hanzi-lab-tien-do-${today()}.json`, JSON.stringify(S, null, 1), 'application/json');
  $('#xcsv').onclick = exportCSV; $('#xanki').onclick = () => exportAnki('all'); $('#xanki2').onclick = () => exportAnki('learned');
  const importText = async txt => { let d; try { d = JSON.parse(txt); } catch (e) { toast('Tệp không phải JSON hợp lệ.'); return; } if (!d || typeof d !== 'object' || !d.settings || !d.words) { toast('JSON không đúng định dạng tiến độ Hanzi Lab.'); return; }
    if (await confirmBox('Nhập tiến độ sẽ <b>thay thế</b> dữ liệu hiện tại (bản hiện tại được sao lưu để có thể khôi phục). Tiếp tục?', 'Nhập')) { localStorage.setItem(BACKUP, JSON.stringify(S)); S = Object.assign(DEF(), d, { settings: Object.assign(DEF().settings, d.settings) }); save(); toast('Đã nhập tiến độ.'); setTimeout(render, 150); } };
  $('#ijson').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importText(r.result); r.readAsText(f); };
  $('#ipaste').onclick = () => { drawer(`<h2>Dán JSON tiến độ</h2><textarea id="pj" style="min-height:300px"></textarea><button class="btn pri" id="pjok" style="margin-top:8px">Nhập</button>`); $('#pjok').onclick = () => { closeDrawer(); importText($('#pj').value); }; };
  $('#sreset').onclick = async () => { if (await confirmBox('Xoá <b>toàn bộ</b> tiến độ, lỗi sai, ghi chú và cài đặt? Một bản sao lưu sẽ được giữ để khôi phục.', 'Đặt lại')) { localStorage.setItem(BACKUP, JSON.stringify(S)); S = DEF(); save(); toast('Đã đặt lại.'); setTimeout(render, 150); } };
  $('#srestore').onclick = async () => { const b = localStorage.getItem(BACKUP); if (!b) return; if (await confirmBox('Khôi phục bản sao lưu? Dữ liệu hiện tại sẽ bị thay thế.', 'Khôi phục')) { try { S = JSON.parse(b); save(); toast('Đã khôi phục.'); setTimeout(render, 150); } catch (e) { toast('Bản sao lưu hỏng.'); } } };
};
// ================= SOURCES, COVERAGE, GUIDE, LIMITATIONS =================
ROUTES.sources = (el, p) => {
  crumb([['Nguồn, độ phủ & hướng dẫn', null]]);
  const lastPage = { 1: 119, 2: 134 };
  const rows = LESSONS.map((l, i) => { const nx = LESSONS[i + 1]; const end = nx && nx.lv === l.lv ? nx.page - 1 : lastPage[l.lv]; const ver = DB.words.filter(w => w.occ.some(o => o.lv === l.lv && o.ls === l.n)).length; const dep = l.words.filter(id => { const w = W[id]; return w && w.vi && w.ex && w.ex.t.length && w.cpy.length && wordChars(w).every(c => C[c]); }).length; return { l, end, ver, dep }; });
  const supp = DB.words.filter(w => w.type === 'supp'); const ext = DB.words.filter(w => w.type === 'ext');
  const tot = rows.reduce((a, r) => a + r.ver, 0);
  el.innerHTML = `<h1>Nguồn, độ phủ & hướng dẫn</h1>
  <div class="tabs" id="stabs">${[['cov', 'Bảng đối chiếu'], ['src', 'Nguồn & giấy phép'], ['guide', 'Hướng dẫn sử dụng'], ['lim', 'Giới hạn & chưa làm được']].map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</div><div id="sbody"></div>`;
  const B = {
    cov: () => `<div class="note src small">Cách xác minh: danh sách từ của mỗi bài được chép lại từ bảng <b>词语总表</b> cuối mỗi sách (HSK 1: trang in 120–127 / ảnh 140–147; HSK 2: trang 135–142) — các trang này được <b>đọc trực tiếp bằng mắt</b> trên ảnh trang FlipHTML5, rồi đối chiếu số bài từng từ. “Số từ xác minh” = số mục trong bảng từ thuộc bài đó (kể cả danh từ riêng, 超纲词, 旧字新词). “Đã triển khai” = số từ có hồ sơ đầy đủ trong app (nghĩa, pinyin từng chữ, câu ví dụ, dữ liệu chữ).</div>
     <div class="card scroll" style="margin-top:12px"><table><thead><tr><th>Cấp độ</th><th>Bài</th><th>Trang (sách in)</th><th class="num">Số từ xác minh</th><th class="num">Số từ triển khai</th><th>Trạng thái</th></tr></thead><tbody>${rows.map(r => `<tr><td>HSK ${r.l.lv}</td><td><a href="#lesson/${r.l.id}">${r.l.n}. <span class="hz">${esc(r.l.zh)}</span></a></td><td class="num">${r.l.page}–${r.end}</td><td class="num">${r.ver}</td><td class="num">${r.dep}</td><td>${r.dep >= r.ver ? '<span class="chip jade">Đầy đủ</span>' : `<span class="chip gold">Thiếu ${r.ver - r.dep}</span>`}</td></tr>`).join('')}
     <tr><td colspan="3"><b>Tổng từ trong bài</b></td><td class="num"><b>${tot}</b></td><td class="num"><b>${rows.reduce((a, r) => a + r.dep, 0)}</b></td><td></td></tr>
     <tr><td>HSK 1–2</td><td>Mục 补充 (từ bổ sung ghép từ chữ đã học)</td><td>cuối các bài</td><td class="num">${supp.length}</td><td class="num">${supp.length}</td><td><span class="chip gold">Chưa gắn số bài</span></td></tr>
     <tr><td>—</td><td>Từ mở rộng ngoài giáo trình</td><td>—</td><td class="num">0</td><td class="num">${ext.length}</td><td><span class="chip grey">${ext.map(w => esc(w.w)).join(', ')} (ví dụ mẫu)</span></td></tr></tbody></table></div>
     <p class="small">Một từ có thể xuất hiện ở hai cấp (ví dụ từ HSK 1 được ghi lại là 旧字新词 ở HSK 2) — khi đó nó được đếm ở cả hai bài nhưng chỉ có một hồ sơ, giữ nguyên các lần xuất hiện (xem tab Tổng quan của từ). Từ đa âm như 长 cháng / zhǎng có hai hồ sơ riêng.</p>
     <h3>Tình trạng đọc các trang sách</h3><ul class="small"><li>HSK 1 (${DB.course[0].pages} trang ảnh) và HSK 2 (${DB.course[1].pages} trang ảnh): <b>đã tải toàn bộ ảnh trang</b> từ FlipHTML5 và chạy nhận dạng ký tự (OCR) tự động.</li><li><b>Đọc trực tiếp bằng mắt</b>: mục lục (HSK 1 ảnh 3–21, HSK 2 ảnh 3–13) và bảng từ/汉字/偏旁 cuối sách (HSK 1 ảnh 140–150, HSK 2 trang 135–143). Thông tin bài (tên, chủ đề, ngữ pháp, bộ thủ) lấy từ mục lục.</li><li>Trang nội dung bài chỉ được đọc qua OCR. Bản HSK 2 là bản scan; OCR nhiều chỗ kém, trang ảnh <b>14 và 70 của HSK 2 gần như không nhận được chữ</b>. Vì vậy hội thoại trong app là <b>biên soạn lại</b> theo tình huống của bài, không phải bản chép của sách, và không đối chiếu từng câu.</li><li>Không sao chép bài khoá, bài tập hay chú giải của sách; nghĩa tiếng Việt, ví dụ, mẹo nhớ là do người biên soạn viết.</li></ul>`,
    src: () => `<div class="grid g2">${[
      ['HSK标准教程 1', `${esc(DB.course[0].publisher)}. ${esc(DB.course[0].edition)}.`, DB.course[0].url, 'Nguồn danh sách từ, thứ tự bài, bộ thủ theo bài. Chỉ dùng dữ kiện (từ, số bài, số trang).'],
      ['HSK标准教程 2 (bản tiếng Việt)', `${esc(DB.course[1].publisher)}. ${esc(DB.course[1].edition)}.`, DB.course[1].url, 'Như trên.'],
      ['Make Me a Hanzi — dictionary.txt & graphics.txt', 'Shaunak Kishore. Phân rã IDS, loại chữ (hình thanh/hội ý/tượng hình), thành phần biểu nghĩa/biểu âm, gợi ý nguồn gốc (tiếng Anh), đường nét SVG và ánh xạ nét → thành phần. graphics.txt: Arphic Public License; dictionary.txt: dựa một phần trên Unihan và cjklib — xem tệp COPYING của dự án.', 'https://github.com/skishore/makemeahanzi', 'Lớp 2–4 của Character DNA; tô màu thành phần.'],
      ['Hanzi Writer 3.7.3', 'David Chanin. Giấy phép MIT. Được nhúng nguyên trong tệp này.', 'https://hanziwriter.org', 'Hoạt hoạ thứ tự nét và chấm từng nét trong Writing Studio.'],
      ['hanzi-writer-data 2.0.1', 'Dữ liệu nét chuyển từ Make Me a Hanzi; giấy phép Arphic Public License (dữ liệu bắt nguồn từ phông AR PL KaitiM GB và AR PL UKai do Arphic Technology phát hành). Nhúng dữ liệu của ' + Object.keys(STROKES).length + ' chữ/thành phần.', 'https://github.com/chanind/hanzi-writer-data', 'Mọi hình chữ SVG trong app.'],
      ['CC-CEDICT', 'MDBG. Creative Commons Attribution-ShareAlike 4.0.', 'https://cc-cedict.org/wiki/', 'Tham khảo pinyin cho câu ví dụ khi build dữ liệu.'],
      ['Unicode Unihan Database', 'Unicode, Inc. Unicode License v3.', 'https://www.unicode.org/charts/unihan.html', 'Dạng phồn thể (kTraditionalVariant), một số âm Hán Việt (kVietnamese) để đối chiếu.'],
      ['pypinyin', 'Giấy phép MIT. Chỉ dùng khi build dữ liệu, không nhúng.', 'https://github.com/mozillazg/python-pinyin', 'Sinh pinyin từng chữ cho câu ví dụ, sau đó sửa tay.'],
      ['Phông chữ Noto Serif SC, Noto Sans SC, Be Vietnam Pro', 'SIL Open Font License 1.1, tải từ Google Fonts (có thể tắt trong Cài đặt).', 'https://fonts.google.com', 'Hiển thị.']
    ].map(([t, d, u, use]) => `<div class="card"><h3>${esc(t)}</h3><p class="small">${d}</p><p class="small"><b>Dùng cho:</b> ${esc(use)}</p><a class="small" href="${u}" target="_blank" rel="noopener">${esc(u)}</a></div>`).join('')}</div>
     <div class="card" style="margin-top:14px"><h3>Nguồn từ nguyên được dẫn link nhưng KHÔNG truy cập được khi biên soạn</h3><p class="small">Dong Chinese (dong-chinese.com), Outlier Linguistics, 漢語多功能字庫 (CUHK), Wiktionary, MDBG — mạng của môi trường biên soạn chặn các trang này. App chỉ đặt liên kết để bạn tự kiểm tra; mọi nhận định về chữ cổ chưa được đối chiếu với các nguồn này đều ghi rõ là “chưa đối chiếu trực tiếp”.</p></div>
     <div class="card" style="margin-top:14px"><h3>Thông báo giấy phép Arphic Public License (tóm tắt)</h3><p class="small">Dữ liệu nét chữ (graphics.txt của Make Me a Hanzi và hanzi-writer-data) có nguồn gốc từ phông “AR PL KaitiM GB” và “AR PL UKai” © 1994–1999 Arphic Technology Co., Ltd., phân phối theo ARPHIC PUBLIC LICENSE. Giấy phép cho phép sao chép và phân phối lại, kèm điều kiện giữ thông báo bản quyền và giấy phép; toàn văn bên dưới.</p><details><summary class="small">Toàn văn ARPHIC PUBLIC LICENSE (nhúng kèm)</summary><pre style="white-space:pre-wrap;font-size:12px">${esc(($('#lic-apl') || {}).textContent || '')}</pre></details><h3>MIT License — Hanzi Writer</h3><p class="tiny muted">Copyright (c) 2014 David Chanin. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files, to deal in the Software without restriction… THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND. </p><details><summary class="small">Toàn văn MIT License</summary><pre style="white-space:pre-wrap;font-size:12px">${esc(($('#lic-mit') || {}).textContent || '')}</pre></details></div>`,
    guide: () => `<div class="card"><ol><li><b>Bắt đầu</b>: Hôm nay → “Bắt đầu HSK 1 · Bài 1” mở chế độ <b>Học có hướng dẫn</b> 10 bước. Bước 2 đưa từ của bài vào lịch ôn.</li><li><b>Mỗi ngày</b>: Hôm nay → “Ôn … từ đến hạn”, hoặc Flashcard (chế độ “Hôm nay”). Phím: <span class="kbd">Space</span> lật thẻ, <span class="kbd">1</span>–<span class="kbd">4</span> Quên/Khó/Nhớ/Dễ, <span class="kbd">H</span> đánh dấu khó, <span class="kbd">A</span> xem phân tích. Điện thoại: vuốt trái = Quên, phải = Nhớ.</li><li><b>Tra từ</b>: ô tìm kiếm phía trên (phím <span class="kbd">/</span>) nhận chữ Hán, pinyin có/không dấu (<i>xiexie</i>), âm Hán Việt (<i>tạ</i>), nghĩa Việt, bộ thủ (<i>氵</i>), thành phần, bài (<i>2-5</i>) hoặc chủ đề.</li><li><b>Hiểu chữ</b>: Character DNA Lab — chế độ “Phân tích cấu tạo” tách chữ thành các thành phần tô màu theo chức năng; nhấn thành phần để phân rã tiếp; “Tự ghép chữ” để tự luyện.</li><li><b>Viết</b>: Writing Studio — Xem mẫu → Tô theo nét mờ → Viết có gợi ý → Viết không nhìn.</li><li><b>Phát âm</b>: cần giọng đọc tiếng Trung cài trên máy (xem trang Phát âm). Ghi âm chỉ để tự nghe lại.</li><li><b>Sao lưu</b>: Cài đặt → Xuất tiến độ (JSON). Dữ liệu chỉ nằm trong trình duyệt; xoá dữ liệu duyệt web sẽ mất tiến độ.</li><li><b>Màu sắc</b>: <span class="chip jade">xanh ngọc = biểu nghĩa</span> <span class="chip gold">vàng nâu = biểu âm</span> <span class="chip blue">xanh lam = tượng hình</span> <span class="chip grey">xám = chưa xác định</span>; chấm trạng thái: ${LEVELS.map((n, i) => `<span class="dot lv${i}"></span> ${n}`).join(' · ')}.</li><li><b>Phím tắt chung</b>: <span class="kbd">/</span> tìm kiếm, <span class="kbd">F</span> chế độ tập trung, <span class="kbd">Esc</span> đóng ngăn kéo.</li></ol></div>`,
    lim: () => `<div class="card"><ul>
      <li><b>Nguồn gốc chữ cổ</b>: không có hình giáp cốt/kim văn/triện thư — không tự vẽ hình giả. Lớp “Nguồn gốc” chủ yếu dựa trên Make Me a Hanzi (mang tính phổ thông, đôi khi là cách giải thích dân gian); chỉ 菜, 青, 采, 好, 我 có ghi chú biên soạn riêng, và cả các ghi chú này cũng chưa đối chiếu trực tiếp với Dong Chinese/Outlier/CUHK.</li>
      <li>Vai trò thành phần chỉ hiển thị khi MMAH có dữ liệu; khi thành phần biểu âm/biểu nghĩa trong MMAH ở dạng phồn thể hoặc biến thể, app ghi chú điều đó thay vì đoán.</li>
      <li><b>Âm thanh</b> là giọng tổng hợp của trình duyệt (cần giọng zh-CN trên máy), không phải audio của giáo trình. <b>Không chấm điểm phát âm</b>.</li>
      <li><b>Luyện viết</b> chỉ kiểm tra từng nét theo thứ tự (Hanzi Writer), không nhận dạng chữ viết tự do.</li>
      <li><b>Explain the Character</b> không chấm bằng AI; bạn tự đối chiếu đáp án mẫu + checklist.</li>
      <li>Hội thoại và câu hỏi đọc hiểu là biên soạn lại, không phải nguyên văn sách; không gắn video vì chưa kiểm chứng được nguồn.</li>
      <li>${supp.length} từ 补充 chưa gắn số bài cụ thể (chỉ biết cấp độ). Từ đồng/trái nghĩa và lượng từ là danh sách biên soạn nhỏ, chỉ trong phạm vi khoá học.</li>
      <li>Âm Hán Việt được biên soạn thủ công cho ${Object.values(C).filter(c => c.hv).length} chữ; có thể có chữ nhiều âm Hán Việt mà app chỉ ghi một.</li>
      <li>Phông chữ cần internet lần đầu (có phông dự phòng của hệ thống). Mọi tính năng khác chạy offline.</li><li><b>Tài khoản</b>: trang chạy trên GitHub Pages (tĩnh, không có máy chủ), nên hồ sơ là hồ sơ cục bộ theo trình duyệt. Muốn dùng một tài khoản trên nhiều thiết bị cần bật đồng bộ qua GitHub Gist bằng token cá nhân; không có đăng nhập bằng mật khẩu/email vì việc đó cần máy chủ riêng.</li></ul></div>`
  };
  const show = k => { $$('#stabs button').forEach(b => b.classList.toggle('on', b.dataset.t === k)); $('#sbody').innerHTML = B[k](); };
  $('#stabs').onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.t); }; show(B[p] ? p : 'cov');
};
// ================= TRAINING HUB, SUB-NAVIGATION, EFFECTS =================
ROUTES.train = el => {
  crumb([['Luyện tập', null]]); const due = uniq(dueList().map(d => d.id)).length;
  const items = [['flash', '卡', 'Flashcard', '8 chế độ thẻ · tự đánh giá Quên/Khó/Nhớ/Dễ', due, ''], ['review', '复', 'Phiên ôn tập', '5 / 15 / 30 phút · câu hỏi trộn', due, 'orange'], ['practice', '练', 'Bài tập', '12 dạng bài + Mini Test', 0, 'pink'], ['write', '写', 'Luyện viết', 'Thứ tự nét · tô · viết không nhìn', 0, 'green'], ['pron', '音', 'Phát âm', 'Thanh điệu · biến điệu · ghi âm', 0, ''], ['reading', '读', 'Đọc & ngữ cảnh', 'Hội thoại · đọc hiểu · sắp xếp câu', 0, 'orange'], ['errors', '错', '错题本 Lỗi sai', 'Học lại từ những lỗi đã mắc', S.errors.length, 'pink'], ['quick', '快', 'Học nhanh 5 phút', 'Vài từ mới + ôn nhanh', 0, 'green']];
  const G = { '': 'var(--grad)', orange: 'linear-gradient(135deg,#FF8A3D,#FFC93C)', pink: 'linear-gradient(135deg,#FF4D8D,#FF8FB8)', green: 'linear-gradient(135deg,#0FA87A,#3DD6A3)' };
  el.innerHTML = `<section class="hero card" style="grid-template-columns:1fr auto"><div><span class="chip">练习中心</span><h1 style="margin-top:12px">Luyện tập <span class="accent">mỗi ngày</span></h1><p class="muted">Chọn một công cụ. Gợi ý: ôn từ đến hạn trước, rồi làm bài tập xen kẽ nhiều dạng.</p>${due ? `<a class="btn pri" href="#flash">Ôn ngay ${due} từ đến hạn</a>` : `<a class="btn pri" href="#practice/mini|${Object.keys(S.words).length >= 8 ? 'learned' : 'level:1'}">Làm Mini Test</a>`}</div><div class="statpill float"><span class="ico">复</span><div><b data-count="${due}">${due}</b><span>Từ đến hạn</span></div></div></section>
  <div class="hub" style="margin-top:22px">${items.map(([h, z, t, d, n, g]) => `<a class="hubcard" href="#${h}">${n ? `<span class="cnt">${n}</span>` : ''}<span class="ico" style="background:${G[g]}">${z}</span><b>${t}</b><span>${d}</span></a>`).join('')}</div>`;
};
const SUBNAV = { chu: [['dna', 'Phân tích chữ'], ['radicals', 'Bộ thủ & thành phần'], ['graph', 'Quan hệ từ']], luyen: [['train', 'Tổng quan'], ['flash', 'Flashcard'], ['review', 'Ôn tập'], ['practice', 'Bài tập'], ['write', 'Luyện viết'], ['pron', 'Phát âm'], ['reading', 'Đọc'], ['errors', 'Lỗi sai']], hoc: [['roadmap', 'Lộ trình'], ['quick', 'Học nhanh']] };
const SUBOF = {}; Object.entries(SUBNAV).forEach(([g, a]) => a.forEach(([v]) => SUBOF[v] = g)); SUBOF.lesson = 'hoc'; SUBOF.guided = 'hoc';
let LASTPT = null;
function celebrate(x, y, n = 22) {
  if (S.settings.reduceMotion || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  if (x == null) { x = LASTPT ? LASTPT[0] : innerWidth / 2; y = LASTPT ? LASTPT[1] : innerHeight / 2; }
  const cols = ['#5B4CF0', '#8B6BFF', '#FF4D8D', '#FFC93C', '#FF8A3D', '#3DD6A3'];
  for (let i = 0; i < n; i++) { const s = document.createElement('i'); s.className = 'confetti'; s.style.left = x + 'px'; s.style.top = y + 'px'; s.style.background = cols[i % cols.length]; const a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 150; s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 110 + 'px'); s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg'); document.body.appendChild(s); setTimeout(() => s.remove(), 1200); }
}
function countUp(root) { const rm = S.settings.reduceMotion || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); $$('[data-count]', root).forEach(el => { const to = +el.dataset.count; if (!to || rm) return; const t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / 700); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); }
document.addEventListener('pointerdown', e => { LASTPT = [e.clientX, e.clientY]; const b = e.target.closest('.btn,.opt,.tok,.hubcard'); if (!b || S.settings.reduceMotion) return; const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height); const sp = document.createElement('span'); sp.className = 'ripple'; sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`; if (getComputedStyle(b).position === 'static') b.style.position = 'relative'; b.style.overflow = 'hidden'; b.appendChild(sp); setTimeout(() => sp.remove(), 650); });
document.addEventListener('pointermove', e => { const c = e.target.closest && e.target.closest('.card,.node,.wcard,.hubcard'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
// ================= INIT =================
const _render0 = render; render = function () { _render0(); const g = SUBOF[CUR.v]; if (g && !document.body.classList.contains('focus')) { const v = CUR.v === 'lesson' || CUR.v === 'guided' ? 'roadmap' : CUR.v; $('#view').insertAdjacentHTML('afterbegin', `<nav class="subnav" aria-label="Mục con">${SUBNAV[g].map(([k, t]) => `<a href="#${k}" class="${k === v ? 'on' : ''}">${t}</a>`).join('')}</nav>`); } countUp($('#view')); const nd = $('#navdue'); if (nd) { const n = uniq(dueList().map(d => d.id)).length; nd.textContent = n; nd.hidden = !n; } const sn = $('#sidename'); if (sn) { sn.textContent = PROFILE ? PROFILE.name : 'Dùng thử'; $('#sideav').textContent = PROFILE ? PROFILE.avatar : '👤'; $('#acctav').textContent = PROFILE ? PROFILE.avatar : '👤'; } const sc = $('#sidepct'); if (sc) { const n2 = CORE.filter(w => S.words[w.id] && S.words[w.id].intro).length; sc.textContent = Math.round(n2 / CORE.length * 100) + '%'; } const n = CORE.filter(w => S.words[w.id] && S.words[w.id].intro).length; const b = $('#topprog'); if (b) { b.style.width = (n / CORE.length * 100) + '%'; $('#toplbl').textContent = `${n}/${CORE.length} từ`; } };
function applyTheme() { const t = S.settings.theme; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t; document.body.classList.toggle('rm', !!S.settings.reduceMotion); }
function wordPopup(id) { const w = W[id]; if (!w) return; drawer(`<div class="row"><span class="hz" style="font-size:56px">${esc(w.w)}</span><div><div class="py" style="font-size:20px">${esc(w.py)} ${sayBtn(w.w)}</div><b>${esc(w.vi)}</b><div class="small muted">${esc(hvOf(w))} · ${esc(w.pos)} · ${wordLoc(w)}</div></div></div>${formation(w)}<div class="sent" style="font-size:22px">${ruby(w.ex.t, w.ex.p, false)}</div><p class="tr">${esc(w.exvi)}</p><div class="row"><a class="btn pri" href="#word/${encodeURIComponent(w.id)}">Mở hồ sơ từ</a><button class="btn" id="pintro">${S.words[w.id] && S.words[w.id].intro ? 'Đã trong lịch ôn' : 'Thêm vào ôn tập'}</button></div>`); $('#pintro').onclick = () => { introduce(w.id); $('#pintro').textContent = 'Đã trong lịch ôn'; }; }
function initSearch() {
  const inp = $('#q'), box = $('#sres'); let act = -1, list = [];
  const draw = () => { list = searchAll(inp.value).slice(0, 12); act = -1; box.hidden = !inp.value.trim(); box.innerHTML = list.length ? list.map((w, i) => `<a href="#word/${encodeURIComponent(w.id)}" data-i="${i}"><span class="hz" style="font-size:26px">${esc(w.w)}</span><span><span class="py">${esc(w.py)}</span> · ${esc(w.vi)}<br><span class="tiny muted">${esc(hvOf(w))}</span></span><span class="tiny muted">${w.lid ? lessonLabel(LBYID[w.lid]) : 'HSK ' + w.lv}</span></a>`).join('') + `<a href="#explore/${encodeURIComponent('q=' + inp.value)}" style="grid-template-columns:1fr"><span class="small">Xem tất cả kết quả trong Kho từ →</span></a>` : `<div class="small muted" style="padding:12px">Không có kết quả cho “${esc(inp.value)}”.${[...inp.value].some(isHz) ? ` <a href="#dna/${encodeURIComponent([...inp.value].find(isHz))}">Phân tích chữ trong DNA Lab</a>` : ''}</div>`; };
  inp.oninput = draw; inp.onfocus = () => inp.value && draw();
  inp.onkeydown = e => { const as = $$('a', box); if (e.key === 'ArrowDown') { act = Math.min(as.length - 1, act + 1); } else if (e.key === 'ArrowUp') { act = Math.max(0, act - 1); } else if (e.key === 'Enter') { const a = as[act >= 0 ? act : 0]; if (a) { location.hash = a.getAttribute('href'); box.hidden = true; inp.blur(); } return; } else if (e.key === 'Escape') { box.hidden = true; inp.blur(); return; } else return; e.preventDefault(); as.forEach((a, i) => a.classList.toggle('act', i === act)); };
  document.addEventListener('click', e => { if (!e.target.closest('.search')) box.hidden = true; else if (e.target.closest('#sres a')) { box.hidden = true; inp.value = ''; } });
}
function init() {
  applyTheme();
  if (S.settings.webfont !== false) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Noto+Sans+SC:wght@400;500&family=Noto+Serif+SC:wght@500;600&display=swap'; document.head.appendChild(l); }
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-say]'); if (s) { e.preventDefault(); e.stopPropagation(); speak(s.dataset.say, s.dataset.rate ? +s.dataset.rate : undefined); return; }
    const t = e.target.closest('.sent .w[data-wid]'); if (t) { wordPopup(t.dataset.wid); return; }
    if (e.target.closest('[data-close]') || e.target.id === 'scrim') closeDrawer();
    if (e.target.closest('#drawer a[href^="#"]')) closeDrawer();
    if (e.target.closest('#bmore')) { drawer(`<h2>Tất cả mục</h2><nav class="nav">${$('#sidenav').innerHTML}</nav><h3 style="margin-top:18px">Chữ Hán</h3><div class="filters">${SUBNAV.chu.map(([k, t]) => `<a class="btn sm" href="#${k}">${t}</a>`).join('')}</div><h3 style="margin-top:14px">Luyện tập</h3><div class="filters">${SUBNAV.luyen.map(([k, t]) => `<a class="btn sm" href="#${k}">${t}</a>`).join('')}</div>`); }
    if (e.target.closest('#focusbtn')) document.body.classList.toggle('focus');
    if (e.target.closest('#themebtn')) { const order = ['auto', 'light', 'dark']; S.settings.theme = order[(order.indexOf(S.settings.theme) + 1) % 3]; save(); applyTheme(); toast('Chế độ màu: ' + { auto: 'theo hệ thống', light: 'sáng', dark: 'tối' }[S.settings.theme]); }
  }, true);
  document.addEventListener('keydown', e => {
    const tg = document.activeElement.tagName; if (e.key === 'Escape') { closeDrawer(); document.body.classList.remove('focus'); }
    if (/INPUT|TEXTAREA|SELECT/.test(tg) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); $('#q').focus(); } else if (e.key.toLowerCase() === 'f' && !$('#fc')) document.body.classList.toggle('focus');
    else if (e.key === 'Enter' && document.activeElement.matches('.sent .w[data-wid]')) wordPopup(document.activeElement.dataset.wid);
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('offline', () => toast('Đang ngoại tuyến — app vẫn hoạt động; chỉ phông web và liên kết ngoài cần mạng.'));
  initSearch(); gate();
}

// HANZI LAB 2 — Smart Vocabulary Import, scoped to current learner profile.
const V2=window.HZV2, CAT=window.HZCatalog, BASE=DB.words.slice();
const BASEKEY=new Map(BASE.map(w=>[V2.key(w.w,w.py),w]));
const CUSTOMKEY=()=>S.customVocabulary && Array.isArray(S.customVocabulary)?S.customVocabulary:[];
let lastCustom=null;
function refreshVocabulary(force=false){
 const rows=CUSTOMKEY();const signature=JSON.stringify(rows);
 if(!force&&signature===lastCustom)return;lastCustom=signature;
 const extra=[],overrides=new Map();
 for(const raw of rows){try{
   const n=V2.normalize({...raw,personal:true},CAT.known),k=V2.key(n.w,n.py),old=BASEKEY.get(k);
   if(old){overrides.set(old.id,{...old,...(raw.vi?{vi:n.meaningVi,meaningVi:n.meaningVi}:{}),...(raw.topic?{topic:n.topic}:{}),...(raw.example?{ex:n.ex,exvi:n.exvi}:{}),personal:true});}
   else if(!extra.some(w=>w.id===n.id)){n.hskLevels=n.verified?[n.lv]:[];extra.push(n)}
 }catch(e){console.warn("Skipped invalid personal word",e)}}
 const all=BASE.map(w=>overrides.get(w.id)||w).concat(extra);
 DB.words.splice(0,DB.words.length,...all);
 for(const k of Object.keys(W))delete W[k];for(const k of Object.keys(WBYHZ))delete WBYHZ[k];
 for(const rec of Object.values(C))rec.words=(rec.words||[]).filter(id=>BASE.some(w=>w.id===id));
 for(const w of all){W[w.id]=w;(WBYHZ[w.w]||(WBYHZ[w.w]=[])).push(w);if(w.personal)for(const c of Array.from(w.w)){const rec=CAT.ensure(c);if(rec&&!rec.words.includes(w.id))rec.words.push(w.id)}}
}
const refLabel=w=>w.hskLevels&&w.hskLevels.length?w.hskLevels.map(n=>"HSK "+n).join(" / "):w.lv?"HSK "+w.lv+" (tự chọn)":"Chưa phân cấp";
const levelMatch=(w,lv)=>w.hskLevels&&w.hskLevels.length?w.hskLevels.includes(+lv):w.lv==+lv;
const topicNames=["Học tập","Kinh tế & công việc","Ăn uống","Gia đình","Du lịch & di chuyển","Thời gian","Sức khỏe","Cảm xúc","Mua sắm","Chưa phân chủ đề"];
function smartLookup(hz){
 const existing=WBYHZ[hz]||[],refs=CAT.known.get(hz)||[];
 const by=new Map();
 for(const r of refs)for(const f of r.forms)by.set(V2.key(hz,f.py),{w:hz,py:f.py,en:f.en,lv:r.lv,pos:r.pos,trad:f.trad,rad:r.rad});
 for(const w of existing){const k=V2.key(hz,w.py),r=by.get(k)||{};by.set(k,{...r,w:hz,py:w.py,vi:w.meaningVi||(!w.vi.startsWith("EN: ")?w.vi:""),en:w.en||r.en||"",lv:r.lv||w.lv,pos:w.pos||r.pos||"",topic:w.topic,existingId:w.id})}
 return [...by.values()];
}
function persistVocabulary(raw,review){
 const normalized=V2.normalize({...raw,personal:true},CAT.known);
 const k=V2.key(normalized.w,normalized.py);
 const rows=CUSTOMKEY().filter(x=>{try{return V2.key(x.w,x.py)!==k}catch(e){return true}});
 rows.push({w:normalized.w,py:normalized.py,vi:normalized.meaningVi,en:normalized.en,lv:normalized.lv,pos:normalized.pos,topic:normalized.topic,trad:normalized.trad,rad:normalized.rad,example:raw.example||"",exvi:normalized.exvi});
 S.customVocabulary=rows;refreshVocabulary(true);
 const id=(BASEKEY.get(k)||normalized).id;if(review)introduce(id);
 S.updated=Date.now();if(!lsSet(KEY,JSON.stringify(S)))throw Error("Không lưu được vào trình duyệt; hãy xuất bản sao lưu.");save();return id;
}
function getPersonal(w,py){return CUSTOMKEY().find(x=>{try{return V2.key(x.w,x.py)===V2.key(w,py)}catch(e){return false}})}
function removePersonal(w,py){S.customVocabulary=CUSTOMKEY().filter(x=>V2.key(x.w,x.py)!==V2.key(w,py));refreshVocabulary(true);S.updated=Date.now();lsSet(KEY,JSON.stringify(S));save()}
ROUTES.manage=(el,p)=>{
 crumb([["Từ vựng","explore"],["Smart Vocabulary Import",null]]);
 el.innerHTML='<section class="hero card" style="grid-template-columns:1fr"><div><span class="chip">HANZI LAB 2.0</span><h1>Smart <span class="accent">Vocabulary Import</span></h1><p class="muted">Tra cứu HSK 1–6, thêm từ riêng và tự gợi ý chủ đề. Dữ liệu lưu trong hồ sơ học của bạn, không thay đổi kho công khai.</p><a class="btn pri" href="#explore">Mở kho từ vựng</a></div></section>'+
 '<div class="grid g3" style="margin:16px 0"><div class="card stat"><b>'+CAT.referenceRows.length.toLocaleString("vi-VN")+'</b><span>Mục tham chiếu HSK</span></div><div class="card stat"><b>'+CAT.baseCount+'</b><span>Từ gốc đã biên soạn</span></div><div class="card stat"><b>'+CUSTOMKEY().length+'</b><span>Từ đã lưu cá nhân</span></div></div>'+
 '<div class="card"><h2>1. Tra cứu chữ Hán</h2><div class="row"><input id="mword" type="text" placeholder="Ví dụ: 经济" maxlength="16" style="flex:1"><button class="btn pri" id="mlookup">Tra cứu</button></div><p id="mstatus" class="small muted" role="status"></p><div id="mchoices" class="row"></div>'+
 '<h2 style="margin-top:20px">2. Xác nhận thông tin</h2><form id="mform"><div class="grid g2"><div><label class="lbl" for="mpy">Pinyin (có dấu)</label><input type="text" id="mpy" maxlength="120" required></div><div><label class="lbl" for="mlv">Cấp HSK 2.0</label><select id="mlv"><option value="0">Chưa phân loại</option>'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'">HSK '+n+'</option>').join("")+'</select></div><div><label class="lbl" for="mvi">Nghĩa tiếng Việt (nếu có)</label><textarea id="mvi" maxlength="1000"></textarea></div><div><label class="lbl" for="men">Nghĩa tiếng Anh tham chiếu</label><textarea id="men" maxlength="2000"></textarea></div><div><label class="lbl" for="mpos">Từ loại</label><input type="text" id="mpos" maxlength="100"></div><div><label class="lbl" for="mtopic">Chủ đề (gợi ý, sửa được)</label><input type="text" id="mtopic" list="mtopics" maxlength="100"><datalist id="mtopics">'+topicNames.map(t=>'<option value="'+esc(t)+'"></option>').join("")+'</datalist></div><div><label class="lbl" for="mex">Câu ví dụ</label><input type="text" id="mex" maxlength="300"></div><div><label class="lbl" for="mexvi">Dịch câu ví dụ</label><input type="text" id="mexvi" maxlength="500"></div></div><div class="row" style="margin-top:16px"><label class="row small"><input type="checkbox" id="msrs" checked> Thêm vào lịch ôn ngay</label><span class="sp"></span><button type="submit" class="btn pri">Lưu vào kho cá nhân</button></div></form></div>'+
 '<div class="card" style="margin-top:18px"><h2>Nhập hàng loạt</h2><p class="small muted">Dán mỗi dòng một từ, hoặc CSV/TSV có cột hanzi, pinyin, nghia, cap, tu_loai, chu_de. Excel: lưu thành CSV UTF-8 trước khi nhập. Từ nhiều cách đọc cần chọn thủ công.</p><input type="file" id="mfile" accept=".csv,.tsv,.txt,.json"><textarea id="mbulk" placeholder="经济&#10;管理&#10;分析" style="margin-top:10px"></textarea><div class="row"><button class="btn" id="mbcheck">Kiểm tra danh sách</button><button class="btn pri" id="mbsave" disabled>Lưu các mục hợp lệ</button></div><div id="mbresult" class="small" style="margin-top:12px"></div></div>'+
 '<div class="card" style="margin-top:18px"><div class="row"><h2>Kho cá nhân</h2><span class="sp"></span><button class="btn sm" id="mexport">Xuất JSON</button><a class="btn sm" href="#flash/personal%7Crecog">Flashcard cá nhân</a></div><div id="mpersonal"></div><p class="tiny muted">Từ cá nhân nằm trong bản sao lưu tiến độ. Đồng bộ Gist sử dụng chức năng Tài khoản & đồng bộ đã có; không tự công khai từ cá nhân.</p></div>'+
 '<div class="note small" style="margin-top:16px">Nguồn: <a href="data/DATA-NOTICES.md">giấy phép & dữ liệu</a>. HSK theo bộ 2.0; từ ngoài danh sách không tự gán cấp. Chủ đề chỉ là gợi ý từ khóa; nghĩa EN và cấu tạo chưa dịch được ghi rõ.</div>';
 let selected=null, pending=[];
 const val=id=>$(id).value.trim(), put=(id,v)=>{$(id).value=v??""};
 const fill=r=>{selected=r;put("#mpy",r.py);put("#mlv",r.lv||0);put("#mvi",r.vi);put("#men",r.en);put("#mpos",r.pos);put("#mtopic",r.topic||V2.topic((r.vi||"")+" "+(r.en||"")));const personal=getPersonal(r.w,r.py);put("#mex",personal?.example||"");put("#mexvi",personal?.exvi||"");if(personal){put("#mtopic",personal.topic);put("#mvi",personal.vi||r.vi);put("#men",personal.en||r.en)}$("#mstatus").textContent=(r.existingId?"Từ đã có trong kho. Lưu sẽ thêm vào kho cá nhân, không tạo trùng. ":"")+(r.lv?"Đối chiếu HSK "+r.lv:"Chưa xác định cấp HSK")};
 const lookup=()=>{const h=val("#mword");$("#mchoices").innerHTML="";selected=null;if(!V2.hz(h)){$("#mstatus").textContent="Hãy nhập chữ Hán hợp lệ.";return}const choices=smartLookup(h);if(!choices.length){fill({w:h,lv:0});$("#mstatus").textContent="Không có trong nguồn HSK. Hãy nhập pinyin và nghĩa; cấp để chưa phân loại.";return}choices.forEach((r,i)=>{const b=document.createElement("button");b.className="btn sm";b.textContent=r.py+" · "+(r.lv?"HSK "+r.lv:"mở rộng");b.onclick=()=>fill(r);$("#mchoices").appendChild(b)});fill(choices[0]);if(choices.length>1)$("#mstatus").textContent+=" Có nhiều cách đọc; chọn đúng cách đọc ở trên."};
 $("#mlookup").onclick=lookup;$("#mword").onchange=()=>{selected=null;lookup()};$("#mword").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();lookup()}};
 const suggest=()=>put("#mtopic",V2.topic(val("#mvi")+" "+val("#men")));$("#mvi").onchange=suggest;$("#men").onchange=suggest;
 $("#mform").onsubmit=e=>{e.preventDefault();try{const h=val("#mword"),py=val("#mpy");const data=selected&&selected.w===h&&V2.key(h,selected.py||"")===V2.key(h,py)?selected:{};const id=persistVocabulary({...data,w:h,py,lv:+val("#mlv"),vi:val("#mvi"),en:val("#men"),pos:val("#mpos"),topic:val("#mtopic"),example:val("#mex"),exvi:val("#mexvi")},$("#msrs").checked);toast("Đã lưu từ vựng");go("word",id)}catch(e){$("#mstatus").textContent=e.message}};
 function list(){const rows=CUSTOMKEY();$("#mpersonal").innerHTML=rows.length?'<div class="scroll"><table><thead><tr><th>Từ</th><th>Chủ đề</th><th></th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><td><b class="hz" style="font-size:24px">'+esc(r.w)+'</b> <span class="py">'+esc(r.py)+'</span><br>'+esc(r.vi||r.en)+'</td><td>'+esc(r.topic||"")+'</td><td><button class="btn sm" data-edit="'+i+'">Sửa</button> <button class="btn sm" data-remove="'+i+'">Bỏ khỏi kho</button></td></tr>').join("")+'</tbody></table></div>':'<div class="empty">Chưa lưu từ cá nhân nào.</div>'}
 $("#mpersonal").onclick=async e=>{const b=e.target.closest("button");if(!b)return;const r=CUSTOMKEY()[+(b.dataset.edit??b.dataset.remove)];if(!r)return;if(b.dataset.edit!==undefined){put("#mword",r.w);fill(r);window.scrollTo(0,0)}else if(await confirmBox("Bỏ từ khỏi kho cá nhân? Tiến độ ôn vẫn được giữ để phục hồi khi thêm lại.","Bỏ")){removePersonal(r.w,r.py);list();toast("Đã bỏ từ khỏi kho cá nhân")}};
 $("#mexport").onclick=()=>fileOut("hanzi-lab-custom.json",JSON.stringify(CUSTOMKEY(),null,2),"application/json");
 $("#mfile").onchange=async e=>{const f=e.target.files[0];if(f){if(f.size>2e6){toast("Tệp lớn hơn 2 MB.");return}put("#mbulk",await f.text());$("#mbsave").disabled=true}};
 $("#mbulk").oninput=()=>{$("#mbsave").disabled=true};
 $("#mbcheck").onclick=()=>{pending=[];let errors=[];const seen=new Set();try{
  const input=val("#mbulk").replace(/^\uFEFF/,"");if(!input)throw Error("Chưa có nội dung.");let rows;
  if(input.startsWith("[")){rows=JSON.parse(input);if(!Array.isArray(rows))throw Error("JSON cần là mảng.");}
  else{const parsed=V2.parseCSV(input);const header=parsed[0].map(v=>v.trim().toLowerCase());const has=header.some(v=>["hanzi","w","chữ hán"].includes(v));if(has){rows=parsed.slice(1).map(a=>{const o=Object.fromEntries(header.map((k,i)=>[k,a[i]||""]));return {w:o.hanzi||o.w||o["chữ hán"],py:o.pinyin||o.py,vi:o.nghia||o.vi,en:o.en,lv:Number(String(o.cap||o.lv||"").replace(/hsk\s*/i,"")),pos:o.tu_loai||o.pos,topic:o.chu_de||o.topic}})}else rows=parsed.map(a=>({w:a[0]?.trim(),py:a[1],vi:a[2],lv:Number(a[3])||0,pos:a[4],topic:a[5]}))}
  if(rows.length>500)throw Error("Tối đa 500 từ mỗi lần nhập.");
  rows.forEach((r,i)=>{try{const h=(r.w||"").trim(),options=smartLookup(h);let chosen=r.py?options.find(x=>V2.key(h,x.py)===V2.key(h,r.py)):options.length===1?options[0]:null;if(!r.py&&!chosen)throw Error(options.length>1?"nhiều cách đọc":"chưa có pinyin");const combined={...chosen,...Object.fromEntries(Object.entries(r).filter(([k,v])=>v!==""&&v!=null&&!(k==="lv"&&!v))),w:h};const n=V2.normalize({...combined,personal:true},CAT.known);const k=V2.key(n.w,n.py);if(seen.has(k))throw Error("trùng trong danh sách");seen.add(k);pending.push(combined)}catch(e){errors.push("Dòng "+(i+1)+": "+(r.w||"")+" — "+e.message)}});
 }catch(e){errors.push(e.message)}
 $("#mbresult").innerHTML="<b>"+pending.length+" mục hợp lệ · "+errors.length+" mục cần sửa</b>"+(errors.length?"<p>"+errors.slice(0,30).map(esc).join("<br>")+"</p>":"");$("#mbsave").disabled=!pending.length};
 $("#mbsave").onclick=()=>{let n=0;try{for(const r of pending){persistVocabulary(r,false);n++}pending=[];$("#mbsave").disabled=true;$("#mbresult").textContent="Đã lưu "+n+" mục. Có thể mở Flashcard cá nhân để học.";list();toast("Đã nhập danh sách")}catch(e){$("#mbresult").textContent="Đã lưu "+n+" mục; "+e.message}};
 list();if(p){put("#mword",p);lookup()}
};


// Cloud workspace UI; auth session is verified by Supabase before selecting its storage key.
const CLOUD=window.HZCloud;
const cloudStatus=()=>({off:"Chưa kết nối",synced:"Đã đồng bộ",pending:"Đang chờ đồng bộ",syncing:"Đang đồng bộ",conflict:"Có xung đột giữa thiết bị",error:"Lỗi đồng bộ"})[CLOUD.status]||CLOUD.status;
ROUTES.cloud=el=>{
 crumb([["Tài khoản đám mây",null]]);
 el.innerHTML='<section class="hero card" style="grid-template-columns:1fr"><div><span class="chip">HANZI LAB 3.0</span><h1>Tài khoản <span class="accent">đám mây</span></h1><p class="muted">Kho riêng, tiến độ, lịch ôn và từ vựng cá nhân trên nhiều thiết bị.</p></div></section>';
 if(!CLOUD.enabled){el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px"><h2>Chưa kích hoạt máy chủ</h2><p>Hệ thống vẫn hỗ trợ hồ sơ cục bộ. Đăng nhập đám mây sẽ khả dụng khi quản trị viên cấu hình Supabase.</p><a class="btn pri" href="#welcome">Hồ sơ trên máy</a></div>');return}
 const report=e=>{const x=$("#cloudmsg");if(x)x.textContent=e?.message||String(e)};
 if(CLOUD.user&&CLOUD.recovery){
  el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px"><h2>Đặt mật khẩu mới</h2><form id="recover"><label class="lbl">Mật khẩu mới (ít nhất 8 ký tự)</label><input id="cloudpass" type="password" minlength="8" required autocomplete="new-password"><button class="btn pri" style="margin-top:12px">Lưu mật khẩu</button></form><p id="cloudmsg" role="status"></p></div>');
  $("#recover").onsubmit=async e=>{e.preventDefault();try{await CLOUD.updatePassword($("#cloudpass").value)}catch(e){report(e)}};return;
 }
 if(!CLOUD.user){
  el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px;max-width:620px"><h2>Đăng nhập / Đăng ký</h2><form id="cloudlogin"><label class="lbl" for="cloudemail">Email</label><input id="cloudemail" type="email" required autocomplete="email"><label class="lbl" for="cloudpass" style="margin-top:12px">Mật khẩu</label><input id="cloudpass" type="password" minlength="8" required autocomplete="current-password"><div class="row" style="margin-top:16px"><button class="btn pri" type="submit">Đăng nhập</button><button class="btn" type="button" id="cloudregister">Đăng ký</button></div></form><div class="row" style="margin-top:12px">'+(CLOUD.config.google?'<button class="btn" id="cloudgoogle">Đăng nhập Google</button>':'')+'<button class="btn sm ghost" id="cloudreset">Quên mật khẩu</button><a class="btn sm ghost" href="#welcome">Học cục bộ</a></div><p id="cloudmsg" role="status" class="small">'+esc(CLOUD.error)+'</p></div>');
  const run=async f=>{try{await f()}catch(e){report(e)}};
  $("#cloudlogin").onsubmit=e=>{e.preventDefault();run(()=>CLOUD.login($("#cloudemail").value.trim(),$("#cloudpass").value))};
  $("#cloudregister").onclick=()=>{if(!$("#cloudlogin").reportValidity())return;run(async()=>{const active=await CLOUD.signup($("#cloudemail").value.trim(),$("#cloudpass").value);if(!active)report("Hãy xác nhận email rồi đăng nhập.")})};
  $("#cloudreset").onclick=()=>{if(!$("#cloudemail").reportValidity())return;run(async()=>{await CLOUD.reset($("#cloudemail").value.trim());report("Nếu email đã đăng ký, hãy kiểm tra thư khôi phục.")})};
  if($("#cloudgoogle"))$("#cloudgoogle").onclick=()=>run(()=>CLOUD.google());return;
 }
 el.insertAdjacentHTML("beforeend",'<div class="card" style="margin-top:16px"><h2>'+esc(CLOUD.user.email||"Tài khoản của bạn")+'</h2><p class="small">Dữ liệu của tài khoản riêng biệt với hồ sơ cục bộ. Trạng thái: <b id="cloudst">'+esc(cloudStatus())+'</b></p><p id="cloudmsg" role="status" class="small">'+esc(CLOUD.error)+'</p><div class="row"><button class="btn pri" id="cloudsync">Đồng bộ ngay</button><button class="btn" id="cloudpull">Tải bản đám mây</button><button class="btn" id="cloudkeep">Giữ bản trên máy</button><button class="btn" id="cloudexport">Xuất sao lưu</button><button class="btn terra" id="cloudlogout">Đăng xuất</button></div><p class="tiny muted">Khi có xung đột, chọn bản muốn giữ; xuất sao lưu trước khi thay thế. Không tự trộn hai bản tiến độ.</p>'+(CLOUD.admin?'<a class="btn sm pri" href="#admin">Admin Studio</a>':'')+'</div><div class="card" style="margin-top:16px"><h2>Chuyển tiến độ cục bộ</h2><p>Xuất JSON từ hồ sơ cục bộ trong Cài đặt, rồi nhập vào tài khoản này qua mục Cài đặt. Dữ liệu hiện có sẽ được sao lưu trước khi thay thế.</p><a class="btn" href="#settings">Cài đặt & sao lưu</a></div>');
 const run=async f=>{try{await f();if($("#cloudst"))$("#cloudst").textContent=cloudStatus();report("Đã thực hiện.")}catch(e){report(e);if($("#cloudst"))$("#cloudst").textContent=cloudStatus()}};
 $("#cloudsync").onclick=()=>run(async()=>{CLOUD.queue(S);await CLOUD.flush()});
 $("#cloudpull").onclick=()=>run(async()=>{if(await confirmBox("Tải bản đám mây và thay thế bản trên máy?","Tải"))await CLOUD.pull()});
 $("#cloudkeep").onclick=()=>run(async()=>{if(await confirmBox("Thay thế bản đám mây bằng bản trên máy?","Giữ bản máy")){CLOUD.queue(S);await CLOUD.keepLocal()}});
 $("#cloudexport").onclick=()=>fileOut("hanzi-cloud-backup.json",JSON.stringify(S,null,2),"application/json");
 $("#cloudlogout").onclick=()=>run(async()=>{CLOUD.queue(S);await CLOUD.logout()});
};
ROUTES.admin=el=>{
 crumb([["Admin Studio",null]]);
 if(!CLOUD.user||!CLOUD.admin){el.innerHTML='<div class="empty">Bạn không có quyền quản trị.</div>';return}
 el.innerHTML='<section class="hero card" style="grid-template-columns:1fr"><div><h1>Admin <span class="accent">Studio</span></h1><p class="muted">Quản lý từ bổ sung công khai. Từ đã xuất bản sẽ được tải khi người học mở lại website.</p></div></section><div class="card" style="margin-top:16px"><form id="adminform"><div class="grid g2"><div><label class="lbl">Chữ Hán</label><input type="text" id="aw" required maxlength="16"></div><div><label class="lbl">Pinyin</label><input type="text" id="apy" required maxlength="120"></div><div><label class="lbl">Nghĩa Việt</label><textarea id="avi" maxlength="1000"></textarea></div><div><label class="lbl">Nghĩa Anh (nếu có)</label><textarea id="aen" maxlength="2000"></textarea></div><div><label class="lbl">Cấp HSK</label><select id="alv"><option value="0">Chưa phân loại</option>'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'">HSK '+n+'</option>').join("")+'</select></div><div><label class="lbl">Từ loại</label><input type="text" id="apos" maxlength="100"></div></div><label class="row small" style="margin-top:12px"><input id="apub" type="checkbox"> Xuất bản công khai</label><button class="btn pri" style="margin-top:12px">Lưu từ</button></form><p id="amsg" role="status"></p></div><div class="card" style="margin-top:16px"><h2>Từ bổ sung gần đây</h2><div id="alist"></div></div>';
 let items=[];
 const status=e=>{if($("#amsg"))$("#amsg").textContent=e?.message||String(e)};
 const refresh=async()=>{try{items=await CLOUD.listAdmin();if(!$("#alist"))return;$("#alist").innerHTML=items.map((x,i)=>'<div class="row" style="padding:10px;border-bottom:1px solid var(--border)"><span class="hz" style="font-size:24px">'+esc(x.hanzi)+'</span><span>'+esc(x.pinyin)+'</span><span class="chip">'+(x.published?"Công khai":"Nháp")+'</span><span class="sp"></span><button class="btn sm" data-edit="'+i+'">Sửa</button><button class="btn sm" data-unpublish="'+i+'">Ẩn</button></div>').join("")||"Chưa có từ bổ sung."}catch(e){status(e)}};
 const val=id=>$(id).value.trim();
 $("#adminform").onsubmit=async e=>{e.preventDefault();try{const raw={w:val("#aw"),py:val("#apy"),vi:val("#avi"),en:val("#aen"),lv:+val("#alv"),pos:val("#apos")};const k=V2.key(raw.w,raw.py);if(BASEKEY.has(k)&&!items.some(x=>V2.key(x.hanzi,x.pinyin)===k))throw Error("Từ đã có trong kho gốc. Admin Studio hiện chỉ bổ sung từ mới.");await CLOUD.saveWord(raw,$("#apub").checked);status("Đã lưu.");await refresh()}catch(e){status(e)}};
 $("#alist").onclick=async e=>{const b=e.target.closest("button");if(!b)return;const x=items[+(b.dataset.edit??b.dataset.unpublish)];if(!x)return;if(b.dataset.edit!==undefined){const r=x.payload;for(const [id,v] of Object.entries({aw:r.w,apy:r.py,avi:r.vi,aen:r.en,alv:r.lv,apos:r.pos}))$("#"+id).value=v??"";$("#apub").checked=x.published;window.scrollTo(0,0)}else if(await confirmBox("Ẩn từ này khỏi kho công khai?","Ẩn")){try{await CLOUD.unpublish(x.id);await refresh()}catch(e){status(e)}}};
 refresh();
};
const localAccount=ROUTES.account;
ROUTES.account=(el,p)=>CLOUD.user?ROUTES.cloud(el,p):localAccount(el,p);
const localWelcome=ROUTES.welcome;
ROUTES.welcome=(el,p)=>{if(CLOUD.user){ROUTES.cloud(el,p);return}localWelcome(el,p);el.insertAdjacentHTML("afterbegin",'<div class="row" style="margin-bottom:12px"><a class="btn pri" href="#cloud">Tài khoản đám mây</a></div>')};

refreshVocabulary(true);
init();
