/**
 * School Management System — modules (server side), v2 · 5 December 2026
 * Timetable & substitutes · Leave · Payroll · Certificates & documents · Messages & notices · Photos
 * Fees · Transport · Library · Inventory · Year-end promotion · Backups · Feature switches
 *
 * Uses the helpers in Code.gs. Nothing here runs at load time, so the file order in the
 * Apps Script project does not matter.
 */

/* ======================================================================
 * Small shared helpers
 * ====================================================================== */
function int_(v, lo, hi, label) {
  const s = String(v === undefined || v === null ? '' : v).trim();
  if (!/^\d+$/.test(s)) fail_(label + ' must be a whole number.');
  const n = Number(s);
  if (n < lo || n > hi) fail_(label + ' must be ' + lo + '–' + hi + '.');
  return n;
}
function todayStr_() { return ymd_(new Date()); }
function dmy_(s) { return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.slice(8, 10) + '-' + s.slice(5, 7) + '-' + s.slice(0, 4) : (s || ''); }
function addDays_(s, n) { return new Date(new Date(s + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10); }
function newId_(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }
function staffById_(ss) { const m = {}; rows_(ss, 'Staff').forEach(r => m[r.StaffId] = r); return m; }
function studentsById_(ss) { const m = {}; rows_(ss, 'Students').forEach(r => m[r.SID] = r); return m; }
function sw_(c, name) { return c.settings['SW_' + name] === 'ON'; }
function needSw_(c, name) { if (!sw_(c, name)) fail_(name + ' is switched off (HM: Settings & Switches).'); }

// is this date a working day for this class (blank class = whole school)?
function isWorkingDay_(entries, d, cls) {
  const day = new Date(d + 'T00:00:00Z').getUTCDay();
  let off = day === 0, on = false;
  entries.forEach(e => {
    if (cls && !appliesTo_(e, cls)) return;
    if (!cls && String(e.Classes || '').trim()) return;
    const f = e.From, t = e.To || e.From;
    if (d < f || d > t) return;
    if (e.Type === 'Holiday') off = true;
    if (e.Type === 'Working') on = true;
  });
  return on || !off;
}
function workingDaysBetween_(entries, from, to, cls) {
  let n = 0, d = from;
  while (d <= to) { if (isWorkingDay_(entries, d, cls)) n++; d = addDays_(d, 1); }
  return n;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function words99_(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
function words999_(n) { const h = Math.floor(n / 100), r = n % 100; return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? words99_(r) : ''); }
// Indian system: lakh, crore
function numberWords_(n) {
  n = Math.floor(Number(n) || 0);
  if (n === 0) return 'Zero';
  const parts = [];
  const cr = Math.floor(n / 10000000); n %= 10000000;
  const lk = Math.floor(n / 100000); n %= 100000;
  const th = Math.floor(n / 1000); n %= 1000;
  if (cr) parts.push(words999_(cr) + ' Crore');
  if (lk) parts.push(words99_(lk) + ' Lakh');
  if (th) parts.push(words99_(th) + ' Thousand');
  if (n) parts.push(words999_(n));
  return parts.join(' ');
}
const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Fifteenth', 'Sixteenth', 'Seventeenth', 'Eighteenth', 'Nineteenth', 'Twentieth', 'Twenty First', 'Twenty Second', 'Twenty Third', 'Twenty Fourth', 'Twenty Fifth', 'Twenty Sixth', 'Twenty Seventh', 'Twenty Eighth', 'Twenty Ninth', 'Thirtieth', 'Thirty First'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dateWords_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return '';
  const y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10));
  const yw = y >= 2000 ? 'Two Thousand' + (y % 100 ? ' ' + words99_(y % 100) : '') : words99_(Math.floor(y / 100)) + ' ' + words99_(y % 100);
  return ORD[d] + ' ' + MONTH_NAMES[m - 1] + ' ' + yw;
}

/* ======================================================================
 * Feature switches (HM)
 * ====================================================================== */
const SWITCHES = ['Photos', 'Fees', 'Payroll', 'Transport', 'Library', 'Inventory', 'SMS'];
function switchesGet_(c) {
  const o = {};
  SWITCHES.forEach(k => o[k] = sw_(c, k));
  return { sw: o, lang: c.settings.Lang || 'en', periods: Number(c.settings.TT_Periods || 8), lunch: Number(c.settings.TT_Lunch || 4), loanDays: Number(c.settings.LibLoanDays || 14) };
}
function switchesSave_(c, p) {
  const sw = p.sw || {};
  const out = {};
  SWITCHES.forEach(k => { if (sw[k] !== undefined) out['SW_' + k] = sw[k] ? 'ON' : 'OFF'; });
  if (out.SW_Photos === 'ON' && !sw_(c, 'Photos') && p.photoConsent !== true) fail_('Tick the box: parents have given consent for photos.');
  if (p.lang) out.Lang = p.lang === 'te' ? 'te' : 'en';
  if (p.loanDays !== undefined) out.LibLoanDays = String(int_(p.loanDays, 1, 60, 'Library loan days'));
  const photoChanged = out.SW_Photos && out.SW_Photos !== (sw_(c, 'Photos') ? 'ON' : 'OFF');
  withLock_(() => writeSettings_(c.ss, out));
  let note = '';
  if (photoChanged) {
    const key = PropertiesService.getUserProperties().getProperty('KEY') || '';
    const r = callLicenceSafe_({ action: 'flag', udise: c.udise, key: key, email: c.email, flag: 'Photos', value: out.SW_Photos });
    if (!r.ok) note = 'Saved. (Could not note it at the administrator: ' + (r.message || r.reason) + ')';
  }
  logChanges_(c, [{ area: 'settings', ref: 'switches', field: 'saved', old: '', nw: JSON.stringify(out) }]);
  return { ok: true, note: note };
}

/* ======================================================================
 * TIMETABLE
 * ====================================================================== */
const TT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// AP Academic Calendar 2026-27, "Subject Weightage for High Schools" (48 periods a week)
const TT_CORE_68 = [['Telugu', 6], ['Hindi', 5], ['English', 6], ['Maths', 8]];
const TT_DEFAULTS = {
  '6': TT_CORE_68.concat([['Science', 7], ['Social', 6], ['Games', 2], ['Mass Drill', 1], ['HPE', 2], ['Library', 2], ['Vocational', 3]]),
  '7': TT_CORE_68.concat([['Science', 7], ['Social', 6], ['Games', 2], ['Mass Drill', 1], ['HPE', 2], ['Library', 2], ['Vocational', 3]]),
  '8': TT_CORE_68.concat([['BS', 4], ['PS', 6], ['Social', 6], ['Games', 1], ['Mass Drill', 1], ['HPE', 2], ['Library', 1], ['Vocational', 2]]),
  '9': TT_CORE_68.concat([['BS', 4], ['PS', 6], ['Social', 6], ['EMDP', 1], ['Games', 1], ['Mass Drill', 1], ['HPE', 1], ['Library', 1], ['Vocational', 1], ['CG', 1]]),
  '10': TT_CORE_68.concat([['BS', 4], ['PS', 6], ['Social', 6], ['Games', 1], ['Mass Drill', 1], ['HPE', 1], ['Library', 1], ['Vocational', 2], ['CG', 1]])
};
const TT_COMBINED = ['Mass Drill'];   // whole school together: one teacher, many classes at the same time
const TT_PRIORITY = ['Maths', 'Science', 'PS', 'BS', 'Social', 'English', 'Telugu', 'Hindi'];

function ttSubjects_(ss, cls) {
  return rows_(ss, 'TTWeights').filter(r => r.Class === String(cls)).map(r => r.Subject);
}
function ttWeightsGet_(c) {
  const rows = rows_(c.ss, 'TTWeights');
  const classes = Array.from(new Set(rows_(c.ss, 'Classes').map(r => r.Class)));
  const subj = subjectsMap_(c.ss);
  const w = {};
  classes.forEach(cl => {
    const mine = rows.filter(r => r.Class === cl);
    if (mine.length) w[cl] = mine.map(r => ({ subject: r.Subject, periods: Number(r.Periods), kind: r.Kind }));
    else w[cl] = (TT_DEFAULTS[cl] || (subj[cl] || []).map(s => [s, 0]))
      .map(a => ({ subject: a[0], periods: a[1], kind: (subj[cl] || []).indexOf(a[0]) >= 0 ? 'Core' : 'Other' }));
  });
  return { weights: w, saved: rows.length > 0, periods: Number(c.settings.TT_Periods || 8), lunch: Number(c.settings.TT_Lunch || 4), days: TT_DAYS };
}
function ttWeightsSave_(c, p) {
  const P = int_(p.periods || 8, 4, 10, 'Periods per day');
  const L = int_(p.lunch || 4, 1, P - 1, 'Lunch after period');
  const subj = subjectsMap_(c.ss);
  const rows = [];
  Object.keys(p.weights || {}).forEach(cl => {
    let tot = 0;
    const seen = {};
    (p.weights[cl] || []).forEach(x => {
      const s = String(x.subject || '').trim();
      if (!s) return;
      if (!/^[A-Za-z][A-Za-z0-9 .&\/-]{0,30}$/.test(s)) fail_('Subject name not allowed: ' + s);
      if (seen[s]) fail_(s + ' twice in class ' + cl); seen[s] = 1;
      const n = int_(x.periods, 0, 20, s + ' periods (class ' + cl + ')');
      tot += n;
      rows.push({ Class: cl, Subject: s, Periods: String(n), Kind: (subj[cl] || []).indexOf(s) >= 0 ? 'Core' : 'Other' });
    });
    if (tot > P * TT_DAYS.length) fail_('Class ' + cl + ': ' + tot + ' periods, but a week has only ' + (P * TT_DAYS.length) + '.');
  });
  withLock_(() => {
    writeAll_(sheet_(c.ss, 'TTWeights'), DATA_SCHEMA.TTWeights, rows);
    writeSettings_(c.ss, { TT_Periods: String(P), TT_Lunch: String(L) });
  });
  return { ok: true };
}

function shuffle_(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

// one attempt of the timetable builder (greedy with random tie-breaks)
function ttAttempt_(cfg) {
  const P = cfg.P, D = TT_DAYS.length, L = cfg.lunch;
  const grid = {}, busy = {};
  cfg.sections.forEach(s => { grid[s.key] = []; for (let d = 0; d < D; d++) grid[s.key].push(new Array(P).fill(null)); });
  const isBusy = (id, d, p) => !!(id && busy[id] && busy[id][d][p]);
  const book = (id, d, p) => { if (!id) return; if (!busy[id]) { busy[id] = []; for (let k = 0; k < D; k++) busy[id].push(new Array(P).fill(false)); } busy[id][d][p] = true; };
  const avail = (st, p) => !st || st.Availability === 'Full' || !st.Availability || (st.Availability === 'Morning' ? p < L : p >= L);
  const free = (sec, d, p, st, subj) => grid[sec][d][p] === null && (TT_COMBINED.indexOf(subj) >= 0 || !isBusy(st && st.StaffId, d, p)) && avail(st, p);
  const put = (sec, d, p, subject, st, locked) => { grid[sec][d][p] = { subject: subject, staffId: st ? st.StaffId : '', locked: !!locked }; if (TT_COMBINED.indexOf(subject) < 0) book(st && st.StaffId, d, p); };
  const need = {};
  cfg.sections.forEach(s => (cfg.weights[s.cls] || []).forEach(w => { need[s.key + '|' + w.subject] = w.periods; }));
  const dec = (sec, subj) => { const k = sec + '|' + subj; if (need[k] > 0) need[k]--; };
  const teacher = (sec, subj) => cfg.teach[sec + '|' + subj] || null;

  // 0. cells the HM fixed by hand stay
  cfg.locked.forEach(r => {
    const d = TT_DAYS.indexOf(r.Day), p = Number(r.Period) - 1;
    if (!grid[r.Section] || d < 0 || p < 0 || p >= P) return;
    put(r.Section, d, p, r.Subject, cfg.staff[r.StaffId] || null, true);
    dec(r.Section, r.Subject);
  });
  // 1. class teacher takes period 1 every day in own class, with own subject
  cfg.sections.forEach(s => {
    const ct = cfg.ctOf[s.key];
    if (!ct) return;
    const mine = (cfg.weights[s.cls] || []).map(w => w.subject).filter(sb => cfg.teach[s.key + '|' + sb] && cfg.teach[s.key + '|' + sb].StaffId === ct.StaffId);
    const subj = mine.indexOf(ct.Subject) >= 0 ? ct.Subject : mine[0];
    if (!subj) return;
    for (let d = 0; d < D; d++) if (need[s.key + '|' + subj] > 0 && free(s.key, d, 0, ct)) { put(s.key, d, 0, subj, ct); dec(s.key, subj); }
  });
  // 2. Mass Drill: Saturday last period
  cfg.sections.forEach(s => {
    if (need[s.key + '|Mass Drill'] > 0) { const st = teacher(s.key, 'Mass Drill'); if (free(s.key, D - 1, P - 1, st, 'Mass Drill')) { put(s.key, D - 1, P - 1, 'Mass Drill', st); dec(s.key, 'Mass Drill'); } }
  });
  // 3. core subjects: group subjects first (morning), languages after; same period every day
  const rank = s => { const i = TT_PRIORITY.indexOf(s); return i < 0 ? 50 : i; };
  const coreList = [];
  cfg.sections.forEach(s => (cfg.weights[s.cls] || []).filter(w => w.kind === 'Core').forEach(w => coreList.push({ sec: s.key, subject: w.subject, r: rank(w.subject) + Math.random() * 0.5 })));
  coreList.sort((a, b) => a.r - b.r);
  const dayOrder = [0, 1, 2, 3, 4, 5];
  coreList.forEach(item => {
    const k = item.sec + '|' + item.subject;
    if (!(need[k] > 0)) return;
    const st = teacher(item.sec, item.subject);
    const lang = /telugu|hindi|english|urdu|sanskrit|oriya|tamil|kannada/i.test(item.subject);
    let pref = [];
    for (let p = 1; p < P; p++) pref.push(p);
    if (lang) pref = pref.filter(p => p >= L).concat(pref.filter(p => p < L).reverse());
    pref.push(0);
    // home period = the one free on most days
    let bestP = -1, bestScore = -Infinity;
    pref.forEach((p, i) => {
      const n = dayOrder.filter(d => free(item.sec, d, p, st)).length;
      if (!n) return;
      const score = Math.min(n, need[k]) * 100 - i * 2 + Math.random();
      if (score > bestScore) { bestP = p; bestScore = score; }
    });
    if (bestP >= 0) {
      const days = dayOrder.filter(d => free(item.sec, d, bestP, st));
      days.slice(0, Math.min(need[k], 6)).forEach(d => { put(item.sec, d, bestP, item.subject, st); dec(item.sec, item.subject); });
    }
    // extra periods (e.g. Maths 8 = 6 home + 2 more): spread over days where the subject is not yet taught
    let guard = 0;
    while (need[k] > 0 && guard++ < 60) {
      const cand = [];
      for (let d = 0; d < D; d++) for (let p = 0; p < P; p++) if (free(item.sec, d, p, st)) {
        const already = grid[item.sec][d].filter(x => x && x.subject === item.subject).length;
        cand.push({ d: d, p: p, s: already * 10 + (lang ? (p < L ? 1 : 0) : (p >= L ? 1 : 0)) + Math.random() });
      }
      if (!cand.length) break;
      cand.sort((a, b) => a.s - b.s);
      put(item.sec, cand[0].d, cand[0].p, item.subject, st); dec(item.sec, item.subject);
    }
  });
  // 4. other subjects (games, library, vocational…) in the gaps, respecting instructors' sessions
  const others = [];
  cfg.sections.forEach(s => (cfg.weights[s.cls] || []).filter(w => w.kind !== 'Core').forEach(w => others.push({ sec: s.key, subject: w.subject })));
  // busiest / part-time teachers first: they have the fewest free slots
  const load = {};
  Object.keys(need).forEach(k => { const st = teacher(k.split('|')[0], k.split('|')[1]); if (st) load[st.StaffId] = (load[st.StaffId] || 0) + need[k]; });
  const tight = it => { const st = teacher(it.sec, it.subject); if (!st) return 0; const slots = D * (st.Availability === 'Morning' ? L : st.Availability === 'Afternoon' ? P - L : P); return (load[st.StaffId] || 0) / slots; };
  shuffle_(others);
  others.forEach(o => o.t = tight(o) + Math.random() * 0.05);
  others.sort((a, b) => b.t - a.t);
  others.forEach(item => {
    const k = item.sec + '|' + item.subject;
    const st = teacher(item.sec, item.subject);
    let guard = 0;
    while (need[k] > 0 && guard++ < 40) {
      const cand = [];
      for (let d = 0; d < D; d++) for (let p = 0; p < P; p++) if (free(item.sec, d, p, st, item.subject)) {
        const already = grid[item.sec][d].filter(x => x && x.subject === item.subject).length;
        cand.push({ d: d, p: p, s: already * 10 + (p >= L ? 0 : 1) + Math.random() });
      }
      if (!cand.length) break;
      cand.sort((a, b) => a.s - b.s);
      put(item.sec, cand[0].d, cand[0].p, item.subject, st); dec(item.sec, item.subject);
    }
  });
  // 5. repair: make room by moving lessons of the same class (up to a chain of 3 moves)
  const unbook = (id, d, p) => { if (id && busy[id]) busy[id][d][p] = false; };
  const RES = { subject: '', staffId: '', locked: true };   // keeps a slot taken while a chain of moves is tried
  const movable = (sec, d, p, c) => !(c.locked || TT_COMBINED.indexOf(c.subject) >= 0 || (p === 0 && cfg.ctOf[sec] && c.staffId === cfg.ctOf[sec].StaffId));
  const coreSet = {};
  cfg.sections.forEach(s => (cfg.weights[s.cls] || []).forEach(w => { if (w.kind === 'Core') coreSet[s.key + '|' + w.subject] = 1; }));
  const isCore = (sec, c) => !!(c && coreSet[sec + '|' + c.subject]);
  const slots = []; for (let d = 0; d < D; d++) for (let p = 0; p < P; p++) slots.push([d, p]);
  // empty first, then games/library etc., core subjects last (so "same period every day" is disturbed least)
  const onDay = (sec, d, subj) => subj ? grid[sec][d].filter(x => x && x.subject === subj).length : 0;
  // days that do not have this subject yet first; then empty slots, games/library etc., core subjects last
  const order = (sec, subj) => slots.slice().sort((a, b) => {
    const ca = grid[sec][a[0]][a[1]], cb = grid[sec][b[0]][b[1]];
    return (onDay(sec, a[0], subj) - onDay(sec, b[0], subj)) * 10 +
      ((ca ? (isCore(sec, ca) ? 2 : 1) : 0) - (cb ? (isCore(sec, cb) ? 2 : 1) : 0)) || Math.random() - 0.5;
  });
  const relocate = (sec, d, p, depth, seen) => {
    const c = grid[sec][d][p];
    if (!c) return true;
    if (!movable(sec, d, p, c)) return false;
    const U = cfg.staff[c.staffId] || null;
    const okFor = (d2, p2) => !U || (!isBusy(U.StaffId, d2, p2) && avail(U, p2));
    for (let i = 0; i < slots.length; i++) {
      const d2 = slots[i][0], p2 = slots[i][1];
      if (grid[sec][d2][p2] === null && okFor(d2, p2)) {
        grid[sec][d][p] = null; unbook(c.staffId, d, p); grid[sec][d2][p2] = c; book(c.staffId, d2, p2); return true;
      }
    }
    if (depth <= 0) return false;
    const ord = order(sec);
    for (let i = 0; i < ord.length; i++) {
      const d2 = ord[i][0], p2 = ord[i][1], key = d2 * P + p2;
      if ((d2 === d && p2 === p) || seen[key] || grid[sec][d2][p2] === null || !okFor(d2, p2)) continue;
      seen[key] = 1;
      grid[sec][d][p] = RES; unbook(c.staffId, d, p);
      if (relocate(sec, d2, p2, depth - 1, seen)) { grid[sec][d2][p2] = c; book(c.staffId, d2, p2); grid[sec][d][p] = null; return true; }
      grid[sec][d][p] = c; book(c.staffId, d, p);
    }
    return false;
  };
  // which class is this teacher in at (d, p)?
  const whereIs = (id, d, p) => { for (let i = 0; i < cfg.sections.length; i++) { const k = cfg.sections[i].key, c = grid[k][d][p]; if (c && c.staffId === id && TT_COMBINED.indexOf(c.subject) < 0) return k; } return null; };
  Object.keys(need).forEach(k => {
    const sec = k.slice(0, k.indexOf('|')), subj = k.slice(k.indexOf('|') + 1);
    const st = teacher(sec, subj);
    let guard = 0;
    while (need[k] > 0 && guard++ < 20) {
      let done = false;
      // (a) make room in this class
      const ord = order(sec, subj);
      for (let i = 0; i < ord.length && !done; i++) {
        const d = ord[i][0], p = ord[i][1];
        if (st && (isBusy(st.StaffId, d, p) || !avail(st, p))) continue;
        const seen = {}; seen[d * P + p] = 1;
        if (relocate(sec, d, p, 2, seen)) { put(sec, d, p, subj, st); dec(sec, subj); done = true; }
      }
      // (b) free the teacher: move the teacher's lesson in another class away from an empty slot of this class
      const ordB = order(sec, subj);
      for (let i = 0; i < ordB.length && !done && st; i++) {
        const d = ordB[i][0], p = ordB[i][1];
        if (grid[sec][d][p] !== null || !avail(st, p) || !isBusy(st.StaffId, d, p)) continue;
        const other = whereIs(st.StaffId, d, p);
        if (!other) continue;
        grid[sec][d][p] = RES;
        const seen = {}; seen[d * P + p] = 1;
        const moved = relocate(other, d, p, 1, seen);
        grid[sec][d][p] = null;
        if (moved && !isBusy(st.StaffId, d, p)) { put(sec, d, p, subj, st); dec(sec, subj); done = true; }
      }
      if (!done) break;
    }
  });
  const unplaced = Object.keys(need).filter(k => need[k] > 0).map(k => ({ section: k.split('|')[0], subject: k.split('|')[1], count: need[k] }));
  return { grid: grid, unplaced: unplaced, score: unplaced.reduce((a, x) => a + x.count, 0) };
}

function ttGenerate_(c, p) {
  const P = Number(c.settings.TT_Periods || 8), L = Number(c.settings.TT_Lunch || 4);
  const sections = rows_(c.ss, 'Classes').map(r => ({ cls: r.Class, sec: r.Section, key: secKey_(r.Class, r.Section) }));
  const wrows = rows_(c.ss, 'TTWeights');
  if (!wrows.length) fail_('Save the subject weightage first (Timetable → Weightage).');
  const weights = {};
  wrows.forEach(r => { (weights[r.Class] = weights[r.Class] || []).push({ subject: r.Subject, periods: Number(r.Periods) || 0, kind: r.Kind }); });
  const staffRows = rows_(c.ss, 'Staff').filter(r => r.Active !== 'No');
  const staff = {}, teach = {}, ctOf = {};
  staffRows.forEach(st => {
    staff[st.StaffId] = st;
    parseTeaches_(st.Teaches).forEach(t => { const k = secKey_(t.cls, t.sec) + '|' + t.subject; if (!teach[k]) teach[k] = st; });
    if (st.ClassTeacherOf) ctOf[st.ClassTeacherOf] = st;
  });
  const locked = p.fresh ? [] : rows_(c.ss, 'Timetable').filter(r => r.Locked === 'Yes');
  const cfg = { P: P, lunch: L, sections: sections, weights: weights, staff: staff, teach: teach, ctOf: ctOf, locked: locked };
  let best = null;
  const tries = Math.max(1, Math.min(80, Number(p.tries) || 40));
  for (let i = 0; i < tries; i++) {
    const r = ttAttempt_(cfg);
    if (!best || r.score < best.score) best = r;
    if (best.score === 0) break;
  }
  const out = [];
  sections.forEach(s => best.grid[s.key].forEach((row, d) => row.forEach((cell, pi) => {
    if (cell) out.push({ Section: s.key, Day: TT_DAYS[d], Period: String(pi + 1), Subject: cell.subject, StaffId: cell.staffId, Locked: cell.locked ? 'Yes' : '' });
  })));
  const noTeacher = [];
  sections.forEach(s => (weights[s.cls] || []).forEach(w => { if (w.periods > 0 && !teach[s.key + '|' + w.subject]) noTeacher.push(s.key + ' ' + w.subject); }));
  withLock_(() => writeAll_(sheet_(c.ss, 'Timetable'), DATA_SCHEMA.Timetable, out));
  logChanges_(c, [{ area: 'timetable', ref: 'generate', field: 'auto', old: '', nw: out.length + ' periods' }]);
  return { ok: true, filled: out.length, total: sections.length * P * TT_DAYS.length, unplaced: best.unplaced, noTeacher: noTeacher };
}

function ttView_(c, p) {
  const P = Number(c.settings.TT_Periods || 8), L = Number(c.settings.TT_Lunch || 4);
  const rows = rows_(c.ss, 'Timetable');
  const staff = staffById_(c.ss);
  const sections = rows_(c.ss, 'Classes').map(r => secKey_(r.Class, r.Section));
  const staffList = Object.keys(staff).map(k => staff[k]).filter(s => s.Active !== 'No' && (s.Type !== 'Non-teaching'))
    .map(s => ({ id: s.StaffId, name: s.Name, subject: s.Subject }));
  const mode = p.mode === 'teacher' ? 'teacher' : 'section';
  let key = String(p.key || '');
  if (!key) key = mode === 'teacher' ? (c.staff ? c.staff.StaffId : (staffList[0] || {}).id) : (c.ct || sections[0]);
  const grid = TT_DAYS.map(() => new Array(P).fill(null));
  rows.forEach(r => {
    const d = TT_DAYS.indexOf(r.Day), pi = Number(r.Period) - 1;
    if (d < 0 || pi < 0 || pi >= P) return;
    if (mode === 'section' && r.Section === key) grid[d][pi] = { subject: r.Subject, staffId: r.StaffId, staff: staff[r.StaffId] ? staff[r.StaffId].Name : '', locked: r.Locked === 'Yes' };
    if (mode === 'teacher' && r.StaffId === key) grid[d][pi] = { subject: r.Subject, section: r.Section, locked: r.Locked === 'Yes' };
  });
  const subj = mode === 'section' && key ? ttSubjects_(c.ss, key.split('-')[0]) : [];
  return { mode: mode, key: key, days: TT_DAYS, periods: P, lunch: L, grid: grid, sections: sections, staff: staffList, subjects: subj, empty: rows.length === 0 };
}

function ttCell_(c, p) {
  const sec = String(p.section), day = String(p.day), per = int_(p.period, 1, 10, 'Period');
  if (TT_DAYS.indexOf(day) < 0) fail_('Day?');
  const subject = String(p.subject || '').trim(), staffId = String(p.staffId || '');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Timetable');
    let rows = table_(sh).rows.map(stripR_);
    if (staffId && !p.force) {
      const clash = rows.find(r => r.StaffId === staffId && r.Day === day && Number(r.Period) === per && r.Section !== sec);
      if (clash && TT_COMBINED.indexOf(subject) < 0 && TT_COMBINED.indexOf(clash.Subject) < 0) fail_('CLASH: this teacher already has ' + clash.Section + ' (' + clash.Subject + ') in that period.');
    }
    rows = rows.filter(r => !(r.Section === sec && r.Day === day && Number(r.Period) === per));
    if (subject) rows.push({ Section: sec, Day: day, Period: String(per), Subject: subject, StaffId: staffId, Locked: 'Yes' });
    writeAll_(sh, DATA_SCHEMA.Timetable, rows);
    logChanges_(c, [{ area: 'timetable', ref: sec + ' ' + day + ' P' + per, field: 'manual', old: '', nw: subject }]);
    return { ok: true };
  });
}

