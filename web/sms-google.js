/* SHA-256, same bytes as Apps Script Utilities.computeDigest */
(function(){
function sha256Bytes(str) {
    var utf8 = unescape(encodeURIComponent(str));
    var bytes = []; for (var i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var l = bytes.length * 8;
    bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    for (var s = 7; s >= 0; s--) bytes.push(s >= 4 ? 0 : (l >>> (s * 8)) & 255);
    var w = new Array(64);
    for (var off = 0; off < bytes.length; off += 64) {
      for (var t = 0; t < 16; t++) w[t] = (bytes[off + 4 * t] << 24) | (bytes[off + 4 * t + 1] << 16) | (bytes[off + 4 * t + 2] << 8) | bytes[off + 4 * t + 3];
      for (t = 16; t < 64; t++) {
        var x = w[t - 15], y = w[t - 2];
        var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = [];
    H.forEach(function (v) { for (var k = 3; k >= 0; k--) { var by = (v >>> (k * 8)) & 255; out.push(by > 127 ? by - 256 : by); } });
    return out; // signed bytes like Apps Script
  }

  
window.SMS_SHA256 = sha256Bytes;
})();
/* School Management System v4 – browser Google layer.
 *
 * The school's logic (Code.gs + Modules.gs, the same code as v3) runs here in the browser.
 * It still talks to "SpreadsheetApp", "Session", "PropertiesService"… — this file provides
 * those names, backed by the Google Sheets and Drive APIs with the signed-in user's own token.
 *
 * - Data stays in the HM's Google Drive. Nothing is stored anywhere else.
 * - Each school file is read once into memory; screens then work without waiting.
 * - A change is made like this: read the file fresh, run the action, write only the rows
 *   that changed, then show "Saved". If anything needs Google first (open a file, create a
 *   file, call the permission server), the action stops, that step is done, and the
 *   action runs again from the start. Nothing half-done is ever written.
 */
(function () {
  'use strict';
  var CFG = window.SMS_CONFIG || {};
  var SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
  var DRIVE = 'https://www.googleapis.com/drive/v3/files';
  var SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.file';
  var STALE_MS = 45000;       // after this, a file is read again (other people's changes)
  var HARD_MS = 12 * 3600000; // up to this age a screen answers at once from memory and the file is re-read right afterwards (the screen is redrawn
                              // if nobody has touched it); a change is never made from memory: every save reads the file from Google first

  var L = { tidy: {},
    email: '', token: '', exp: 0,
    files: {},          // id -> {id, name, loadedAt, sheets:[{sheetId, name, data, frozen, gridRows, gridCols}]}
    need: null,         // first thing the running action needs from Google
    tx: null,           // {snap: {fileId: sheets copy}, perms: []}
    resolved: {},       // per top-level call: answers to needs (created ids, fetched replies)
    callErr: {},        // per top-level call: files that could not be opened
    fresh: {},          // per top-level call: files read fresh during this call
    ord: null,
    noAccess: null,     // last file the user could not open (for the "allow access" step)
    queue: Promise.resolve(),
    core: null
  };

  /* ---------------- small helpers ---------------- */
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function lsKey(k) { return 'sms4:' + (L.email || '-') + ':' + k; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
  function a1(name) { return "'" + String(name).replace(/'/g, "''") + "'"; }
  function colName(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s || 'A'; }
  function needIt(o) { if (!L.need) L.need = o; throw new Error('Loading from Google…'); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ---------------- Google sign-in (Google Identity Services) ---------------- */
  var tokenClient = null, tokenWaiters = [];
  function gisReady() {
    return new Promise(function (res, rej) {
      var t0 = Date.now();
      (function wait() {
        if (window.google && google.accounts && google.accounts.oauth2) return res();
        if (Date.now() - t0 > 15000) return rej(new Error('Google sign-in did not load. Check the internet and reload the page.'));
        setTimeout(wait, 100);
      })();
    });
  }
  function initClient() {
    if (tokenClient) return tokenClient;
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CFG.CLIENT_ID, scope: SCOPES,
      callback: function (r) {
        var w = tokenWaiters; tokenWaiters = [];
        if (!r || r.error || !r.access_token) {
          var er = (r && r.error) || '';
          var m = er === 'access_denied' ? 'Google did not allow this sign-in. Use your school Gmail, and allow the access Google asks for. (Administrator: while the app is in testing, this Gmail must be in the test users list.)'
            : ((r && (r.error_description || r.error)) || 'Sign-in was cancelled.');
          w.forEach(function (x) { x.rej(new Error(m)); }); return;
        }
        L.token = r.access_token; L.exp = Date.now() + (Number(r.expires_in || 3600) - 60) * 1000;
        whoAmI().then(function () { w.forEach(function (x) { x.res(); }); }, function (e) { w.forEach(function (x) { x.rej(e); }); });
      },
      error_callback: function (err) {
        var w = tokenWaiters; tokenWaiters = [];
        w.forEach(function (x) { x.rej(new Error(err && err.type === 'popup_closed' ? 'The Google window was closed. Tap Sign in again. (If Google showed an error page, send its screenshot to the administrator.)' : 'Google sign-in did not open. Allow pop-ups for this site and try again.')); });
      }
    });
    return tokenClient;
  }
  // must be called from a tap (Google opens a small window)
  function requestToken(prompt) {
    return new Promise(function (res, rej) {
      tokenWaiters.push({ res: res, rej: rej });
      try { initClient().requestAccessToken({ prompt: prompt, hint: L.email || undefined }); }
      catch (e) { tokenWaiters = []; rej(e); }
    });
  }
  function whoAmI() {
    return fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + L.token } })
      .then(function (r) { if (!r.ok) throw new Error('Could not read your Google account (' + r.status + ').'); return r.json(); })
      .then(function (u) {
        var e = String(u.email || '').toLowerCase();
        if (!e) throw new Error('Your Google account did not share its email address.');
        if (L.email && L.email !== e) { L.files = {}; }
        L.email = e;
        try { sessionStorage.setItem('sms4tok', JSON.stringify({ t: L.token, x: L.exp, e: L.email })); } catch (x) { }
        lsSet('sms4:lastEmail', e);
      });
  }
  (function restore() {
    try { var s = JSON.parse(sessionStorage.getItem('sms4tok') || 'null'); if (s && s.x > Date.now() + 60000) { L.token = s.t; L.exp = s.x; L.email = s.e; } } catch (e) { }
  })();
  function signedIn() { return !!L.token && L.exp > Date.now(); }

  /* ---------- the sign-in screen (shown before anything else, and when the hour-long Google session ends) ---------- */
  var signInPending = null;
  /* Which of the two cards on the first page was tapped: 'hm' (Head Master) or 'staff' (teacher). Kept for this tab only.
   * It does not decide what anyone may do (the school's own file decides that); it only chooses which page a Gmail
   * that no school knows yet is shown: the school set-up form (Head Master) or "ask your Head Master" (teacher). */
  function setRole(r) { try { sessionStorage.setItem('sms4role', r === 'staff' ? 'staff' : 'hm'); } catch (e) { } }
  function getRole() { try { return sessionStorage.getItem('sms4role') || ''; } catch (e) { return ''; } }
  /* Each time a Head Master signs in, the sign-in list is told the school name and the Head Master's name and mobile
   * (the list reads the Gmail from the Google token). Once for each sign-in, beside the work: nobody waits for it,
   * and a list that does not know this message yet simply answers "bad request". */
  function hmSignInNote(b) {
    try {
      if (!b || !b.me || !b.me.isHM || !b.udise || !L.token || !CFG.LICENCE_URL) return;
      var k = 'sms4hmlog', mark = L.email + '|' + b.udise + '|' + L.exp;
      try { if (sessionStorage.getItem(k) === mark) return; sessionStorage.setItem(k, mark); } catch (e) { }
      fetch(CFG.LICENCE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'hmlogin', token: L.token, udise: b.udise, school: (b.school && b.school.name) || '',
          hmName: (b.hm && b.hm.name) || '', hmPhone: (b.hm && b.hm.phone) || '' }) }).catch(function () { });
    } catch (e) { }
  }
  function signInScreen(msg) {
    if (signInPending) return signInPending;
    signInPending = signInCard(msg).then(function (v) { signInPending = null; return v; });
    return signInPending;
  }
  function signInCard(msg) {
    return new Promise(function (resolve) {
      var old = document.getElementById('smsSignIn'); if (old) old.remove();
      var d = document.createElement('div');
      d.id = 'smsSignIn';
      d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
      var G_LOGO = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
      var IC_HM = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M10 21v-5h4v5"/><path d="M12 5V2.5h3"/></svg>';
      var IC_TE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6"/></svg>';
      d.innerHTML = '<div class="smsLand"><div class="smsSiCard"><div class="smsSiLogo" aria-hidden="true">' + (window.SMS_IC ? SMS_IC.mark : '🏫') + '</div><h1>School Management System</h1>' +
        '<p class="smsSiTag">Head Master and teacher sign in</p>' +
        (msg ? '<p>' + msg + '</p>' : '') +
        '<p class="smsSiAsk" id="smsSiAsk">Who is signing in?</p>' +
        '<div class="smsSiWho" role="group" aria-labelledby="smsSiAsk">' +
        '<button type="button" class="smsSiOpt" data-role="hm"><span class="smsSiOptIc" aria-hidden="true">' + IC_HM + '</span><span class="smsSiOptTx"><b>Head Master</b><small>Sign in here. The first time, you set up your school once.</small></span><span class="smsSiOptG" aria-hidden="true">' + G_LOGO + '</span></button>' +
        '<button type="button" class="smsSiOpt" data-role="staff"><span class="smsSiOptIc" aria-hidden="true">' + IC_TE + '</span><span class="smsSiOptTx"><b>Teacher</b><small>Sign in with the Gmail your Head Master added.</small></span><span class="smsSiOptG" aria-hidden="true">' + G_LOGO + '</span></button>' +
        '</div><p class="smsSiErr" id="smsSiErr" role="alert"></p>' +
        '<p class="smsSiNote">Both sign in with Google. No code or password is needed.</p>' +
        '<p class="smsSiNote">The school’s data stays in the Head Master’s own Google Drive. Each sign-in (Gmail, school, date and time; for a Head Master also the mobile number) is recorded by the site administrator.</p>' +
        '<div class="smsSiAbout">' + ((document.getElementById('smsAbout') || {}).innerHTML || '') + '</div></div></div>';
      document.body.appendChild(d);
      var btns = [].slice.call(d.querySelectorAll('.smsSiOpt'));
      gisReady().then(function () { initClient(); }, function (e) { d.querySelector('#smsSiErr').textContent = e.message; });
      btns.forEach(function (btn) {
        btn.onclick = function () {
          btns.forEach(function (x) { x.disabled = true; }); d.querySelector('#smsSiErr').textContent = '';
          setRole(btn.getAttribute('data-role'));
          requestToken(L.email ? '' : 'select_account').then(function () { try { if (window.SMS_bootName) window.SMS_bootName(L.email); } catch (e) { } d.remove(); resolve(); },
            function (e) { btns.forEach(function (x) { x.disabled = false; }); d.querySelector('#smsSiErr').textContent = e.message; });
        };
      });
    });
  }
  function ensureAuth() {
    if (signedIn()) {
      // ask for a new token a little before the hour ends, while we are still inside the tap
      if (L.exp - Date.now() < 10 * 60000 && tokenClient) requestToken('').catch(function () { });
      return Promise.resolve();
    }
    return signInScreen(L.email ? 'Your Google session ended. Tap to continue.' : '');
  }

  /* ---------------- REST ---------------- */
  function api(method, url, body, retried) {
    var opt = { method: method, headers: { Authorization: 'Bearer ' + L.token } };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(url, opt).then(function (r) {
      if (r.status === 401 && !retried) return signInScreen('Your Google session ended. Tap to continue.').then(function () { return api(method, url, body, true); });
      if ((r.status === 429 || r.status >= 500) && !retried) return sleep(1500).then(function () { return api(method, url, body, true); });
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : {}; } catch (e) { j = { raw: t }; }
        if (!r.ok) { var err = new Error((j && j.error && j.error.message) || ('Google answered ' + r.status)); err.status = r.status; throw err; }
        return j;
      });
    }, function () { throw new Error('No internet connection. Your last change was not saved; check the internet and try again.'); });
  }

  /* ---------------- a copy of the school file kept in this browser ----------------
   * The next visit opens from this copy at once and reads the real file from Google right after.
   * It is kept per Gmail, thrown away on sign-out, when access is lost, or after 12 hours.
   * A change is never made from the copy: every save reads the file from Google first. */
  var COPY_MAX_MS = 12 * 3600000, idbP = null;
  function idb() {
    if (idbP) return idbP;
    idbP = new Promise(function (res) {
      try {
        var rq = indexedDB.open('sms4', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('files'); };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = rq.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
    return idbP;
  }
  function idbDo(mode, fn) {
    return idb().then(function (db) {
      if (!db) return null;
      return new Promise(function (res) {
        try {
          var tx = db.transaction('files', mode), rq = fn(tx.objectStore('files'));
          tx.oncomplete = function () { res(rq ? rq.result : null); };
          tx.onerror = tx.onabort = function () { res(null); };
        } catch (e) { res(null); }
      });
    });
  }
  function keepCopy() {
    clearTimeout(keepCopy.t);
    keepCopy.t = setTimeout(function () {
      if (!L.email || !L.token || L.copyOff || !Object.keys(L.files).length) return;
      var files = {};
      Object.keys(L.files).forEach(function (id) { var f = L.files[id]; files[id] = { id: f.id, name: f.name, sheets: f.sheets }; });
      idbDo('readwrite', function (st) { return st.put({ at: Date.now(), files: files }, L.email); });
    }, 1500);
  }
  function dropCopy() { clearTimeout(keepCopy.t); if (L.email) idbDo('readwrite', function (st) { return st['delete'](L.email); }); }
  function useCopy() {
    if (!L.email || L.copied === L.email) return Promise.resolve();
    L.copied = L.email;
    if (Object.keys(L.files).length) return Promise.resolve();
    return idbDo('readonly', function (st) { return st.get(L.email); }).then(function (rec) {
      if (!rec || !rec.files || Date.now() - rec.at > COPY_MAX_MS || Object.keys(L.files).length) return;
      Object.keys(rec.files).forEach(function (id) { var f = rec.files[id]; f.loadedAt = Date.now() - STALE_MS - 1000; f.copy = true; L.files[id] = f; });   // "a little old": answered at once, read again right after
    }, function () { });
  }

  function valuesUrl(id, names) {
    return SHEETS + '/' + encodeURIComponent(id) + '/values:batchGet?' + names.map(function (n) { return 'ranges=' + encodeURIComponent(a1(n)); }).join('&') +
      '&majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING';
  }
  function loadFile(id) {
    // a file read before: its tab names are known, so the values are asked for at the same time as the tab list
    var known = L.files[id] ? L.files[id].sheets.map(function (s) { return s.name; }) : null;
    var early = known && known.length ? api('GET', valuesUrl(id, known)).then(function (v) { return v; }, function () { return null; }) : null;
    return api('GET', SHEETS + '/' + encodeURIComponent(id) + '?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,index,gridProperties)').then(function (meta) {
      var props = (meta.sheets || []).map(function (s) { return s.properties; }).sort(function (a, b) { return a.index - b.index; });
      var names = props.map(function (p) { return p.title; });
      var sameTabs = !!known && known.length === names.length && names.every(function (n) { return known.indexOf(n) >= 0; });
      var useEarly = sameTabs && early ? early : Promise.resolve(null);
      return useEarly.then(function (v) {
        if (v) return { names: known, vals: v };
        return api('GET', valuesUrl(id, names)).then(function (v2) { return { names: names, vals: v2 }; });
      }).then(function (got) {
        var vr = got.vals.valueRanges || [], byName = {};
        got.names.forEach(function (n, k) { byName[n] = (vr[k] && vr[k].values) || []; });
        L.files[id] = {
          id: id, name: meta.properties.title, loadedAt: Date.now(),
          sheets: props.map(function (p) {
            var g = p.gridProperties || {};
            return { sheetId: p.sheetId, name: p.title, data: byName[p.title] || [], frozen: g.frozenRowCount || 0, gridRows: g.rowCount || 1000, gridCols: g.columnCount || 26 };
          })
        };
        delete L.callErr[id];
        if (L.noAccess === id) L.noAccess = null;
      });
    }, function (e) {
      if (e.status === 403 || e.status === 404) {
        L.callErr[id] = 'You do not have permission to access the requested document.';
        L.noAccess = id;
        delete L.files[id];          // nothing of a file this Gmail may no longer open stays readable
        return;
      }
      throw e;
    });
  }

  function resolveNeed(n) {
    if (n.kind === 'load') return loadFile(n.id).then(function () { L.fresh[n.id] = true; });
    if (n.kind === 'create') {
      return api('POST', SHEETS, { properties: { title: n.name } }).then(function (r) {
        L.resolved[n.key] = r.spreadsheetId; return loadFile(r.spreadsheetId).then(function () { L.fresh[r.spreadsheetId] = true; });
      });
    }
    if (n.kind === 'copy') {
      return api('POST', DRIVE + '/' + encodeURIComponent(n.srcId) + '/copy?fields=id', { name: n.name }).then(function (r) {
        L.resolved[n.key] = r.id; return loadFile(r.id).then(function () { L.fresh[r.id] = true; });
      });
    }
    if (n.kind === 'find') {
      var q = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false and name contains 'SMS Data' and 'me' in owners";
      return api('GET', DRIVE + '?q=' + encodeURIComponent(q) + '&orderBy=createdTime%20desc&pageSize=30&fields=files(id,name,createdTime)')
        .then(function (r) { L.resolved[n.key] = (r && r.files) || []; }, function () { L.resolved[n.key] = []; });
    }
    if (n.kind === 'fetch') {
      var opt = n.opt || {}, url = n.url, init = { method: String(opt.method || 'get').toUpperCase() };
      if (opt.payload !== undefined) {
        var body = opt.payload;
        if (url === CFG.LICENCE_URL) { var b = JSON.parse(body); b.token = L.token; delete b.email; body = JSON.stringify(b); }
        init.body = body; init.headers = { 'Content-Type': 'text/plain;charset=utf-8' };
      }
      return fetch(url, init).then(function (r) { return r.text().then(function (t) { L.resolved[n.key] = { code: r.status, text: t }; }); },
        function (e) { L.resolved[n.key] = { fail: 'Could not reach ' + url.replace(/^https?:\/\/([^/]+).*/, '$1') + ' (' + (e && e.message || 'network') + ')' }; });
    }
    return Promise.reject(new Error('Unknown step ' + n.kind));
  }

  /* ---------------- writing changes back ---------------- */
  function rowsEqual(a, b) {
    a = a || []; b = b || [];
    var n = Math.max(a.length, b.length);
    for (var i = 0; i < n; i++) { var x = a[i], y = b[i]; if ((x === undefined || x === null ? '' : String(x)) !== (y === undefined || y === null ? '' : String(y))) return false; }
    return true;
  }
  function cellOut(v) { return v === undefined || v === null ? '' : (typeof v === 'number' || typeof v === 'boolean' ? v : String(v)); }

  function flushFile(id, old) {
    var f = L.files[id]; if (!f) return Promise.resolve();
    var oldById = {}; old.forEach(function (s) { if (s.sheetId !== null && s.sheetId !== undefined) oldById[s.sheetId] = s; });
    var curIds = {}; f.sheets.forEach(function (s) { if (s.sheetId !== null && s.sheetId !== undefined) curIds[s.sheetId] = 1; });
    var reqs = [], added = [];
    old.forEach(function (s) { if (s.sheetId !== null && s.sheetId !== undefined && !curIds[s.sheetId]) reqs.push({ deleteSheet: { sheetId: s.sheetId } }); });
    f.sheets.forEach(function (s) {
      var rows = s.data.length, cols = s.data.reduce(function (m, r) { return Math.max(m, (r || []).length); }, 1);
      if (s.sheetId === null || s.sheetId === undefined) {
        s.gridRows = Math.max(1000, rows + 50); s.gridCols = Math.max(26, cols);
        reqs.push({ addSheet: { properties: { title: s.name, gridProperties: { rowCount: s.gridRows, columnCount: s.gridCols, frozenRowCount: s.frozen || 0 } } } });
        added.push(s); return;
      }
      var o = oldById[s.sheetId], fields = [], props = { sheetId: s.sheetId, gridProperties: {} };
      if (o && o.name !== s.name) { props.title = s.name; fields.push('title'); }
      if (o && (o.frozen || 0) !== (s.frozen || 0)) { props.gridProperties.frozenRowCount = s.frozen || 0; fields.push('gridProperties.frozenRowCount'); }
      if (rows > (s.gridRows || 1000)) { s.gridRows = rows + 200; props.gridProperties.rowCount = s.gridRows; fields.push('gridProperties.rowCount'); }
      if (cols > (s.gridCols || 26)) { s.gridCols = cols + 5; props.gridProperties.columnCount = s.gridCols; fields.push('gridProperties.columnCount'); }
      if (fields.length) reqs.push({ updateSheetProperties: { properties: props, fields: fields.join(',') } });
    });
    var step = reqs.length ? api('POST', SHEETS + '/' + encodeURIComponent(id) + ':batchUpdate', { requests: reqs }).then(function (r) {
      var k = 0;
      (r.replies || []).forEach(function (rep) { if (rep && rep.addSheet) { added[k].sheetId = rep.addSheet.properties.sheetId; k++; } });
    }) : Promise.resolve();
    return step.then(function () {
      var data = [], clear = [];
      f.sheets.forEach(function (s) {
        var o = oldById[s.sheetId] && added.indexOf(s) < 0 ? oldById[s.sheetId] : { data: [] };
        var od = o.data || [], nd = s.data, n = Math.max(od.length, nd.length), first = -1, last = -1;
        for (var i = 0; i < n; i++) if (!rowsEqual(od[i], nd[i])) { if (first < 0) first = i; last = i; }
        if (first < 0) return;
        var width = 1;
        for (i = first; i <= last; i++) width = Math.max(width, (od[i] || []).length, (nd[i] || []).length);
        var block = [];
        for (i = first; i <= Math.min(last, nd.length - 1); i++) { var row = []; for (var j = 0; j < width; j++) row.push(cellOut((nd[i] || [])[j])); block.push(row); }
        if (block.length) data.push({ range: a1(s.name) + '!A' + (first + 1), majorDimension: 'ROWS', values: block });
        if (last >= nd.length) clear.push(a1(s.name) + '!A' + (Math.max(first, nd.length) + 1) + ':' + colName(width) + (last + 1));
      });
      var p = Promise.resolve();
      if (clear.length) p = p.then(function () { return api('POST', SHEETS + '/' + encodeURIComponent(id) + '/values:batchClear', { ranges: clear }); });
      if (data.length) p = p.then(function () { return api('POST', SHEETS + '/' + encodeURIComponent(id) + '/values:batchUpdate', { valueInputOption: 'RAW', data: data }); });
      var headChanged = f.sheets.some(function (sh) { var o = oldById[sh.sheetId] && added.indexOf(sh) < 0 ? oldById[sh.sheetId] : null; return !o || !rowsEqual((o.data || [])[0], sh.data[0]); });
      return p.then(function () {
        f.loadedAt = Date.now();
        if (added.length || headChanged || !L.tidy[id]) { L.tidy[id] = Date.now(); later(function () { return tidyFile(id); }); }
      });
    });
  }
  // work that can wait until the answer has been shown (it still runs one thing at a time)
  function later(fn) { setTimeout(function () { L.queue = L.queue.then(fn).catch(function () { }); }, 0); }
  /* keep the school's Google Sheets neat: tabs in a fixed order, the heading row frozen, bold and shaded, columns sized to fit */
  function tidyFile(id) {
    var f = L.files[id]; if (!f) return Promise.resolve();
    L.tidy[id] = Date.now();
    var order = ['Settings', 'PSettings'].concat((L.core && L.core.sheetOrder) || []);
    var rank = function (n) { var i = order.indexOf(n); return i >= 0 ? i : (/^M_/.test(n) ? 500 : 900); };
    var sorted = f.sheets.slice().sort(function (a, b) { return rank(a.name) - rank(b.name) || (a.name < b.name ? -1 : 1); });
    var reqs = [];
    sorted.forEach(function (sh, i) {
      if (sh.sheetId === null || sh.sheetId === undefined) return;
      var cols = Math.max(1, (sh.data[0] || []).length);
      var gp = sh.data.length ? { frozenRowCount: 1 } : {};
      reqs.push({ updateSheetProperties: { properties: { sheetId: sh.sheetId, index: i, gridProperties: gp }, fields: sh.data.length ? 'index,gridProperties.frozenRowCount' : 'index' } });
      if (sh.data.length) {
        sh.frozen = 1;
        reqs.push({ repeatCell: { range: { sheetId: sh.sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: cols },
          cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.886, green: 0.925, blue: 0.984 } } }, fields: 'userEnteredFormat(textFormat,backgroundColor)' } });
        reqs.push({ autoResizeDimensions: { dimensions: { sheetId: sh.sheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: cols } } });
      }
    });
    f.sheets = sorted;
    if (!reqs.length) return Promise.resolve();
    return api('POST', SHEETS + '/' + encodeURIComponent(id) + ':batchUpdate', { requests: reqs }).catch(function () { /* neatness only — never stops a save */ });
  }
  function flushPerms(list) {
    var errs = [];
    return list.reduce(function (p, x) {
      return p.then(function () {
        if (x.op === 'add') return api('POST', DRIVE + '/' + encodeURIComponent(x.fileId) + '/permissions?sendNotificationEmail=false', { role: 'writer', type: 'user', emailAddress: x.email })
          .catch(function (e) { errs.push('Could not give file access to ' + x.email + ': ' + e.message); });
        return api('GET', DRIVE + '/' + encodeURIComponent(x.fileId) + '/permissions?fields=permissions(id,emailAddress)').then(function (r) {
          var hit = (r.permissions || []).filter(function (pm) { return String(pm.emailAddress || '').toLowerCase() === x.email; })[0];
          if (hit) return api('DELETE', DRIVE + '/' + encodeURIComponent(x.fileId) + '/permissions/' + hit.id);
        }).catch(function (e) { errs.push('Could not remove file access for ' + x.email + ': ' + e.message); });
      });
    }, Promise.resolve()).then(function () { return errs; });
  }

  /* ---------------- transaction: remember files before the first change ---------------- */
  function touch(f) { if (L.tx && !L.tx.snap[f.id]) L.tx.snap[f.id] = clone(f.sheets); }
  function rollback() {
    if (!L.tx) return;
    Object.keys(L.tx.snap).forEach(function (id) { if (L.files[id]) L.files[id].sheets = L.tx.snap[id]; });
    L.tx = null;
  }

  /* ---------------- the Apps Script names, in the browser ---------------- */
  var TZ_OFF = 330;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ist(d) { var x = new Date(d.getTime() + TZ_OFF * 60000); return { y: x.getUTCFullYear(), M: x.getUTCMonth() + 1, d: x.getUTCDate(), H: x.getUTCHours(), m: x.getUTCMinutes(), s: x.getUTCSeconds() }; }

  function wrapSS(f) {
    var ss = {
      getId: function () { return f.id; },
      getUrl: function () { return 'https://docs.google.com/spreadsheets/d/' + f.id + '/edit'; },
      getName: function () { return f.name; },
      getSheets: function () { return f.sheets.map(function (s) { return wrapSheet(s, f); }); },
      getSheetByName: function (n) { var s = f.sheets.filter(function (x) { return x.name === n; })[0]; return s ? wrapSheet(s, f) : null; },
      insertSheet: function (n) {
        if (f.sheets.some(function (x) { return x.name === n; })) throw new Error('A sheet with the name "' + n + '" already exists.');
        touch(f); var s = { sheetId: null, name: n, data: [], frozen: 0, gridRows: 1000, gridCols: 26 }; f.sheets.push(s); return wrapSheet(s, f);
      },
      deleteSheet: function (sh) {
        if (f.sheets.length <= 1) throw new Error('You cannot delete all the sheets in the document.');
        touch(f); var raw = sh._raw; f.sheets = f.sheets.filter(function (x) { return x !== raw; });
      },
      addEditor: function (e) { if (!/@/.test(e)) throw new Error('Invalid email: ' + e); if (L.tx) L.tx.perms.push({ op: 'add', fileId: f.id, email: String(e).toLowerCase() }); return ss; },
      removeEditor: function (e) { if (L.tx) L.tx.perms.push({ op: 'remove', fileId: f.id, email: String(e).toLowerCase() }); return ss; },
      copy: function (name) {
        var k = 'copy#' + (L.ord.copy++), id = L.resolved[k];
        if (!id) needIt({ kind: 'copy', key: k, srcId: f.id, name: name });
        return wrapSS(L.files[id]);
      },
      getOwner: function () { return { getEmail: function () { return ''; } }; }
    };
    return ss;
  }
  function wrapSheet(s, f) {
    function lastRow() { for (var r = s.data.length - 1; r >= 0; r--) { if ((s.data[r] || []).some(function (v) { return v !== '' && v !== null && v !== undefined; })) return r + 1; } return 0; }
    function lastCol() { var m = 0; s.data.forEach(function (row) { for (var c = (row || []).length - 1; c >= 0; c--) { if (row[c] !== '' && row[c] !== null && row[c] !== undefined) { m = Math.max(m, c + 1); break; } } }); return m; }
    function range(r, c, nr, nc) {
      nr = nr || 1; nc = nc || 1;
      if (r < 1 || c < 1) throw new Error('Range out of bounds');
      var rg = {
        getRow: function () { return r; }, getColumn: function () { return c; }, getNumRows: function () { return nr; }, getNumColumns: function () { return nc; },
        getSheet: function () { return sh; },
        getValues: function () {
          var out = [];
          for (var i = 0; i < nr; i++) { var row = []; for (var j = 0; j < nc; j++) { var v = (s.data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined || v === null ? '' : v); } out.push(row); }
          return out;
        },
        getDisplayValues: function () { return rg.getValues().map(function (row) { return row.map(function (v) { return String(v); }); }); },
        getValue: function () { return rg.getValues()[0][0]; },
        setValues: function (vals) {
          if (vals.length !== nr || vals.some(function (row) { return row.length !== nc; })) throw new Error('The number of rows or columns in the data does not match the range.');
          touch(f);
          for (var i = 0; i < nr; i++) { var rr = r - 1 + i; while (s.data.length <= rr) s.data.push([]); s.data[rr] = s.data[rr] || []; for (var j = 0; j < nc; j++) { var v = vals[i][j]; s.data[rr][c - 1 + j] = v instanceof Date ? v.toISOString().slice(0, 10) : v; } }
          for (i = 0; i < s.data.length; i++) if (!s.data[i]) s.data[i] = [];
          return rg;
        },
        setValue: function (v) { return rg.setValues([[v]]); },
        setNumberFormat: function () { return rg; },     // values are written as plain text (RAW)
        setFontWeight: function () { return rg; }, setDataValidation: function () { return rg; }, setBackground: function () { return rg; },
        clearContent: function () { touch(f); for (var i = 0; i < nr; i++) { var row = s.data[r - 1 + i]; if (!row) continue; for (var j = 0; j < nc; j++) if (c - 1 + j < row.length) row[c - 1 + j] = ''; } return rg; }
      };
      return rg;
    }
    var sh = {
      getName: function () { return s.name; }, setName: function (n) { touch(f); s.name = n; return sh; },
      getRange: function (r, c, nr, nc) { return range(r, c, nr, nc); },
      getDataRange: function () { return range(1, 1, Math.max(1, lastRow()), Math.max(1, lastCol())); },
      getLastRow: lastRow, getLastColumn: lastCol, getMaxRows: function () { return Math.max(s.gridRows || 1000, s.data.length); },
      appendRow: function (vals) { var r = lastRow() + 1; range(r, 1, 1, vals.length).setValues([vals]); return sh; },
      deleteRow: function (r) { touch(f); s.data.splice(r - 1, 1); return sh; },
      deleteRows: function (r, n) { touch(f); s.data.splice(r - 1, n); return sh; },
      setFrozenRows: function (n) { if ((s.frozen || 0) !== n) { touch(f); s.frozen = n; } return sh; },
      hideColumns: function () { return sh; },
      copyTo: function (destSS) {
        var dest = L.files[destSS.getId()]; touch(dest);
        var cp = { sheetId: null, name: 'Copy of ' + s.name, data: clone(s.data), frozen: s.frozen, gridRows: s.gridRows, gridCols: s.gridCols };
        dest.sheets.push(cp); return wrapSheet(cp, dest);
      },
      _raw: s
    };
    return sh;
  }
  function props(prefix) {
    function k(x) { return lsKey(prefix + x); }
    var o = {
      getProperty: function (x) { return lsGet(k(x)); },
      setProperty: function (x, v) { lsSet(k(x), String(v)); return o; },
      setProperties: function (m) { Object.keys(m).forEach(function (x) { lsSet(k(x), String(m[x])); }); return o; },
      deleteProperty: function (x) { lsDel(k(x)); return o; },
      getProperties: function () { var r = {}; try { for (var i = 0; i < localStorage.length; i++) { var kk = localStorage.key(i); if (kk.indexOf(k('')) === 0) r[kk.slice(k('').length)] = localStorage.getItem(kk); } } catch (e) { } return r; }
    };
    return o;
  }
  function cache() {
    return {
      get: function (x) { var v = lsGet(lsKey('c:' + x)); if (!v) return null; try { var o = JSON.parse(v); if (o.e < Date.now()) { lsDel(lsKey('c:' + x)); return null; } return o.v; } catch (e) { return null; } },
      put: function (x, v, sec) { lsSet(lsKey('c:' + x), JSON.stringify({ v: String(v), e: Date.now() + (sec || 600) * 1000 })); },
      remove: function (x) { lsDel(lsKey('c:' + x)); }
    };
  }
  function triggers() { try { return JSON.parse(lsGet(lsKey('triggers')) || '[]'); } catch (e) { return []; } }
  function wrapTrigger(t) { return { getUniqueId: function () { return t.id; }, getHandlerFunction: function () { return t.fn; } }; }

  var G = {
    SpreadsheetApp: {
      openById: function (id) {
        id = String(id || '');
        if (L.callErr[id]) throw new Error(L.callErr[id]);
        if (!L.files[id]) needIt({ kind: 'load', id: id });
        return wrapSS(L.files[id]);
      },
      create: function (name) {
        var k = 'create#' + (L.ord.create++), id = L.resolved[k];
        if (!id) needIt({ kind: 'create', key: k, name: name });
        return wrapSS(L.files[id]);
      },
      newDataValidation: function () { var b = { requireValueInList: function () { return b; }, build: function () { return {}; } }; return b; }
    },
    Session: {
      getActiveUser: function () { return { getEmail: function () { return L.email; } }; },
      getEffectiveUser: function () { return { getEmail: function () { return L.email; } }; },
      getScriptTimeZone: function () { return 'Asia/Kolkata'; }
    },
    PropertiesService: { getUserProperties: function () { return props('p:'); }, getScriptProperties: function () { return props('s:'); } },
    CacheService: { getUserCache: cache, getScriptCache: cache },
    LockService: { getScriptLock: function () { return { tryLock: function () { return true; }, waitLock: function () { }, releaseLock: function () { } }; } },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'SHA_256' }, Charset: { UTF_8: 'UTF_8' },
      computeDigest: function (alg, s) { return window.SMS_SHA256(String(s)); },
      getUuid: function () { return (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()); },
      formatDate: function (d, tz, fmt) { var p = ist(d); return fmt.replace('yyyy', p.y).replace('MM', pad(p.M)).replace('dd', pad(p.d)).replace('HH', pad(p.H)).replace('mm', pad(p.m)).replace('ss', pad(p.s)); },
      sleep: function () { }
    },
    UrlFetchApp: {
      fetch: function (url, opt) {
        opt = opt || {};
        var k = 'fetch:' + url + '|' + (opt.payload === undefined ? '' : String(opt.payload)), r = L.resolved[k];
        if (!r) needIt({ kind: 'fetch', key: k, url: url, opt: opt });
        if (r.fail) throw new Error(r.fail);
        return { getResponseCode: function () { return r.code; }, getContentText: function () { return r.text; } };
      }
    },
    ScriptApp: {
      WeekDay: { SUNDAY: 'SUNDAY' },
      getService: function () { return { getUrl: function () { return location.origin + location.pathname.replace(/[^/]*$/, ''); } }; },
      newTrigger: function (fn) {
        var c = { timeBased: function () { return c; }, everyWeeks: function () { return c; }, onWeekDay: function () { return c; }, atHour: function () { return c; }, forSpreadsheet: function () { return c; }, onEdit: function () { return c; },
          create: function () { var t = { id: 'T' + Date.now(), fn: fn }; var l = triggers(); l.push(t); lsSet(lsKey('triggers'), JSON.stringify(l)); return wrapTrigger(t); } };
        return c;
      },
      getProjectTriggers: function () { return triggers().map(wrapTrigger); },
      deleteTrigger: function (t) { lsSet(lsKey('triggers'), JSON.stringify(triggers().filter(function (x) { return x.id !== t.getUniqueId(); }))); }
    },
    HtmlService: {
      createHtmlOutputFromFile: function () { return { getContent: function () { return '<!--SMS_TOOL_DATA-->'; }, setTitle: function () { return this; }, addMetaTag: function () { return this; } }; },
      createHtmlOutput: function (html) { var o = { html: html, setTitle: function () { return o; }, addMetaTag: function () { return o; }, getContent: function () { return o.html; } }; return o; },
      createTemplateFromFile: function () { throw new Error('Not used in the browser.'); }
    },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: function (s) { return { setMimeType: function () { return this; }, getContent: function () { return s; } }; } },
    Logger: { log: function () { } },
    // the signed-in user's own "SMS Data" files (only files this app made with this Gmail can be seen)
    SMSDrive: { myDataFiles: function () { var k = 'find#mine', r = L.resolved[k]; if (!r) needIt({ kind: 'find', key: k }); return r; } }
  };

  /* ---------------- running an action ---------------- */
  function core() {
    if (!L.core) L.core = window.SMSCore(G);
    return L.core;
  }
  function runOnce(fn, args) {
    L.need = null; L.ord = { create: 0, copy: 0 }; L.tx = { snap: {}, perms: [] };
    var result, threw = null;
    try { result = core()[fn].apply(null, args); } catch (e) { threw = e; }
    return { result: result, threw: threw };
  }
  function run(fn, args) {
    var job = L.queue.then(function () { return runNow(fn, args); });
    L.queue = job.catch(function () { }).then(refreshLater).then(function () { keepCopy(); licenceRefresh(); });
    return job;
  }
  /* The sign-in list (Apps Script) takes a second or two to answer. A school that was checked in the last days opens at once
   * (sms-core.js, licence_), and the list is asked here, beside the work, not in front of it.
   * A school the owner has stopped is closed as soon as the answer arrives. */
  var licBusy = false, licAt = 0;
  function licenceRefresh() {
    try {
      var udise = lsGet(lsKey('p:UDISE'));
      if (!udise || !L.token || licBusy || Date.now() - licAt < 60000 || !CFG.LICENCE_URL) return;
      var ck = lsKey('c:lic_' + udise), hit = null;
      try { var o = JSON.parse(lsGet(ck) || 'null'); if (o && o.e > Date.now()) hit = o.v; } catch (e) { }
      if (hit) return;                                   // answered within the last hours
      if (lsGet(lsKey('p:LIST_URL')) !== CFG.LICENCE_URL) return;   // a newly installed list is asked in the normal way
      licBusy = true; licAt = Date.now();
      var email = L.email;
      fetch(CFG.LICENCE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'login', udise: udise, token: L.token }) })
        .then(function (r) { return r.json(); }).then(function (r) {
          licBusy = false;
          if (email !== L.email) return;
          if (r && r.ok && (!r.udise || r.udise === udise)) {
            lsSet(ck, JSON.stringify({ v: 'ok', e: Date.now() + 6 * 3600000 })); lsSet(lsKey('p:LIC_OK_AT'), String(Date.now()));
          } else if (r && (r.ok || r.reason === 'blocked' || r.reason === 'unknown')) {
            // stopped, moved to another school, or not in the list: the next step asks the list properly and shows what it says
            lsSet(lsKey('p:LIC_OK_AT'), '0');
            if ((r.ok || r.reason === 'blocked') && typeof window.SMS_onLost === 'function') window.SMS_onLost();
          }
        }, function () { licBusy = false; });
    } catch (e) { licBusy = false; }
  }

  // after the answer is on the screen: read again the files that are a little old, together, without the "please wait"
  function refreshLater() {
    var now = Date.now();
    var ids = Object.keys(L.files).filter(function (id) { return now - L.files[id].loadedAt > STALE_MS; });
    if (!ids.length) return;
    var keepErr = L.callErr, keepNo = L.noAccess; L.callErr = {};
    var was = {}; ids.forEach(function (id) { was[id] = JSON.stringify(L.files[id].sheets.map(function (s) { return [s.name, s.data]; })); });
    return Promise.all(ids.map(function (id) { return loadFile(id).catch(function () { }); })).then(function () {
      var lost = ids.some(function (id) { return !L.files[id]; });
      var changed = ids.some(function (id) { return L.files[id] && JSON.stringify(L.files[id].sheets.map(function (s) { return [s.name, s.data]; })) !== was[id]; });
      L.callErr = keepErr; L.noAccess = keepNo;
      if (lost) { dropCopy(); if (typeof window.SMS_onLost === 'function') { try { window.SMS_onLost(); } catch (e) { } } return; }
      if (changed && typeof window.SMS_onFresh === 'function') { try { window.SMS_onFresh(); } catch (e) { } }
    });
  }
  function runNow(fn, args) { return useCopy().then(function () { return runNow2(fn, args); }); }
  function runNow2(fn, args) {
    L.resolved = {}; L.callErr = {}; L.fresh = {};
    // Files not read for a while are read again so the screen shows other people's changes.
    //   a little old (45 s – 3 min): answer at once from memory, read again quietly afterwards (see refreshLater)
    //   older: read first, all such files together
    // A change is never made on old data: the files it touches are always read fresh first (below).
    var now = Date.now();
    var old = Object.keys(L.files).filter(function (id) { return now - L.files[id].loadedAt > HARD_MS; });
    var pre = Promise.all(old.map(function (id) { return loadFile(id).then(function () { L.fresh[id] = true; }); }));
    var steps = 0;
    function attempt() {
      if (++steps > 40) return Promise.reject(new Error('This took too many steps. Reload the page and try again.'));
      var out = runOnce(fn, args);
      if (L.need) { var n = L.need; rollback(); return resolveNeed(n).then(attempt); }
      var tx = L.tx, ids = Object.keys(tx.snap).filter(function (id) {   // only files whose content really changed
        return L.files[id] && JSON.stringify(L.files[id].sheets) !== JSON.stringify(tx.snap[id]);
      });
      var notFresh = ids.filter(function (id) { return !L.fresh[id]; });
      if (notFresh.length) {            // a change: read those files fresh first, then do it again
        rollback();
        return notFresh.reduce(function (p, id) { return p.then(function () { return loadFile(id).then(function () { L.fresh[id] = true; }); }); }, Promise.resolve()).then(attempt);
      }
      L.tx = null;
      return ids.reduce(function (p, id) { return p.then(function () { return flushFile(id, tx.snap[id]); }); }, Promise.resolve())
        .then(function () { return tx.perms.length ? flushPerms(tx.perms) : []; })
        .then(function (errs) {
          if (errs.length && typeof window.toast === 'function') window.toast(errs.join(' '), true);
          if (ids.length) savedNote();
          if (out.threw) throw out.threw;
          return out.result;
        }, function (e) {
          ids.forEach(function (id) { delete L.files[id]; });     // read again next time
          throw new Error('Could not save to Google Drive: ' + e.message);
        });
    }
    return pre.then(attempt);
  }
  function savedNote() {
    var n = document.getElementById('smsSaved');
    if (!n) { n = document.createElement('div'); n.id = 'smsSaved'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
    n.textContent = '✓ Saved to Google Drive'; n.className = 'on';
    clearTimeout(savedNote.t); savedNote.t = setTimeout(function () { n.className = ''; }, 1800);
  }

  /* ---------------- "allow this app to open the school file" (Google Picker) ---------------- */
  function loadScript(src) {
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); }; document.head.appendChild(s); });
  }
  function pickFile(id, title, anyFile) {
    var ready = window.gapi ? Promise.resolve() : loadScript('https://apis.google.com/js/api.js');
    return ready.then(function () { return new Promise(function (res) { gapi.load('picker', res); }); }).then(function () {
      return new Promise(function (res, rej) {
        var view = new google.picker.DocsView(anyFile && google.picker.ViewId.DOCS ? google.picker.ViewId.DOCS : google.picker.ViewId.SPREADSHEETS).setMode(google.picker.DocsViewMode.LIST);
        if (view.setFileIds) view.setFileIds(id);
        var p = new google.picker.PickerBuilder().addView(view).setOAuthToken(L.token).setDeveloperKey(CFG.API_KEY).setAppId(CFG.APP_ID)
          .setTitle(title || 'Select the school file "SMS Data" and press Select')
          .setCallback(function (d) {
            if (d.action === google.picker.Action.PICKED) res((d.docs || []).map(function (x) { return x.id; }));
            else if (d.action === google.picker.Action.CANCEL) rej(new Error('No file was selected.'));
          }).build();
        p.setVisible(true);
      });
    });
  }
  function pickSchool() {
    var ready = window.gapi ? Promise.resolve() : loadScript('https://apis.google.com/js/api.js');
    return ensureAuth().then(function () { return ready; }).then(function () { return new Promise(function (res) { gapi.load('picker', res); }); }).then(function () {
      return new Promise(function (res, rej) {
        var view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS).setMode(google.picker.DocsViewMode.LIST);
        if (view.setQuery) view.setQuery('SMS Data');
        if (view.setOwnedByMe) view.setOwnedByMe(false);
        var p = new google.picker.PickerBuilder().addView(view).setOAuthToken(L.token).setDeveloperKey(CFG.API_KEY).setAppId(CFG.APP_ID)
          .setTitle('Select the file "SMS Data – your school" and press Select')
          .setCallback(function (d) {
            if (d.action === google.picker.Action.PICKED) res(((d.docs || [])[0] || {}).id || '');
            else if (d.action === google.picker.Action.CANCEL) rej(new Error('No file was selected.'));
          }).build();
        p.setVisible(true);
      });
    });
  }
  /* ---------------- "paste the link of a sheet": read a Google Sheet (or an Excel file kept in Drive) ---------------- */
  function linkId(u) {
    u = String(u || '').trim();
    var m = u.match(/\/d\/([A-Za-z0-9_-]{20,})/) || u.match(/[?&]id=([A-Za-z0-9_-]{20,})/) || u.match(/^([A-Za-z0-9_-]{25,})$/);
    return m ? m[1] : '';
  }
  function gget(url, useKey, binary) {
    var o = useKey ? {} : { headers: { Authorization: 'Bearer ' + L.token } };
    if (useKey) url += (url.indexOf('?') < 0 ? '?' : '&') + 'key=' + encodeURIComponent(CFG.API_KEY);
    return fetch(url, o).then(function (r) {
      if (!r.ok) { var e = new Error('Google answered ' + r.status); e.status = r.status; throw e; }
      return binary ? r.arrayBuffer() : r.json();
    }, function () { throw new Error('No internet connection.'); });
  }
  function readById(id, useKey) {
    return gget(DRIVE + '/' + encodeURIComponent(id) + '?fields=id,name,mimeType&supportsAllDrives=true', useKey).then(function (f) {
      if (f.mimeType === 'application/vnd.google-apps.spreadsheet') {
        return gget(SHEETS + '/' + encodeURIComponent(id) + '?fields=sheets.properties(title,index,hidden)', useKey).then(function (meta) {
          var props = (meta.sheets || []).map(function (x) { return x.properties; }).sort(function (a, b) { return a.index - b.index; });
          var names = props.map(function (x) { return x.title; }), hidden = {};
          props.forEach(function (x) { if (x.hidden) hidden[x.title] = true; });
          var q = names.map(function (n) { return 'ranges=' + encodeURIComponent(a1(n)); }).join('&');
          return gget(SHEETS + '/' + encodeURIComponent(id) + '/values:batchGet?' + q + '&majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING', useKey).then(function (v) {
            var out = { title: f.name, names: names, sheets: {}, hidden: hidden, hiddenCount: Object.keys(hidden).length };
            names.forEach(function (n, i) {
              var rows = ((v.valueRanges || [])[i] || {}).values || [];
              var w = rows.reduce(function (a, r) { return Math.max(a, r.length); }, 0);
              out.sheets[n] = rows.map(function (r) { var o = []; for (var j = 0; j < w; j++) o.push(r[j] === undefined || r[j] === null ? '' : String(r[j]).trim()); return o; });
            });
            return out;
          });
        });
      }
      if (/spreadsheetml|ms-excel|csv|opendocument\.spreadsheet/.test(f.mimeType || '') || /\.(xlsx|xls|csv|ods)$/i.test(f.name || '')) {
        return gget(DRIVE + '/' + encodeURIComponent(id) + '?alt=media&supportsAllDrives=true', useKey, true).then(function (buf) { return { title: f.name, buffer: buf }; });
      }
      throw new Error('This link is not a spreadsheet (it is "' + (f.mimeType || 'unknown') + '"). Paste the link of a Google Sheet or an Excel / CSV file.');
    });
  }
  // any file kept in Drive (a picture for a certificate format, …): { title, mimeType, buffer }
  function readFileLink(url, kind) {
    var id = linkId(url);
    if (!id) return Promise.reject(new Error('This does not look like a Google Drive link. Use Share → Copy link.'));
    var get = function (useKey) {
      return gget(DRIVE + '/' + encodeURIComponent(id) + '?fields=id,name,mimeType&supportsAllDrives=true', useKey).then(function (f) {
        if (kind === 'image' && !/^image\//.test(f.mimeType || '')) throw new Error('This link is not a picture. Paste the link of a JPG or PNG file.');
        return gget(DRIVE + '/' + encodeURIComponent(id) + '?alt=media&supportsAllDrives=true', useKey, true).then(function (buf) { return { title: f.name, mimeType: f.mimeType, buffer: buf }; });
      });
    };
    var denied = function (e) { return e && (e.status === 403 || e.status === 404 || e.status === 401); };
    return ensureAuth().then(function () { return get(); }).catch(function (e) {
      if (!denied(e)) throw e;
      return get(true).catch(function () { return pickFile(id, 'Select this file and press Select', true).then(function () { return get(); }); });
    }).catch(function (e) {
      if (denied(e) || /No file was selected/.test(e.message)) throw new Error('This file could not be opened. Open it with the Gmail you signed in with, or set Share → "Anyone with the link", then paste the link again.');
      throw e;
    });
  }
  function readLink(url) {
    var id = linkId(url);
    if (!id) return Promise.reject(new Error('This does not look like a Google Sheet or Google Drive link. Copy the link from the address bar or from Share → Copy link.'));
    var denied = function (e) { return e && (e.status === 403 || e.status === 404 || e.status === 401); };
    return ensureAuth().then(function () { return readById(id); }).catch(function (e) {
      if (!denied(e)) throw e;
      // a sheet shared with "Anyone with the link" can be read straight away; otherwise Google asks once to allow this app to open it
      return readById(id, true).catch(function () {
        return pickFile(id, 'Select this sheet and press Select, so the website can read it', true).then(function () { return readById(id); });
      });
    }).catch(function (e) {
      if (denied(e) || /No file was selected/.test(e.message)) throw new Error('This sheet could not be opened. Open it with the Gmail you signed in with, or set Share → "Anyone with the link", then paste the link again.');
      throw e;
    });
  }

  function accessScreen(id) {
    return new Promise(function (resolve, reject) {
      var d = document.createElement('div');
      d.id = 'smsSignIn';
      d.innerHTML = '<div class="smsLand"><div class="smsSiCard"><div class="smsSiLogo" aria-hidden="true">' + (window.SMS_IC ? SMS_IC.file : '📄') + '</div><h2>One more step</h2>' +
        '<p>Google asks you to allow this app to open the school’s file once. Tap the button, choose the file shown (<b>SMS Data</b>, or <b>SMS Private</b> for the Head Master’s private details) and press <b>Select</b>.</p>' +
        '<button type="button" id="smsSiBtn">Allow access to the school file</button><p class="smsSiErr" id="smsSiErr" role="alert"></p>' +
        '<p class="smsSiNote"><a href="#" id="smsSiNo">Not now</a></p></div></div>';
      document.body.appendChild(d);
      d.querySelector('#smsSiNo').onclick = function (e) { e.preventDefault(); d.remove(); reject(new Error('cancel')); };
      d.querySelector('#smsSiBtn').onclick = function () {
        pickFile(id).then(function () { d.remove(); resolve(); }, function (e) { d.querySelector('#smsSiErr').textContent = e.message; });
      };
    });
  }

  /* ---------------- google.script.run for the existing screens ---------------- */
  function runner() {
    var ok = function () { }, bad = function () { };
    var o = {
      withSuccessHandler: function (f) { ok = f; return o; },
      withFailureHandler: function (f) { bad = f; return o; },
      api: function (action, payload) {
        var copy = JSON.parse(JSON.stringify(payload === undefined ? null : payload));
        ensureAuth().then(function () { return callApi(action, copy); }).then(function (r) { ok(JSON.parse(JSON.stringify(r))); }, function (e) { bad(e); });
      }
    };
    return o;
  }
  function callApi(action, payload) {
    return run('api', [action, payload]).then(function (r) {
      // a teacher's first visit: Google may need permission to open the shared school file
      var blocked = L.noAccess && r && (r.ok === false || (r.data && (r.data.state === 'noaccess')));
      if (blocked && CFG.API_KEY && !callApi.picking) {
        var id = L.noAccess; callApi.picking = true;
        return accessScreen(id).then(function () { callApi.picking = false; L.noAccess = null; return callApi(action, payload); },
          function () { callApi.picking = false; return r; });
      }
      if (action === 'boot' && r && r.ok && r.data && r.data.state === 'ok' && r.data.me && r.data.me.isHM) { setTimeout(weeklyIfDue, 4000); setTimeout(dailyIfDue, 9000); hmSignInNote(r.data); }
      return r;
    });
  }
  /* Once a day, beside the work, for the Head Master: the day's backup copy, and a Google "warning" on every sheet of
   * the school file, so that anyone who opens the file itself and starts to change it is told to use the site.
   * (A warning, not a lock: the site saves with each teacher's own Google access, so the file must stay editable.) */
  function dailyIfDue() {
    var day = new Date().toISOString().slice(0, 10);
    if (lsGet(lsKey('dailyLast')) === day) return;
    run('dailyBackupRun', []).then(function (r) {
      lsSet(lsKey('dailyLast'), day);
      if (r && r.dataId) warnSheets(r.dataId);
    }, function () { });
  }
  function warnSheets(id) {
    api('GET', SHEETS + '/' + encodeURIComponent(id) + '?fields=sheets(properties(sheetId,title),protectedRanges(protectedRangeId))').then(function (d) {
      var reqs = [];
      ((d && d.sheets) || []).forEach(function (s) {
        if (s.protectedRanges && s.protectedRanges.length) return;
        reqs.push({ addProtectedRange: { protectedRange: { range: { sheetId: s.properties.sheetId }, warningOnly: true,
          description: 'School Management System: change this data in the site, not here. Rows deleted here cannot be put back by the site.' } } });
      });
      if (reqs.length) return api('POST', SHEETS + '/' + encodeURIComponent(id) + ':batchUpdate', { requests: reqs });
    }).catch(function () { /* never in the way of the work */ });
  }
  function weeklyIfDue() {
    var t = triggers().filter(function (x) { return x.fn === 'weeklyBackupRun'; })[0]; if (!t) return;
    var last = Number(lsGet(lsKey('weeklyLast')) || 0);
    if (Date.now() - last < 7 * 86400000) return;
    run('weeklyBackupRun', []).then(function () { lsSet(lsKey('weeklyLast'), String(Date.now())); }, function () { });
  }
  window.SMS_RUN = runner;      // the screens call SMS_RUN().withSuccessHandler(…).api(action, payload), as google.script.run before

  /* Reports & Cards: build the data here, open the tool page in a new tab */
  window.SMS_openTool = function (id) {
    var w = window.open('', '_blank');
    if (w) { try { w.document.write('<p style="font:16px system-ui;padding:24px">Opening…</p>'); } catch (e) { } }
    ensureAuth().then(function () { return run('toolPage_', [id]); }).then(function (out) {
      var html = out && out.getContent ? out.getContent() : '';
      var m = html.match(/window\.SMS_TOOL=([\s\S]*?);<\/script>/);
      if (m) { lsSet('sms4:tool', m[1]); if (w) w.location.href = 'T_' + id + '.html'; else location.href = 'T_' + id + '.html'; }
      else if (w) { w.document.open(); w.document.write(html); w.document.close(); }
    }, function (e) { if (w) w.close(); if (typeof window.toast === 'function') window.toast(e.message, true); });
  };

  window.SMSG = { L: L, run: run, signedIn: signedIn, role: getRole, setRole: setRole, readLink: readLink, readFileLink: readFileLink, pickSchool: pickSchool,
    // the page says whether this Gmail is inside a school; nothing is kept for one that is not (removed from the staff list, stopped school)
    keepCopy: function (on) { L.copyOff = !on; if (!on) dropCopy(); },
    signOut: function () { dropCopy(); L.token = ''; L.exp = 0; L.files = {}; L.copied = ''; try { sessionStorage.removeItem('sms4tok'); } catch (e) { } },
    // a different Google account: forget this one so Google shows the account list
    switchAccount: function () {
      var t = L.token;
      L.token = ''; L.exp = 0; L.files = {}; L.email = '';
      try { sessionStorage.removeItem('sms4tok'); } catch (e) { }
      try { if (t && window.google && google.accounts && google.accounts.oauth2 && google.accounts.oauth2.revoke) google.accounts.oauth2.revoke(t, function () { }); } catch (e) { }
    } };

  /* styles for the sign-in card and the "Saved" note */
  var st = document.createElement('style');
  st.textContent = '#smsSignIn{position:fixed;inset:0;z-index:100000;background:linear-gradient(135deg,#1f5fbf 0%,#3b82f6 45%,#7c3aed 100%);overflow:auto;padding:16px}' +
    '.smsLand{min-height:100%;display:grid;place-items:center}' +
    '.smsSiCard{background:#fff;color:#18202a;border-radius:20px;max-width:460px;width:100%;padding:34px 26px;text-align:center;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Telugu",sans-serif;box-shadow:0 24px 70px rgba(0,0,0,.3)}' +
    '.smsSiCard h1{margin:6px 0 4px;font-size:clamp(26px,5vw,36px);color:#1f5fbf;line-height:1.15}.smsSiTag{font-weight:700;color:#18202a!important;margin-bottom:6px!important}' +
    '' +
    '.smsSiCard h2{margin:6px 0 8px;font-size:22px}.smsSiLogo{font-size:44px}.smsSiCard p{margin:0 0 16px;color:#5d6875}' +
    '#smsSiBtn{font:inherit;font-weight:700;display:inline-flex;align-items:center;gap:10px;border:1px solid #dadce0;border-radius:999px;padding:12px 24px;background:#fff;color:#1f1f1f;cursor:pointer;min-height:50px;box-shadow:0 2px 6px rgba(0,0,0,.12)}#smsSiBtn:hover{background:#f6f9fe}#smsSiBtn:disabled{opacity:.6}' +
    '.smsSiAsk{font-weight:600;color:#18202a!important;margin:18px 0 12px!important}.smsSiWho{display:grid;gap:10px;max-width:420px;margin:0 auto}' +
    '.smsSiOpt{font:inherit;display:flex;align-items:center;gap:14px;width:100%;text-align:left;border:1px solid #d2d2d7;border-radius:14px;padding:14px 16px;min-height:68px;background:#fff;color:#18202a;cursor:pointer}' +
    '.smsSiOpt:hover{border-color:#8e8e93}.smsSiOpt:disabled{opacity:.55;cursor:default}.smsSiOptIc{flex:none;width:40px;height:40px;border-radius:10px;border:1px solid #e3e3e8;display:grid;place-items:center}' +
    '.smsSiOptTx{flex:1;min-width:0;display:block}.smsSiOptTx b{display:block;font-weight:600;font-size:17px}.smsSiOptTx small{display:block;font-size:13px;line-height:1.4;color:#5d6875;margin-top:2px}.smsSiOptG{flex:none;display:grid}' +
    '.smsSiErr{color:#b3261e!important;min-height:1em;margin-top:12px!important}.smsSiNote{font-size:13px;margin:0 0 6px!important}' +
    '#smsSaved{position:fixed;left:50%;bottom:18px;transform:translate(-50%,20px);background:#1d7a3e;color:#fff;border-radius:999px;padding:8px 16px;font:600 14px system-ui,sans-serif;opacity:0;transition:.25s;z-index:99999;pointer-events:none}' +
    '#smsSaved.on{opacity:1;transform:translate(-50%,0)}';
  (document.head || document.documentElement).appendChild(st);
})();
