/**
 * School Management System — Parent Portal
 * Version: sms-parent-v1-2026-12-04
 *
 * This project is put in the HM's OWN Google account (not the administrator's).
 * Deploy: Deploy > New deployment > Web app
 *   Execute as: Me (the HM)      Who has access: Anyone
 * Parents need no Gmail. They log in with the parent mobile number; the first password is
 * the same number and must be changed at once. Passwords are stored only as salted hashes.
 */
const P_VERSION = 'sms-parent-v3-2026-12-05';
const P_TZ = 'Asia/Kolkata';
const MAX_FAILS = 5, LOCK_SEC = 900, TOKEN_DAYS = 30, HASH_ROUNDS = 500;
/* ---- grade rules: same as the main app (copied from Code.gs) ---- */
/* Grade tables — copied from the GradeTables tab of the school's own model marks sheets
   (CLASS6-7, CLASS8-9, CLASS10, CLASS1-5). Minimum marks for D1, C2, C1, B2, B1, A2, A1 (below D1 = D2). */
const HS_LABELS = ['D1', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'];
const HS_TABLES = {
  S50: [18, 21, 26, 31, 36, 41, 46], S50H: [15, 20, 25, 30, 35, 40, 45],
  S100: [35, 41, 51, 61, 71, 81, 91], S100H: [30, 40, 50, 60, 70, 80, 90],
  S80: [28, 33, 41, 49, 57, 65, 73], S80H: [24, 32, 40, 48, 56, 64, 72], S40: [14, 17, 21, 25, 29, 33, 37],
  T300: [102, 120, 150, 180, 210, 240, 270], T350: [119, 140, 175, 210, 245, 280, 315],
  T480: [163, 192, 240, 288, 336, 384, 432], T600: [204, 240, 300, 360, 420, 480, 540]
};
// Classes 1–5: minimum marks for B, B+, A, A+ (below B = C)
const P_LABELS = ['B', 'B+', 'A', 'A+'];
const P_TABLES = { P50: [21, 26, 36, 46], P80: [33, 41, 57, 73], P150: [61, 76, 106, 136], P200: [81, 101, 141, 181], P240: [98, 122, 170, 218], P320: [131, 163, 227, 291] };


function doGet() {
  return HtmlService.createHtmlOutputFromFile('ParentPage')
    .setTitle('Parent Portal')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------------- helpers ---------------- */
function pfail_(m) { throw new Error(m); }
function sp_() { return PropertiesService.getScriptProperties(); }
function pnorm_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, P_TZ, 'yyyy-MM-dd');
  return String(v).trim();
}
function ptable_(sh) {
  if (!sh) return { head: [], rows: [] };
  const lr = sh.getLastRow(), lc = sh.getLastColumn();
  if (lr < 1 || lc < 1) return { head: [], rows: [] };
  const v = sh.getRange(1, 1, lr, lc).getValues();
  const head = v[0].map(x => String(x).trim());
  const rows = [];
  for (let i = 1; i < v.length; i++) {
    const o = {}; let any = false;
    head.forEach((h, j) => { if (!h) return; const x = pnorm_(v[i][j]); o[h] = x; if (x !== '') any = true; });
    if (any) { o._r = i + 1; rows.push(o); }
  }
  return { head: head, rows: rows };
}
function prows_(ss, name) { return ptable_(ss.getSheetByName(name)).rows; }
function pput_(range, values) { range.setNumberFormat('@'); range.setValues(values); }
function hashPw_(salt, pw) {
  let h = salt + '|' + pw;
  for (let i = 0; i < HASH_ROUNDS; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8)
      .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  }
  return h;
}
function files_() {
  const d = sp_().getProperty('DATA_ID'), p = sp_().getProperty('PRIV_ID');
  if (!d || !p) pfail_('NOT_SETUP');
  return { data: SpreadsheetApp.openById(d), priv: SpreadsheetApp.openById(p) };
}
function settings_(ss) {
  const o = {}; prows_(ss, 'Settings').forEach(r => { if (r.Key) o[r.Key] = r.Value; }); return o;
}