/* ---------- substitute timetable ---------- */
function subsGet_(c, p) {
  const date = String(p.date || todayStr_());
  if (!validDate_(date)) fail_('Date: YYYY-MM-DD.');
  const wd = new Date(date + 'T00:00:00Z').getUTCDay();
  if (wd === 0) fail_('That is a Sunday.');
  const day = TT_DAYS[wd - 1];
  const cal = rows_(c.ss, 'Calendar');
  const holiday = !isWorkingDay_(cal, date, '');
  const staff = staffById_(c.ss);
  const leaves = rows_(c.ss, 'Leaves').filter(l => l.From <= date && (l.To || l.From) >= date);
  const absent = {};
  leaves.forEach(l => absent[l.StaffId] = l.Type);
  (p.absent || []).forEach(id => { if (staff[id]) absent[id] = absent[id] || 'Marked today'; });
  const tt = rows_(c.ss, 'Timetable').filter(r => r.Day === day);
  const saved = rows_(c.ss, 'Substitutions').filter(r => r.Date === date);
  const busy = {};
  tt.forEach(r => { if (r.StaffId) busy[r.Period + '|' + r.StaffId] = 1; });   // Mass Drill teacher is busy too
  const loadToday = {};
  tt.forEach(r => { if (r.StaffId) loadToday[r.StaffId] = (loadToday[r.StaffId] || 0) + 1; });
  const teachSet = {};
  Object.keys(staff).forEach(id => parseTeaches_(staff[id].Teaches).forEach(t => { teachSet[id + '|' + secKey_(t.cls, t.sec)] = 1; teachSet[id + '|S|' + t.subject] = 1; }));
  const L = Number(c.settings.TT_Lunch || 4);
  const pool = Object.keys(staff).map(id => staff[id]).filter(s => s.Active !== 'No' && s.Type !== 'Non-teaching' && !absent[s.StaffId]);
  const usedAt = {};
  const needs = tt.filter(r => r.StaffId && absent[r.StaffId]).sort((a, b) => Number(a.Period) - Number(b.Period) || (a.Section < b.Section ? -1 : 1)).map(r => {
    const per = Number(r.Period);
    const cands = pool.filter(s => !busy[per + '|' + s.StaffId] && (!s.Availability || s.Availability === 'Full' || (s.Availability === 'Morning' ? per <= L : per > L)))
      .map(s => ({ id: s.StaffId, name: s.Name, score: (teachSet[s.StaffId + '|' + r.Section] ? 3 : 0) + (teachSet[s.StaffId + '|S|' + r.Subject] ? 2 : 0) - (loadToday[s.StaffId] || 0) * 0.5 }))
      .sort((a, b) => b.score - a.score);
    const sv = saved.find(x => Number(x.Period) === per && x.Section === r.Section);
    let sug = sv ? sv.SubStaffId : '';
    if (!sug) { const f = cands.find(x => !usedAt[per + '|' + x.id]); sug = f ? f.id : ''; }
    if (sug) { usedAt[per + '|' + sug] = 1; loadToday[sug] = (loadToday[sug] || 0) + 1; }
    return { period: per, section: r.Section, subject: r.Subject, absent: r.StaffId, absentName: staff[r.StaffId].Name, sub: sug, saved: !!sv, candidates: cands.slice(0, 12) };
  });
  return {
    date: date, day: day, holiday: holiday,
    absent: Object.keys(absent).map(id => ({ id: id, name: staff[id].Name, reason: absent[id] })),
    needs: needs, staff: pool.map(s => ({ id: s.StaffId, name: s.Name })).concat(Object.keys(absent).map(id => ({ id: id, name: staff[id].Name, absent: true }))),
    noTimetable: tt.length === 0
  };
}
function subsSave_(c, p) {
  const date = String(p.date);
  if (!validDate_(date)) fail_('Date?');
  const staff = staffById_(c.ss);
  const rows = (p.rows || []).map(r => {
    if (r.sub && !staff[r.sub]) fail_('Unknown teacher.');
    return { Date: date, Period: String(int_(r.period, 1, 10, 'Period')), Section: String(r.section), Subject: String(r.subject || ''), AbsentStaffId: String(r.absent || ''), SubStaffId: String(r.sub || ''), By: c.email, At: nowStr_() };
  });
  const clash = {};
  rows.forEach(r => { if (!r.SubStaffId) return; const k = r.Period + '|' + r.SubStaffId; if (clash[k]) fail_(staff[r.SubStaffId].Name + ' is given two classes in period ' + r.Period + '.'); clash[k] = 1; });
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Substitutions');
    const keep = table_(sh).rows.map(stripR_).filter(r => r.Date !== date);
    writeAll_(sh, DATA_SCHEMA.Substitutions, keep.concat(rows));
    return { ok: true, count: rows.length };
  });
}

/* ======================================================================
 * LEAVE (staff)
 * ====================================================================== */
// Defaults only — the HM must correct them to the current AP rules (Settings: Leave types).
const LEAVE_DEFAULTS = [
  ['CL', 'Casual Leave', 15, 'All', 'Calendar'], ['SCL', 'Special Casual Leave', 7, 'All', 'Calendar'],
  ['OH', 'Optional Holiday', 5, 'All', 'Calendar'], ['EL', 'Earned Leave', 0, 'All', 'None'],
  ['HPL', 'Half Pay Leave', 0, 'All', 'None'], ['ML', 'Medical Leave', 0, 'All', 'None'],
  ['MAT', 'Maternity Leave', 180, 'Female', 'None'], ['PAT', 'Paternity Leave', 15, 'Male', 'None'],
  ['CCL', 'Child Care Leave', 0, 'Female', 'None'], ['OD', 'On Duty', 0, 'All', 'None'], ['LOP', 'Loss of Pay', 0, 'All', 'None']
];
function leaveTypes_(ss) {
  const r = rows_(ss, 'LeaveTypes');
  if (r.length) return r.map(x => ({ code: x.Code, name: x.Name, days: Number(x.DaysPerYear) || 0, gender: x.Gender || 'All', year: x.YearType || 'None' }));
  return LEAVE_DEFAULTS.map(a => ({ code: a[0], name: a[1], days: a[2], gender: a[3], year: a[4], isDefault: true }));
}
function leaveTypesSave_(c, p) {
  const seen = {};
  const rows = (p.types || []).map(t => {
    const code = String(t.code || '').trim().toUpperCase();
    if (!/^[A-Z]{1,6}$/.test(code)) fail_('Leave code: letters only, e.g. CL.');
    if (seen[code]) fail_('Code ' + code + ' twice.'); seen[code] = 1;
    const name = String(t.name || '').trim().slice(0, 40) || fail_('Name for ' + code);
    return { Code: code, Name: name, DaysPerYear: String(int_(t.days || 0, 0, 400, code + ' days')), Gender: ['Female', 'Male'].indexOf(t.gender) >= 0 ? t.gender : 'All', YearType: ['Calendar', 'Academic'].indexOf(t.year) >= 0 ? t.year : 'None' };
  });
  if (!rows.length) fail_('Add at least one leave type.');
  withLock_(() => writeAll_(sheet_(c.ss, 'LeaveTypes'), DATA_SCHEMA.LeaveTypes, rows));
  return { ok: true };
}
function leaveYearRange_(c, type, ref) {
  if (type.year === 'Calendar') return [ref.slice(0, 4) + '-01-01', ref.slice(0, 4) + '-12-31'];
  if (type.year === 'Academic') return [c.settings.YearStart || '2026-06-12', c.settings.YearEnd || '2027-04-23'];
  return null;
}
function leaveBalances_(c, staffId, ref) {
  const types = leaveTypes_(c.ss);
  const leaves = rows_(c.ss, 'Leaves').filter(l => l.StaffId === staffId);
  return types.map(t => {
    const rg = leaveYearRange_(c, t, ref);
    const used = leaves.filter(l => l.Type === t.code && (!rg || (l.From >= rg[0] && l.From <= rg[1]))).reduce((a, l) => a + Number(l.Days || 0), 0);
    return { code: t.code, name: t.name, limit: t.days, used: used, left: t.days ? t.days - used : null, period: t.year };
  });
}
function leavesList_(c, p) {
  let staffId = String(p.staffId || '');
  if (!c.isHM) staffId = c.staff ? c.staff.StaffId : fail_('No staff record.');
  const staff = staffById_(c.ss);
  let rows = rows_(c.ss, 'Leaves');
  if (staffId) rows = rows.filter(l => l.StaffId === staffId);
  rows.sort((a, b) => a.From < b.From ? 1 : -1);
  return {
    types: leaveTypes_(c.ss), staffId: staffId,
    staff: c.isHM ? Object.keys(staff).map(k => staff[k]).filter(s => s.Active !== 'No').map(s => ({ id: s.StaffId, name: s.Name })) : [],
    leaves: rows.slice(0, 400).map(l => ({ id: l.Id, staffId: l.StaffId, name: staff[l.StaffId] ? staff[l.StaffId].Name : l.StaffId, type: l.Type, from: l.From, to: l.To, days: Number(l.Days), reason: l.Reason })),
    balances: staffId ? leaveBalances_(c, staffId, todayStr_()) : []
  };
}
function leaveSave_(c, p) {
  const staff = staffById_(c.ss);
  const st = staff[p.staffId] || fail_('Choose the staff member.');
  const type = leaveTypes_(c.ss).find(t => t.code === p.type) || fail_('Choose the leave type.');
  const from = String(p.from || ''), to = String(p.to || p.from || '');
  if (!validDate_(from) || !from || !validDate_(to) || to < from) fail_('Check the dates.');
  const half = !!p.half;
  if (half && from !== to) fail_('Half day: From and To must be the same day.');
  if (type.gender !== 'All') {
    const pv = rows_(priv_(c), 'StaffPrivate').find(x => x.StaffId === st.StaffId) || {};
    if (pv.Gender && pv.Gender.toLowerCase().charAt(0) !== type.gender.toLowerCase().charAt(0)) fail_(type.name + ' is only for ' + type.gender + ' staff.');
  }
  const cal = rows_(c.ss, 'Calendar');
  let days = workingDaysBetween_(cal, from, to, '');
  if (!days) fail_('No working day in these dates (Sundays/holidays).');
  if (half) days = 0.5;
  const existing = rows_(c.ss, 'Leaves').filter(l => l.StaffId === st.StaffId && l.Id !== p.id);
  if (existing.some(l => !(to < l.From || from > (l.To || l.From)))) fail_('This staff member already has leave on some of these dates.');
  if (type.days && !p.force) {
    const rg = leaveYearRange_(c, type, from);
    const used = existing.filter(l => l.Type === type.code && (!rg || (l.From >= rg[0] && l.From <= rg[1]))).reduce((a, l) => a + Number(l.Days || 0), 0);
    if (used + days > type.days) return { needConfirm: true, message: type.name + ': ' + used + ' used + ' + days + ' now = more than the ' + type.days + ' allowed. Save anyway?' };
  }
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Leaves');
    const rows = table_(sh).rows.map(stripR_).filter(l => l.Id !== p.id);
    const row = { Id: p.id || newId_('L'), StaffId: st.StaffId, Type: type.code, From: from, To: to, Days: String(days), Reason: String(p.reason || '').slice(0, 120), By: c.email, At: nowStr_() };
    rows.push(row);
    writeAll_(sh, DATA_SCHEMA.Leaves, rows);
    logChanges_(c, [{ area: 'leave', ref: st.StaffId, field: type.code, old: '', nw: from + (to !== from ? '→' + to : '') + ' (' + days + ')' }]);
    return { ok: true, days: days };
  });
}
function leaveDelete_(c, p) {
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Leaves');
    const rows = table_(sh).rows.map(stripR_);
    const r = rows.find(l => l.Id === p.id) || fail_('Not found.');
    writeAll_(sh, DATA_SCHEMA.Leaves, rows.filter(l => l !== r));
    logChanges_(c, [{ area: 'leave', ref: r.StaffId, field: 'deleted', old: r.Type + ' ' + r.From, nw: '' }]);
    return { ok: true };
  });
}

