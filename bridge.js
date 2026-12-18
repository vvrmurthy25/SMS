/* Smart School AI Tools: connects each tool page to the home page (index.html).
   The tool itself is unchanged; this only passes in the shared Excel file and school details. */
(function () {
  var script = document.currentScript;
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) { addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); }); }
  var tool = (script && script.getAttribute('data-tool')) || '';

  // Parent opening a progress card link: show the card only, nothing else.
  if (/[#&?]d=/.test(location.hash + '&' + location.search)) return;

  var q = new URLSearchParams(location.search);
  var fromHub = q.get('from') === 'hub';

  // Small "back to home" bar at the top (hidden when printing).
  var css = document.createElement('style');
  css.textContent = '.ssat-home{display:block;background:#2E6B3F;color:#fff!important;font:600 14.5px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:11px 16px;padding-top:calc(11px + env(safe-area-inset-top,0px));text-decoration:none!important;position:relative;z-index:50}' +
    '.ssat-home:hover{background:#245632}' +
    '.ssat-one #setup>.panel:first-child,.ssat-one #setp,.ssat-one #dz,.ssat-one #file,.ssat-one #dz~div:not(#err):not(#ok),.ssat-one .lsw{display:none!important}' +
    '.ssat-one #setup #ok{font-weight:700;color:#2E7D32}.ssat-one #err a{font-weight:700}.ssat-flash{outline:3px solid #EE8A2E!important;outline-offset:3px;border-radius:6px}' +
    '@media print{.ssat-home{display:none!important}}';
  document.head.appendChild(css);
  var bar = document.createElement('a');
  bar.href = 'index.html';
  bar.className = 'ssat-home';
  bar.textContent = '\u2190 Smart School AI Tools (Home)';
  document.body.insertBefore(bar, document.body.firstChild);

  var one = tool === 'rc' || tool === 'dpc' || tool === 'sa';
  if (one) {
    // One upload on the home page serves every tool: hide this page's own upload and language controls.
    document.documentElement.classList.add('ssat-one');
    if (tool === 'sa') {
      var dz = document.getElementById('dz'), box = dz && dz.closest('section');
      var h = box && box.querySelector('h2');
      if (h) h.innerHTML = '<i>2</i>Marks sheet';
    }
  }
  if (tool === 'sa') {
    var hc = document.createElement('style');
    hc.textContent = '#allW[hidden]{display:none!important}';
    document.head.appendChild(hc);
  }
  if (!fromHub && !one) return;

  function ls(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function setVal(sel, v) {
    var el = document.querySelector(sel);
    if (!el || !v) return;
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function idbGet(key) {
    return new Promise(function (res) {
      try {
        var r = indexedDB.open('ssat', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('files'); };
        r.onsuccess = function () {
          try {
            var g = r.result.transaction('files', 'readonly').objectStore('files').get(key);
            g.onsuccess = function () { res(g.result || null); };
            g.onerror = function () { res(null); };
          } catch (e) { res(null); }
        };
        r.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function show(sel, click) {
    var el = document.querySelector(sel);
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    el.classList.add('ssat-flash');
    setTimeout(function () { el.classList.remove('ssat-flash'); }, 2500);
    if (click) setTimeout(function () { el.click(); }, 700);
  }

  // School details typed on the home page
  var name = ls('ssat_school'), addr = ls('ssat_addr');
  if (tool === 'rc' || tool === 'dpc') setVal('#school', name);
  if (tool === 'sa') { setVal('#sch', name); setVal('#adr', addr); }
  if (tool === 'sub') { setVal('#schoolName', name); setVal('#schoolAddr', addr); }

  // Substitute timetable: pass in a newly uploaded timetable
  if (tool === 'sub') {
    if (q.get('tt') !== '1') return;
    idbGet('tt').then(function (rec) {
      if (!rec) return;
      var inp = document.getElementById('xlsFile');
      try {
        var dt = new DataTransfer();
        dt.items.add(new File([rec.buf], rec.name));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (e) {}
    });
    return;
  }

  // Report cards, progress cards, subject analysis: load the shared marks file
  idbGet('marks').then(function (rec) {
    if (typeof window.loadFile !== 'function') return;
    if (!rec) {
      var e = document.getElementById('err');
      if (e) { e.innerHTML = 'No marks sheet yet. <a href="index.html">Upload it on the Home page</a>, then open this tool again.'; e.style.display = 'block'; }
      return;
    }
    Promise.resolve(window.loadFile(new File([rec.buf], rec.name))).then(function () {
      setTimeout(function () {
        var go = q.get('go'), ok = document.getElementById('ok');
        if ((tool === 'rc' || tool === 'dpc') && ok && ok.textContent && typeof RL === 'function')
          ok.textContent += RL() === 'en' ? ' · Cards in English' : ' · Cards in Telugu (తెలుగు)';
        if (tool === 'rc' && go === 'pdf') show('#bd', true);
        else if (tool === 'rc' && go === 'print') show('#bp', true);
        else if (tool === 'dpc') show('#dgP', false);
        else if (tool === 'sa') show('#subs', false);
      }, 500);
    });
  });
})();
