/**
 * 單字練習站：雲端帳號與教室廣場
 * 貼到試算表的「擴充功能 → Apps Script」，部署成「網頁應用程式」（執行身分：我；存取權：所有人）。
 * 資料存在這份試算表的「雲端帳號」分頁。學生忘記密碼時，把他那一列的「密碼碼」清空即可重新設定。
 */
const SHEET_NAME = '雲端帳號';
// 老師的試算表（網址中 /d/ 和 /edit 之間的那串）
const SPREADSHEET_ID = '1MKbMC_UoOF5-C0d05lc7-rHGB1Gdgz4u6VEYnbsii1Q';
// 老師後台密碼：請改成只有你知道的密碼（至少 6 個字），改完再部署新版本
const TEACHER_PASSWORD = '請改成你的密碼';
const HEAD = ['帳號', '密碼碼', '班級', '座號', '姓名', '更新時間戳', '資料', '廣場', '最後更新'];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange('A:E').setNumberFormat('@');
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
  }
  return sh;
}
function rows_(sh) {
  const n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, HEAD.length).getValues();
}
function find_(sh, id) {
  const r = rows_(sh);
  for (let i = 0; i < r.length; i++) if (String(r[i][0]) === id) return { i: i + 2, row: r[i] };
  return null;
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function tooMany_(id) {
  return Number(CacheService.getScriptCache().get('f_' + id) || 0) >= 5;
}
function fail_(id) {
  const c = CacheService.getScriptCache();
  c.put('f_' + id, String(Number(c.get('f_' + id) || 0) + 1), 600);
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'plaza') return out_(plaza_(String(p.cls || '')));
  if (p.action === 'tasks') return out_(tasksFor_(String(p.cls || ''), String(p.id || '')));
  if (p.action === 'feed') return out_(feed_(String(p.id || ''), String(p.pin || ''), String(p.cls || '')));
  if (p.action === 'restore') {
    const id = String(p.id || '');
    if (tooMany_(id)) return out_({ ok: false, error: 'locked' });
    const f = find_(sheet_(), id);
    if (!f) return out_({ ok: false, error: 'notfound' });
    if (f.row[1] && String(f.row[1]) !== String(p.pin)) { fail_(id); return out_({ ok: false, error: 'pin' }); }
    let data = {};
    try { data = JSON.parse(f.row[6] || '{}'); } catch (err) {}
    return out_({ ok: true, u: Number(f.row[5]) || 0, name: String(f.row[4]), data: data });
  }
  return out_({ ok: true, hello: 'vocab' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'json' }); }
  if (d.action === 'say' || d.action === 'rps' || d.action === 'rpsAnswer') return out_(social_(d));
  if (d.action === 'result') return out_(result_(d));
  if (d.action === 'teacher') return out_(teacher_(d));
  if (d.action !== 'save') return out_({ ok: false, error: 'action' });
  const id = String(d.id || '');
  if (!/^[0-9A-Za-z一-鿿-]{1,20}$/.test(id) || !d.pin) return out_({ ok: false, error: 'id' });
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = sheet_();
    const f = find_(sh, id);
    if (f && f.row[1] && String(f.row[1]) !== String(d.pin)) return out_({ ok: false, error: 'pin' });
    if (f && Number(f.row[5]) > Number(d.u)) return out_({ ok: false, error: 'stale', u: Number(f.row[5]) });
    const vals = [id, String(d.pin), String(d.cls || ''), String(d.seat || ''), String(d.name || ''),
      Number(d.u) || Date.now(), JSON.stringify(d.data || {}), JSON.stringify(d.plaza || {}), new Date()];
    if (f) sh.getRange(f.i, 1, 1, vals.length).setValues([vals]);
    else sh.appendRow(vals);
    return out_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function plaza_(cls) {
  const week = Date.now() - 7 * 864e5;
  const all = rows_(sheet_());
  const list = all.filter(function (r) { return !cls || String(r[2]) === cls; }).map(function (r) {
    let p = {};
    try { p = JSON.parse(r[7] || '{}'); } catch (err) {}
    const name = String(r[4] || '');
    return {
      c: String(r[2]), s: String(r[3]), n: name.length >= 3 ? name.slice(1) : name,
      w: p.w || {}, a: p.a || 'flat', o: Number(p.o) || 0,
      q: (p.t || []).filter(function (t) { return Number(t) > week; }).length
    };
  });
  const classes = Array.from(new Set(all.map(function (r) { return String(r[2]); }))).sort();
  return { ok: true, list: list, classes: classes, at: Date.now() };
}