/* ======================================================================
 * PAYROLL (switch; mainly private schools — government pay comes through CFMS)
 * ====================================================================== */
function salaryList_(c, p) {
  needSw_(c, 'Payroll');
  const rows = rows_(priv_(c), 'Salary');
  const staff = staffById_(c.ss);
  const list = Object.keys(staff).map(k => staff[k]).filter(s => s.Active !== 'No').map(s => {
    const mine = rows.filter(r => r.StaffId === s.StaffId).sort((a, b) => a.From < b.From ? 1 : -1);
    const cur = mine[0];
    return { id: s.StaffId, name: s.Name, designation: s.Designation, current: cur ? salaryOut_(cur) : null, history: mine.map(salaryOut_) };
  });
  return { staff: list };
}
function salaryOut_(r) {
  const g = ['Basic', 'DA', 'HRA', 'Other'].reduce((a, k) => a + (Number(r[k]) || 0), 0);
  const d = (Number(r.PF) || 0) + (Number(r.Deduction) || 0);
  return { from: r.From, basic: Number(r.Basic) || 0, da: Number(r.DA) || 0, hra: Number(r.HRA) || 0, other: Number(r.Other) || 0, pf: Number(r.PF) || 0, ded: Number(r.Deduction) || 0, gross: g, net: g - d, note: r.Note };
}
function salarySave_(c, p) {
  needSw_(c, 'Payroll');
  const st = staffById_(c.ss)[p.staffId] || fail_('Choose staff.');
  if (!validDate_(p.from) || !p.from) fail_('"From" date: YYYY-MM-DD (the date the pay/increment starts).');
  const v = {};
  ['basic', 'da', 'hra', 'other', 'pf', 'ded'].forEach(k => v[k] = int_(p[k] || 0, 0, 10000000, k.toUpperCase()));
  if (!v.basic) fail_('Basic pay is required.');
  return withLock_(() => {
    const sh = sheet_(priv_(c), 'Salary');
    const rows = table_(sh).rows.map(stripR_).filter(r => !(r.StaffId === st.StaffId && r.From === p.from));
    rows.push({ StaffId: st.StaffId, From: p.from, Basic: v.basic, DA: v.da, HRA: v.hra, Other: v.other, PF: v.pf, Deduction: v.ded, Note: String(p.note || '').slice(0, 80), By: c.email });
    writeAll_(sh, PRIV_SCHEMA.Salary, rows);
    logChanges_(c, [{ area: 'payroll', ref: st.StaffId, field: 'salary from ' + p.from, old: '', nw: 'saved' }]);
    return { ok: true };
  });
}
function monthWorking_(c, month) {
  const cal = rows_(c.ss, 'Calendar');
  const first = month + '-01';
  const last = addDays_(addDays_(month + '-28', 4).slice(0, 7) + '-01', -1);
  return { days: workingDaysBetween_(cal, first, last, ''), first: first, last: last };
}
function payslip_(c, p) {
  needSw_(c, 'Payroll');
  const month = String(p.month || '');
  if (!/^\d{4}-\d{2}$/.test(month)) fail_('Month?');
  const mw = monthWorking_(c, month);
  const staff = staffById_(c.ss);
  const sal = rows_(priv_(c), 'Salary');
  const ids = p.staffId ? [p.staffId] : Object.keys(staff).filter(k => staff[k].Active !== 'No');
  const leaves = rows_(c.ss, 'Leaves').filter(l => l.Type === 'LOP');
  const slips = ids.map(id => {
    const r = sal.filter(x => x.StaffId === id && x.From <= mw.last).sort((a, b) => a.From < b.From ? 1 : -1)[0];
    if (!r) return null;
    const s = salaryOut_(r);
    let lop = 0;
    leaves.filter(l => l.StaffId === id).forEach(l => {
      const f = l.From < mw.first ? mw.first : l.From, t = (l.To || l.From) > mw.last ? mw.last : (l.To || l.From);
      if (f <= t) lop += Number(l.Days) <= 0.5 && l.From === l.To ? 0.5 : workingDaysBetween_(rows_(c.ss, 'Calendar'), f, t, '');
    });
    const lopAmt = mw.days ? Math.round(s.gross * lop / mw.days) : 0;
    return Object.assign({ id: id, name: staff[id].Name, designation: staff[id].Designation, month: month, working: mw.days, lop: lop, lopAmt: lopAmt }, s, { net: s.gross - s.pf - s.ded - lopAmt, words: numberWords_(s.gross - s.pf - s.ded - lopAmt) });
  }).filter(Boolean);
  return { school: c.settings.SchoolName, month: month, slips: slips };
}

/* ======================================================================
 * CERTIFICATES & DOCUMENTS — templates with «Field» markers
 * ====================================================================== */
const BUILTIN_TEMPLATES = [
  { Id: 'B_STUDY', Name: 'Study & Conduct Certificate', Kind: 'student', Mode: 'text', PerPage: '1', FontSize: '15',
    Title: 'STUDY AND CONDUCT CERTIFICATE',
    Body: 'This is to certify that «Name», «sonOrDaughter» of Sri «Father», Admission No. «AdmNo», is/was a bonafide student of this school, studying in Class «ClassRoman» («Class») during the academic year «AcademicYear».\n\n«HisHer» date of birth as per the school admission register is «DOB» («DOBWords»).\n\nDuring «hisHer» stay in this school «hisHer» conduct and character were found to be GOOD.',
    FooterLeft: 'Place: «Address»\nDate: «Today»', FooterRight: 'Head Master\n«SchoolName»' },
  { Id: 'B_TCAPP', Name: 'TC Application Letter', Kind: 'student', Mode: 'text', PerPage: '2', FontSize: '13', Title: '',
    Body: 'To\nThe Head Master,\n«SchoolName»,\n«Address», «Mandal» Mandal.\n\nRespected Sir/Madam,\n\nSub: Request for Transfer Certificate and Study & Conduct Certificate – reg.\n\nI, «Father», parent of «Name» of Class «Class»-«Section» (Admission No. «AdmNo», PEN «PEN»), request you to kindly issue the Transfer Certificate and the Study & Conduct Certificate to my «sonOrDaughter», as «heShe» has completed «hisHer» studies in your school in the academic year «AcademicYear».\n\nThanking you,',
    FooterLeft: 'Date: ____________', FooterRight: 'Yours faithfully,\n\n(Signature of Parent)\n«Father»' },
  { Id: 'B_SERVICE', Name: 'Service Certificate (staff)', Kind: 'staff', Mode: 'text', PerPage: '1', FontSize: '15',
    Title: 'SERVICE CERTIFICATE',
    Body: 'This is to certify that «StaffTitle» «StaffName», «Designation», has been working in this school from «DOJSchool» to this date.\n\n«StaffHisHer» date of birth as per records is «StaffDOB». «StaffHisHer» date of joining in service is «DOJService».\n\n«StaffHisHer» work and conduct are satisfactory.',
    FooterLeft: 'Place: «Address»\nDate: «Today»', FooterRight: 'Head Master\n«SchoolName»' },
  { Id: 'B_PTM', Name: 'PTM Invitation (edit the date)', Kind: 'student', Mode: 'text', PerPage: '3', FontSize: '13', Title: 'Parent-Teacher Meeting',
    Body: 'Dear Sri «Father» garu,\nYou are invited to the Parent-Teacher Meeting on ____________ at ______ to know about the progress of «Name» (Class «Class»-«Section»). Please attend without fail.',
    FooterLeft: '', FooterRight: 'Head Master\n«SchoolName»' }
];
const STUDENT_FIELDS = ['Name', 'Father', 'Mother', 'Class', 'ClassRoman', 'Section', 'Roll', 'DOB', 'DOBWords', 'AdmNo', 'PEN', 'APAAR', 'ChildId', 'DOJ', 'JoinClass', 'Gender', 'Mobile', 'sonOrDaughter', 'heShe', 'hisHer', 'HeShe', 'HisHer', 'Photo'];
const STAFF_FIELDS = ['StaffName', 'StaffTitle', 'Designation', 'Subject', 'StaffMobile', 'StaffDOB', 'DOJService', 'DOJCadre', 'DOJSchool', 'CFMSId', 'TreasuryId', 'StaffHeShe', 'StaffHisHer'];
const COMMON_FIELDS = ['SchoolName', 'Address', 'Mandal', 'District', 'UDISE', 'AcademicYear', 'Today', 'HMName'];

function templatesList_(c) {
  let rows = rows_(c.ss, 'Templates');
  if (!rows.length && c.isHM) {
    withLock_(() => append_(sheet_(c.ss, 'Templates'), DATA_SCHEMA.Templates, BUILTIN_TEMPLATES.map(t => Object.assign({ Builtin: 'Yes', Boxes: '[]', By: 'system' }, t))));
    rows = rows_(c.ss, 'Templates');
  }
  if (!rows.length) rows = BUILTIN_TEMPLATES.map(t => Object.assign({ Builtin: 'Yes' }, t));
  const imgs = {};
  rows_(c.ss, 'TemplateImages').forEach(r => imgs[r.Id] = 1);
  return {
    templates: rows.filter(t => c.isHM || t.Kind === 'student').map(t => ({
      id: t.Id, name: t.Name, kind: t.Kind, mode: t.Mode || 'text', title: t.Title, body: t.Body, footerLeft: t.FooterLeft, footerRight: t.FooterRight,
      perPage: Number(t.PerPage) || 1, fontSize: Number(t.FontSize) || 14, boxes: JSON.parse(t.Boxes || '[]'), builtin: t.Builtin === 'Yes', hasImage: !!imgs[t.Id]
    })),
    fields: { student: STUDENT_FIELDS, staff: STAFF_FIELDS, common: COMMON_FIELDS }
  };
}
function templateImageGet_(c, p) {
  const parts = rows_(c.ss, 'TemplateImages').filter(r => r.Id === p.id).sort((a, b) => Number(a.Part) - Number(b.Part));
  return { data: parts.map(r => r.Data).join('') };
}
function templateSave_(c, p) {
  const t = p.template || {};
  const name = String(t.name || '').trim().slice(0, 60) || fail_('Give the format a name.');
  const kind = t.kind === 'staff' ? 'staff' : 'student';
  const mode = t.mode === 'image' ? 'image' : 'text';
  const boxes = Array.isArray(t.boxes) ? t.boxes.slice(0, 40).map(b => ({
    field: String(b.field || '').replace(/[^A-Za-z]/g, '').slice(0, 20), text: String(b.text || '').slice(0, 80),
    x: Math.max(0, Math.min(100, Number(b.x) || 0)), y: Math.max(0, Math.min(100, Number(b.y) || 0)),
    w: Math.max(2, Math.min(100, Number(b.w) || 20)), size: Math.max(6, Math.min(40, Number(b.size) || 12)), bold: !!b.bold
  })) : [];
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Templates');
    const rows = table_(sh).rows.map(stripR_);
    let r = t.id ? rows.find(x => x.Id === t.id) : null;
    if (!r) { r = { Id: newId_('T'), Builtin: '' }; rows.push(r); }
    Object.assign(r, {
      Name: name, Kind: kind, Mode: mode, Title: String(t.title || '').slice(0, 120), Body: String(t.body || '').slice(0, 6000),
      FooterLeft: String(t.footerLeft || '').slice(0, 300), FooterRight: String(t.footerRight || '').slice(0, 300),
      PerPage: String(Math.max(1, Math.min(4, Number(t.perPage) || 1))), FontSize: String(Math.max(9, Math.min(24, Number(t.fontSize) || 14))),
      Boxes: JSON.stringify(boxes), By: c.email
    });
    writeAll_(sh, DATA_SCHEMA.Templates, rows);
    return { ok: true, id: r.Id };
  });
}
function templateImageSave_(c, p) {
  const data = String(p.data || '');
  if (!/^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(data)) fail_('Picture must be a JPG or PNG.');
  if (data.length > 700000) fail_('Picture too big. Use a smaller photo.');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'TemplateImages');
    const rows = table_(sh).rows.map(stripR_).filter(r => r.Id !== p.id);
    for (let i = 0, k = 0; i < data.length; i += 45000, k++) rows.push({ Id: p.id, Part: String(k), Data: data.slice(i, i + 45000) });
    writeAll_(sh, DATA_SCHEMA.TemplateImages, rows);
    return { ok: true };
  });
}
function templateDelete_(c, p) {
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Templates');
    const rows = table_(sh).rows.map(stripR_);
    const r = rows.find(x => x.Id === p.id) || fail_('Not found.');
    if (r.Builtin === 'Yes') fail_('Built-in formats can be edited but not deleted.');
    writeAll_(sh, DATA_SCHEMA.Templates, rows.filter(x => x !== r));
    const ish = sheet_(c.ss, 'TemplateImages');
    writeAll_(ish, DATA_SCHEMA.TemplateImages, table_(ish).rows.map(stripR_).filter(x => x.Id !== p.id));
    return { ok: true };
  });
}
const ROMAN_OUT = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
function commonFields_(c) {
  const s = c.settings;
  const hm = rows_(c.ss, 'Staff').find(r => String(r.Gmail).toLowerCase() === String(s.HMEmail).toLowerCase());
  return { SchoolName: s.SchoolName || '', Address: s.Address || '', Mandal: s.Mandal || '', District: s.District || '', UDISE: c.udise, AcademicYear: s.AcademicYear || '', Today: dmy_(todayStr_()), HMName: hm ? hm.Name : '' };
}
// the records that fill a template
function docData_(c, p) {
  const common = commonFields_(c);
  if (p.kind === 'staff') {
    if (!c.isHM) fail_('Staff documents: HM only.');
    const pv = {}; rows_(priv_(c), 'StaffPrivate').forEach(r => pv[r.StaffId] = r);
    let staff = rows_(c.ss, 'Staff').filter(s => s.Active !== 'No');
    if (p.ids && p.ids.length) staff = staff.filter(s => p.ids.indexOf(s.StaffId) >= 0);
    return { common: common, records: staff.map(s => {
      const v = pv[s.StaffId] || {};
      const f = /^f/i.test(v.Gender || '');
      return { _id: s.StaffId, _label: s.Name, StaffName: s.Name, StaffTitle: f ? 'Smt.' : 'Sri', Designation: s.Designation, Subject: s.Subject, StaffMobile: s.Mobile,
        StaffDOB: dmy_(v.DOB), DOJService: dmy_(v.DOJService), DOJCadre: dmy_(v.DOJCadre), DOJSchool: dmy_(v.DOJSchool), CFMSId: v.CFMSId || '', TreasuryId: v.TreasuryId || '',
        StaffHeShe: f ? 'she' : 'he', StaffHisHer: f ? 'Her' : 'His' };
    }) };
  }
  const cls = String(p.cls || ''), sec = String(p.sec || '');
  if (!c.isHM && !(cls && sec && c.ct === secKey_(cls, sec))) fail_('Documents: HM, or the class teacher for own class.');
  let st = rows_(c.ss, 'Students').filter(r => (r.Status || 'Active') === (p.status || 'Active') || p.status === 'all');
  if (cls) st = st.filter(r => r.Class === cls);
  if (sec) st = st.filter(r => r.Section === sec);
  if (p.ids && p.ids.length) st = st.filter(r => p.ids.indexOf(r.SID) >= 0);
  st.sort((a, b) => Number(a.Class) - Number(b.Class) || (a.Section < b.Section ? -1 : a.Section > b.Section ? 1 : rollSort_(a, b)));
  const photos = {};
  if (sw_(c, 'Photos') && p.withPhotos) rows_(c.ss, 'Photos').forEach(r => photos[r.SID] = r.Data);
  return { common: common, records: st.map(s => {
    const f = s.Gender === 'Female';
    return { _id: s.SID, _label: s.Class + '-' + s.Section + ' ' + (s.Roll ? s.Roll + '. ' : '') + s.Name,
      Name: s.Name, Father: s.Father, Mother: s.Mother, Class: s.Class, ClassRoman: ROMAN_OUT[Number(s.Class)] || s.Class, Section: s.Section, Roll: s.Roll,
      DOB: dmy_(s.DOB), DOBWords: dateWords_(s.DOB), AdmNo: s.AdmNo, PEN: s.PEN, APAAR: s.APAAR, ChildId: s.ChildId, DOJ: dmy_(s.DOJ), JoinClass: s.JoinClass,
      Gender: s.Gender, Mobile: s.Mobile, sonOrDaughter: f ? 'daughter' : 'son', heShe: f ? 'she' : 'he', hisHer: f ? 'her' : 'his', HeShe: f ? 'She' : 'He', HisHer: f ? 'Her' : 'His',
      Photo: photos[s.SID] || '' };
  }) };
}

/* ======================================================================
 * MESSAGES (WhatsApp lists, optional SMS) and NOTICES
 * ====================================================================== */
