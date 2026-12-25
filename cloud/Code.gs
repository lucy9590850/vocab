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
  if (p.action === 'comps') return out_(comps_(String(p.id || ''), String(p.pin || '')));
  if (p.action === 'rank') return out_(rank_(String(p.cls || '')));
  if (p.action === 'deals') return out_(deals_(String(p.id || ''), String(p.pin || '')));
  if (p.action === 'owned') return out_(ownedOf_(String(p.who || '')));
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
  if (GAME_ACTIONS.indexOf(d.action) >= 0) return out_(game_(d));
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
  if (d.op === 'liveStart' || d.op === 'liveStop' || d.op === 'lives') return liveAdmin_(d);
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


/* ---------- 競賽（單字對戰、全班限時挑戰、每週排行榜）與交易（交換造型、送禮物） ---------- */
const COMP_SHEET = '競賽';
const COMP_HEAD = ['編號', '時間戳', '類型', '班級', '發起人', '對手', '單字集ID', '單字集', '種子', '題數', '結束時間戳', '狀態', '成績', '領獎', '時間'];
const DEAL_SHEET = '交易';
const DEAL_HEAD = ['編號', '時間戳', '類型', '發送者', '接收者', '內容', '狀態', '完成時間戳', '時間'];
const WEEK_SHEET = '每週排行獎';
const WEEK_HEAD = ['週', '帳號', '名次', '抽獎券', '時間'];
const GAME_ACTIONS = ['duel', 'compSubmit', 'compClaim', 'weekClaim', 'trade', 'tradeAnswer', 'tradeCancel', 'gift', 'giftClaim'];
const DUEL_HOURS = 24, TRADE_HOURS = 24;
const DUEL_PRIZE = 1, DUEL_PRIZE_DAILY = 3;   // 對戰贏了得 1 張券，一天最多領 3 次
const LIVE_PRIZE = [3, 2, 1];                 // 限時挑戰前三名
const WEEK_PRIZE = [3, 2, 1];                 // 每週排行榜前三名
const GIFT_KINDS = { ticket: 1, sun: 5 };     // 一次送 1 張抽獎券，或 5 個陽光
const GIFT_SEND_DAILY = 2, GIFT_GET_DAILY = 3;

function compSheet_() { return sheetOf_(COMP_SHEET, COMP_HEAD, 'A:J'); }
function dealSheet_() { return sheetOf_(DEAL_SHEET, DEAL_HEAD, 'A:G'); }
function json_(s, dflt) { try { return JSON.parse(s || ''); } catch (e) { return dflt; } }
function taipeiDay_(t) { return Utilities.formatDate(new Date(t), 'Asia/Taipei', 'yyyy-MM-dd'); }
/* 台灣時間每週一 00:00 開始新的一週 */
function weekStart_(t) {
  const day = taipeiDay_(t);
  const k = (new Date(day + 'T12:00:00+08:00').getUTCDay() + 6) % 7;   // 台灣日期的星期幾，週一 = 0
  return new Date(day + 'T00:00:00+08:00').getTime() - k * 864e5;
}
function acctMap_() {
  const m = {};
  rows_(sheet_()).forEach(function (r) { m[String(r[0])] = { cls: String(r[2]), seat: String(r[3]), n: given_(r[4]), data: r[6] }; });
  return m;
}

function game_(d) {
  const id = String(d.id || '');
  const acc = auth_(id, d.pin);
  if (!acc) return { ok: false, error: 'auth' };
  const c = CacheService.getScriptCache();
  if (c.get('g_' + id)) return { ok: false, error: 'slow' };
  c.put('g_' + id, '1', 2);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const now = Date.now(), cls = String(acc.row[2]);
    if (d.action === 'duel') return duelNew_(id, cls, d, now);
    if (d.action === 'compSubmit') return compSubmit_(id, cls, d, now);
    if (d.action === 'compClaim') return compClaim_(id, d, now);
    if (d.action === 'weekClaim') return weekClaim_(id, cls, now);
    return deal_(id, d, now);
  } finally {
    lock.releaseLock();
  }
}