/* ---------- 廣場互動：只能選預設句子、猜拳挑戰 ---------- */
const MSG_SHEET = '廣場訊息';
const MSG_HEAD = ['編號', '時間戳', '發送者', '接收者', '類型', '內容', '狀態', '結果', '時間'];
const MOVES = ['rock', 'paper', 'scissors'];

function msgSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
  let sh = ss.getSheetByName(MSG_SHEET);
  if (!sh) {
    sh = ss.insertSheet(MSG_SHEET);
    sh.getRange('A:H').setNumberFormat('@');
    sh.appendRow(MSG_HEAD);
    sh.setFrozenRows(1);
  }
  return sh;
}
function recent_(sh, n) {
  const last = sh.getLastRow();
  if (last < 2) return { start: 2, rows: [] };
  const start = Math.max(2, last - n + 1);
  return { start: start, rows: sh.getRange(start, 1, last - start + 1, MSG_HEAD.length).getValues() };
}
function given_(name) { name = String(name || ''); return name.length >= 3 ? name.slice(1) : name; }
function names_() {
  const m = {};
  rows_(sheet_()).forEach(function (r) { m[String(r[0])] = given_(r[4]); });
  return m;
}
function auth_(id, pin) {
  const f = find_(sheet_(), id);
  return f && f.row[1] && String(f.row[1]) === String(pin) ? f : null;
}
function social_(d) {
  const id = String(d.id || '');
  if (!auth_(id, d.pin)) return { ok: false, error: 'auth' };
  const c = CacheService.getScriptCache();
  if (d.action !== 'rpsAnswer') {
    if (c.get('r_' + id)) return { ok: false, error: 'slow' };
    c.put('r_' + id, '1', 3);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sh = msgSheet_();
    const now = Date.now();
    if (d.action === 'say') {
      const phrase = String(d.phrase || '');
      if (!/^[a-z0-9]{1,16}$/.test(phrase)) return { ok: false, error: 'phrase' };
      const to = String(d.to || '');
      if (to && !find_(sheet_(), to)) return { ok: false, error: 'to' };
      sh.appendRow([Utilities.getUuid(), String(now), id, to, 'say', phrase, '', '', new Date()]);
    } else if (d.action === 'rps') {
      const to = String(d.to || '');
      if (!to || to === id || !find_(sheet_(), to)) return { ok: false, error: 'to' };
      if (MOVES.indexOf(d.move) < 0) return { ok: false, error: 'move' };
      sh.appendRow([Utilities.getUuid(), String(now), id, to, 'rps', d.move, 'open', '', new Date()]);
    } else {
      if (MOVES.indexOf(d.move) < 0) return { ok: false, error: 'move' };
      const rec = recent_(sh, 800);
      for (let i = rec.rows.length - 1; i >= 0; i--) {
        const r = rec.rows[i];
        if (String(r[0]) !== String(d.cid)) continue;
        if (String(r[3]) !== id || r[4] !== 'rps' || r[6] !== 'open') return { ok: false, error: 'state' };
        const m1 = String(r[5]), m2 = d.move;
        const beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
        const w = m1 === m2 ? 'draw' : (beats[m1] === m2 ? String(r[2]) : id);
        sh.getRange(rec.start + i, 7, 1, 2).setValues([['done', JSON.stringify({ m2: m2, w: w, at: now })]]);
        return { ok: true, m1: m1, m2: m2, w: w };
      }
      return { ok: false, error: 'notfound' };
    }
    if (sh.getLastRow() > 3000) sh.deleteRows(2, 1000);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}
function feed_(id, pin, cls) {
  const me = auth_(id, pin) ? id : '';
  const nm = names_();
  const now = Date.now();
  const rows = recent_(msgSheet_(), 600).rows;
  const bubbles = [], mine = [];
  rows.forEach(function (r) {
    const t = Number(r[1]), from = String(r[2]), to = String(r[3]), k = r[4];
    if (k === 'say' && now - t < 120000 && (!cls || from.split('-')[0] === cls))
      bubbles.push({ i: String(r[0]), t: t, f: from, fn: nm[from] || '', to: to, tn: nm[to] || '', p: String(r[5]) });
    if (me && (to === me || from === me) && now - t < 864e5) {
      const o = { i: String(r[0]), t: t, f: from, fn: nm[from] || '', to: to, tn: nm[to] || '', k: k };
      if (k === 'say') o.p = String(r[5]);
      if (k === 'rps') {
        o.s = String(r[6]);
        if (o.s === 'done') { try { o.r = JSON.parse(r[7]); o.r.m1 = String(r[5]); } catch (e) {} }
        else if (from === me) o.my = String(r[5]);
      }
      mine.push(o);
    }
  });
  return { ok: true, me: !!me, bubbles: bubbles.slice(-40), mine: mine.slice(-40).reverse(), at: now };
}

/* ---------- 練習紀錄、老師任務、老師後台 ---------- */
const REC_SHEET = '練習紀錄';
const REC_HEAD = ['時間戳', '時間', '帳號', '班級', '座號', '姓名', '單字集ID', '單字集', '題型', '得分', '滿分', '答對', '題數', '答錯的字', '任務ID', '任務通過'];
const TASK_SHEET = '老師任務';
const TASK_HEAD = ['任務ID', '建立時間', '班級', '標題', '年級', '單字集ID', '單字集', '題型', '題數', '截止日', '及格百分比', '獎勵抽獎券', '狀態'];

function sheetOf_(name, head, textCols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (textCols) sh.getRange(textCols).setNumberFormat('@');
    sh.appendRow(head);
    sh.setFrozenRows(1);
  }
  return sh;
}
function all_(sh, w) {
  const n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, w).getValues();
}
function taskRows_() {
  return all_(sheetOf_(TASK_SHEET, TASK_HEAD, 'A:L'), TASK_HEAD.length).map(function (r) {
    return { id: String(r[0]), created: Number(r[1]), cls: String(r[2]), title: String(r[3]), grade: String(r[4]),
      setId: String(r[5]), setName: String(r[6]), mode: String(r[7]), count: Number(r[8]) || 10, due: String(r[9]),
      pass: Number(r[10]) || 60, bonus: Number(r[11]) || 1, status: String(r[12]) };
  }).filter(function (t) { return t.id && t.status !== 'deleted'; });
}
function today_() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'); }