function msgData_(c, p) {
  const cls = String(p.cls || ''), sec = String(p.sec || '');
  if (!P.sectionFull(c, cls, sec)) fail_('Messages: HM, or the class teacher for own class.');
  const st = rows_(c.ss, 'Students').filter(r => r.Class === cls && r.Section === sec && (r.Status || 'Active') === 'Active').sort(rollSort_);
  const out = { school: c.settings.SchoolName || '', students: st.map(s => ({ sid: s.SID, roll: s.Roll, name: s.Name, father: s.Father, mobile: s.Mobile, cls: cls, sec: sec, gender: s.Gender })) };
  if (p.kind === 'marks') {
    const r = results_(c, { exam: p.exam, cls: cls, sec: sec });
    const by = {}; r.rows.forEach(x => by[x.sid] = x);
    out.exam = r.exam.name; out.subjects = r.subjects; out.max = r.max;
    out.students.forEach(s => { const x = by[s.sid]; s.marks = x ? { marks: x.marks, total: x.total, maxTotal: x.maxTotal, pct: x.pct, grade: x.grade } : null; });
  }
  return out;
}
function smsConfigGet_(c) {
  const ps = {}; rows_(priv_(c), 'PSettings').forEach(r => ps[r.Key] = r.Value);
  return { url: ps.SMS_URL || '' };
}
function smsConfigSave_(c, p) {
  const u = String(p.url || '').trim();
  if (u && (!/^https:\/\//.test(u) || u.indexOf('{mobile}') < 0 || u.indexOf('{message}') < 0)) fail_('The link must start with https:// and contain {mobile} and {message}.');
  withLock_(() => {
    const sh = sheet_(priv_(c), 'PSettings');
    const rows = table_(sh).rows.map(stripR_).filter(r => r.Key !== 'SMS_URL');
    rows.push({ Key: 'SMS_URL', Value: u });
    writeAll_(sh, PRIV_SCHEMA.PSettings, rows);
  });
  return { ok: true };
}
function smsSend_(c, p) {
  needSw_(c, 'SMS');
  const url = smsConfigGet_(c).url || fail_('Set the SMS provider link first (Messages → SMS settings).');
  const list = (p.list || []).slice(0, 200);
  let sent = 0; const failed = [];
  list.forEach(x => {
    const m = digits_(x.mobile);
    if (!/^[6-9]\d{9}$/.test(m)) { failed.push(x.name || m); return; }
    try {
      const res = UrlFetchApp.fetch(url.replace('{mobile}', m).replace('{message}', encodeURIComponent(String(x.text || '').slice(0, 900))), { muteHttpExceptions: true, followRedirects: true });
      if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) sent++; else failed.push(x.name || m);
    } catch (e) { failed.push(x.name || m); }
  });
  logChanges_(c, [{ area: 'sms', ref: 'send', field: 'messages', old: '', nw: sent + ' sent, ' + failed.length + ' failed' }]);
  return { sent: sent, failed: failed };
}
function noticesList_(c) {
  const today = todayStr_();
  const rows = rows_(c.ss, 'Notices').map(stripR_).sort((a, b) => a.Date < b.Date ? 1 : -1);
  return rows.filter(r => c.isHM || !r.Until || r.Until >= today).map(r => ({ id: r.Id, date: r.Date, title: r.Title, text: r.Text, classes: r.Classes, until: r.Until, active: !r.Until || r.Until >= today }));
}
function noticeSave_(c, p) {
  const n = p.notice || {};
  const title = String(n.title || '').trim().slice(0, 100) || fail_('Title?');
  const text = String(n.text || '').trim().slice(0, 1500);
  if (n.until && !validDate_(n.until)) fail_('Show until: YYYY-MM-DD.');
  const classes = String(n.classes || '').split(',').map(x => x.trim()).filter(x => /^\d{1,2}$/.test(x)).join(',');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Notices');
    const rows = table_(sh).rows.map(stripR_).filter(r => r.Id !== n.id);
    rows.push({ Id: n.id || newId_('N'), Date: todayStr_(), Title: title, Text: text, Classes: classes, Until: n.until || '', By: c.email });
    writeAll_(sh, DATA_SCHEMA.Notices, rows);
    return { ok: true };
  });
}
function noticeDelete_(c, p) {
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Notices');
    writeAll_(sh, DATA_SCHEMA.Notices, table_(sh).rows.map(stripR_).filter(r => r.Id !== p.id));
    return { ok: true };
  });
}

/* ======================================================================
 * PHOTOS (switch, default OFF; small JPEG kept in the school's Data file)
 * ====================================================================== */
function photoSave_(c, p) {
  // the admission form always has the photo (HM's decision, Dec 2026); elsewhere photos follow the Photos switch
  const s = rows_(c.ss, 'Students').find(r => r.SID === p.sid) || fail_('Student not found.');
  if (!P.sectionFull(c, s.Class, s.Section) && !P.hmDeo(c)) fail_('HM or the class teacher only.');
  const data = String(p.data || '');
  if (data && !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(data)) fail_('Photo must be JPEG.');
  if (data.length > 60000) fail_('Photo too big (the app makes it small automatically; try again).');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Photos');
    const rows = table_(sh).rows.map(stripR_).filter(r => r.SID !== p.sid);
    if (data) rows.push({ SID: p.sid, Data: data, At: nowStr_() });
    writeAll_(sh, DATA_SCHEMA.Photos, rows);
    return { ok: true };
  });
}
function photoGet_(c, p) {
  const s = rows_(c.ss, 'Students').find(r => r.SID === p.sid) || fail_('Student not found.');
  if (!P.sectionFull(c, s.Class, s.Section) && !P.hmDeo(c)) fail_('HM or the class teacher only.');
  const r = rows_(c.ss, 'Photos').find(x => x.SID === p.sid);
  return { data: r ? r.Data : '' };
}

/* ======================================================================
 * FEES (switch, default OFF; for private schools)
 * ====================================================================== */
function feeConfig_(c) {
  needSw_(c, 'Fees');
  return {
    heads: rows_(c.ss, 'FeeHeads').sort((a, b) => Number(a.Order) - Number(b.Order)).map(r => r.Head),
    structure: rows_(c.ss, 'FeeStructure').map(r => ({ cls: r.Class, head: r.Head, amount: Number(r.Amount) || 0, due: r.DueDate })),
    classes: Array.from(new Set(rows_(c.ss, 'Classes').map(r => r.Class))),
    concessions: rows_(c.ss, 'Concessions').map(r => ({ sid: r.SID, head: r.Head, amount: Number(r.Amount), reason: r.Reason }))
  };
}
function feeConfigSave_(c, p) {
  needSw_(c, 'Fees');
  const heads = (p.heads || []).map(h => String(h).trim()).filter(Boolean);
  heads.forEach(h => { if (!/^[A-Za-z][A-Za-z0-9 .&\/-]{0,30}$/.test(h)) fail_('Fee head not allowed: ' + h); });
  if (new Set(heads).size !== heads.length) fail_('Same fee head twice.');
  if (heads.indexOf('Transport') >= 0) fail_('"Transport" is added automatically from the route fee; use another name.');
  const st = (p.structure || []).filter(x => Number(x.amount) > 0).map(x => {
    if (heads.indexOf(x.head) < 0) fail_('Unknown head ' + x.head);
    if (x.due && !validDate_(x.due)) fail_('Due date: YYYY-MM-DD.');
    return { Class: String(x.cls), Head: x.head, Amount: String(int_(x.amount, 1, 10000000, x.head + ' amount')), DueDate: x.due || '' };
  });
  withLock_(() => {
    writeAll_(sheet_(c.ss, 'FeeHeads'), DATA_SCHEMA.FeeHeads, heads.map((h, i) => ({ Head: h, Order: String(i + 1) })));
    writeAll_(sheet_(c.ss, 'FeeStructure'), DATA_SCHEMA.FeeStructure, st);
  });
  return { ok: true };
}
function concessionSave_(c, p) {
  needSw_(c, 'Fees');
  const s = rows_(c.ss, 'Students').find(r => r.SID === p.sid) || fail_('Student not found.');
  const amt = int_(p.amount || 0, 0, 10000000, 'Concession');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Concessions');
    const rows = table_(sh).rows.map(stripR_).filter(r => !(r.SID === s.SID && r.Head === p.head));
    if (amt) rows.push({ SID: s.SID, Head: String(p.head), Amount: String(amt), Reason: String(p.reason || '').slice(0, 80), By: c.email });
    writeAll_(sh, DATA_SCHEMA.Concessions, rows);
    logChanges_(c, [{ area: 'fees', ref: s.SID, field: 'concession ' + p.head, old: '', nw: String(amt) }]);
    return { ok: true };
  });
}
function feeDues_(ss, settings, s, cache) {
  cache = cache || {};
  const struct = cache.struct || rows_(ss, 'FeeStructure');
  const conc = cache.conc || rows_(ss, 'Concessions');
  const rec = (cache.rec || rows_(ss, 'Receipts')).filter(r => r.SID === s.SID && r.Status !== 'Cancelled');
  const heads = struct.filter(r => r.Class === s.Class).map(r => ({ head: r.Head, due: Number(r.Amount) || 0, dueDate: r.DueDate }));
  if (settings.SW_Transport === 'ON') {
    const tr = (cache.trans || rows_(ss, 'StudentTransport')).find(r => r.SID === s.SID);
    const route = tr && (cache.routes || rows_(ss, 'Routes')).find(r => r.RouteId === tr.RouteId);
    if (route && Number(route.Fee) > 0) heads.push({ head: 'Transport', due: Number(route.Fee), dueDate: '' });
  }
  const paid = {};
  rec.forEach(r => { const h = JSON.parse(r.Heads || '{}'); Object.keys(h).forEach(k => paid[k] = (paid[k] || 0) + Number(h[k])); });
  let total = 0, totalPaid = 0, totalConc = 0;
  heads.forEach(h => {
    const cc = conc.find(x => x.SID === s.SID && x.Head === h.head);
    h.concession = cc ? Math.min(Number(cc.Amount), h.due) : 0;
    h.paid = paid[h.head] || 0;
    h.balance = Math.max(0, h.due - h.concession - h.paid);
    total += h.due; totalPaid += h.paid; totalConc += h.concession;
  });
  return { heads: heads, total: total, concession: totalConc, paid: totalPaid, balance: heads.reduce((a, h) => a + h.balance, 0), receipts: rec };
}
function feeSearch_(c, p) {
  needSw_(c, 'Fees');
  const q = String(p.q || '').trim().toUpperCase();
  let st = rows_(c.ss, 'Students').filter(r => (r.Status || 'Active') === 'Active');
  if (p.cls) st = st.filter(r => r.Class === String(p.cls));
  if (p.sec) st = st.filter(r => r.Section === String(p.sec));
  if (q) st = st.filter(r => r.Name.indexOf(q) >= 0 || r.AdmNo === q || r.Father.indexOf(q) >= 0);
  return st.sort((a, b) => Number(a.Class) - Number(b.Class) || rollSort_(a, b)).slice(0, 60).map(r => ({ sid: r.SID, name: r.Name, cls: secKey_(r.Class, r.Section), roll: r.Roll, adm: r.AdmNo, father: r.Father }));
}
function feeStudent_(c, p) {
  needSw_(c, 'Fees');
  const s = rows_(c.ss, 'Students').find(r => r.SID === p.sid) || fail_('Student not found.');
  const d = feeDues_(c.ss, c.settings, s);
  return { student: { sid: s.SID, name: s.Name, cls: secKey_(s.Class, s.Section), roll: s.Roll, adm: s.AdmNo, father: s.Father, mobile: s.Mobile }, dues: d, receipts: d.receipts.map(receiptOut_) };
}
function receiptOut_(r) { return { no: r.ReceiptNo, date: r.Date, sid: r.SID, amount: Number(r.Amount), mode: r.Mode, ref: r.Ref, heads: JSON.parse(r.Heads || '{}'), by: r.By, status: r.Status, reason: r.CancelReason }; }
function feeCollect_(c, p) {
  needSw_(c, 'Fees');
  const s = rows_(c.ss, 'Students').find(r => r.SID === p.sid) || fail_('Student not found.');
  const amount = int_(p.amount, 1, 10000000, 'Amount');
  const mode = ['Cash', 'UPI', 'Bank', 'Cheque'].indexOf(p.mode) >= 0 ? p.mode : fail_('Choose how it was paid.');
  const date = String(p.date || todayStr_());
  if (!validDate_(date) || date > todayStr_()) fail_('Receipt date cannot be in the future.');
  return withLock_(() => {
    const d = feeDues_(c.ss, c.settings, s);
    if (amount > d.balance) fail_('Amount is more than the balance (₹' + d.balance + ').');
    const alloc = {};
    let left = amount;
    d.heads.forEach(h => { if (left > 0 && h.balance > 0) { const x = Math.min(h.balance, left); alloc[h.head] = x; left -= x; } });
    const seq = Number(readSettings_(c.ss).ReceiptSeq || 0) + 1;
    const no = 'R' + String(c.settings.YearStart || '2026').slice(0, 4) + '-' + ('000' + seq).slice(-4);
    writeSettings_(c.ss, { ReceiptSeq: String(seq) });
    const row = { ReceiptNo: no, Date: date, SID: s.SID, Amount: String(amount), Mode: mode, Ref: String(p.ref || '').slice(0, 40), Heads: JSON.stringify(alloc), By: c.email, Status: 'Valid' };
    append_(sheet_(c.ss, 'Receipts'), DATA_SCHEMA.Receipts, [row]);
    logChanges_(c, [{ area: 'fees', ref: no, field: s.Name, old: '', nw: '₹' + amount + ' ' + mode }]);
    return { receipt: receiptOut_(row), words: numberWords_(amount) + ' Rupees Only', student: { name: s.Name, cls: secKey_(s.Class, s.Section), adm: s.AdmNo, father: s.Father, mobile: s.Mobile }, school: commonFields_(c), balanceAfter: d.balance - amount };
  });
}
function receiptsList_(c, p) {
  needSw_(c, 'Fees');
  const st = studentsById_(c.ss);
  let rows = rows_(c.ss, 'Receipts');
  if (p.from) rows = rows.filter(r => r.Date >= p.from);
  if (p.to) rows = rows.filter(r => r.Date <= p.to);
  rows.sort((a, b) => a.ReceiptNo < b.ReceiptNo ? 1 : -1);
  const out = rows.slice(0, 500).map(r => Object.assign(receiptOut_(r), { name: st[r.SID] ? st[r.SID].Name : r.SID, cls: st[r.SID] ? secKey_(st[r.SID].Class, st[r.SID].Section) : '' }));
  return { receipts: out, total: rows.filter(r => r.Status !== 'Cancelled').reduce((a, r) => a + Number(r.Amount), 0) };
}
function receiptCancel_(c, p) {
  needSw_(c, 'Fees');
  const reason = String(p.reason || '').trim();
  if (reason.length < 3) fail_('Write the reason for cancelling.');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Receipts');
    const rows = table_(sh).rows.map(stripR_);
    const r = rows.find(x => x.ReceiptNo === p.no) || fail_('Receipt not found.');
    if (r.Status === 'Cancelled') fail_('Already cancelled.');
    Object.assign(r, { Status: 'Cancelled', CancelReason: reason.slice(0, 120), CancelledBy: c.email, CancelledAt: nowStr_() });
    writeAll_(sh, DATA_SCHEMA.Receipts, rows);
    logChanges_(c, [{ area: 'fees', ref: r.ReceiptNo, field: 'cancelled', old: '₹' + r.Amount, nw: reason }]);
    return { ok: true };
  });
}
function duesReport_(c, p) {
  needSw_(c, 'Fees');
  let st = rows_(c.ss, 'Students').filter(r => (r.Status || 'Active') === 'Active');
  if (p.cls) st = st.filter(r => r.Class === String(p.cls));
  if (p.sec) st = st.filter(r => r.Section === String(p.sec));
  const cache = { struct: rows_(c.ss, 'FeeStructure'), conc: rows_(c.ss, 'Concessions'), rec: rows_(c.ss, 'Receipts'), trans: rows_(c.ss, 'StudentTransport'), routes: rows_(c.ss, 'Routes') };
  const rows = st.sort((a, b) => Number(a.Class) - Number(b.Class) || (a.Section < b.Section ? -1 : 1) || rollSort_(a, b)).map(s => {
    const d = feeDues_(c.ss, c.settings, s, cache);
    return { sid: s.SID, cls: secKey_(s.Class, s.Section), roll: s.Roll, name: s.Name, mobile: s.Mobile, total: d.total, concession: d.concession, paid: d.paid, balance: d.balance };
  });
  return { rows: rows, totals: rows.reduce((a, r) => ({ total: a.total + r.total, paid: a.paid + r.paid, balance: a.balance + r.balance }), { total: 0, paid: 0, balance: 0 }) };
}

/* ======================================================================
 * TRANSPORT (switch)
 * ====================================================================== */
function routesGet_(c) {
  needSw_(c, 'Transport');
  const stops = rows_(c.ss, 'Stops');
  const assigned = rows_(c.ss, 'StudentTransport');
  return { routes: rows_(c.ss, 'Routes').map(r => ({
    id: r.RouteId, name: r.Name, vehicle: r.Vehicle, driver: r.Driver, phone: r.DriverPhone, fee: Number(r.Fee) || 0,
    stops: stops.filter(s => s.RouteId === r.RouteId).sort((a, b) => Number(a.Order) - Number(b.Order)).map(s => ({ stop: s.Stop, time: s.Time })),
    students: assigned.filter(a => a.RouteId === r.RouteId).length
  })) };
}
function routeSave_(c, p) {
  needSw_(c, 'Transport');
  const r = p.route || {};
  const name = String(r.name || '').trim().slice(0, 60) || fail_('Route name?');
  const phone = digits_(r.phone);
  if (phone && !/^[6-9]\d{9}$/.test(phone)) fail_('Driver phone: 10 digits.');
  const fee = int_(r.fee || 0, 0, 1000000, 'Fee');
  const stops = (p.stops || []).map(s => ({ stop: String(s.stop || '').trim().slice(0, 60), time: String(s.time || '').trim().slice(0, 10) })).filter(s => s.stop);
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Routes');
    const rows = table_(sh).rows.map(stripR_);
    let row = r.id ? rows.find(x => x.RouteId === r.id) : null;
    if (!row) { row = { RouteId: newId_('R') }; rows.push(row); }
    Object.assign(row, { Name: name, Vehicle: String(r.vehicle || '').slice(0, 30), Driver: String(r.driver || '').slice(0, 60), DriverPhone: phone, Fee: String(fee) });
    writeAll_(sh, DATA_SCHEMA.Routes, rows);
    const ssh = sheet_(c.ss, 'Stops');
    writeAll_(ssh, DATA_SCHEMA.Stops, table_(ssh).rows.map(stripR_).filter(x => x.RouteId !== row.RouteId)
      .concat(stops.map((s, i) => ({ RouteId: row.RouteId, Stop: s.stop, Order: String(i + 1), Time: s.time }))));
    return { ok: true, id: row.RouteId };
  });
}
function routeDelete_(c, p) {
  needSw_(c, 'Transport');
  if (rows_(c.ss, 'StudentTransport').some(a => a.RouteId === p.id)) fail_('Students are on this route. Move them first.');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Routes');
    writeAll_(sh, DATA_SCHEMA.Routes, table_(sh).rows.map(stripR_).filter(r => r.RouteId !== p.id));
    const ssh = sheet_(c.ss, 'Stops');
    writeAll_(ssh, DATA_SCHEMA.Stops, table_(ssh).rows.map(stripR_).filter(r => r.RouteId !== p.id));
    return { ok: true };
  });
}
function transportAssignGet_(c, p) {
  needSw_(c, 'Transport');
  const st = rows_(c.ss, 'Students').filter(r => r.Class === String(p.cls) && r.Section === String(p.sec) && (r.Status || 'Active') === 'Active').sort(rollSort_);
  const a = {}; rows_(c.ss, 'StudentTransport').forEach(r => a[r.SID] = r);
  return { students: st.map(s => ({ sid: s.SID, roll: s.Roll, name: s.Name, route: a[s.SID] ? a[s.SID].RouteId : '', stop: a[s.SID] ? a[s.SID].Stop : '' })), routes: routesGet_(c).routes };
}
function transportAssignSave_(c, p) {
  needSw_(c, 'Transport');
  const routes = routesGet_(c).routes;
  const map = p.map || {};
  return withLock_(() => {
    const sh = sheet_(c.ss, 'StudentTransport');
    let rows = table_(sh).rows.map(stripR_).filter(r => map[r.SID] === undefined);
    Object.keys(map).forEach(sid => {
      const m = map[sid] || {};
      if (!m.route) return;
      const rt = routes.find(r => r.id === m.route) || fail_('Unknown route.');
      if (m.stop && !rt.stops.some(s => s.stop === m.stop)) fail_('Stop ' + m.stop + ' is not on ' + rt.name + '.');
      rows.push({ SID: sid, RouteId: m.route, Stop: m.stop || '' });
    });
    writeAll_(sh, DATA_SCHEMA.StudentTransport, rows);
    return { ok: true };
  });
}
function routeReport_(c, p) {
  needSw_(c, 'Transport');
  const st = studentsById_(c.ss);
  const rt = routesGet_(c).routes.find(r => r.id === p.id) || fail_('Route?');
  const list = rows_(c.ss, 'StudentTransport').filter(a => a.RouteId === p.id && st[a.SID] && (st[a.SID].Status || 'Active') === 'Active')
    .map(a => ({ stop: a.Stop, name: st[a.SID].Name, cls: secKey_(st[a.SID].Class, st[a.SID].Section), mobile: st[a.SID].Mobile }))
    .sort((x, y) => rt.stops.findIndex(s => s.stop === x.stop) - rt.stops.findIndex(s => s.stop === y.stop) || (x.name < y.name ? -1 : 1));
  return { route: rt, students: list };
}