/* ----- 對戰與限時挑戰 ----- */
function compRows_() {
  const sh = compSheet_();
  return { sh: sh, rows: all_(sh, COMP_HEAD.length) };
}
function compFind_(cr, cid) {
  for (let i = 0; i < cr.rows.length; i++) if (String(cr.rows[i][0]) === String(cid)) return i;
  return -1;
}
function compView_(r, me, names, now) {
  const res = json_(r[12], {}), claims = json_(r[13], {});
  const kind = String(r[2]), end = Number(r[10]);
  const v = { i: String(r[0]), t: Number(r[1]), k: kind, c: String(r[3]), f: String(r[4]), to: String(r[5]),
    set: String(r[6]), sn: String(r[7]), seed: Number(r[8]), n: Number(r[9]), end: end, st: String(r[11]),
    mine: res[me] || null, claimed: claims[me] ? Number(claims[me].n) || 0 : null };
  if (kind === 'duel') {
    v.fn = names[v.f] || ''; v.tn = names[v.to] || '';
    v.res = {};
    if (res[v.f]) v.res[v.f] = res[v.f];
    if (res[v.to]) v.res[v.to] = res[v.to];
    v.done = !!(res[v.f] && res[v.to]);
    if (v.done) v.win = duelWinners_(v.f, v.to, res);
  } else {
    v.rank = rankOf_(res, names);
    v.live = now <= end && v.st !== 'stopped';
  }
  return v;
}
function better_(a, b) { return a.r !== b.r ? b.r - a.r : a.ms - b.ms; }
function duelWinners_(a, b, res) {
  const x = res[a], y = res[b];
  if (x.r === y.r && x.ms === y.ms) return [a, b];
  return [better_(x, y) <= 0 ? a : b];
}
function rankOf_(res, names) {
  return Object.keys(res).map(function (k) { return { id: k, n: names[k] || '', r: res[k].r, ms: res[k].ms }; })
    .sort(function (a, b) { return a.r !== b.r ? b.r - a.r : a.ms - b.ms; });
}
function duelNew_(id, cls, d, now) {
  const to = String(d.to || ''), setId = String(d.setId || '');
  if (!to || to === id || !find_(sheet_(), to)) return { ok: false, error: 'to' };
  if (!/^[0-9A-Za-z_-]{1,30}$/.test(setId)) return { ok: false, error: 'data' };
  const cr = compRows_(), day = taipeiDay_(now);
  const sent = cr.rows.filter(function (r) { return r[2] === 'duel' && String(r[4]) === id && taipeiDay_(Number(r[1])) === day; }).length;
  if (sent >= 10) return { ok: false, error: 'many' };
  const cid = Utilities.getUuid().slice(0, 8), n = Math.min(20, Math.max(5, Number(d.n) || 10));
  cr.sh.appendRow([cid, String(now), 'duel', cls, id, to, setId, String(d.setName || '').slice(0, 40), String(Math.floor(Math.random() * 1e9)), n,
    String(now + DUEL_HOURS * 3600e3), 'open', '{}', '{}', new Date()]);
  const r = all_(cr.sh, COMP_HEAD.length).filter(function (x) { return String(x[0]) === cid; })[0];
  return { ok: true, comp: compView_(r, id, names_(), now) };
}
function compSubmit_(id, cls, d, now) {
  const cr = compRows_(), i = compFind_(cr, d.cid);
  if (i < 0) return { ok: false, error: 'notfound' };
  const r = cr.rows[i], kind = String(r[2]), n = Number(r[9]);
  if (kind === 'duel' && String(r[4]) !== id && String(r[5]) !== id) return { ok: false, error: 'state' };
  if (kind === 'live' && String(r[3]) !== cls) return { ok: false, error: 'state' };
  if (now > Number(r[10]) + 120000 || String(r[11]) === 'stopped') return { ok: false, error: 'late' };
  const right = Math.floor(Number(d.right)), ms = Math.floor(Number(d.ms));
  if (!(right >= 0 && right <= n) || !(ms >= n * 400)) return { ok: false, error: 'data' };
  const res = json_(r[12], {});
  if (!res[id]) {
    res[id] = { r: right, ms: ms, at: now };
    cr.sh.getRange(i + 2, 13).setValue(JSON.stringify(res));
    if (kind === 'duel' && res[String(r[4])] && res[String(r[5])]) cr.sh.getRange(i + 2, 12).setValue('done');
    r[12] = JSON.stringify(res);
  }
  return { ok: true, comp: compView_(r, id, names_(), now) };
}
function compClaim_(id, d, now) {
  const cr = compRows_(), i = compFind_(cr, d.cid);
  if (i < 0) return { ok: false, error: 'notfound' };
  const r = cr.rows[i], kind = String(r[2]), res = json_(r[12], {}), claims = json_(r[13], {});
  if (claims[id]) return { ok: true, tickets: Number(claims[id].n) || 0, already: true };
  let prize = 0;
  if (kind === 'duel') {
    const a = String(r[4]), b = String(r[5]);
    if (!res[a] || !res[b]) return { ok: false, error: 'wait' };
    if (duelWinners_(a, b, res).indexOf(id) < 0) return { ok: false, error: 'nowin' };
    const day = taipeiDay_(now);
    const got = cr.rows.filter(function (x) {
      const cl = json_(x[13], {})[id];
      return x[2] === 'duel' && cl && cl.n > 0 && taipeiDay_(cl.at) === day;
    }).length;
    prize = got >= DUEL_PRIZE_DAILY ? 0 : DUEL_PRIZE;
  } else {
    if (now <= Number(r[10]) && String(r[11]) !== 'stopped') return { ok: false, error: 'wait' };
    const rk = rankOf_(res, {}).map(function (x) { return x.id; }).indexOf(id);
    if (rk < 0 || rk >= LIVE_PRIZE.length) return { ok: false, error: 'nowin' };
    prize = LIVE_PRIZE[rk];
  }
  claims[id] = { n: prize, at: now };
  cr.sh.getRange(i + 2, 14).setValue(JSON.stringify(claims));
  return { ok: true, tickets: prize, full: prize === 0 };
}
function comps_(id, pin) {
  const acc = auth_(id, pin);
  if (!acc) return { ok: false, error: 'auth' };
  const cls = String(acc.row[2]), now = Date.now(), names = names_();
  const list = all_(compSheet_(), COMP_HEAD.length).filter(function (r) {
    const t = Number(r[1]), end = Number(r[10]);
    if (r[2] === 'duel') return (String(r[4]) === id || String(r[5]) === id) && now - t < 3 * 864e5;
    return r[2] === 'live' && String(r[3]) === cls && now - end < 2 * 864e5;
  }).map(function (r) { return compView_(r, id, names, now); }).reverse();
  return { ok: true, list: list.slice(0, 40), at: now };
}
function liveAdmin_(d) {
  const sh = compSheet_(), now = Date.now();
  if (d.op === 'liveStart') {
    const setId = String(d.setId || ''), cls = String(d.cls || '');
    if (!cls || !/^[0-9A-Za-z_-]{1,30}$/.test(setId)) return { ok: false, error: 'data' };
    const mins = Math.min(60, Math.max(3, Number(d.minutes) || 10)), n = Math.min(30, Math.max(5, Number(d.n) || 10));
    sh.appendRow([Utilities.getUuid().slice(0, 8), String(now), 'live', cls, 'teacher', '', setId, String(d.setName || '').slice(0, 40),
      String(Math.floor(Math.random() * 1e9)), n, String(now + mins * 60000), 'open', '{}', '{}', new Date()]);
    return { ok: true };
  }
  const rows = all_(sh, COMP_HEAD.length);
  if (d.op === 'liveStop') {
    for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(d.cid) && rows[i][2] === 'live') {
      sh.getRange(i + 2, 11).setValue(String(Math.min(now, Number(rows[i][10]))));
      sh.getRange(i + 2, 12).setValue('stopped');
    }
    return { ok: true };
  }
  const names = names_(), cls = String(d.cls || '');
  const list = rows.filter(function (r) { return r[2] === 'live' && (!cls || String(r[3]) === cls) && now - Number(r[1]) < 14 * 864e5; })
    .map(function (r) { return compView_(r, '', names, now); }).reverse();
  return { ok: true, list: list };
}