function result_(d) {
  const id = String(d.id || '');
  const acc = auth_(id, d.pin);
  if (!acc) return { ok: false, error: 'auth' };
  const r = d.r || {};
  const n = Number(r.n) || 0, right = Number(r.right) || 0;
  if (!n || right > n) return { ok: false, error: 'data' };
  let task = String(r.task || ''), passed = '';
  if (task) {
    const t = taskRows_().filter(function (x) { return x.id === task; })[0];
    if (!t) task = '';
    else passed = (n >= t.count && right * 100 >= t.pass * n && (!t.setId || t.setId === String(r.setId))) ? 'Y' : 'N';
  }
  const wrong = (r.wrong || []).slice(0, 40).map(String);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    sheetOf_(REC_SHEET, REC_HEAD, 'C:I').appendRow([String(Date.now()), new Date(), id, String(acc.row[2]), String(acc.row[3]), String(acc.row[4]),
      String(r.setId || ''), String(r.setName || ''), String(r.mode || ''), Number(r.score) || 0, Number(r.max) || 0, right, n,
      JSON.stringify(wrong), task, passed]);
  } finally { lock.releaseLock(); }
  return { ok: true, passed: passed };
}

function tasksFor_(cls, id) {
  const t0 = today_();
  const list = taskRows_().filter(function (t) {
    return (t.cls === cls || t.cls === '全部') && t.due >= addDays_(t0, -3);
  });
  let done = [];
  if (id) {
    const recs = all_(sheetOf_(REC_SHEET, REC_HEAD, 'C:I'), REC_HEAD.length);
    done = recs.filter(function (r) { return String(r[2]) === id && r[15] === 'Y'; }).map(function (r) { return String(r[14]); });
  }
  return { ok: true, today: t0, tasks: list, done: done };
}
function addDays_(ymd, k) {
  const d = new Date(ymd + 'T00:00:00+08:00'); d.setDate(d.getDate() + k);
  return Utilities.formatDate(d, 'Asia/Taipei', 'yyyy-MM-dd');
}