/* ======================================================================
 * LIBRARY (switch)
 * ====================================================================== */
const BOOK_STATUS = ['Available', 'Issued', 'Lost', 'Damaged', 'Withdrawn'];
function booksList_(c, p) {
  needSw_(c, 'Library');
  const q = String(p.q || '').toLowerCase();
  let b = rows_(c.ss, 'Books');
  if (p.status) b = b.filter(x => x.Status === p.status);
  if (q) b = b.filter(x => (x.Acc + ' ' + x.Title + ' ' + x.Author + ' ' + x.Category).toLowerCase().indexOf(q) >= 0);
  const all = rows_(c.ss, 'Books');
  const counts = {}; BOOK_STATUS.forEach(s => counts[s] = all.filter(x => x.Status === s).length);
  return { books: b.slice(0, 500).map(stripR_), total: all.length, counts: counts, loanDays: Number(c.settings.LibLoanDays || 14) };
}
function cleanBook_(b) {
  const acc = String(b.Acc || '').trim().toUpperCase();
  if (!/^[A-Z0-9\/-]{1,20}$/.test(acc)) fail_('Accession number: letters/numbers only (' + acc + ').');
  const title = String(b.Title || '').trim().slice(0, 120);
  if (!title) fail_('Title is required (' + acc + ').');
  return { Acc: acc, Title: title, Author: String(b.Author || '').trim().slice(0, 80), Language: String(b.Language || '').trim().slice(0, 20), Category: String(b.Category || '').trim().slice(0, 40), Shelf: String(b.Shelf || '').trim().slice(0, 20), Price: digits_(b.Price) };
}
function bookSave_(c, p) {
  needSw_(c, 'Library');
  const b = cleanBook_(p.book || {});
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Books');
    const rows = table_(sh).rows.map(stripR_);
    let r = rows.find(x => x.Acc === b.Acc);
    if (r && !p.edit) fail_('Accession number ' + b.Acc + ' already exists.');
    if (!r) { r = { Status: 'Available', Added: todayStr_() }; rows.push(r); }
    Object.assign(r, b);
    writeAll_(sh, DATA_SCHEMA.Books, rows);
    return { ok: true };
  });
}
function booksImport_(c, p) {
  needSw_(c, 'Library');
  const res = { added: 0, updated: 0, skipped: [] };
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Books');
    const rows = table_(sh).rows.map(stripR_);
    (p.rows || []).slice(0, 5000).forEach((x, i) => {
      let b; try { b = cleanBook_(x); } catch (e) { res.skipped.push({ row: i + 1, why: e.message }); return; }
      const r = rows.find(y => y.Acc === b.Acc);
      if (r) { Object.assign(r, b); res.updated++; } else { rows.push(Object.assign({ Status: 'Available', Added: todayStr_() }, b)); res.added++; }
    });
    if (p.commit) writeAll_(sh, DATA_SCHEMA.Books, rows);
    res.committed = !!p.commit;
    return res;
  });
}
function borrowerName_(c, type, id) {
  if (type === 'staff') { const s = staffById_(c.ss)[id]; return s ? s.Name : fail_('Staff not found.'); }
  const s = studentsById_(c.ss)[id]; return s ? s.Name + ' (' + secKey_(s.Class, s.Section) + ')' : fail_('Student not found.');
}
function libIssue_(c, p) {
  needSw_(c, 'Library');
  const acc = String(p.acc || '').trim().toUpperCase();
  const type = p.type === 'staff' ? 'staff' : 'student';
  const who = borrowerName_(c, type, p.borrower);
  return withLock_(() => {
    const bsh = sheet_(c.ss, 'Books');
    const books = table_(bsh).rows.map(stripR_);
    const b = books.find(x => x.Acc === acc) || fail_('No book with accession number ' + acc + '.');
    if (b.Status !== 'Available') fail_(acc + ' is ' + b.Status + '.');
    const date = todayStr_();
    const due = addDays_(date, Number(c.settings.LibLoanDays || 14));
    b.Status = 'Issued';
    writeAll_(bsh, DATA_SCHEMA.Books, books);
    append_(sheet_(c.ss, 'Issues'), DATA_SCHEMA.Issues, [{ Id: newId_('I'), Acc: acc, Borrower: p.borrower, BorrowerType: type, IssueDate: date, DueDate: due, ReturnDate: '', By: c.email }]);
    return { ok: true, title: b.Title, who: who, due: due };
  });
}
function libReturn_(c, p) {
  needSw_(c, 'Library');
  const acc = String(p.acc || '').trim().toUpperCase();
  return withLock_(() => {
    const ish = sheet_(c.ss, 'Issues');
    const issues = table_(ish).rows.map(stripR_);
    const it = issues.find(x => x.Acc === acc && !x.ReturnDate) || fail_(acc + ' is not issued to anyone.');
    it.ReturnDate = todayStr_();
    writeAll_(ish, DATA_SCHEMA.Issues, issues);
    const bsh = sheet_(c.ss, 'Books');
    const books = table_(bsh).rows.map(stripR_);
    const b = books.find(x => x.Acc === acc);
    if (b && b.Status === 'Issued') { b.Status = 'Available'; writeAll_(bsh, DATA_SCHEMA.Books, books); }
    const late = it.DueDate < it.ReturnDate;
    return { ok: true, title: b ? b.Title : acc, late: late, due: it.DueDate };
  });
}
function libBulkIssue_(c, p) {
  needSw_(c, 'Library');
  const map = p.map || {};
  const sids = Object.keys(map).filter(k => String(map[k]).trim());
  const res = { issued: 0, problems: [] };
  sids.forEach(sid => { try { libIssue_(c, { acc: map[sid], type: 'student', borrower: sid }); res.issued++; } catch (e) { res.problems.push(String(map[sid]).toUpperCase() + ': ' + e.message); } });
  return res;
}
function libStatus_(c, p) {
  needSw_(c, 'Library');
  if (['Lost', 'Damaged', 'Withdrawn', 'Available'].indexOf(p.status) < 0) fail_('Status?');
  return withLock_(() => {
    const bsh = sheet_(c.ss, 'Books');
    const books = table_(bsh).rows.map(stripR_);
    const b = books.find(x => x.Acc === String(p.acc).toUpperCase()) || fail_('Book not found.');
    if (b.Status === 'Issued' && p.status !== 'Lost') fail_('Return the book first.');
    if (b.Status === 'Issued' && p.status === 'Lost') {
      const ish = sheet_(c.ss, 'Issues');
      const issues = table_(ish).rows.map(stripR_);
      const it = issues.find(x => x.Acc === b.Acc && !x.ReturnDate);
      if (it) { it.ReturnDate = todayStr_() + ' (lost)'; writeAll_(ish, DATA_SCHEMA.Issues, issues); }
    }
    logChanges_(c, [{ area: 'library', ref: b.Acc, field: 'status', old: b.Status, nw: p.status }]);
    b.Status = p.status;
    writeAll_(bsh, DATA_SCHEMA.Books, books);
    return { ok: true };
  });
}
function libIssues_(c, p) {
  needSw_(c, 'Library');
  const today = todayStr_();
  const st = studentsById_(c.ss), sf = staffById_(c.ss);
  const books = {}; rows_(c.ss, 'Books').forEach(b => books[b.Acc] = b);
  let rows = rows_(c.ss, 'Issues');
  if (p.open) rows = rows.filter(r => !r.ReturnDate);
  if (p.overdue) rows = rows.filter(r => !r.ReturnDate && r.DueDate < today);
  return rows.sort((a, b) => a.IssueDate < b.IssueDate ? 1 : -1).slice(0, 1000).map(r => {
    const s = r.BorrowerType === 'staff' ? null : st[r.Borrower];
    return { acc: r.Acc, title: books[r.Acc] ? books[r.Acc].Title : '', who: r.BorrowerType === 'staff' ? (sf[r.Borrower] ? sf[r.Borrower].Name : r.Borrower) : (s ? s.Name : r.Borrower),
      cls: s ? secKey_(s.Class, s.Section) : 'Staff', mobile: s ? s.Mobile : '', issued: r.IssueDate, due: r.DueDate, returned: r.ReturnDate, late: !r.ReturnDate && r.DueDate < today };
  });
}

/* ======================================================================
 * INVENTORY / STOCK REGISTER (switch)
 * ====================================================================== */
function itemsList_(c) {
  needSw_(c, 'Inventory');
  return { items: rows_(c.ss, 'Items').map(stripR_).sort((a, b) => (a.Category + a.Name) < (b.Category + b.Name) ? -1 : 1) };
}
function itemSave_(c, p) {
  needSw_(c, 'Inventory');
  const it = p.item || {};
  const name = String(it.Name || '').trim().slice(0, 80) || fail_('Item name?');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Items');
    const rows = table_(sh).rows.map(stripR_);
    let r = it.ItemId ? rows.find(x => x.ItemId === it.ItemId) : null;
    const isNew = !r;
    if (!r) { r = { ItemId: newId_('S'), Added: todayStr_(), Qty: String(int_(it.Qty || 0, 0, 1000000, 'Quantity')) }; rows.push(r); }
    Object.assign(r, { Name: name, Category: String(it.Category || '').slice(0, 40), Location: String(it.Location || '').slice(0, 40), Unit: String(it.Unit || 'Nos').slice(0, 10), Condition: String(it.Condition || 'Good').slice(0, 20), Value: digits_(it.Value), Source: String(it.Source || '').slice(0, 60), Notes: String(it.Notes || '').slice(0, 120) });
    writeAll_(sh, DATA_SCHEMA.Items, rows);
    if (isNew && Number(r.Qty) > 0) append_(sheet_(c.ss, 'StockMoves'), DATA_SCHEMA.StockMoves, [{ Id: newId_('M'), ItemId: r.ItemId, Date: todayStr_(), Type: 'In', Qty: r.Qty, Note: 'Opening stock', By: c.email }]);
    return { ok: true, id: r.ItemId };
  });
}
function stockMove_(c, p) {
  needSw_(c, 'Inventory');
  const type = ['In', 'Out', 'Damaged', 'Disposed', 'Repair'].indexOf(p.type) >= 0 ? p.type : fail_('Type?');
  const qty = int_(p.qty, 1, 1000000, 'Quantity');
  const date = String(p.date || todayStr_());
  if (!validDate_(date)) fail_('Date?');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Items');
    const rows = table_(sh).rows.map(stripR_);
    const r = rows.find(x => x.ItemId === p.itemId) || fail_('Item not found.');
    let q = Number(r.Qty) || 0;
    if (type === 'In') q += qty;
    else if (type !== 'Repair') { if (qty > q) fail_('Only ' + q + ' in stock.'); q -= qty; }
    r.Qty = String(q);
    writeAll_(sh, DATA_SCHEMA.Items, rows);
    append_(sheet_(c.ss, 'StockMoves'), DATA_SCHEMA.StockMoves, [{ Id: newId_('M'), ItemId: r.ItemId, Date: date, Type: type, Qty: String(qty), Note: String(p.note || '').slice(0, 120), By: c.email }]);
    return { ok: true, qty: q };
  });
}
function movesList_(c, p) {
  needSw_(c, 'Inventory');
  return rows_(c.ss, 'StockMoves').filter(m => !p.itemId || m.ItemId === p.itemId).sort((a, b) => a.Date < b.Date ? 1 : -1).slice(0, 500).map(stripR_);
}

/* ======================================================================
 * YEAR END: promotion and new academic year (HM)
 * ====================================================================== */
function nextYearLabel_(y) {
  const m = String(y || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  const a = Number(m[1]) + 1;
  return a + '-' + String(a + 1).slice(-2);
}
function recentBackup_(c, days) {
  const lim = Utilities.formatDate(new Date(Date.now() - days * 86400000), TZ, 'yyyy-MM-dd HH:mm:ss');
  return rows_(c.ss, 'Backups').some(b => b.Time >= lim);
}
function promoteGet_(c) {
  const classes = rows_(c.ss, 'Classes');
  const clsNums = Array.from(new Set(classes.map(r => Number(r.Class)))).sort((a, b) => a - b);
  const top = clsNums[clsNums.length - 1];
  const st = rows_(c.ss, 'Students').filter(r => (r.Status || 'Active') === 'Active').sort((a, b) => Number(b.Class) - Number(a.Class) || (a.Section < b.Section ? -1 : 1) || rollSort_(a, b));
  const sections = classes.map(r => ({ key: secKey_(r.Class, r.Section), cls: r.Class, sec: r.Section }));
  const targets = {};
  sections.forEach(s => {
    const n = Number(s.cls) + 1;
    if (Number(s.cls) === top) { targets[s.key] = 'PASSED'; return; }
    const nextSecs = classes.filter(r => Number(r.Class) === n).map(r => r.Section);
    targets[s.key] = nextSecs.length ? secKey_(n, nextSecs.indexOf(s.sec) >= 0 ? s.sec : nextSecs[0]) : 'PASSED';
  });
  return {
    year: c.settings.AcademicYear, next: nextYearLabel_(c.settings.AcademicYear), done: c.settings.PromotedFor === nextYearLabel_(c.settings.AcademicYear),
    backupOk: recentBackup_(c, 3), sections: sections, targets: targets,
    options: sections.map(s => s.key),
    students: st.map(s => ({ sid: s.SID, key: secKey_(s.Class, s.Section), roll: s.Roll, name: s.Name }))
  };
}
function promoteSave_(c, p) {
  const next = nextYearLabel_(c.settings.AcademicYear);
  if (!next) fail_('Academic year in Setup must look like 2026-27.');
  if (c.settings.PromotedFor === next) fail_('Students were already promoted for ' + next + '.');
  if (!recentBackup_(c, 3)) fail_('Take a backup first (Backup & Year End → Backup now).');
  const sections = rows_(c.ss, 'Classes').map(r => secKey_(r.Class, r.Section));
  const targets = p.targets || {};
  Object.keys(targets).forEach(k => { if (targets[k] !== 'PASSED' && sections.indexOf(targets[k]) < 0) fail_('Target ' + targets[k] + ' does not exist.'); });
  const dec = p.decisions || {};
  const date = String(p.date || todayStr_());
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Students');
    const rows = table_(sh).rows.map(stripR_);
    const res = { promoted: 0, kept: 0, passed: 0 };
    rows.forEach(r => {
      if ((r.Status || 'Active') !== 'Active') return;
      const key = secKey_(r.Class, r.Section);
      r.Roll = '';
      if (dec[r.SID] === 'NP') { res.kept++; return; }
      const t = targets[key];
      if (!t) return;
      if (t === 'PASSED') { r.Status = 'Passed'; r.StatusDate = date; res.passed++; return; }
      const parts = t.split('-');
      r.Class = parts[0]; r.Section = parts.slice(1).join('-'); res.promoted++;
    });
    writeAll_(sh, DATA_SCHEMA.Students, rows);
    writeSettings_(c.ss, { PromotedFor: next });
    logChanges_(c, [{ area: 'yearend', ref: next, field: 'promotion', old: '', nw: JSON.stringify(res) }]);
    return res;
  });
}
function newYear_(c, p) {
  if (String(p.confirm || '') !== 'NEW YEAR') fail_('Type NEW YEAR to confirm.');
  const year = String(p.year || '');
  if (!/^\d{4}-\d{2}$/.test(year)) fail_('Academic year like 2027-28.');
  if (!validDate_(p.start) || !validDate_(p.end) || !p.start || p.end <= p.start) fail_('Check the start and end dates.');
  if (!recentBackup_(c, 3)) fail_('Take a backup first.');
  return withLock_(() => {
    const ss = c.ss;
    ss.getSheets().filter(s => /^M_/.test(s.getName())).forEach(s => ss.deleteSheet(s));
    ['Attendance', 'Substitutions', 'Calendar', 'Notices'].forEach(n => writeAll_(sheet_(ss, n), DATA_SCHEMA[n], []));
    const exh = sheet_(ss, 'Exams');
    writeAll_(exh, DATA_SCHEMA.Exams, table_(exh).rows.map(stripR_).map(e => Object.assign(e, { From: '', To: '' })));
    writeSettings_(ss, { AcademicYear: year, YearStart: p.start, YearEnd: p.end, CalendarPreset: '', ReceiptSeq: '0' });
    logChanges_(c, [{ area: 'yearend', ref: year, field: 'new year', old: c.settings.AcademicYear, nw: year }]);
    return { ok: true };
  });
}

/* ======================================================================
 * BACKUP (HM)
 * ====================================================================== */
function backupsList_(c) {
  const up = PropertiesService.getUserProperties();
  return { backups: rows_(c.ss, 'Backups').map(stripR_).sort((a, b) => a.Time < b.Time ? 1 : -1).slice(0, 30), weekly: !!up.getProperty('WEEKLY_TRIGGER') };
}
function backupNow_(c) {
  const name = (c.settings.SchoolName || c.udise) + ' ' + nowStr_().slice(0, 16);
  const d = c.ss.copy('SMS Backup – Data – ' + name);
  const pv = priv_(c).copy('SMS Backup – Private – ' + name);
  withLock_(() => append_(sheet_(c.ss, 'Backups'), DATA_SCHEMA.Backups, [{ Time: nowStr_(), Kind: 'Manual', Slot: '', DataId: d.getId(), PrivId: pv.getId(), By: c.email }]));
  return { ok: true, dataUrl: d.getUrl(), privUrl: pv.getUrl() };
}
// copy every sheet of src into dest (replacing what dest had) — used for the 4 rotating weekly copies
function overwriteCopy_(src, dest) {
  const old = dest.getSheets();
  const tmp = dest.insertSheet('tmp_' + Date.now());
  old.forEach(s => dest.deleteSheet(s));
  src.getSheets().forEach(s => { const n = s.copyTo(dest); n.setName(s.getName()); });
  dest.deleteSheet(tmp);
}
function weeklyBackupRun() {
  const up = PropertiesService.getUserProperties();
  const id = up.getProperty('DB_ID');
  if (!id) return;
  const ss = SpreadsheetApp.openById(id);
  const st = readSettings_(ss);
  const pv = SpreadsheetApp.openById(st.PrivateId);
  const slot = String(Math.floor(Date.now() / (7 * 86400000)) % 4 + 1);
  const prev = rows_(ss, 'Backups').filter(b => b.Kind === 'Weekly' && b.Slot === slot).pop();
  let d = null, p = null;
  if (prev) { try { d = SpreadsheetApp.openById(prev.DataId); p = SpreadsheetApp.openById(prev.PrivId); } catch (e) { d = p = null; } }
  const nm = (st.SchoolName || st.UDISE) + ' (weekly ' + slot + ' of 4)';
  if (d && p) { overwriteCopy_(ss, d); overwriteCopy_(pv, p); }
  else { d = ss.copy('SMS Backup – Data – ' + nm); p = pv.copy('SMS Backup – Private – ' + nm); }
  append_(sheet_(ss, 'Backups'), DATA_SCHEMA.Backups, [{ Time: nowStr_(), Kind: 'Weekly', Slot: slot, DataId: d.getId(), PrivId: p.getId(), By: 'weekly' }]);
}
function backupWeekly_(c, p) {
  const up = PropertiesService.getUserProperties();
  const cur = up.getProperty('WEEKLY_TRIGGER');
  if (p.on && !cur) {
    const t = ScriptApp.newTrigger('weeklyBackupRun').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(21).create();
    up.setProperty('WEEKLY_TRIGGER', t.getUniqueId());
  }
  if (!p.on && cur) {
    ScriptApp.getProjectTriggers().forEach(t => { if (t.getUniqueId() === cur) ScriptApp.deleteTrigger(t); });
    up.deleteProperty('WEEKLY_TRIGGER');
  }
  return { ok: true, weekly: !!p.on };
}
// everything, for "Download all data as Excel"
function exportAll_(c) {
  const dump = ss => {
    const o = {};
    ss.getSheets().forEach(s => {
      const n = s.getName();
      if (n === 'TemplateImages' || n === 'Photos') return;
      const lr = s.getLastRow(), lc = s.getLastColumn();
      o[n] = lr && lc ? s.getRange(1, 1, lr, lc).getValues().map(r => r.map(norm_)) : [];
    });
    return o;
  };
  const pv = dump(priv_(c));
  if (pv.ParentLogins) pv.ParentLogins = pv.ParentLogins.map(r => r.slice(0, 1).concat(r.slice(3)));   // no password hashes
  return { data: dump(c.ss), priv: pv, name: (c.settings.SchoolName || c.udise) + ' ' + todayStr_() };
}