/* ----- 每週排行榜：用「練習紀錄」裡的得分加總 ----- */
function weekBoards_(cls, now) {
  const ws = weekStart_(now), last = ws - 7 * 864e5;
  const names = acctMap_();
  const cur = {}, prev = {};
  all_(sheetOf_(REC_SHEET, REC_HEAD, 'C:I'), REC_HEAD.length).forEach(function (r) {
    if (String(r[3]) !== cls) return;
    const t = Number(r[0]), id = String(r[2]), sc = Number(r[9]) || 0;
    if (t >= ws) cur[id] = (cur[id] || 0) + sc;
    else if (t >= last) prev[id] = (prev[id] || 0) + sc;
  });
  const top = function (m, k) {
    return Object.keys(m).filter(function (id) { return m[id] > 0; }).map(function (id) {
      const a = names[id] || {}; return { id: id, s: String(a.seat || id.split('-').pop()), n: a.n || '', p: m[id] };
    }).sort(function (a, b) { return b.p - a.p || (Number(a.s) || 0) - (Number(b.s) || 0); }).slice(0, k);
  };
  return { week: taipeiDay_(ws), lastWeek: taipeiDay_(last), cur: top(cur, 10), prev: top(prev, 3) };
}
function rank_(cls) {
  if (!cls) return { ok: false, error: 'cls' };
  const c = CacheService.getScriptCache(), key = 'rk_' + cls;
  const hit = c.get(key);
  if (hit) return JSON.parse(hit);
  const o = weekBoards_(cls, Date.now());
  o.ok = true;
  c.put(key, JSON.stringify(o), 60);
  return o;
}
function weekClaim_(id, cls, now) {
  const b = weekBoards_(cls, now);
  const rk = b.prev.map(function (x) { return x.id; }).indexOf(id);
  if (rk < 0) return { ok: false, error: 'nowin' };
  const sh = sheetOf_(WEEK_SHEET, WEEK_HEAD, 'A:B');
  const had = all_(sh, WEEK_HEAD.length).filter(function (r) { return String(r[0]) === b.lastWeek && String(r[1]) === id; })[0];
  if (had) return { ok: true, tickets: Number(had[3]) || 0, wk: b.lastWeek, already: true };
  sh.appendRow([b.lastWeek, id, rk + 1, WEEK_PRIZE[rk], new Date()]);
  return { ok: true, tickets: WEEK_PRIZE[rk], wk: b.lastWeek, place: rk + 1 };
}

