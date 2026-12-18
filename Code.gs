/**
 * SMS Licence Server — v2, 4 December 2026
 * Runs ONLY in your (V. V. Ramana Murthy) Google account.
 * Decides which school may use the system: UDISE + secret key + HM Gmail.
 * v2 adds: the school's data-file ID (only an ID, never data), so teachers can find their school.
 *
 * How to use:
 *  1. Run "setup" once → a sheet "SMS-Licence-List (secret)" appears in your Drive.
 *  2. In that sheet add a row: UDISE, School Name, HM Gmail, then type NEW in the Key cell.
 *     → a key is made and Status becomes ACTIVE. Send the key to the HM, then change the cell to GIVEN.
 *  3. To stop a school, set Status to STOPPED. Set ACTIVE again to re-open.
 *  4. For a fresh key (if a key leaks), type NEW again. The old key stops working immediately.
 *
 * Deploy: Deploy > New deployment > Web app
 *   Execute as: Me      Who has access: Anyone
 */
var SHEET_SCHOOLS = 'Schools';
var SHEET_LOG = 'Log';
var HEAD = ['UDISE', 'School Name', 'HM Gmail', 'Status', 'Key', 'KeyHash', 'Granted On', 'Last Check', 'Notes', 'DbId', 'Flags'];
var COL = { UDISE: 1, NAME: 2, EMAIL: 3, STATUS: 4, KEY: 5, HASH: 6, GRANTED: 7, LAST: 8, NOTES: 9, DBID: 10, FLAGS: 11 };
var GRACE_DAYS = 3;          // days the school app may trust its last OK when this server can't be reached
var MAX_FAILS = 5;           // wrong attempts before lock
var FAIL_WINDOW_SEC = 900;   // lock that UDISE for 15 minutes
var LOOKUP_MAX = 300;        // school lookups per UDISE per 10 minutes
var LOG_MAX = 5000;
var KEY_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no confusing 0/O, 1/I/L
var VERSION = 'licence-v3.1-2026-12-12';

function props_() { return PropertiesService.getScriptProperties(); }

function ss_() {
  var id = props_().getProperty('DB_ID');
  if (!id) throw new Error('Run setup first');
  return SpreadsheetApp.openById(id);
}

// ---------------- run once ----------------
function setup() {
  var p = props_();
  if (p.getProperty('DB_ID')) {
    upgrade_();
    Logger.log('Already set up: ' + ss_().getUrl());
    return;
  }
  var ss = SpreadsheetApp.create('SMS-Licence-List (secret)');
  var sh = ss.getSheets()[0];
  sh.setName(SHEET_SCHOOLS);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(2, COL.UDISE, 999, 1).setNumberFormat('@');
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(['ACTIVE', 'STOPPED'], true).build();
  sh.getRange(2, COL.STATUS, 999, 1).setDataValidation(rule);
  sh.hideColumns(COL.HASH);

  var lg = ss.insertSheet(SHEET_LOG);
  lg.getRange(1, 1, 1, 5).setValues([['Time', 'UDISE', 'Email', 'Result', 'Detail']]);
  lg.setFrozenRows(1);

  p.setProperty('DB_ID', ss.getId());
  p.setProperty('SALT', Utilities.getUuid());
  ScriptApp.newTrigger('onSchoolsEdit').forSpreadsheet(ss).onEdit().create();
  Logger.log('Created: ' + ss.getUrl());
}

// adds the DbId column to a v1 sheet
function upgrade_() {
  var sh = ss_().getSheetByName(SHEET_SCHOOLS);
  if (String(sh.getRange(1, COL.DBID).getValue()) !== 'DbId') sh.getRange(1, COL.DBID).setValue('DbId');
  if (String(sh.getRange(1, COL.FLAGS).getValue()) !== 'Flags') sh.getRange(1, COL.FLAGS).setValue('Flags');
}