/* ---------------- one-time setup by the HM ---------------- */
function isSetup_() { return !!sp_().getProperty('DATA_ID'); }
function setupPortal_(code) {
  if (isSetup_()) pfail_('Already set up.');
  const parts = String(code || '').trim().split('|');
  if (parts.length !== 2 || !parts.every(x => /^[A-Za-z0-9_-]{25,80}$/.test(x))) pfail_('Setup code looks wrong. Copy it from the main app: Parent Portal screen.');
  let data, priv;
  try { data = SpreadsheetApp.openById(parts[0]); priv = SpreadsheetApp.openById(parts[1]); }
  catch (e) { pfail_('This HM account cannot open those files. Use the same Gmail as the main app.'); }
  const owner = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  const st = settings_(data);
  if (String(st.HMEmail || '').toLowerCase() !== owner || st.PrivateId !== parts[1]) pfail_('These files do not belong to this HM account.');
  sp_().setProperties({ DATA_ID: parts[0], PRIV_ID: parts[1] });
  return { ok: true, school: st.SchoolName || '' };
}

/* ---------------- tokens ---------------- */
function newToken_(mobile) {
  const t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  sp_().setProperty('T_' + t, JSON.stringify({ m: mobile, exp: Date.now() + TOKEN_DAYS * 86400000 }));
  return t;
}
function tokenMobile_(t) {
  if (!/^[0-9a-f]{64}$/.test(String(t || ''))) pfail_('LOGIN');
  const raw = sp_().getProperty('T_' + t);
  if (!raw) pfail_('LOGIN');
  const o = JSON.parse(raw);
  if (o.exp < Date.now()) { sp_().deleteProperty('T_' + t); pfail_('LOGIN'); }
  return o.m;
}
function cleanTokens_() {
  const all = sp_().getProperties();
  Object.keys(all).forEach(k => {
    if (k.indexOf('T_') !== 0) return;
    try { if (JSON.parse(all[k]).exp < Date.now()) sp_().deleteProperty(k); } catch (e) { sp_().deleteProperty(k); }
  });
}

/* ---------------- login ---------------- */
function familyOf_(data, mobile) {
  return prows_(data, 'Students').filter(r => r.Mobile === mobile && (r.Status || 'Active') === 'Active')
    .map(r => ({ sid: r.SID, name: r.Name, cls: r.Class + '-' + r.Section }));
}
function loginRow_(priv, mobile) {
  const sh = priv.getSheetByName('ParentLogins');
  return { sh: sh, t: ptable_(sh), row: ptable_(sh).rows.find(r => r.Mobile === mobile) };
}
// class teacher pressed "Reset parent password" in the main app
function applyResets_(data, priv, mobile) {
  const sh = data.getSheetByName('ParentResets');
  const t = ptable_(sh);
  const pend = t.rows.filter(r => r.Mobile === mobile && !r.Done);
  if (!pend.length) return;
  const doneCol = t.head.indexOf('Done') + 1;
  pend.forEach(r => pput_(sh.getRange(r._r, doneCol), [['Yes ' + Utilities.formatDate(new Date(), P_TZ, 'yyyy-MM-dd HH:mm')]]));
  const lr = loginRow_(priv, mobile);
  if (lr.row) lr.sh.deleteRow(lr.row._r);
}

function login_(p) {
  const mobile = String(p.mobile || '').replace(/\D/g, '');
  const pw = String(p.password || '');
  if (!/^[6-9]\d{9}$/.test(mobile)) pfail_('Enter the 10-digit mobile number.');
  const cache = CacheService.getScriptCache();
  const fk = 'pf_' + mobile;
  const fails = Number(cache.get(fk) || 0);
  if (fails >= MAX_FAILS) pfail_('LOCKED');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) pfail_('Busy, try again.');
  try {
    const f = files_();
    const kids = familyOf_(f.data, mobile);
    const bad = () => { cache.put(fk, String(fails + 1), LOCK_SEC); pfail_('WRONG'); };
    if (!kids.length) bad();
    applyResets_(f.data, f.priv, mobile);
    const lr = loginRow_(f.priv, mobile);
    let must;
    if (!lr.row) { if (pw !== mobile) bad(); must = true; }
    else { if (hashPw_(lr.row.Salt, pw) !== lr.row.Hash) bad(); must = lr.row.MustChange === 'Yes'; }
    cache.remove(fk);
    if (Math.random() < 0.1) cleanTokens_();
    return { token: newToken_(mobile), mustChange: must, children: kids };
  } finally { lock.releaseLock(); }
}