/* ----- 交易：交換造型、送禮物 ----- */
function ownedOf_(who) {
  const f = find_(sheet_(), who);
  if (!f) return { ok: false, error: 'to' };
  const data = json_(f.row[6], {});
  return { ok: true, owned: Array.isArray(data.owned) ? data.owned : [] };
}
function dealView_(r, names, now) {
  const v = { i: String(r[0]), t: Number(r[1]), k: String(r[2]), f: String(r[3]), to: String(r[4]),
    c: json_(r[5], {}), st: String(r[6]), done: Number(r[7]) || 0 };
  v.fn = names[v.f] || ''; v.tn = names[v.to] || '';
  if (v.k === 'trade' && v.st === 'open' && now - v.t > TRADE_HOURS * 3600e3) v.st = 'expired';
  return v;
}
function deals_(id, pin) {
  if (!auth_(id, pin)) return { ok: false, error: 'auth' };
  const now = Date.now(), names = names_();
  const list = all_(dealSheet_(), DEAL_HEAD.length).filter(function (r) {
    if (String(r[3]) !== id && String(r[4]) !== id) return false;
    return r[6] === 'open' || now - Number(r[1]) < 7 * 864e5;
  }).map(function (r) { return dealView_(r, names, now); }).reverse();
  const day = taipeiDay_(now);
  const sentToday = list.filter(function (v) { return v.k === 'gift' && v.f === id && taipeiDay_(v.t) === day; }).length;
  return { ok: true, list: list.slice(0, 80), giftLeft: Math.max(0, GIFT_SEND_DAILY - sentToday), at: now };
}
function deal_(id, d, now) {
  const sh = dealSheet_(), rows = all_(sh, DEAL_HEAD.length), names = names_();
  const okItem = function (x) { return /^[0-9a-z-]{1,30}$/.test(String(x || '')); };
  if (d.action === 'trade' || d.action === 'gift') {
    const to = String(d.to || '');
    if (!to || to === id) return { ok: false, error: 'to' };
    const tf = find_(sheet_(), to);
    if (!tf) return { ok: false, error: 'to' };
    let content;
    if (d.action === 'trade') {
      if (!okItem(d.give) || !okItem(d.want) || d.give === d.want) return { ok: false, error: 'data' };
      const open = rows.filter(function (r) { return r[2] === 'trade' && r[6] === 'open' && String(r[3]) === id && now - Number(r[1]) < TRADE_HOURS * 3600e3; }).length;
      if (open >= 5) return { ok: false, error: 'many' };
      const theirs = json_(tf.row[6], {}).owned || [];
      if (theirs.indexOf(d.want) < 0 || theirs.indexOf(d.give) >= 0) return { ok: false, error: 'gone' };
      content = { give: d.give, want: d.want };
    } else {
      const n = GIFT_KINDS[d.kind];
      if (!n) return { ok: false, error: 'data' };
      const day = taipeiDay_(now);
      const today = rows.filter(function (r) { return r[2] === 'gift' && taipeiDay_(Number(r[1])) === day; });
      if (today.filter(function (r) { return String(r[3]) === id; }).length >= GIFT_SEND_DAILY) return { ok: false, error: 'many' };
      if (today.filter(function (r) { return String(r[4]) === to; }).length >= GIFT_GET_DAILY) return { ok: false, error: 'full' };
      content = { kind: d.kind, n: n };
    }
    const cid = Utilities.getUuid().slice(0, 8);
    const row = [cid, String(now), d.action, id, to, JSON.stringify(content), 'open', '', new Date()];
    sh.appendRow(row);
    return { ok: true, deal: dealView_(row, names, now) };
  }
  let i = -1;
  for (let k = 0; k < rows.length; k++) if (String(rows[k][0]) === String(d.cid)) { i = k; break; }
  if (i < 0) return { ok: false, error: 'notfound' };
  const r = rows[i], v = dealView_(r, names, now);
  const set = function (st) { sh.getRange(i + 2, 7, 1, 2).setValues([[st, String(now)]]); r[6] = st; r[7] = String(now); };
  if (d.action === 'giftClaim') {
    if (v.k !== 'gift' || v.to !== id) return { ok: false, error: 'state' };
    if (v.st === 'open') set('claimed');
    return { ok: true, deal: dealView_(r, names, now) };
  }
  if (v.k !== 'trade') return { ok: false, error: 'state' };
  if (d.action === 'tradeCancel') {
    if (v.f !== id) return { ok: false, error: 'state' };
    if (v.st === 'open') set('cancelled');
    return { ok: true, deal: dealView_(r, names, now) };
  }
  if (v.to !== id) return { ok: false, error: 'state' };
  if (v.st !== 'open') return { ok: false, error: v.st === 'expired' ? 'expired' : 'state', deal: v };
  set(d.yes ? 'accepted' : 'declined');
  return { ok: true, deal: dealView_(r, names, now) };
}