// ---------------- keys ----------------
function normKey_(k) { return String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

function hash_(key) {
  var salt = props_().getProperty('SALT') || '';
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + normKey_(key), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function newKey_() {
  var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/[^0-9a-f]/gi, '');
  var out = '';
  for (var i = 0; out.length < 12; i += 2) {
    out += KEY_CHARS.charAt(parseInt(hex.substr(i, 2), 16) % KEY_CHARS.length);
  }
  return out.slice(0, 4) + '-' + out.slice(4, 8) + '-' + out.slice(8, 12);
}

function issueKey_(sh, row) {
  var udise = String(sh.getRange(row, COL.UDISE).getValue()).replace(/\D/g, '');
  if (!/^\d{11}$/.test(udise)) {
    sh.getRange(row, COL.KEY).setValue('');
    sh.getRange(row, COL.NOTES).setValue('Write the 11-digit UDISE first, then NEW');
    return null;
  }
  var key = newKey_();
  sh.getRange(row, COL.KEY).setValue(key);
  sh.getRange(row, COL.HASH).setValue(hash_(key));
  sh.getRange(row, COL.GRANTED).setValue(new Date());
  var st = sh.getRange(row, COL.STATUS);
  if (!st.getValue()) st.setValue('ACTIVE');
  sh.getRange(row, COL.NOTES).setValue('After sending the key to the HM, change the Key cell to GIVEN');
  CacheService.getScriptCache().remove('fail_' + udise);
  return key;
}

// Typing NEW in the Key cell (also from the phone Sheets app)
function onSchoolsEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  if (sh.getName() !== SHEET_SCHOOLS) return;
  var c0 = e.range.getColumn(), c1 = c0 + e.range.getNumColumns() - 1;
  if (COL.KEY < c0 || COL.KEY > c1) return;
  var r0 = Math.max(2, e.range.getRow()), r1 = e.range.getRow() + e.range.getNumRows() - 1;
  for (var r = r0; r <= r1; r++) {
    if (String(sh.getRange(r, COL.KEY).getValue()).trim().toUpperCase() === 'NEW') issueKey_(sh, r);
  }
}

// ---------------- checks ----------------
function findRow_(udise) {
  var sh = ss_().getSheetByName(SHEET_SCHOOLS);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][COL.UDISE - 1]).replace(/\D/g, '') === udise) return { sh: sh, row: i + 1, v: rows[i] };
  }
  return null;
}

// HM check: UDISE + key + HM Gmail
function checkLicence_(udise, key, email) {
  udise = String(udise || '').replace(/\D/g, '');
  email = String(email || '').trim().toLowerCase();
  if (!/^\d{11}$/.test(udise)) return deny_(udise, email, 'invalid', 'UDISE not 11 digits', false);

  var cache = CacheService.getScriptCache();
  var fk = 'fail_' + udise;
  var fails = Number(cache.get(fk) || 0);
  if (fails >= MAX_FAILS) return deny_(udise, email, 'locked', 'too many wrong attempts', false);

  var f = findRow_(udise);
  if (!f) {
    cache.put(fk, String(fails + 1), FAIL_WINDOW_SEC);
    return deny_(udise, email, 'invalid', 'not in list', true);
  }
  var status = String(f.v[COL.STATUS - 1]).trim().toUpperCase();
  if (status === 'STOPPED') return deny_(udise, email, 'stopped', 'stopped', false);
  if (status !== 'ACTIVE') return deny_(udise, email, 'invalid', 'Status empty', false);
  var okKey = f.v[COL.HASH - 1] && hash_(key) === String(f.v[COL.HASH - 1]);
  var okMail = String(f.v[COL.EMAIL - 1]).trim().toLowerCase() === email;
  if (!okKey || !okMail) {
    cache.put(fk, String(fails + 1), FAIL_WINDOW_SEC);
    return deny_(udise, email, 'invalid', okKey ? 'Gmail mismatch' : 'key mismatch', true);
  }
  cache.remove(fk);
  var now = new Date();
  f.sh.getRange(f.row, COL.LAST).setValue(now);
  log_(udise, email, 'OK', 'hm');
  return {
    ok: true,
    udise: udise,
    school: String(f.v[COL.NAME - 1]),
    dbId: String(f.v[COL.DBID - 1] || ''),
    checkedAt: now.toISOString(),
    graceUntil: new Date(now.getTime() + GRACE_DAYS * 86400000).toISOString()
  };
}

// HM tells the server where the school's data file is (an ID only; this account cannot open it)
function register_(udise, key, email, dbId) {
  var r = checkLicence_(udise, key, email);
  if (!r.ok) return r;
  dbId = String(dbId || '').trim();
  if (!/^[A-Za-z0-9_-]{25,80}$/.test(dbId)) return { ok: false, reason: 'bad_request' };
  var f = findRow_(r.udise);
  f.sh.getRange(f.row, COL.DBID).setValue(dbId);
  log_(r.udise, email, 'REGISTER', dbId);
  r.dbId = dbId;
  return r;
}