function setPassword_(p) {
  const mobile = tokenMobile_(p.token);
  const pw = String(p.newPassword || '');
  if (pw.length < 6) pfail_('Password must have at least 6 characters.');
  if (pw === mobile || /^(\d)\1+$/.test(pw) || pw === '123456') pfail_('Choose a password that is not the mobile number or 123456.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) pfail_('Busy, try again.');
  try {
    const f = files_();
    const lr = loginRow_(f.priv, mobile);
    const salt = Utilities.getUuid();
    const vals = { Mobile: mobile, Hash: hashPw_(salt, pw), Salt: salt, MustChange: 'No', Updated: Utilities.formatDate(new Date(), P_TZ, 'yyyy-MM-dd HH:mm') };
    const head = lr.t.head.filter(Boolean);
    const row = head.map(h => vals[h] || '');
    if (lr.row) pput_(lr.sh.getRange(lr.row._r, 1, 1, head.length), [row]);
    else pput_(lr.sh.getRange(lr.sh.getLastRow() + 1, 1, 1, head.length), [row]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* ---------------- what the parent sees ---------------- */
// grade of one subject (marks out of max) or of the total
function gradeFor_(cls, m, max, kind) {
  const primary = Number(cls) <= 5;
  let t = primary ? P_TABLES['P' + max] : HS_TABLES[(kind === 'total' ? 'T' : 'S') + max + (kind === 'hindi' ? 'H' : '')];
  if (!t) {   // a max not in the sheets: same percentages
    const pc = primary ? [41, 51, 71, 91] : kind === 'total' ? [34, 40, 50, 60, 70, 80, 90] : kind === 'hindi' ? [30, 40, 50, 60, 70, 80, 90] : [35, 41, 51, 61, 71, 81, 91];
    t = pc.map(x => kind === 'total' ? Math.floor(max * x / 100) : Math.ceil(max * x / 100));
  }
  const L = primary ? P_LABELS : HS_LABELS;
  let g = primary ? 'C' : 'D2';
  t.forEach((min, i) => { if (m >= min) g = L[i]; });
  return g;
}
// kept for the parent portal and old callers: percent → grade (general / Hindi)
function gradeOf_(pct, hindi) { return gradeFor_(10, pct, 100, hindi ? 'hindi' : 'subject'); }

/* One student's result in one exam — the same rules as the school's model marks sheets:
   - AB in a subject = D2 (C in classes 1–5); all subjects AB = ABSENT
   - classes with PS and BS: pass/fail uses SCIENCE = PS + BS together (out of PS max + BS max)
   - FAIL if any subject (with combined Science) is D2; total grade of a FAIL = D2
   - classes 1–5: no pass/fail ("OK")
   - rank key: PASS first by total, then FAIL by total − 1000 × fails, ABSENT last */
function examResult_(cls, subjects, maxes, marks) {
  const primary = Number(cls) <= 5;
  const entered = subjects.filter(s => marks[s] !== undefined && marks[s] !== '');
  const nums = entered.filter(s => marks[s] !== 'AB');
  const allAbsent = entered.length > 0 && nums.length === 0;
  const grades = {};
  subjects.forEach(s => {
    const v = marks[s];
    if (v === undefined || v === '') grades[s] = '';
    else if (v === 'AB') grades[s] = allAbsent ? 'AB' : (primary ? 'C' : 'D2');
    else grades[s] = gradeFor_(cls, Number(v), maxes[s], /hindi/i.test(s) ? 'hindi' : 'subject');
  });
  let sci = null;
  const hasPB = !primary && subjects.indexOf('PS') >= 0 && subjects.indexOf('BS') >= 0;
  if (hasPB && (entered.indexOf('PS') >= 0 || entered.indexOf('BS') >= 0)) {
    const m = (marks.PS === 'AB' || !marks.PS ? 0 : Number(marks.PS)) + (marks.BS === 'AB' || !marks.BS ? 0 : Number(marks.BS));
    const mx = (maxes.PS || 0) + (maxes.BS || 0);
    sci = { m: allAbsent ? 'AB' : m, max: mx, g: allAbsent ? 'AB' : gradeFor_(cls, m, mx, 'subject') };
  }
  const failList = subjects.filter(s => !(hasPB && (s === 'PS' || s === 'BS'))).map(s => grades[s]).concat(sci ? [sci.g] : []);
  const fails = primary || allAbsent ? 0 : failList.filter(g => g === 'D2').length;
  const total = nums.reduce((a, s) => a + Number(marks[s]), 0);
  const maxTotal = subjects.reduce((a, s) => a + (maxes[s] || 0), 0);
  let result = '', grade = '', key = null;
  if (entered.length) {
    if (allAbsent) { result = 'ABSENT'; key = -900000; }
    else if (primary) { result = 'OK'; key = total; }
    else { result = fails ? 'FAIL' : 'PASS'; key = fails ? total - 1000 * fails : 100000 + total; }
    grade = allAbsent ? '' : (result === 'FAIL' ? 'D2' : gradeFor_(cls, total, maxTotal, 'total'));
  }
  return {
    grades: grades, sci: sci, total: allAbsent ? 'AB' : total, maxTotal: maxTotal, pct: maxTotal && !allAbsent ? Math.round(total / maxTotal * 1000) / 10 : 0,
    grade: grade, fails: fails, result: result, key: key, complete: entered.length === subjects.length
  };
}

function view_(p) {
  const mobile = tokenMobile_(p.token);
  const f = files_();
  const lr = loginRow_(f.priv, mobile);
  if (!lr.row || lr.row.MustChange === 'Yes') pfail_('MUST_CHANGE');
  const st = settings_(f.data);
  const kids = familyOf_(f.data, mobile);
  const kid = kids.find(k => k.sid === p.sid) || kids[0];
  if (!kid) pfail_('LOGIN');
  const s = prows_(f.data, 'Students').find(r => r.SID === kid.sid);
  const ct = prows_(f.data, 'Staff').find(r => r.ClassTeacherOf === s.Class + '-' + s.Section && r.Active !== 'No');
  // attendance
  const att = prows_(f.data, 'Attendance').filter(r => r.SID === s.SID).sort((a, b) => a.Month < b.Month ? -1 : 1);
  let W = 0, Pr = 0;
  const months = att.map(r => { W += Number(r.Working) || 0; Pr += Number(r.Present) || 0; return { month: r.Month, w: Number(r.Working), p: Number(r.Present) }; });
  // exams (marks are read fresh; grades computed, never stored)
  const subj = (prows_(f.data, 'Subjects').find(r => r.Class === s.Class) || { Subjects: '' }).Subjects.split(',').map(x => x.trim()).filter(Boolean);
  const maxRows = prows_(f.data, 'ExamMax');
  const exams = prows_(f.data, 'Exams').sort((a, b) => Number(a.Order) - Number(b.Order)).map(ex => {
    const row = prows_(f.data, 'M_' + ex.ExamId).find(r => r.SID === s.SID);
    if (!row) return null;
    const maxes = {}, marks = {};
    subj.forEach(sb => { maxes[sb] = Number((maxRows.find(m => m.ExamId === ex.ExamId && m.Class === row.Class && m.Subject === sb) || {}).Max) || 0; marks[sb] = row[sb] || ''; });
    const r = examResult_(row.Class, subj, maxes, marks);
    const list = subj.filter(sb => marks[sb] !== '').map(sb => ({ subject: sb, marks: marks[sb], max: maxes[sb], grade: r.grades[sb] }));
    if (!list.length) return null;
    return { name: ex.Name, subjects: list, total: r.total, max: r.maxTotal, pct: r.pct, grade: r.grade, result: r.result, sci: r.sci };
  }).filter(Boolean);
  const today = Utilities.formatDate(new Date(), P_TZ, 'yyyy-MM-dd');
  const cal = prows_(f.data, 'Calendar').filter(r => (r.To || r.From) >= today && ['Holiday', 'Exam', 'PTM', 'HalfDay'].indexOf(r.Type) >= 0)
    .filter(r => { const c = String(r.Classes || '').split(',').filter(Boolean); return !c.length || c.indexOf(s.Class) >= 0; })
    .sort((a, b) => a.From < b.From ? -1 : 1).slice(0, 8).map(r => ({ from: r.From, to: r.To, type: r.Type, title: r.Title }));
  // notices for this child's class
  const notices = prows_(f.data, 'Notices').filter(n => (!n.Until || n.Until >= today) && (!String(n.Classes || '').trim() || String(n.Classes).split(',').indexOf(s.Class) >= 0))
    .sort((a, b) => a.Date < b.Date ? 1 : -1).slice(0, 10).map(n => ({ date: n.Date, title: n.Title, text: n.Text }));
  // fees (only when the school uses the Fees module)
  let fees = null;
  if (st.SW_Fees === 'ON') {
    const heads = prows_(f.data, 'FeeStructure').filter(r => r.Class === s.Class).map(r => ({ head: r.Head, due: Number(r.Amount) || 0 }));
    if (st.SW_Transport === 'ON') {
      const tr = prows_(f.data, 'StudentTransport').find(r => r.SID === s.SID);
      const rt = tr && prows_(f.data, 'Routes').find(r => r.RouteId === tr.RouteId);
      if (rt && Number(rt.Fee) > 0) heads.push({ head: 'Transport', due: Number(rt.Fee) });
    }
    const conc = prows_(f.data, 'Concessions').filter(r => r.SID === s.SID);
    const rec = prows_(f.data, 'Receipts').filter(r => r.SID === s.SID && r.Status !== 'Cancelled');
    const paid = {};
    rec.forEach(r => { const h = JSON.parse(r.Heads || '{}'); Object.keys(h).forEach(k => paid[k] = (paid[k] || 0) + Number(h[k])); });
    let total = 0, bal = 0, pd = 0;
    heads.forEach(h => { const cc = conc.find(x => x.Head === h.head); const cv = cc ? Math.min(Number(cc.Amount), h.due) : 0; total += h.due - cv; pd += paid[h.head] || 0; bal += Math.max(0, h.due - cv - (paid[h.head] || 0)); });
    fees = { total: total, paid: pd, balance: bal, receipts: rec.map(r => ({ no: r.ReceiptNo, date: r.Date, amount: Number(r.Amount), mode: r.Mode })) };
  }
  const ph = st.SW_Photos === 'ON' ? prows_(f.data, 'Photos').find(r => r.SID === s.SID) : null;
  return {
    notices: notices, fees: fees, photo: ph ? ph.Data : '',
    school: st.SchoolName || '', children: kids,
    child: { sid: s.SID, name: s.Name, cls: s.Class + '-' + s.Section, roll: s.Roll, classTeacher: ct ? ct.Name : '' },
    attendance: { months: months, working: W, present: Pr, pct: W ? Math.round(Pr / W * 1000) / 10 : null },
    exams: exams, calendar: cal
  };
}

function logout_(p) { try { sp_().deleteProperty('T_' + String(p.token || '').replace(/[^0-9a-f]/g, '')); } catch (e) { } return { ok: true }; }

/* ---------------- single entry point ---------------- */
function parentApi(action, payload) {
  try {
    const p = payload || {};
    if (action === 'state') return { ok: true, data: { setup: isSetup_(), version: P_VERSION } };
    if (action === 'setup') return { ok: true, data: setupPortal_(p.code) };
    if (!isSetup_()) return { ok: false, error: 'NOT_SETUP' };
    if (action === 'login') return { ok: true, data: login_(p) };
    if (action === 'setPassword') return { ok: true, data: setPassword_(p) };
    if (action === 'view') return { ok: true, data: view_(p) };
    if (action === 'logout') return { ok: true, data: logout_(p) };
    return { ok: false, error: 'Unknown' };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
}
