#!/usr/bin/env python3
"""Turns the Smart School AI Tools pages into Apps Script pages for the School Management System.
The tools themselves are unchanged; only their file links are made self-contained and the
shared marks file comes from the SMS (embedded by the server) instead of the home-page upload.
Output: ../app/T_rc.html, T_dpc.html, T_sa.html, T_rs.html, T_cd.html, T_sd.html, T_at.html
"""
import os, re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'app')
CDN = {
    'xlsx': 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
    'jszip': 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    'html2pdf': 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js',
}
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Anek+Telugu:wght@400;500;600;700&family=Baloo+2:wght@600;700;800'
         '&family=Baloo+Tammudu+2:wght@600;700;800&family=Hind:wght@400;500;600;700&family=Hind+Guntur:wght@400;500;600;700'
         '&family=Noto+Sans:wght@400;600;700;800&family=Noto+Sans+Telugu:wght@400;600;700;800&display=swap">')
PUBLIC_DPC = 'https://smartschoolaitools.netlify.app/progress-card.html'
TOOLS = {
    'rc': ('report-card.html', 'Report Cards'),
    'dpc': ('progress-card.html', 'Digital Progress Cards'),
    'sa': ('subject-analysis.html', 'Subject Analysis'),
    'rs': ('rank-sheets.html', 'Rank List & Grading Abstract'),
    'cd': ('class-dashboard.html', 'Class Dashboard'),
    'sd': ('school-dashboard.html', 'School Dashboard'),
    'at': ('attendance-tracker.html', 'Attendance Tracker'),
}

def read(n):
    with open(os.path.join(HERE, n), encoding='utf-8') as f:
        return f.read()

def js(n):
    s = read(n)
    s = s.replace("'vendor/xlsx.full.min.js'", "'" + CDN['xlsx'] + "'")
    s = s.replace("'vendor/html2pdf.bundle.min.js'", "'" + CDN['html2pdf'] + "'")
    old = "if (/(report-card|progress-card|rank-sheets|subject-analysis)\\.html/.test(location.pathname) && !/[#&?]d=/.test(location.hash + '&' + location.search)) {\n        const go"
    if n == 'ssat-sheet.js':
        assert old in s, 'pdf preload line changed'
        s = s.replace(old, "if (window.SMS_PRELOAD_PDF) {\n        const go")
    assert '</script' not in s.lower()
    return s

# runs first, in <head>: school details for the tools + the marks file built from SMS data
HEAD = r"""<script>
/* School Management System → tools: the marks workbook is made here from the school's own data. */
(function () {
  // the whole website is in English: report cards and analyses too
  try { localStorage.setItem('ssat_rlang', 'en'); localStorage.setItem('ssat_lang', 'en'); } catch (e) {}
  window.__RL = 'en';
  var T = window.SMS_TOOL || { tabs: [] };
  try {
    if (T.school) { localStorage.setItem('ssat_school', T.school); localStorage.setItem('school', T.school); }
    if (T.address) localStorage.setItem('ssat_addr', T.address);
  } catch (e) {}
  var ready = new Promise(function (res, rej) {
    function go() {
      try {
        if (!T.tabs || !T.tabs.length) { res(null); return; }
        var wb = XLSX.utils.book_new();
        T.tabs.forEach(function (t) { XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(t.aoa), t.name); });
        var buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        res({ buf: buf, name: 'SMS_marks_' + (T.year || '') + '.xlsx' });
      } catch (e) { rej(e); }
    }
    if (window.XLSX) go();
    else {
      var s = document.createElement('script'); s.src = '__XLSX__';
      s.onload = go; s.onerror = function () { rej(new Error('The Excel library did not load. Check the internet and reload.')); };
      document.head.appendChild(s);
    }
  });
  window.SMS_READY = ready;
  window.SMS_PRELOAD_PDF = /^(rc|dpc|rs|sa)$/.test(T.tool || '');
  window.smsGet = function (key) { return key === 'marks' ? ready.catch(function () { return null; }) : Promise.resolve(null); };
})();
</script>"""

