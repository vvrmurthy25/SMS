/* School Management System – motion (look only; no school logic here).
 *
 * Rules this file keeps, so that movement never costs speed:
 *   - only "transform" and "opacity" are animated (the browser moves these without redrawing the page);
 *   - nothing runs while a list is scrolled or typed in; everything here answers one click or one screen change;
 *   - with "reduce motion" switched on in the device, none of it runs;
 *   - the three.js picture (sms-scene.js) is fetched when the page is idle, runs only on the sign-in page, the opening
 *     screen and the Dashboard's top band, and rests on every other screen and when it is scrolled out of view.
 */
(function () {
  'use strict';
  var calm = false;
  try { calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { }
  function $(id) { return document.getElementById(id); }

  /* ---------- 1. the moving picture (three.js) ---------- */
  var sceneAsked = false, SCENE_V = 3;
  // weak phones and laptops, and people on data saver, never fetch it (the same test is repeated inside the scene)
  function strong() {
    try {
      var c = navigator.connection;
      if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return false;
      if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4) return false;
      if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
      return !!window.WebGLRenderingContext;
    } catch (e) { return false; }
  }
  // Where the picture lives, in order: the Google sign-in card and the first-time / problem pages (dark dots on light),
  // the opening screen and the first-time welcome (only if it is already running), then the Dashboard's top band (light dots on blue).
  function firstPages() { return $('smsSignIn') || (document.body.classList.contains('pre') && document.querySelector('#main .welcome') ? $('layout') : null); }
  function bootHost() { var b = $('smsBoot'); return b && !b.classList.contains('out') ? b : null; }
  function heroHost() { return document.body.className.indexOf('in') === 0 && window.S && window.S.screen === 'home' ? $('homeHero') : null; }
  function sceneSync() {
    var sc = window.SMS_SCENE, first = firstPages(), hero = first ? null : heroHost();
    if (sc && (typeof sc.alive !== 'function' || typeof sc.park !== 'function')) sc = null;     // an older copy of the picture: not used
    var host = first || (sc && sc.alive() ? (bootHost() || $('smsSplash')) : null) || hero;
    if (hero) hero.classList.toggle('live', !!(sc && sc.alive() && host === hero));
    if (!host) { if (sc) sc.park(); return; }
    if (calm || !strong()) return;
    var name = host === hero ? 'hero' : 'page';
    if (sc) { if (sc.alive()) sc.move(host, name); else sc.start(host, name); if (hero) hero.classList.toggle('live', sc.alive() && host === hero); return; }
    if (sceneAsked) return;
    sceneAsked = true;
    var load = function () {
      var s = document.createElement('script');
      // the number changes whenever sms-scene.js changes: browsers keep that file for 7 days, and an older copy must never be used with this script
      s.src = 'sms-scene.js?v=' + SCENE_V; s.async = true;
      s.onload = function () { sceneSync(); };
      s.onerror = function () { };                                 // no moving picture is fine: the band keeps its still pattern
      document.head.appendChild(s);
    };
    // fetched when the page has nothing else to do, so it never competes with the school's own data
    if (window.requestIdleCallback) requestIdleCallback(load, { timeout: first ? 1500 : 3000 }); else setTimeout(load, first ? 400 : 1200);
  }
  if (window.MutationObserver) {
    new MutationObserver(sceneSync).observe(document.body, { childList: true, attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'complete') sceneSync(); else window.addEventListener('load', sceneSync);
  (function () { var m = $('main'); if (m && window.MutationObserver) new MutationObserver(sceneSync).observe(m, { childList: true }); })();

  // the rest is skipped with "reduce motion" on, and on weak devices, where every bit of the processor should go to the work itself
  if (calm || !strong()) { document.documentElement.classList.add('smsCalm'); return; }

  /* ---------- 2. a soft ring where a button is pressed ---------- */
  document.addEventListener('pointerdown', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('.btn, nav a, .mhTabs a, .navMe') : null;
    if (!t || t.disabled) return;
    var r = t.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    var s = document.createElement('span');
    s.className = 'smsRp';
    s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (ev.clientX - r.left - d / 2) + 'px;top:' + (ev.clientY - r.top - d / 2) + 'px';
    t.appendChild(s);
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 520);
  }, { passive: true });

  /* ---------- 2b. a module tile leans toward the mouse pointer, and a light follows it (mouse only, one tile at a time) ---------- */
  var tile = null, box = null, mx = 0, my = 0, tRaf = 0;
  function lean() {
    tRaf = 0;
    if (!tile || !box) return;
    var x = Math.min(1, Math.max(0, (mx - box.left) / box.width)), y = Math.min(1, Math.max(0, (my - box.top) / box.height));
    tile.style.setProperty('--rx', ((0.5 - y) * 9).toFixed(2) + 'deg');
    tile.style.setProperty('--ry', ((x - 0.5) * 11).toFixed(2) + 'deg');
    tile.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    tile.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  }
  function rest(t) { t.style.removeProperty('--rx'); t.style.removeProperty('--ry'); }
  document.addEventListener('pointermove', function (ev) {
    if (ev.pointerType && ev.pointerType !== 'mouse') return;
    var t = ev.target && ev.target.closest ? ev.target.closest('.modTile') : null;
    if (t && t.classList.contains('off')) t = null;
    if (t !== tile) { if (tile) rest(tile); tile = t; box = t ? t.getBoundingClientRect() : null; }
    if (!t) return;
    mx = ev.clientX; my = ev.clientY;
    if (!tRaf) tRaf = requestAnimationFrame(lean);
  }, { passive: true });
  document.addEventListener('pointerleave', function () { if (tile) { rest(tile); tile = null; } }, true);
  window.addEventListener('scroll', function () { if (tile) { rest(tile); tile = null; } }, { passive: true });

  /* ---------- 3. one entrance when a different screen opens: the dashboard tiles arrive in order, numbers count up ---------- */
  var lastScreen = null;
  function countUp(el) {
    var txt = el.textContent.trim();
    if (!/^\d{1,6}$/.test(txt)) return;
    var end = Number(txt), t0 = 0, dur = 520;
    if (end < 2) return;
    function step(now) {
      if (!t0) t0 = now;
      var k = Math.min(1, (now - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - k, 3)));
      if (!el.isConnected) return;
      el.textContent = String(v);
      if (k < 1) requestAnimationFrame(step); else el.textContent = txt;
    }
    el.textContent = '0';
    requestAnimationFrame(step);
  }
  function onRender() {
    var S = window.S, main = $('main');
    if (!S || !main || document.body.className.indexOf('in') < 0) { lastScreen = null; return; }
    if (S.screen === lastScreen) return;                 // the same screen drawn again (a filter, a save): no replay
    lastScreen = S.screen;
    // the tiles of the Dashboard (and of Reports & Cards) arrive in order; other screens simply appear, so nothing waits on motion
    var tiles = main.querySelectorAll('.modGrid .modTile, .toolgrid .toolcard');
    main.classList.toggle('smsIn', tiles.length > 0);
    for (var i = 0; i < tiles.length && i < 24; i++) tiles[i].style.setProperty('--i', i);
    var nums = main.querySelectorAll('.stat b');
    for (var j = 0; j < nums.length && j < 8; j++) countUp(nums[j]);
  }
  function watch() {
    var main = $('main');
    if (!main || !window.MutationObserver) return;
    new MutationObserver(onRender).observe(main, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