// HM turned a sensitive feature on/off (e.g. student photos) → noted in your list
function flag_(udise, key, email, flag, value) {
  var r = checkLicence_(udise, key, email);
  if (!r.ok) return r;
  flag = String(flag || '').replace(/[^A-Za-z]/g, '').slice(0, 20);
  value = String(value || '').replace(/[^A-Za-z]/g, '').slice(0, 10);
  if (!flag) return { ok: false, reason: 'bad_request' };
  var f = findRow_(r.udise);
  var cell = f.sh.getRange(f.row, COL.FLAGS);
  var parts = String(cell.getValue() || '').split(';').map(function (x) { return x.trim(); })
    .filter(function (x) { return x && x.indexOf(flag + ':') !== 0; });
  parts.push(flag + ':' + value + ' ' + Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'));
  cell.setValue(parts.join('; '));
  log_(r.udise, email, 'FLAG', flag + ':' + value);
  return { ok: true };
}

// Teacher / staff: is the school active, and where is its data file?
// Gives no secret: the file opens only for Gmails the HM has added.
// Which school is this HM's? (the signed-in Gmail, checked with Google) — so the HM types only the secret key
function hmSchools_(email) {
  email = String(email || '').trim().toLowerCase();
  var rows = ss_().getSheetByName(SHEET_SCHOOLS).getDataRange().getValues(), out = [], stopped = 0;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][COL.EMAIL - 1]).trim().toLowerCase() !== email) continue;
    var status = String(rows[i][COL.STATUS - 1]).trim().toUpperCase();
    if (status === 'STOPPED') { stopped++; continue; }
    if (status !== 'ACTIVE') continue;
    out.push({ udise: String(rows[i][COL.UDISE - 1]).replace(/\D/g, ''), school: String(rows[i][COL.NAME - 1]) });
  }
  if (out.length) return { ok: true, schools: out };
  if (stopped) return { ok: false, reason: 'stopped', message: 'This school\'s permission is stopped. Contact the administrator.' };
  return { ok: false, reason: 'not_hm', message: 'This Gmail is not registered as a Head Master.' };
}
function school_(udise, email) {
  udise = String(udise || '').replace(/\D/g, '');
  email = String(email || '').trim().toLowerCase();
  if (!/^\d{11}$/.test(udise)) return deny_(udise, email, 'invalid', 'UDISE not 11 digits', false);
  var cache = CacheService.getScriptCache();
  var lk = 'look_' + udise;
  var n = Number(cache.get(lk) || 0);
  if (n >= LOOKUP_MAX) return deny_(udise, email, 'locked', 'too many lookups', false);
  cache.put(lk, String(n + 1), 600);
  var f = findRow_(udise);
  if (!f) return deny_(udise, email, 'invalid', 'lookup: not in list', false);
  var status = String(f.v[COL.STATUS - 1]).trim().toUpperCase();
  if (status === 'STOPPED') return deny_(udise, email, 'stopped', 'lookup', false);
  if (status !== 'ACTIVE') return deny_(udise, email, 'invalid', 'lookup: Status empty', false);
  var dbId = String(f.v[COL.DBID - 1] || '');
  if (!dbId) return { ok: false, reason: 'not_setup', message: 'The HM has not finished the first setup yet.' };
  return { ok: true, udise: udise, school: String(f.v[COL.NAME - 1]), dbId: dbId, checkedAt: new Date().toISOString() };
}

// Reason shown outside is general; the detail goes only to Log
function deny_(udise, email, reason, detail, counted) {
  log_(udise, email, 'DENY-' + reason, detail + (counted ? ' (attempt counted)' : ''));
  var msg = {
    invalid: 'Details did not match. Check UDISE, key and Gmail.',
    stopped: 'This school\'s permission has been stopped. Contact the administrator.',
    locked: 'Too many attempts. Try again after 15 minutes.'
  }[reason];
  return { ok: false, reason: reason, message: msg };
}

function log_(udise, email, result, detail) {
  try {
    var lg = ss_().getSheetByName(SHEET_LOG);
    lg.appendRow([new Date(), udise, email, result, detail]);
    var last = lg.getLastRow();
    if (last > LOG_MAX + 500) lg.deleteRows(2, last - 1 - LOG_MAX);
  } catch (err) { /* logging must never stop a check */ }
}

// ---------------- web address ----------------
// The school app POSTs JSON: {"action":"check"|"register"|"school", ...}
/* Who is asking? The page sends the user's Google sign-in token; Google itself tells us the Gmail.
   An email typed into the request is never trusted. */
function tokenEmail_(token) {
  token = String(token || '');
  if (!/^[A-Za-z0-9._\-]{20,4096}$/.test(token)) return '';
  var cache = CacheService.getScriptCache();
  var ck = 'tok_' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('').slice(0, 40);
  var hit = cache.get(ck);
  if (hit) return hit;
  var r = UrlFetchApp.fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return '';
  var u = JSON.parse(r.getContentText());
  if (!u.email || u.email_verified === false || u.email_verified === 'false') return '';
  var email = String(u.email).trim().toLowerCase();
  cache.put(ck, email, 300);
  return email;
}