# runs last: top bar back to the SMS, school name into the tool, load the marks file
TAIL = r"""<script>
(function () {
  var T = window.SMS_TOOL || { tabs: [] }, tool = '__TOOL__';
  var css = document.createElement('style');
  css.textContent = '.ssat-home{display:block;background:#1f5fbf;color:#fff!important;font:600 14.5px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:11px 16px;text-decoration:none!important;position:relative;z-index:50}' +
    '.ssat-one #setup>.panel:first-child,.ssat-one #setp,.ssat-one #dz,.ssat-one #file,.ssat-one #dz~div:not(#err):not(#ok),.ssat-one .lsw{display:none!important}' +
    '.ssat-one #setup #ok{font-weight:700;color:#2E7D32}.ssat-flash{outline:3px solid #EE8A2E!important;outline-offset:3px;border-radius:6px}#allW[hidden]{display:none!important}' +
    'a.home[href]{display:none!important}' +   /* the old site's own Home bar: the bar above replaces it */
    '@media print{.ssat-home{display:none!important}}';
  document.head.appendChild(css);
  var bar = document.createElement('a');
  bar.className = 'ssat-home'; bar.target = '_top'; bar.href = T.appUrl || '#';
  bar.textContent = '← ' + (T.school || 'School Management System') + ' · ' + (T.title || '');
  document.body.insertBefore(bar, document.body.firstChild);
  // links to other pages of the old site → pages of this app
  Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (a) {
    var h = a.getAttribute('href');
    if (/^index\.html/.test(h)) { a.href = T.appUrl || '#'; a.target = '_top'; }
    if (/^attendance-tracker\.html/.test(h)) { a.href = (T.appUrl || '') + '?tool=at'; a.target = '_top'; }
  });
  function setVal(sel, v) {
    var el = document.querySelector(sel); if (!el || !v) return;
    el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // English only: choose English and hide the Telugu / English switches
  var lsel = document.getElementById('lang');
  if (lsel && lsel.tagName === 'SELECT') { lsel.value = 'en'; lsel.dispatchEvent(new Event('change', { bubbles: true })); var lw = lsel.closest('label') || lsel.parentNode; if (lw) lw.style.display = 'none'; }
  var enBtn = document.querySelector('[data-l="en"]'); if (enBtn) enBtn.click();
  Array.prototype.forEach.call(document.querySelectorAll('.lsw, #lsw'), function (x) { x.style.display = 'none'; });
  if (tool === 'rc' || tool === 'dpc') setVal('#school', T.school);
  if (tool === 'sa') { setVal('#sch', T.school); setVal('#adr', T.address); }
  var one = tool === 'rc' || tool === 'dpc' || tool === 'sa';
  if (one) document.documentElement.classList.add('ssat-one');
  if (!T.tabs || !T.tabs.length) {
    var e0 = document.getElementById('err') || document.getElementById('need');
    if (e0) { e0.hidden = false; e0.style.display = 'block'; e0.textContent = T.message || 'No marks yet for your classes. Enter marks in the School Management System first.'; }
    return;
  }
  if (!one) return;   // dashboards and rank sheets read the file themselves (smsGet)
  window.SMS_READY.then(function (rec) {
    if (!rec || typeof window.loadFile !== 'function') return;
    return Promise.resolve(window.loadFile(new File([rec.buf], rec.name)));
  }).catch(function (err) {
    var e1 = document.getElementById('err'); if (e1) { e1.textContent = String(err && err.message || err); e1.style.display = 'block'; }
  });
})();
</script>"""

def build(tool, fname, title):
    s = read(fname)
    # data placeholder + early script right after <head>
    s = s.replace('font-weight:800">బడి పిలుస్తోంది</a>', 'font-weight:800">Badi Pilusthondhi</a>')   # English only
    s = s.replace('<head>', '<head>\n<!--SMS_TOOL_DATA-->\n' + HEAD.replace('__XLSX__', CDN['xlsx']), 1)
    assert '<!--SMS_TOOL_DATA-->' in s, fname
    s = re.sub(r'<link rel="manifest"[^>]*>', '', s)
    s = s.replace("if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));", '')
    assert 'serviceWorker' not in s, fname
    s = re.sub(r'<link rel="(icon|apple-touch-icon)"[^>]*>', '', s)
    s = s.replace('<link rel="stylesheet" href="fonts/fonts.css">', FONTS)
    s = s.replace('<script src="vendor/jszip.min.js"></script>', '<script src="' + CDN['jszip'] + '"></script>')
    s = s.replace('<script src="ssat-sheet.js"></script>', '<script>\n' + js('ssat-sheet.js') + '\n</script>')
    s = s.replace('<script src="ssat-en.js"></script>', '<script>\n' + js('ssat-en.js') + '\n</script>')
    s = s.replace('<script src="dash-lib.js"></script>', '<script>\n' + js('dash-lib.js') + '\n</script>')
    tail = TAIL.replace('__TOOL__', tool)
    s, n = re.subn(r'<script src="bridge\.js"[^>]*>\s*</script>', lambda m: tail, s)
    if not n:
        s = s.replace('</body>', tail + '\n</body>', 1)
    # the marks file comes from the SMS, not from the browser storage of the old home page
    s = s.replace('function idbGet(', 'function __oldIdbGet(')
    s = re.sub(r'(?<![\w.])idbGet\(', 'smsGet(', s)
    # QR / "Speak with card" links for parents must open the public page (no Google login there)
    s = re.sub(r"const PURL=/\^https\?:\$/\.test\(location\.protocol\)[^;]*;", "const PURL='" + PUBLIC_DPC + "';", s)
    left = [x for x in re.findall(r'(?:src|href)="([^"]+)"', s) if '${' not in x and '+' not in x and not re.match(r'(https?:|#|data:|mailto:|javascript:|index\.html|attendance-tracker\.html)', x)]
    assert not left, (fname, left[:5])
    assert '<?' not in s and '?>' not in s, fname
    if tool in ('rc', 'dpc'):
        assert PUBLIC_DPC in s, 'PURL not replaced in ' + fname
    if tool in ('rs', 'cd', 'sd', 'at'):
        assert 'smsGet(' in s, fname
    out = os.path.join(OUT, 'T_' + tool + '.html')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(s)
    return out, len(s)

if __name__ == '__main__':
    for t, (f, ti) in TOOLS.items():
        o, n = build(t, f, ti)
        print(t, os.path.basename(o), n)