function teacher_(d) {
  if (TEACHER_PASSWORD === '請改成你的密碼' || String(TEACHER_PASSWORD).length < 6) return { ok: false, error: 'setpw' };
  const c = CacheService.getScriptCache();
  if (Number(c.get('tpw') || 0) >= 8) return { ok: false, error: 'locked' };
  if (String(d.pw) !== String(TEACHER_PASSWORD)) { c.put('tpw', String(Number(c.get('tpw') || 0) + 1), 600); return { ok: false, error: 'pw' }; }
  if (d.op === 'dash') return dash_(String(d.cls || ''), Number(d.days) || 30);
  if (d.op === 'taskSave') {
    const t = d.task || {};
    if (!t.cls || !t.setId || !t.due) return { ok: false, error: 'task' };
    const sh = sheetOf_(TASK_SHEET, TASK_HEAD, 'A:L');
    sh.appendRow([Utilities.getUuid().slice(0, 8), String(Date.now()), String(t.cls), String(t.title || ''), String(t.grade || ''),
      String(t.setId), String(t.setName || ''), String(t.mode || 'mix'), Number(t.count) || 10, String(t.due),
      Number(t.pass) || 60, Number(t.bonus) || 1, 'active']);
    return { ok: true };
  }
  if (d.op === 'taskDel') {
    const sh = sheetOf_(TASK_SHEET, TASK_HEAD, 'A:L');
    const rows = all_(sh, TASK_HEAD.length);
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(d.id)) sh.getRange(i + 2, 13).setValue('deleted');
    return { ok: true };
  }
  return { ok: false, error: 'op' };
}

function dash_(cls, days) {
  const now = Date.now(), week = now - 7 * 864e5, since = now - days * 864e5;
  const accts = rows_(sheet_());
  const classes = Array.from(new Set(accts.map(function (r) { return String(r[2]); }))).filter(String).sort();
  if (!cls) cls = classes[0] || '';
  const recs = all_(sheetOf_(REC_SHEET, REC_HEAD, 'C:I'), REC_HEAD.length).filter(function (r) { return String(r[3]) === cls; });
  const tasks = taskRows_().filter(function (t) { return t.cls === cls || t.cls === '全部'; });
  const st = {};
  accts.filter(function (r) { return String(r[2]) === cls; }).forEach(function (r) {
    st[String(r[0])] = { id: String(r[0]), seat: String(r[3]), name: String(r[4]), week: 0, weekRight: 0, weekN: 0, total: 0, last: 0, done: {} };
  });
  const wrong = {}, sets = {};
  recs.forEach(function (r) {
    const t = Number(r[0]), id = String(r[2]);
    const s = st[id] || (st[id] = { id: id, seat: String(r[4]), name: String(r[5]), week: 0, weekRight: 0, weekN: 0, total: 0, last: 0, done: {} });
    s.total++; s.last = Math.max(s.last, t);
    if (t >= week) { s.week++; s.weekRight += Number(r[11]); s.weekN += Number(r[12]); }
    if (r[15] === 'Y') s.done[String(r[14])] = true;
    if (t >= since) {
      let ws = []; try { ws = JSON.parse(r[13] || '[]'); } catch (e) {}
      ws.forEach(function (w) { const o = wrong[w] || (wrong[w] = { w: w, count: 0, who: {} }); o.count++; o.who[id] = 1; });
      const k = String(r[7]); const o = sets[k] || (sets[k] = { name: k, n: 0, right: 0, q: 0 });
      o.n++; o.right += Number(r[11]); o.q += Number(r[12]);
    }
  });
  const students = Object.keys(st).map(function (k) { const s = st[k];
    return { id: s.id, seat: s.seat, name: s.name, week: s.week, weekAcc: s.weekN ? Math.round(s.weekRight * 100 / s.weekN) : null,
      total: s.total, last: s.last, done: Object.keys(s.done) }; })
    .sort(function (a, b) { return (Number(a.seat) || 0) - (Number(b.seat) || 0); });
  const wrongTop = Object.keys(wrong).map(function (k) { const o = wrong[k]; return { w: o.w, count: o.count, people: Object.keys(o.who).length }; })
    .sort(function (a, b) { return b.count - a.count || b.people - a.people; }).slice(0, 15);
  const setList = Object.keys(sets).map(function (k) { const o = sets[k]; return { name: o.name, n: o.n, acc: o.q ? Math.round(o.right * 100 / o.q) : 0 }; })
    .sort(function (a, b) { return b.n - a.n; });
  return { ok: true, cls: cls, classes: classes, days: days, students: students, wrongTop: wrongTop, sets: setList, tasks: tasks, at: now };
}