function doPost(e) {
  var res;
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var email = tokenEmail_(b.token);
    if (!email) res = { ok: false, reason: 'login', message: 'Google sign-in could not be confirmed. Sign in again.' };
    else if (b.action === 'check') res = checkLicence_(b.udise, b.key, email);
    else if (b.action === 'register') res = register_(b.udise, b.key, email, b.dbId);
    else if (b.action === 'school') res = school_(b.udise, email);
    else if (b.action === 'hm') res = hmSchools_(email);
    else if (b.action === 'flag') res = flag_(b.udise, b.key, email, b.flag, b.value);
    else res = { ok: false, reason: 'bad_request' };
  } catch (err) {
    res = { ok: false, reason: 'bad_request' };
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: 'SMS licence', version: VERSION }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ---------------- real test in your account ----------------
// Run selfTest in the editor. Uses fake school 99999999999 and removes it at the end.
function selfTest() {
  upgrade_();
  var sh = ss_().getSheetByName(SHEET_SCHOOLS);
  var U = '99999999999', M = 'test.hm@example.com';
  var cache = CacheService.getScriptCache();
  cache.remove('fail_' + U); cache.remove('look_' + U);
  var row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, 4).setValues([[U, 'TEST SCHOOL', M, 'ACTIVE']]);
  var key = issueKey_(sh, row);
  var res = [];
  function t(name, cond) { res.push((cond ? 'PASS ' : 'FAIL ') + name); }
  try {
    var a = checkLicence_(U, key, M);
    t('right key + Gmail → allowed', a.ok === true && a.school.indexOf('TEST') === 0);
    var hs = hmSchools_(M);
    t('HM Gmail → its school found', hs.ok && hs.schools.length === 1 && hs.schools[0].udise === U);
    t('other Gmail → not an HM', hmSchools_('someone@gmail.com').ok === false);
    t('key in small letters without dashes → allowed', checkLicence_(U, key.toLowerCase().replace(/-/g, ''), M.toUpperCase()).ok === true);
    t('wrong key → denied', checkLicence_(U, 'AAAA-BBBB-CCCC', M).ok === false);
    t('wrong Gmail → denied', checkLicence_(U, key, 'someone@gmail.com').ok === false);
    t('UDISE not in list → denied', checkLicence_('11111111111', key, M).ok === false);
    cache.remove('fail_' + U);
    t('lookup before HM setup → not_setup', school_(U, 't@x.com').reason === 'not_setup');
    var DB = 'TESTDBID_abcdefghijklmnopqrstuvwxyz';
    t('register data file', register_(U, key, M, DB).ok === true);
    var lk = school_(U, 't@x.com');
    t('teacher lookup gives data-file ID', lk.ok === true && lk.dbId === DB);
    t('HM check returns data-file ID', checkLicence_(U, key, M).dbId === DB);
    sh.getRange(row, COL.STATUS).setValue('STOPPED');
    t('STOPPED → HM stopped', checkLicence_(U, key, M).reason === 'stopped');
    t('STOPPED → teacher lookup stopped', school_(U, 't@x.com').reason === 'stopped');
    sh.getRange(row, COL.STATUS).setValue('ACTIVE');
    t('ACTIVE again → allowed', checkLicence_(U, key, M).ok === true);
    var old = key;
    key = issueKey_(sh, row);
    t('after a new key the old key fails', checkLicence_(U, old, M).ok === false && checkLicence_(U, key, M).ok === true);
    for (var i = 0; i < MAX_FAILS; i++) checkLicence_(U, 'WRONG-KEY', M);
    t('after 5 wrong tries even the right key is locked', checkLicence_(U, key, M).reason === 'locked');
    var post = doPost({ postData: { contents: JSON.stringify({ action: 'check', udise: U, key: key, email: M }) } });
    t('web address (doPost) without Google sign-in → refused', JSON.parse(post.getContent()).reason === 'login');
    cache.remove('fail_' + U);
    t('feature flag noted', flag_(U, key, M, 'Photos', 'ON').ok === true && String(sh.getRange(row, COL.FLAGS).getValue()).indexOf('Photos:ON') === 0);
  } finally {
    cache.remove('fail_' + U); cache.remove('look_' + U);
    sh.deleteRow(row);
  }
  Logger.log(res.join('\n'));
  Logger.log(res.every(function (x) { return x.indexOf('PASS') === 0; }) ? 'ALL PASSED' : 'SOME FAILED — see lines above');
}