/* ======================================================================
 * Action table for the modules
 * ====================================================================== */
// a function (not a constant) so it is built only when called, after Code.gs has loaded

/* ======================================================================
 * ADMISSIONS (HM and data entry operator)
 * New admission form, automatic admission number, admission register.
 * ====================================================================== */
// documents listed on the school's paper admission form (page 2), plus TC and marks memo for children from other schools
const ADM_DOCS = ['Ration card', 'Student Aadhaar card', 'Caste certificate', 'Birth certificate', 'Mother Aadhaar card', 'Father Aadhaar card',
  'Mother bank passbook (first page)', 'Transfer certificate', 'Previous marks memo'];
function admNoNum_(v) { const m = String(v || '').match(/(\d+)\s*$/); return m ? Number(m[1]) : 0; }
function nextAdmNo_(rows) {
  const nums = rows.map(r => r.AdmNo).filter(Boolean);
  if (!nums.length) return '1';
  const last = nums.reduce((a, b) => admNoNum_(b) > admNoNum_(a) ? b : a);
  const m = String(last).match(/^(.*?)(\d+)\s*$/);
  if (!m) return String(nums.length + 1);
  const n = String(Number(m[2]) + 1);
  return m[1] + (m[2].length > n.length ? ('0'.repeat(m[2].length) + n).slice(-m[2].length) : n);
}
function inYear_(d, st) { return d && d >= (st.YearStart || '0000') && d <= (st.YearEnd || '9999'); }
// every student's form starts with these (Nationality Indian, State AP, Telugu first language, Hindi second)
function admDefaults_(r, st) {
  const d = { Nationality: 'Indian', State: (st && st.State) || 'Andhra Pradesh', FirstLang: 'Telugu', SecondLang: 'Hindi' };
  let ch = false;
  Object.keys(d).forEach(k => { if (!String(r[k] || '').trim()) { r[k] = d[k]; ch = true; } });
  return ch;
}
function schoolPlace_(st) { return String(st.Address || '').split(',')[0].trim() || st.Mandal || ''; }
function admissionsInfo_(c) {
  // fill the defaults once for students who came in before (UDISE+ files do not have them)
  const all = rows_(c.ss, 'Students');
  if (all.some(r => ['Nationality', 'State', 'FirstLang', 'SecondLang'].some(k => !String(r[k] || '').trim()))) {
    withLock_(() => { const sh = sheet_(c.ss, 'Students'); const rr = table_(sh).rows.map(stripR_); let n = 0; rr.forEach(r => { if (admDefaults_(r, c.settings)) n++; }); if (n) writeAll_(sh, DATA_SCHEMA.Students, rr); });
  }
  const rows = rows_(c.ss, 'Students');
  const year = rows.filter(r => inYear_(r.DOJ, c.settings) && r.AdmNo);
  const recent = year.slice().sort((a, b) => admNoNum_(b.AdmNo) - admNoNum_(a.AdmNo) || (a.DOJ < b.DOJ ? 1 : -1)).slice(0, 30)
    .map(r => ({ sid: r.SID, admNo: r.AdmNo, doj: r.DOJ, name: r.Name, cls: r.Class, sec: r.Section, father: r.Father, status: r.Status || 'Active' }));
  return {
    nextAdmNo: nextAdmNo_(rows), thisYear: year.length, noAdmNo: rows.filter(r => !r.AdmNo && (r.Status || 'Active') === 'Active').length, year: c.settings.AcademicYear || '',
    yearStart: c.settings.YearStart || '', yearEnd: c.settings.YearEnd || '', medium: c.settings.Medium || '', state: c.settings.State || '',
    classes: rows_(c.ss, 'Classes').map(r => ({ cls: r.Class, sec: r.Section })), docs: ADM_DOCS, recent: recent, today: ymd_(new Date()),
    subcastes: c.isHM ? Array.from(new Set(rows_(priv_(c), 'StudentsPrivate').map(r => String(r.SubCaste || '').trim()).filter(Boolean))).slice(0, 300) : []
  };
}
function admissionSave_(c, p) {
  const s = Object.assign({}, p.student || {});
  const classesSet = {};
  rows_(c.ss, 'Classes').forEach(r => classesSet[secKey_(r.Class, r.Section)] = 1);
  const isEdit = !!String(p.sid || '');
  // a new admission needs the date of birth; an old student's form (from UDISE+) can be saved while details are still being collected
  if (!isEdit && !String(s.DOB || '').trim()) fail_('Date of birth is required.');
  if (!String(s.Gender || '').trim()) fail_('Choose boy, girl or TG.');
  if (!String(s.Father || '').trim() && !String(s.Guardian || '').trim()) fail_("Father's or guardian's name is required.");
  s.DOJ = String(s.DOJ || '').trim() || (isEdit ? '' : ymd_(new Date()));
  s.Docs = (Array.isArray(p.docs) ? p.docs : []).filter(d => ADM_DOCS.indexOf(d) >= 0).join(', ');
  const clean = cleanStudent_(s, classesSet);
  if (clean.DOB && clean.DOJ && clean.DOB >= clean.DOJ) fail_('Date of birth must be before the date of admission.');
  clean.JoinClass = clean.JoinClass || (isEdit ? '' : clean.Class);
  const pv = p.priv && c.isHM ? cleanPrivAdm_(p.priv) : null;
  const editSid = String(p.sid || '');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Students');
    const rows = table_(sh).rows.map(stripR_);
    const old = editSid ? (rows.find(r => r.SID === editSid) || fail_('Student not found.')) : null;
    const others = rows.filter(r => r !== old);
    clean.AdmNo = clean.AdmNo || (old ? '' : nextAdmNo_(rows));   // an old student keeps a blank number until the HM types the register number
    if (clean.AdmNo && others.some(r => String(r.AdmNo).trim().toUpperCase() === clean.AdmNo.toUpperCase())) fail_('Admission number ' + clean.AdmNo + ' is already given to another student.');
    if (clean.PEN && others.some(r => r.PEN === clean.PEN)) fail_('Another student already has PEN ' + clean.PEN + '.');
    if (!old) {
      const same = rows.find(r => r.Name === clean.Name && r.DOB === clean.DOB && (r.Status || 'Active') === 'Active');
      if (same && !p.confirmSame) return { needConfirm: true, message: clean.Name + ' (born ' + clean.DOB + ') is already a student in ' + same.Class + '-' + same.Section + '. Admit again anyway?' };
    }
    const active = others.filter(r => r.Class === clean.Class && r.Section === clean.Section && (r.Status || 'Active') === 'Active');
    if (!clean.Roll && old && old.Class === clean.Class && old.Section === clean.Section) clean.Roll = old.Roll;
    if (clean.Roll) { if (active.some(r => r.Roll === clean.Roll)) fail_('Roll number ' + clean.Roll + ' is already used in this section.'); }
    else clean.Roll = String(active.reduce((m, r) => Math.max(m, Number(r.Roll) || 0), 0) + 1);
    let row;
    if (old) {
      const ch = [];
      Object.keys(clean).forEach(k => { if (String(old[k] || '') !== String(clean[k] || '')) ch.push({ area: 'student', ref: old.SID, field: k, old: old[k] || '', nw: clean[k] }); });
      Object.assign(old, clean); row = old;
      if (ch.length) logChanges_(c, ch.slice(0, 40));
    } else {
      row = Object.assign({ SID: nextSid_(rows), Status: 'Active' }, clean);
      admDefaults_(row, c.settings);
      rows.push(row);
      logChanges_(c, [{ area: 'student', ref: row.SID, field: 'admitted', old: '', nw: row.AdmNo + ' ' + row.Name }]);
    }
    writeAll_(sh, DATA_SCHEMA.Students, rows);
    if (pv) savePrivate_(c, 'StudentsPrivate', 'SID', row.SID, pv);
    return { ok: true, sid: row.SID, admNo: row.AdmNo, roll: row.Roll, edited: !!old };
  });
}
// find students to open their admission form (old students from UDISE+ and new admissions), class by class
function admissionList_(c, p) {
  const q = String(p.q || '').trim().toUpperCase(), cls = String(p.cls || ''), status = String(p.status || 'Active');
  const ph = {}; rows_(c.ss, 'Photos').forEach(r => { if (r.Data) ph[r.SID] = 1; });
  let rows = rows_(c.ss, 'Students').filter(r => (!cls || r.Class === cls) && (status === 'all' || (r.Status || 'Active') === status) &&
    (!q || String(r.Name).toUpperCase().indexOf(q) >= 0 || String(r.AdmNo).toUpperCase() === q || r.PEN === q || r.ChildId === q || String(r.Father || '').toUpperCase().indexOf(q) >= 0));
  const total = rows.length;
  rows = rows.sort((a, b) => (Number(a.Class) - Number(b.Class)) || (a.Section < b.Section ? -1 : a.Section > b.Section ? 1 : 0) || (Number(a.Roll) || 999) - (Number(b.Roll) || 999) || (a.Name < b.Name ? -1 : 1)).slice(0, 600);
  const needs = r => [['Gender', 'Boy/Girl'], ['AdmNo', 'Adm No'], ['DOB', 'DOB'], ['Mobile', 'Phone']].filter(x => !r[x[0]]).map(x => x[1]).concat(ph[r.SID] ? [] : ['Photo']);
  return { total: total, rows: rows.map(r => ({ sid: r.SID, admNo: r.AdmNo, name: r.Name, cls: r.Class, sec: r.Section, roll: r.Roll, father: r.Father, gender: r.Gender, doj: r.DOJ,
    status: r.Status || 'Active', photo: !!ph[r.SID], needs: needs(r) })) };
}
// every admission form of one section, for printing them together
function admissionGetMany_(c, p) {
  const list = rows_(c.ss, 'Students').filter(r => r.Class === String(p.cls) && r.Section === String(p.sec) && (r.Status || 'Active') === 'Active')
    .sort((a, b) => (Number(a.Roll) || 999) - (Number(b.Roll) || 999) || (a.Name < b.Name ? -1 : 1));
  if (list.length > 120) fail_('Too many students in one section to print together.');
  return { forms: list.map(r => admissionGet_(c, { sid: r.SID })) };
}
/* ---------- Upload file: any Excel/CSV (UDISE+, MIS, the school's own lists) → the students' admission forms ----------
 * rows: [{ FieldKey: value, ... }] already matched to form fields in the browser.
 * Students are found by PEN, Child ID, admission no, Aadhaar, or name + father / DOB / class.
 * A UDISE+ file always wins; other files fill blanks (or replace, if the HM chose that) but never change a value that came from UDISE+. */
const ADM_KIND = { DOB: 'date', DOJ: 'date', PrevTCDate: 'date', Mobile: 'phone', AltMobile: 'phone', WhatsApp: 'phone', VolunteerPhone: 'phone',
  Aadhaar: 'aadhaar', FatherAadhaar: 'aadhaar', MotherAadhaar: 'aadhaar', IFSC: 'ifsc', MotherIFSC: 'ifsc', FatherIFSC: 'ifsc',
  BankAccount: 'acc', MotherBankAc: 'acc', FatherBankAc: 'acc', AVBankAc: 'acc', MotherMICR: 'acc', Gender: 'gender',
  PromoEligible: 'yn', HasAndroid: 'yn', HasBasicPhone: 'yn', HasTV: 'yn', BPL: 'yn', CWSN: 'yn', Repeater: 'yn',
  Class: 'cls', JoinClass: 'cls', PrevClass: 'cls', Section: 'sec', Name: 'up', Father: 'up', Mother: 'up', Guardian: 'up', NameAsAadhaar: 'up', PlaceOfBirth: 'up',
  SocialCategory: 'cat', Impairment: 'code', MinorityGroup: 'code', PrevDaysAttended: 'int', Roll: 'int', PEN: 'digits', ChildId: 'digits', APAAR: 'apaar', AdmNo: 'id' };
const ADM_UP_SKIP = ['SID', 'Status', 'StatusDate', 'TCNo', 'LeaveReason', 'SrcUDISE', 'Docs'];
function admUpFields_() {
  const norm = DATA_SCHEMA.Students.filter(k => ADM_UP_SKIP.indexOf(k) < 0);
  const priv = PRIV_SCHEMA.StudentsPrivate.filter(k => k !== 'SID');
  return { norm: norm, priv: priv };
}
// one value from a file → the form's format; { v } or { warn }
function admUpVal_(k, raw) {
  let v = String(raw === undefined || raw === null ? '' : raw).trim().replace(/\s+/g, ' ');
  if (!v || /^(NA|N\/A|-|--|NIL|NONE|NULL|0)$/i.test(v)) return { v: '' };
  const kind = ADM_KIND[k] || '';
  const bad = why => ({ warn: why });
  switch (kind) {
    case 'date': { const d = dateIn_(v); return d ? { v: d } : bad('not a date'); }
    case 'phone': { const d = digits_(v).replace(/^91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, ''); return /^[6-9]\d{9}$/.test(d) ? { v: d } : bad('not a 10-digit mobile'); }
    case 'aadhaar': { if (v.indexOf('*') >= 0 || /x{4}/i.test(v)) return k === 'Aadhaar' ? { v: v, masked: true } : { v: '' }; const d = digits_(v); return /^\d{12}$/.test(d) ? { v: d } : bad('Aadhaar must be 12 digits'); }
    case 'ifsc': { const d = v.toUpperCase().replace(/\s+/g, ''); return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(d) ? { v: d } : bad('not an IFSC code'); }
    case 'acc': { const d = v.replace(/[\s-]/g, ''); return /^\d{6,20}$/.test(d) ? { v: d } : bad('not an account number'); }
    case 'gender': return /^(f|girl|g$|female|బాలిక|స్త్రీ)/i.test(v) ? { v: 'Female' } : /^(m|boy|b$|male|బాలుడు|పురుష)/i.test(v) ? { v: 'Male' } : /^(t|tg|trans|other)/i.test(v) ? { v: 'Other' } : bad('not boy/girl/TG');
    case 'yn': return /^(y|yes|true|1|ఉంది|అవును)$/i.test(v) ? { v: 'Yes' } : /^(n|no|false|లేదు|కాదు)$/i.test(v) ? { v: 'No' } : bad('not yes/no');
    case 'cls': { const c = normClass_(v); if (k === 'Class') return /^(1[0-2]|[1-9])$/.test(c) ? { v: c } : bad('not a class 1–12'); return { v: c && /^(1[0-2]|[1-9])$/.test(c) ? c : v.slice(0, 40) }; }
    case 'sec': { const x = v.toUpperCase().replace(/^SEC(TION)?\s*/, ''); return /^[A-Z0-9]{1,3}$/.test(x) ? { v: x } : bad('not a section'); }
    case 'up': return { v: udiseVal_(v).toUpperCase().slice(0, 100) };
    case 'cat': return { v: udiseCat_(v) };
    case 'code': return { v: udiseVal_(v).slice(0, 100) };
    case 'int': { const d = v.replace(/\.0+$/, ''); return /^\d{1,3}$/.test(d) ? { v: String(Number(d)) } : bad('not a number'); }
    case 'digits': { const d = v.replace(/\.0+$/, '').replace(/\D/g, ''); return d.length >= 4 ? { v: d } : bad('not a number'); }
    case 'apaar': return v.indexOf('*') >= 0 ? { v: '' } : { v: v.replace(/\s+/g, '') };
    case 'id': return { v: v.replace(/\.0+$/, '').slice(0, 40) };
  }
  return { v: v.slice(0, 200) };
}
function admissionUpload_(c, p) {
  const input = Array.isArray(p.rows) ? p.rows : [];
  if (input.length > 3000) fail_('Too many rows (max 3000).');
  const udise = !!p.udise, replace = !udise && p.mode === 'replace';
  const F = admUpFields_(), privOk = c.isHM;
  const allowed = {}; F.norm.forEach(k => allowed[k] = 'n'); if (privOk) F.priv.forEach(k => allowed[k] = 'p');
  // tidy every row first
  const warnings = [], clean = input.map((x, i) => {
    const o = { n: {}, p: {}, line: Number(x.__line) || i + 1 };
    Object.keys(x).forEach(k => {
      if (!allowed[k]) return;
      const r = admUpVal_(k, x[k]);
      if (r.warn) { if (warnings.length < 300) warnings.push({ row: o.line, name: String(x.Name || ''), field: LABELS[k] || k, value: String(x[k]).slice(0, 40), why: r.warn }); return; }
      if (!r.v) return;
      if (r.masked) { if (privOk) o.p.AadhaarUDISE = r.v; return; }
      o[allowed[k]][k] = r.v;
    });
    return o;
  });
  // sections in the file that Setup does not have yet
  const classesSet = {};
  const loadClasses = () => { Object.keys(classesSet).forEach(k => delete classesSet[k]); rows_(c.ss, 'Classes').forEach(r => classesSet[secKey_(r.Class, r.Section)] = 1); };
  loadClasses();
  const missing = {};
  clean.forEach(o => { if (o.n.Class && o.n.Section && !classesSet[secKey_(o.n.Class, o.n.Section)]) missing[secKey_(o.n.Class, o.n.Section)] = { cls: o.n.Class, sec: o.n.Section }; });
  const addSecs = p.addSections ? Object.keys(missing).map(k => missing[k]) : [];
  if (addSecs.length && c.isHM) {
    if (p.commit) { setupSaveClasses_(c, { classes: rows_(c.ss, 'Classes').map(r => ({ cls: r.Class, sec: r.Section })).concat(addSecs) }); loadClasses(); }
    else addSecs.forEach(x => classesSet[secKey_(x.cls, x.sec)] = 1);
  }
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Students');
    const rows = table_(sh).rows.map(stripR_);
    const pr = privOk ? table_(sheet_(priv_(c), 'StudentsPrivate')).rows.map(stripR_) : [];
    const prBy = {}; pr.forEach(r => prBy[r.SID] = r);
    const res = { rows: input.length, matched: 0, added: 0, updated: 0, unchanged: 0, filled: 0, replaced: 0, keptUdise: 0, keptSamples: [], warnings: warnings,
      unmatched: [], newSections: {}, sectionsAdded: c.isHM ? addSecs.map(x => secKey_(x.cls, x.sec)) : [], bySection: {}, rollsGiven: 0, udise: udise };
    const used = {};
    const uniq1 = list => list.length === 1 ? list[0] : null;
    const findRow = o => {
      const n = o.n, act = r => (r.Status || 'Active') === 'Active';
      let r = (n.PEN && rows.find(x => x.PEN === n.PEN)) || (n.ChildId && rows.find(x => x.ChildId === n.ChildId)) ||
        (n.AdmNo && rows.find(x => String(x.AdmNo).toUpperCase() === n.AdmNo.toUpperCase())) ||
        (o.p.Aadhaar && pr.length && (() => { const q = pr.find(x => x.Aadhaar === o.p.Aadhaar); return q ? rows.find(x => x.SID === q.SID) : null; })());
      if (r || !n.Name) return r || null;
      // a child with a different PEN / Child ID / admission no is another child with the same name
      const fits = x => !(n.PEN && x.PEN && x.PEN !== n.PEN) && !(n.ChildId && x.ChildId && x.ChildId !== n.ChildId) && !(n.AdmNo && x.AdmNo && String(x.AdmNo).toUpperCase() !== n.AdmNo.toUpperCase());
      const same = rows.filter(x => x.Name === n.Name && act(x) && fits(x));
      return (n.Father && uniq1(same.filter(x => x.Father === n.Father))) || (n.DOB && uniq1(same.filter(x => x.DOB === n.DOB))) ||
        (n.Class && n.Section && uniq1(same.filter(x => x.Class === n.Class && x.Section === n.Section))) ||
        (!n.Father && !n.DOB && !n.Class && uniq1(same)) || null;
    };
    const touched = [];
    clean.forEach(o => {
      let row = findRow(o), isNew = false;
      if (row && used[row.SID] && !o.n.PEN && !o.n.ChildId && !o.n.AdmNo) row = null;     // two lines of the file pointing at the same child by name only
      if (!row) {
        const n = o.n;
        if (!n.Name || !n.Class || !n.Section) { if (res.unmatched.length < 200) res.unmatched.push({ row: o.line, name: n.Name || '', why: n.Name ? 'not found, and the file has no class/section to add the child' : 'no name' }); return; }
        if (!classesSet[secKey_(n.Class, n.Section)]) { res.newSections[secKey_(n.Class, n.Section)] = 1; if (res.unmatched.length < 200) res.unmatched.push({ row: o.line, name: n.Name, why: 'section ' + secKey_(n.Class, n.Section) + ' not in Setup' }); return; }
        row = { SID: nextSid_(rows), Status: 'Active', Roll: '' }; rows.push(row); isNew = true; res.added++;
      } else res.matched++;
      used[row.SID] = 1;
      let src = String(row.SrcUDISE || '').split(',').filter(Boolean), changed = false, srcChanged = false;
      const put = (target, k, v, isPriv) => {
        const cur = String(target[k] || '');
        if (udise && src.indexOf(k) < 0) { src.push(k); srcChanged = true; }
        if (cur === v) return;
        if (udise) { target[k] = v; if (src.indexOf(k) < 0) src.push(k); changed = true; if (!isNew) { if (cur) res.replaced++; else res.filled++; } return; }
        if (!cur || isNew) { target[k] = v; changed = true; if (!isNew) res.filled++; return; }
        if (src.indexOf(k) >= 0) { res.keptUdise++; if (res.keptSamples.length < 25) res.keptSamples.push({ name: row.Name, field: LABELS[k] || k, kept: isPriv ? '(private)' : cur, file: isPriv ? '(private)' : v }); return; }
        if (replace) { target[k] = v; changed = true; res.replaced++; }
      };
      // class/section move only together and only to a section that exists
      const n = Object.assign({}, o.n);
      if ((n.Class || n.Section) && !isNew) {
        const cls = n.Class || row.Class, sec = n.Section || row.Section;
        if (!classesSet[secKey_(cls, sec)]) { delete n.Class; delete n.Section; }
      }
      Object.keys(n).forEach(k => put(row, k, n[k], false));
      if (privOk && Object.keys(o.p).length) {
        let q = prBy[row.SID]; if (!q) { q = { SID: row.SID }; pr.push(q); prBy[row.SID] = q; }
        Object.keys(o.p).forEach(k => put(q, k, o.p[k], true));
      }
      if (isNew && !row.JoinClass) row.JoinClass = '';
      if (isNew) admDefaults_(row, c.settings);
      row.SrcUDISE = src.join(',');
      if (!isNew) { if (changed) res.updated++; else res.unchanged++; }
      touched.push(row);
      const k = secKey_(row.Class, row.Section); res.bySection[k] = (res.bySection[k] || 0) + 1;
    });
    if (p.rolls !== false) {
      const secs = {};
      touched.filter(r => !String(r.Roll || '').trim()).forEach(r => { const k = secKey_(r.Class, r.Section); (secs[k] = secs[k] || []).push(r); });
      Object.keys(secs).forEach(k => {
        let m = rows.filter(r => secKey_(r.Class, r.Section) === k && (r.Status || 'Active') === 'Active').reduce((a, r) => Math.max(a, Number(r.Roll) || 0), 0);
        secs[k].sort((a, b) => a.Name < b.Name ? -1 : a.Name > b.Name ? 1 : 0).forEach(r => { r.Roll = String(++m); res.rollsGiven++; });
      });
    }
    if (p.commit) {
      writeAll_(sh, DATA_SCHEMA.Students, rows);
      if (privOk) writeAll_(sheet_(priv_(c), 'StudentsPrivate'), PRIV_SCHEMA.StudentsPrivate, pr);
      logChanges_(c, [{ area: 'import', ref: 'students', field: 'Upload file' + (udise ? ' (UDISE+)' : '') + (p.fileName ? ': ' + String(p.fileName).slice(0, 60) : ''), old: '', nw: res.added + ' new, ' + res.updated + ' updated' }]);
    }
    res.newSections = Object.keys(res.newSections);
    res.committed = !!p.commit;
    return res;
  });
}
/* ---------- Mobile Number Update: father / mother / WhatsApp numbers, section by section ---------- */
const MOB_FIELDS = ['Mobile', 'AltMobile', 'WhatsApp'];
function mobilesList_(c, p) {
  const cls = String(p.cls || ''), sec = String(p.sec || ''), q = String(p.q || '').trim().toUpperCase();
  const all = rows_(c.ss, 'Students').filter(r => (r.Status || 'Active') === 'Active');
  const count = {}; all.forEach(r => { if (r.Mobile) count[r.Mobile] = (count[r.Mobile] || 0) + 1; });
  let rows = all.filter(r => (!cls || r.Class === cls) && (!sec || r.Section === sec) &&
    (!q || String(r.Name).toUpperCase().indexOf(q) >= 0 || String(r.Father || '').toUpperCase().indexOf(q) >= 0 || String(r.AdmNo).toUpperCase() === q || MOB_FIELDS.some(k => r[k] && String(r[k]).indexOf(q) >= 0)));
  if (p.missing) rows = rows.filter(r => !r.Mobile);
  rows.sort((a, b) => (Number(a.Class) - Number(b.Class)) || (a.Section < b.Section ? -1 : a.Section > b.Section ? 1 : 0) || (Number(a.Roll) || 999) - (Number(b.Roll) || 999));
  return {
    total: all.length, missing: all.filter(r => !r.Mobile).length,
    rows: rows.slice(0, 600).map(r => ({ sid: r.SID, cls: r.Class, sec: r.Section, roll: r.Roll, name: r.Name, father: r.Father, mother: r.Mother,
      Mobile: r.Mobile || '', AltMobile: r.AltMobile || '', WhatsApp: r.WhatsApp || '', shared: r.Mobile ? count[r.Mobile] - 1 : 0 }))
  };
}
function mobilesSave_(c, p) {
  const ch = Array.isArray(p.changes) ? p.changes : [];
  if (ch.length > 2000) fail_('Too many changes at once.');
  const bad = [];
  ch.forEach(x => MOB_FIELDS.forEach(k => { if (x[k] === undefined) return; const v = digits_(x[k]); if (v && !/^[6-9]\d{9}$/.test(v)) bad.push(x.sid + ':' + k); }));
  if (bad.length) fail_('Mobile numbers must be 10 digits starting with 6, 7, 8 or 9 (' + bad.length + ' wrong — they are marked in red).');
  return withLock_(() => {
    const sh = sheet_(c.ss, 'Students');
    const rows = table_(sh).rows.map(stripR_);
    const by = {}; rows.forEach(r => by[r.SID] = r);
    const log = [];
    ch.forEach(x => {
      const r = by[x.sid]; if (!r) return;
      MOB_FIELDS.forEach(k => {
        if (x[k] === undefined) return;
        const v = digits_(x[k]);
        if (String(r[k] || '') !== v) { log.push({ area: 'student', ref: r.SID, field: k, old: r[k] || '', nw: v }); r[k] = v; }
      });
    });
    if (log.length) { writeAll_(sh, DATA_SCHEMA.Students, rows); logChanges_(c, log); }
    return { ok: true, changed: log.length, students: new Set(log.map(l => l.ref)).size };
  });
}
/* ---------- Upload marks file: the school's "School Progress" workbook (Class 6 … Class 10 tabs) ----------
 * The browser reads the merged headings (exam / subject (/max) / MARKS) and sends one block per class:
 * { cls, exams:[{code, title, subjects:[{label, max}]}], months:[{month, working}], students:[{pen, name, sec, roll, gender, father, mobile, marks:{code:{label:value}}, att:{month:present}}] }
 * Students are found by PEN (then name + class + section). Marks, max marks, exams and monthly attendance are saved. */
const SUBJ_ALIAS = { TELUGU: 'Telugu', TEL: 'Telugu', HINDI: 'Hindi', HIN: 'Hindi', ENGLISH: 'English', ENG: 'English', MATHS: 'Maths', MATHEMATICS: 'Maths', MATH: 'Maths', MAT: 'Maths',
  'GEN. SCIENCE': 'Science', 'GEN SCIENCE': 'Science', 'GENERAL SCIENCE': 'Science', SCIENCE: 'Science', PS: 'PS', 'PHYSICAL SCIENCE': 'PS', 'PHY. SCIENCE': 'PS', 'P.S': 'PS', 'P.S.': 'PS',
  BS: 'BS', 'BIOLOGICAL SCIENCE': 'BS', 'BIO. SCIENCE': 'BS', 'BIOLOGY': 'BS', 'B.S': 'BS', 'B.S.': 'BS', SOCIAL: 'Social', 'SOCIAL STUDIES': 'Social', SOC: 'Social', SS: 'Social', EVS: 'EVS', 'E.V.S': 'EVS', SANSKRIT: 'Sanskrit', URDU: 'Urdu' };
function subjFor_(subjects, label) {
  const L = String(label || '').toUpperCase().replace(/\s+/g, ' ').trim();
  const a = SUBJ_ALIAS[L] || SUBJ_ALIAS[L.replace(/\.$/, '')] || '';
  if (a && subjects.indexOf(a) >= 0) return a;
  return subjects.find(x => x.toUpperCase() === L) || '';
}
function examCode_(title) {
  const t = String(title || '').toUpperCase();
  let m = t.match(/\b(FA|SA)\s*[-–]?\s*(\d)\b/) || t.match(/(FORMATIVE|SUMMATIVE)[^0-9]*(\d)/);
  if (m) return (m[1][0] === 'F' ? 'FA' : 'SA') + m[2];
  if (/PRE[\s-]*FINAL/.test(t)) return 'PREFINAL';
  if (/PRE[\s-]*PUBLIC/.test(t)) return 'PREPUBLIC';
  m = t.match(/\(([A-Z][A-Z0-9_-]{0,15})\)/);
  return m ? m[1].replace(/-/g, '') : '';
}
const EXAM_DATES = { FA1: ['2026-08-03', '2026-08-07'], FA2: ['2026-10-05', '2026-10-08'], SA1: ['2026-11-09', '2026-11-20'], FA3: ['2027-01-04', '2027-01-07'], FA4: ['2027-02-08', '2027-02-11'], SA2: ['2027-04-03', '2027-04-17'], PREFINAL: ['2027-02-16', '2027-02-25'] };
function marksImport_(c, p) {
  const blocks = Array.isArray(p.classes) ? p.classes : [];
  const months = monthsOfYear_(c.settings);
  const students = rows_(c.ss, 'Students').filter(r => (r.Status || 'Active') === 'Active');
  const subjMap = subjectsMap_(c.ss);
  const res = { classes: [], matched: 0, unmatched: [], marks: 0, att: 0, filledMobile: 0, warnings: [], examsAdded: [] };
  const oldMax = rows_(c.ss, 'ExamMax');
  // max marks not in the file: the one already set for that exam, else the usual one
  const maxOf = (code, cls, sb) => { const r = oldMax.find(x => x.ExamId === code && x.Class === cls && x.Subject === sb); return r ? Number(r.Max) : defaultMax_(/^SA|PRE/.test(code) ? 'SA' : 'FA', cls, sb); };
  const plan = { marks: {}, max: {}, examClasses: {}, examTitle: {}, att: [], studentFill: {} };
  blocks.forEach(b => {
    const cls = normClass_(b.cls);
    if (!/^(1[0-2]|[1-9])$/.test(cls)) return;
    const subjects = subjMap[cls] || [];
    const sum = { cls: cls, students: 0, matched: 0, exams: [], months: 0, sections: {} };
    const subjOf = {};
    (b.exams || []).forEach(e => {
      const code = examCode_(e.code || e.title);
      if (!code) { res.warnings.push('Class ' + cls + ': exam “' + e.title + '” not understood, left out'); return; }
      const sub = [];
      (e.subjects || []).forEach(x => {
        const sb = subjFor_(subjects, x.label);
        if (!sb) { if (!/SCIENCE\s*\(PS\s*\+\s*BS\)|TOTAL/i.test(x.label)) res.warnings.push('Class ' + cls + ' ' + code + ': subject “' + x.label + '” is not a subject of class ' + cls + ', left out'); return; }
        subjOf[code + '|' + x.label] = sb;
        const mx = Number(x.max);
        if (mx > 0) plan.max[code + '|' + cls + '|' + sb] = mx;
        sub.push(sb + ' /' + (mx || maxOf(code, cls, sb)));
      });
      if (sub.length) { (plan.examClasses[code] = plan.examClasses[code] || {})[cls] = 1; plan.examTitle[code] = e.title; sum.exams.push({ code: code, subjects: sub }); }
    });
    const wd = {};
    (b.months || []).forEach(m => { if (months.indexOf(m.month) >= 0 && /^\d{1,2}$/.test(String(m.working))) wd[m.month] = String(Number(m.working)); });
    sum.months = Object.keys(wd).length;
    (b.students || []).forEach(x => {
      const name = String(x.name || '').trim().toUpperCase().replace(/\s+/g, ' ');
      if (!name && !x.pen && !x.adm) return;
      sum.students++;
      const sec = String(x.sec || '').trim().toUpperCase();
      const pen = String(x.pen || '').replace(/\D/g, '');
      const adm = String(x.adm || '').trim().replace(/\.0+$/, '').toUpperCase();
      const st = (pen && students.find(r => r.PEN === pen)) || (adm && students.find(r => String(r.AdmNo).toUpperCase() === adm)) ||
        (name && students.find(r => r.Name === name && r.Class === cls && (!sec || r.Section === sec))) || null;
      if (!st) { if (res.unmatched.length < 100) res.unmatched.push({ cls: cls, sec: sec, name: name || ('Adm ' + adm), pen: pen }); return; }
      if (st.Class !== cls) res.warnings.push(name + ': class ' + cls + ' in the marks file, ' + st.Class + '-' + st.Section + ' in the student list (marks saved for ' + st.Class + ')');
      sum.matched++; res.matched++;
      sum.sections[st.Section] = (sum.sections[st.Section] || 0) + 1;
      Object.keys(x.marks || {}).forEach(ek => {
        const code = examCode_(ek) || ek;
        Object.keys(x.marks[ek] || {}).forEach(lab => {
          const sb = subjOf[code + '|' + lab]; if (!sb) return;
          const raw = x.marks[ek][lab];
          if (raw === '' || raw === null || raw === undefined) return;
          const mx = plan.max[code + '|' + cls + '|' + sb] || maxOf(code, cls, sb);
          const v = cleanMark_(String(raw).replace(/\.0+$/, ''), mx);
          if (v === null) { if (res.warnings.length < 200) res.warnings.push(name + ' ' + code + ' ' + sb + ': “' + raw + '” is not 0–' + mx + ' or AB, left out'); return; }
          (plan.marks[code] = plan.marks[code] || []).push({ sid: st.SID, cls: st.Class, sec: st.Section, subj: sb, v: v });
          res.marks++;
        });
      });
      Object.keys(x.att || {}).forEach(m => {
        const pres = String(x.att[m]).replace(/\.0+$/, '');
        if (!wd[m] || !/^\d{1,2}$/.test(pres) || Number(pres) > Number(wd[m])) return;
        plan.att.push({ sid: st.SID, month: m, w: wd[m], p: String(Number(pres)) }); res.att++;
      });
      const mob = digits_(String(x.mobile || '').replace(/\.0+$/, ''));
      if (!st.Mobile && /^[6-9]\d{9}$/.test(mob)) { plan.studentFill[st.SID] = mob; res.filledMobile++; }
    });
    sum.sections = Object.keys(sum.sections).sort().map(k => k + ' ' + sum.sections[k]).join(', ');
    res.classes.push(sum);
  });
  const have = rows_(c.ss, 'Exams').map(examOut_);
  Object.keys(plan.examClasses).forEach(code => { if (!have.some(e => e.id === code)) res.examsAdded.push(code); });
  res.committed = !!p.commit;
  if (!p.commit) return res;
  // exams (create or widen to the classes in the file) with the max marks from the file
  Object.keys(plan.examClasses).sort().forEach((code, i) => {
    const old = rows_(c.ss, 'Exams').map(examOut_).find(e => e.id === code);
    const classes = Array.from(new Set((old ? old.classes : []).concat(Object.keys(plan.examClasses[code])))).sort((a, b) => a - b);
    const dates = EXAM_DATES[code] || [ymd_(new Date()), ymd_(new Date())];
    const maxRows = rows_(c.ss, 'ExamMax').filter(r => r.ExamId === code);
    const max = [];
    classes.forEach(cl => (subjMap[cl] || []).forEach(sb => {
      const f = plan.max[code + '|' + cl + '|' + sb], o = maxRows.find(r => r.Class === cl && r.Subject === sb);
      max.push({ cls: cl, subject: sb, max: f || (o ? Number(o.Max) : defaultMax_(/^SA/.test(code) ? 'SA' : 'FA', cl, sb)) });
    }));
    examSave_(c, { exam: { id: code, name: old ? old.name : code, kind: old ? old.kind : (/^FA/.test(code) ? 'FA' : /^SA/.test(code) ? 'SA' : 'OTHER'), classes: classes,
      from: old ? old.from : dates[0], to: old ? old.to : dates[1], order: old ? old.order : (['FA1', 'FA2', 'SA1', 'FA3', 'FA4', 'SA2'].indexOf(code) + 1 || 10 + i) }, max: max });
  });
  withLock_(() => {
    Object.keys(plan.marks).forEach(code => {
      const sh = marksSheet_(c.ss, code);
      const t = table_(sh);
      const head = t.head.filter(Boolean);
      const rows = t.rows.map(stripR_);
      plan.marks[code].forEach(m => {
        if (head.indexOf(m.subj) < 0) head.push(m.subj);
        let r = rows.find(x => x.SID === m.sid);
        if (!r) { r = { SID: m.sid, Class: m.cls, Section: m.sec }; rows.push(r); }
        r[m.subj] = m.v;
      });
      writeAll_(sh, head, rows);
    });
    if (plan.att.length) {
      const sh = sheet_(c.ss, 'Attendance');
      const rows = table_(sh).rows.map(stripR_);
      plan.att.forEach(a => {
        let r = rows.find(x => x.SID === a.sid && x.Month === a.month);
        if (!r) { r = { SID: a.sid, Month: a.month }; rows.push(r); }
        Object.assign(r, { Working: a.w, Present: a.p, Source: 'Marks file', By: c.email, At: nowStr_() });
      });
      writeAll_(sh, DATA_SCHEMA.Attendance, rows);
    }
    if (Object.keys(plan.studentFill).length) {
      const sh = sheet_(c.ss, 'Students');
      const rows = table_(sh).rows.map(stripR_);
      rows.forEach(r => { if (plan.studentFill[r.SID] && !r.Mobile) r.Mobile = plan.studentFill[r.SID]; });
      writeAll_(sh, DATA_SCHEMA.Students, rows);
    }
    logChanges_(c, [{ area: 'import', ref: 'marks', field: 'Marks file' + (p.fileName ? ': ' + String(p.fileName).slice(0, 60) : ''), old: '', nw: res.marks + ' marks, ' + res.att + ' attendance' }]);
  });
  return res;
}
// one admission, for the printed admission form
function admissionGet_(c, p) {
  const r = rows_(c.ss, 'Students').find(x => x.SID === p.sid) || fail_('Student not found.');
  const out = { student: stripR_(r), school: { name: c.settings.SchoolName || '', udise: c.udise, address: [c.settings.Address, c.settings.Mandal, c.settings.District].filter(Boolean).join(', ') },
    dobWords: r.DOB ? dateWords_(r.DOB) : '' };
  if (c.isHM) out.priv = stripR_(rows_(priv_(c), 'StudentsPrivate').find(x => x.SID === p.sid) || { SID: p.sid });
  const ph = rows_(c.ss, 'Photos').find(x => x.SID === p.sid);
  out.photo = ph ? ph.Data : '';
  out.school.state = c.settings.State || '';
  out.school.place = schoolPlace_(c.settings);
  return out;
}
// the admission register: every admission between two dates, in admission-number order
function admissionRegister_(c, p) {
  const from = String(p.from || c.settings.YearStart || ''), to = String(p.to || c.settings.YearEnd || '');
  if ((from && !validDate_(from)) || (to && !validDate_(to))) fail_('Dates must be YYYY-MM-DD.');
  const rows = rows_(c.ss, 'Students').filter(r => r.AdmNo && r.DOJ && (!from || r.DOJ >= from) && (!to || r.DOJ <= to))
    .sort((a, b) => admNoNum_(a.AdmNo) - admNoNum_(b.AdmNo) || (a.DOJ < b.DOJ ? -1 : 1));
  const head = ['Adm No', 'Date of Admission', 'Name', 'Gender', 'Date of Birth', 'Father', 'Mother', 'Class Admitted', 'Previous School', 'Prev TC No',
    'Mobile', 'Status', 'Date Left', 'TC No (issued)'];
  return { from: from, to: to, head: head, rows: rows.map(r => [r.AdmNo, r.DOJ, r.Name, r.Gender, r.DOB, r.Father, r.Mother, r.JoinClass || r.Class,
    r.PrevSchool || '', r.PrevTCNo || '', r.Mobile || '', r.Status || 'Active', r.StatusDate || '', r.TCNo || '']) };
}

function moduleActions_() { return {
  admissionsInfo: { need: P.hmDeo, run: admissionsInfo_ },
  admissionSave: { need: P.hmDeo, run: admissionSave_ },
  admissionGet: { need: P.hmDeo, run: admissionGet_ },
  admissionRegister: { need: P.hmDeo, run: admissionRegister_ },
  admissionList: { need: P.hmDeo, run: admissionList_ },
  admissionGetMany: { need: P.hmDeo, run: admissionGetMany_ },
  admissionUpload: { need: P.hmDeo, run: admissionUpload_ },
  marksImport: { need: P.hm, run: marksImport_ },
  mobilesList: { need: P.hmDeo, run: mobilesList_ },
  mobilesSave: { need: P.hmDeo, run: mobilesSave_ },
  switchesGet: { need: P.hm, run: switchesGet_ },
  switchesSave: { need: P.hm, run: switchesSave_ },

  ttWeightsGet: { need: P.hm, run: ttWeightsGet_ },
  ttWeightsSave: { need: P.hm, run: ttWeightsSave_ },
  ttGenerate: { need: P.hm, run: ttGenerate_ },
  ttView: { need: P.any, run: ttView_ },
  ttCell: { need: P.hm, run: ttCell_ },
  subsGet: { need: P.hm, run: subsGet_ },
  subsSave: { need: P.hm, run: subsSave_ },

  leaveTypesSave: { need: P.hm, run: leaveTypesSave_ },
  leavesList: { need: P.any, run: leavesList_ },
  leaveSave: { need: P.hm, run: leaveSave_ },
  leaveDelete: { need: P.hm, run: leaveDelete_ },

  salaryList: { need: P.hmPayroll, run: salaryList_ },
  salarySave: { need: P.hmPayroll, run: salarySave_ },
  payslip: { need: P.hmPayroll, run: payslip_ },

  templatesList: { need: P.hmCt, run: templatesList_ },
  templateImageGet: { need: P.hmCt, run: templateImageGet_ },
  templateSave: { need: P.hm, run: templateSave_ },
  templateImageSave: { need: P.hm, run: templateImageSave_ },
  templateDelete: { need: P.hm, run: templateDelete_ },
  docData: { need: P.hmCt, run: docData_ },

  msgData: { need: P.hmCt, run: msgData_ },
  smsConfigGet: { need: P.hm, run: smsConfigGet_ },
  smsConfigSave: { need: P.hm, run: smsConfigSave_ },
  smsSend: { need: P.hm, run: smsSend_ },
  noticesList: { need: P.any, run: noticesList_ },
  noticeSave: { need: P.hm, run: noticeSave_ },
  noticeDelete: { need: P.hm, run: noticeDelete_ },

  photoSave: { need: c => P.hmCt(c) || P.hmDeo(c), run: photoSave_ },
  photoGet: { need: c => P.hmCt(c) || P.hmDeo(c), run: photoGet_ },

  feeConfig: { need: P.fees, run: feeConfig_ },
  feeConfigSave: { need: c => P.hm(c) && P.fees(c), run: feeConfigSave_ },
  concessionSave: { need: c => P.hm(c) && P.fees(c), run: concessionSave_ },
  feeSearch: { need: P.fees, run: feeSearch_ },
  feeStudent: { need: P.fees, run: feeStudent_ },
  feeCollect: { need: P.fees, run: feeCollect_ },
  receiptsList: { need: P.fees, run: receiptsList_ },
  receiptCancel: { need: c => P.hm(c) && P.fees(c), run: receiptCancel_ },
  duesReport: { need: P.fees, run: duesReport_ },

  routesGet: { need: P.hmTransport, run: routesGet_ },
  routeSave: { need: P.hmTransport, run: routeSave_ },
  routeDelete: { need: P.hmTransport, run: routeDelete_ },
  transportAssignGet: { need: P.hmTransport, run: transportAssignGet_ },
  transportAssignSave: { need: P.hmTransport, run: transportAssignSave_ },
  routeReport: { need: P.hmTransport, run: routeReport_ },

  booksList: { need: P.lib, run: booksList_ },
  bookSave: { need: P.lib, run: bookSave_ },
  booksImport: { need: P.lib, run: booksImport_ },
  libIssue: { need: P.lib, run: libIssue_ },
  libReturn: { need: P.lib, run: libReturn_ },
  libBulkIssue: { need: P.lib, run: libBulkIssue_ },
  libStatus: { need: P.lib, run: libStatus_ },
  libIssues: { need: P.lib, run: libIssues_ },

  itemsList: { need: P.inv, run: itemsList_ },
  itemSave: { need: P.inv, run: itemSave_ },
  stockMove: { need: P.inv, run: stockMove_ },
  movesList: { need: P.inv, run: movesList_ },

  promoteGet: { need: P.hm, run: promoteGet_ },
  promoteSave: { need: P.hm, run: promoteSave_ },
  newYear: { need: P.hm, run: newYear_ },
  backupsList: { need: P.hm, run: backupsList_ },
  backupNow: { need: P.hm, run: backupNow_ },
  backupWeekly: { need: P.hm, run: backupWeekly_ },
  exportAll: { need: P.hm, run: exportAll_ }
}; }

/* ======================================================================
 * Reports & Cards — the Smart School AI Tools pages, fed from SMS data
 * The pages (T_rc … T_at) are the old tools unchanged; the server builds the
 * same "Class N" marks workbook the tools read, from the school's own data.
 * HM: every class. Class teacher: own section only. School dashboard: HM only.
 * ====================================================================== */
const TOOL_PAGES = {
  rc: { file: 'T_rc', title: 'Report Cards' },
  dpc: { file: 'T_dpc', title: 'Digital Progress Cards' },
  sa: { file: 'T_sa', title: 'Subject Analysis' },
  rs: { file: 'T_rs', title: 'Rank List & Grading Abstract' },
  cd: { file: 'T_cd', title: 'Class Dashboard' },
  sd: { file: 'T_sd', title: 'School Dashboard', hmOnly: true },
  at: { file: 'T_at', title: 'Attendance Tracker' }
};
const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function toolMsgPage_(title, msg) {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const url = appUrl_();
  return HtmlService.createHtmlOutput('<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:24px;max-width:560px;margin:auto;color:#1d2433">' +
    '<h2 style="margin:0 0 12px">' + esc(title) + '</h2><p style="font-size:16px;line-height:1.5">' + esc(msg) + '</p>' +
    (url ? '<p><a href="' + esc(url) + '" target="_top" style="color:#1f5fbf;font-weight:600">← Back to the School Management System</a></p>' : '') + '</body></html>')
    .setTitle(title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function toolPage_(tool) {
  const T = TOOL_PAGES[tool];
  if (!T) return toolMsgPage_('Reports & Cards', 'This tool does not exist.');
  const c = ctx_();
  if (c.state !== 'ok') return toolMsgPage_(T.title, c.message || 'Open the School Management System first and sign in, then open this tool again.');
  if (T.hmOnly && !c.isHM) return toolMsgPage_(T.title, 'Only the HM can open the ' + T.title + '.');
  if (!c.isHM && !c.ct) return toolMsgPage_(T.title, 'Reports & Cards are for the HM and class teachers.');
  let book;
  try { book = toolBook_(c); } catch (e) { return toolMsgPage_(T.title, String(e && e.message ? e.message : e)); }
  const s = c.settings;
  const data = {
    tool: tool, title: T.title, school: s.SchoolName || '', year: s.AcademicYear || '', appUrl: appUrl_(),
    address: [s.Address, s.Mandal, s.District].filter(Boolean).join(', '),
    tabs: book.tabs, message: book.tabs.length ? '' : 'No marks entered yet for ' + (c.isHM ? 'any class' : 'your class (' + c.ct + ')') +
      '. These tools start working after the first exam marks are entered in Marks Entry.'
  };
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const html = HtmlService.createHtmlOutputFromFile(T.file).getContent()
    .replace('<!--SMS_TOOL_DATA-->', () => '<script>window.SMS_TOOL=' + json + ';</script>');
  return HtmlService.createHtmlOutput(html).setTitle(T.title + (s.SchoolName ? ' – ' + s.SchoolName : ''))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function examTitle_(e) {
  const id = String(e.id || ''), m = id.match(/^(FA|SA)[-_ ]?(\d)$/i);
  if (m) return (m[1].toUpperCase() === 'FA' ? 'FORMATIVE' : 'SUMMATIVE') + ' ASSESSMENT-' + m[2] + ' (' + m[1].toUpperCase() + '-' + m[2] + ')';
  if (/^PRE/i.test(id)) return 'PRE-FINAL EXAMINATION (PRE-FINAL)';
  return String(e.name || id).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase() + ' (' + id + ')';
}
function toolSubLabel_(cls, subj) {
  if (subj === 'Science' && Number(cls) >= 6) return 'GEN. SCIENCE';
  return String(subj).toUpperCase();
}
function toolCell_(v) { return v === '' || v === undefined || v === null ? '' : v === 'AB' ? 'AB' : (isNaN(Number(v)) ? String(v) : Number(v)); }

/* The marks workbook in the layout of the school's model marks sheet:
   one tab per class "Class N"; header row (ROLL NO, STUDENT NAME …, exam titles, ATTENDANCE),
   row 2 subjects "TELUGU (/50)" + TOTAL / GRADE / RESULT / RANK / FAILS, row 3 MARKS / GRADE,
   row 4 working days of each month, students from row 5. Returns {tabs: [{name, aoa}]} */
function toolBook_(c) {
  const ss = c.ss, st = c.settings;
  let classes, onlySec = '';
  if (c.isHM) classes = Array.from(new Set(rows_(ss, 'Classes').map(r => r.Class))).sort((a, b) => Number(a) - Number(b));
  else { const i = c.ct.lastIndexOf('-'); classes = [c.ct.slice(0, i)]; onlySec = c.ct.slice(i + 1); }
  const subjMap = subjectsMap_(ss);
  const exams = rows_(ss, 'Exams').map(examOut_).sort((a, b) => a.order - b.order);
  const maxRows = rows_(ss, 'ExamMax');
  const students = rows_(ss, 'Students');
  const names = {}; students.forEach(x => names[x.SID] = x);
  const attBy = {};
  rows_(ss, 'Attendance').forEach(r => { (attBy[r.SID] = attBy[r.SID] || {})[r.Month] = r; });
  const months = monthsOfYear_(st);
  const tabs = [];

  classes.forEach(cls => {
    const roster = students.filter(x => x.Class === cls && (x.Status || 'Active') === 'Active' && (!onlySec || x.Section === onlySec))
      .sort((a, b) => (a.Section < b.Section ? -1 : a.Section > b.Section ? 1 : rollSort_(a, b)));
    if (!roster.length) return;
    const subjects = subjMap[cls] || [];
    const primary = Number(cls) <= 5;
    const combined = !primary && subjects.indexOf('PS') >= 0 && subjects.indexOf('BS') >= 0;
    const sciAfter = combined ? Math.max(subjects.indexOf('PS'), subjects.indexOf('BS')) : -1;
    const blocks = [];
    exams.filter(e => e.classes.indexOf(cls) >= 0).forEach(e => {
      const maxes = {};
      subjects.forEach(sb => { const r = maxRows.find(x => x.ExamId === e.id && x.Class === cls && x.Subject === sb); maxes[sb] = r ? Number(r.Max) : 0; });
      const by = {};
      classResults_(ss, e.id, cls, subjects, maxes, names).forEach(x => by[x.sid] = x);
      if (!roster.some(x => by[x.SID] && by[x.SID].result)) return;     // no marks yet for this class in this exam
      blocks.push({ e: e, maxes: maxes, by: by });
    });
    if (!blocks.length) return;
    const used = months.filter(m => roster.some(x => attBy[x.SID] && attBy[x.SID][m]));
    const wd = {};
    used.forEach(m => {     // working days of the month = the value most entries carry
      const cnt = {};
      roster.forEach(x => { const r = attBy[x.SID] && attBy[x.SID][m]; if (r && r.Working !== '') cnt[r.Working] = (cnt[r.Working] || 0) + 1; });
      const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      wd[m] = best === undefined ? '' : Number(best);
    });

    const r0 = ['ROLL NO', 'STUDENT NAME', 'GENDER (B/G)', 'CLASS', 'SECTION', 'PEN NO', 'FATHER NAME', 'MOBILE (10 digits)', 'DOB'];
    const r1 = r0.map(() => ''), r2 = r0.map(() => ''), r3 = r0.map(() => '');
    r3[0] = 'WORKING DAYS of each month are in the Attendance columns (from the School Management System).';
    blocks.forEach(b => {
      let first = true;
      const add = (h1, h2) => { r0.push(first ? examTitle_(b.e) : ''); first = false; r1.push(h1); r2.push(h2); r3.push(''); };
      subjects.forEach((sb, i) => {
        add(toolSubLabel_(cls, sb) + ' (/' + b.maxes[sb] + ')', 'MARKS'); add('', 'GRADE');
        if (i === sciAfter) { add('SCIENCE (PS+BS) (/' + ((b.maxes.PS || 0) + (b.maxes.BS || 0)) + ')', 'MARKS'); add('', 'GRADE'); }
      });
      add('TOTAL (/' + subjects.reduce((a, sb) => a + (b.maxes[sb] || 0), 0) + ')', ''); add('GRADE', ''); add('RESULT', ''); add('RANK', ''); add('FAILS', '');
    });
    if (used.length) {
      used.forEach((m, i) => { r0.push(i ? '' : 'ATTENDANCE'); r1.push(MON3[Number(m.slice(5, 7)) - 1]); r2.push(''); r3.push(wd[m]); });
      r0.push(''); r1.push('TOTAL ATTENDED'); r2.push(''); r3.push(used.reduce((a, m) => a + (Number(wd[m]) || 0), 0));
      r0.push(''); r1.push('ATT %'); r2.push(''); r3.push('');
    }

    const aoa = [r0, r1, r2, r3];
    const secs = Array.from(new Set(roster.map(x => x.Section)));
    secs.forEach(sec => {
      const list = roster.filter(x => x.Section === sec);
      const numeric = list.every(x => /^\d{1,4}$/.test(String(x.Roll || '').trim()));
      list.forEach((x, i) => {
        const g = /^(m|b)/i.test(x.Gender) ? 'B' : /^(f|g)/i.test(x.Gender) ? 'G' : '';
        const dob = /^\d{4}-\d{2}-\d{2}$/.test(x.DOB) ? x.DOB.slice(8, 10) + '-' + x.DOB.slice(5, 7) + '-' + x.DOB.slice(0, 4) : (x.DOB || '');
        const row = [numeric ? Number(x.Roll) : i + 1, x.Name, g, Number(cls), sec, x.PEN || x.ChildId || x.APAAR || '', x.Father || '', digits_(x.Mobile).slice(-10), dob];
        blocks.forEach(b => {
          const r = b.by[x.SID], has = !!(r && r.result);
          subjects.forEach((sb, i2) => {
            row.push(has ? toolCell_(r.marks[sb]) : '', has ? (r.grades[sb] || '') : '');
            if (i2 === sciAfter) row.push(has && r.sci ? toolCell_(r.sci.m) : '', has && r.sci ? r.sci.g : '');
          });
          row.push(has ? toolCell_(r.total) : '', has ? r.grade : '', has ? r.result : '',
            has ? (c.isHM ? r.classRank : r.secRank) || '' : '', has && !primary && r.result !== 'ABSENT' ? r.fails : '');
        });
        if (used.length) {
          let tot = 0, n = 0, w = 0;
          used.forEach(m => {
            const a = attBy[x.SID] && attBy[x.SID][m];
            if (a && a.Present !== '') { row.push(Number(a.Present)); tot += Number(a.Present); n++; w += Number(a.Working) || 0; } else row.push('');
          });
          row.push(n ? tot : '', n && w ? Math.round(tot / w * 1000) / 10 : '');
        }
        aoa.push(row);
      });
    });
    tabs.push({ name: 'Class ' + cls, aoa: aoa });
  });
  return { tabs: tabs };
}
