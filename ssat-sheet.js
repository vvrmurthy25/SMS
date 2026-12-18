/* Smart School AI Tools — shared marks-sheet reader.
   Reads the class-wise model sheets (Classes 1-5, 6-7, 8-9, 10) and older sheets.
   Returns {stu, ex, meta} in the format every tool already uses. */
(function () {
  const cl = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const isN = v => typeof v === 'number';
  function mk(v) { if (typeof v === 'number') return v; const t = cl(v); if (/^(ab|a|absent)$/i.test(t)) return 'AB'; return t !== '' && !isNaN(t) ? +t : '-'; }
  const gr = v => cl(v).toUpperCase() || '-';
  const MON = /^(jan|feb|mar(?!k)|apr|may|jun|jul|aug|sep|oct|nov|dec|జన|ఫిబ్ర|మార్చి|ఏప్రి|మే|జూన్|జూలై|జులై|ఆగ|సెప్టె|అక్టో|నవం|డిసెం)/i;
  const NOSUB = /^(grade|grades|grd|gr|gpa|%|percent(age)?|గ్రేడ్|గ్రేడు)\.?$/i;
  // helper / combined columns that are NOT subjects
  const SKIP = /^(fails?|key|ukey|failed\s*subjects?|att\s*%)$|ps\s*\+\s*bs|\(ps\s*\+\s*bs\)/i;
  const SORD = [/tel|తెలుగు/i, /hin|హిందీ/i, /eng|ఇంగ్లీ|ఆంగ్ల/i, /mat|గణిత|లెక్క/i, /phy|^p\.?\s?s\b|భౌతిక/i, /bio|^b\.?\s?s\b|^n\.?\s?s\b|జీవ/i, /^g\.?\s?s\b|gen\.?\s*sci/i, /evs|environ/i, /soc|^s\.?\s?s\b|సాంఘిక/i, /sci|సైన్స్/i];
  const sord = n => { const i = SORD.findIndex(r => r.test(String(n).trim())); return i < 0 ? 99 : i; };
  const wdOf = v => { const m = cl(v).match(/(\d+)/); const n = m ? +m[1] : 0; return n > 0 && n <= 31 ? n : 0; };
  const monName = v => cl(v).replace(/[\s\-:(\/]*\d+.*$/, '').replace(/[\s\-:(]+$/, '') || cl(v);
  const maxOf = t => { const m = cl(t).match(/\(\s*\/\s*(\d+)/); return m ? +m[1] : 0; };
  const subName = t => { let s = cl(t); for (let i = 0; i < 3; i++) s = s.replace(/\s*\([^)]*\)\s*$/, ''); return s.trim() || cl(t); };

  function parse(rows) {
    const h = rows.findIndex(r => r && r.some(c => /student\s*name/i.test(cl(c))));
    if (h < 0) throw new Error('Required column "STUDENT NAME" was not found. Check that the header rows are intact.');
    const r0 = rows[h], r1 = rows[h + 1] || [];
    const col = re => r0.findIndex(c => re.test(cl(c)));
    const cN = col(/student\s*name/i), cK = col(/^(class|cls|std|standard|తరగతి)\.?$/i), cS = col(/^(section|sec)\.?$/i), cC = cK >= 0 ? cS : col(/section|class/i), cR = col(/^s\.?\s*no|roll/i), cF = col(/father/i), cG = col(/gender|sex/i),
      cA = (re => { let i = col(re); if (i < 0) i = r1.findIndex(c => re.test(cl(c))); return i; })(/child\s*[_\-.]?\s*(id|info|no)|childid|apaa?r|అపార|చైల్డ్|student\s*id|^pen(\s*no)?$|^uid/i),
      cP = col(/phone|mobile|cell|whats|ఫోన్/i), cD = col(/^dob|date\s*of\s*birth/i);
    const isData = r => r && cl(r[cN]) !== '' && !/student\s*name/i.test(cl(r[cN])) && (cR < 0 || cl(r[cR]) !== '' && !isNaN(cl(r[cR])));
    const hd = isData(rows[h + 2]) ? 2 : 3, r2 = hd === 3 ? (rows[h + 2] || []) : [];
    // model sheets: one row with each month's working days, typed once for all students
    const wdRow = rows.slice(h + 1, h + 5).find(r => r && r.some(c => /working\s*days/i.test(cl(c)))) || [];
    const W = Math.max(r0.length, r1.length, r2.length);
    const b0 = Math.max(cN, cF, cG, col(/mother/i)), base = Math.max(b0, ...[cA, cP, cD, cC, cK].filter(x => x > b0 && x <= b0 + 5));
    const AC = new Set(), am = []; [cA, cP, cD, cC, cK, cG].forEach(x => { if (x >= 0) AC.add(x); }); let atT = -1, atW = 0, atS = -1;
    for (let i = base + 1; i < W; i++) {
      const a0 = cl(r0[i]), a1 = cl(r1[i]);
      if (/attend|హాజరు/i.test(a0)) { atS = i; atW = atW || wdOf(a0.replace(/attend\S*/i, '')); }
      const lab = MON.test(a1) ? a1 : MON.test(a0) ? a0 : ''; if (!lab) continue;
      const wd = wdOf(lab) || wdOf(wdRow[i]) || (lab === a0 ? wdOf(r1[i]) || wdOf(r2[i]) : wdOf(r2[i]));
      am.push({ m: monName(lab), j: i, wd }); AC.add(i);
    }
    if (am.length) {
      const last = am[am.length - 1].j, first = am[0].j;
      for (let i = last + 1; i <= Math.min(last + 3, W - 1); i++) {
        const t = cl(r1[i]) + ' ' + cl(r0[i]);
        if (/total|మొత్తం/i.test(t) && atT < 0) { atT = i; atW = atW || wdOf(wdRow[i]) || wdOf(r2[i]) || wdOf(cl(r1[i]).replace(/total/i, '')); }
        if (/total|మొత్తం|att\s*%|%/i.test(t)) AC.add(i);
      }
      if (atS >= 0 && atS < first) for (let i = atS; i < first; i++) AC.add(i);
    }
    const st = [];
    for (let i = base + 1; i < W; i++) if (cl(r0[i]) && !AC.has(i)) st.push(i);
    const ex = []; let att = am.length ? { ms: am, tc: atT, tw: atW } : null;
    st.forEach((s, k) => {
      let e = st[k + 1] || W; for (let j = s; j < e; j++) if (AC.has(j)) { e = j; break; }
      const lab = cl(r0[s]);
      if (/attend|హాజరు/i.test(lab) && !att) {
        const ms = []; let tc = -1, tw = wdOf(lab.replace(/attend\S*/i, ''));
        for (let j = s; j < e; j++) { const t = cl(r1[j]); if (/total/i.test(t)) { tc = j; tw = tw || wdOf(t.replace(/total/i, '')); } else if (t) ms.push({ m: monName(t), j, wd: wdOf(t) || wdOf(r2[j]) }); }
        att = { ms, tc, tw }; return;
      }
      if (/attend|హాజరు/i.test(lab)) return;
      const b = { k: (lab.match(/\(([^)]+)\)\s*$/) || lab.match(/\(([^)]+)\)/) || [0, lab])[1].trim().toUpperCase().replace(/\s*EXAM(INATION)?S?$/, '') || lab.toUpperCase(), name: lab.replace(/\s*\([^)]*\)\s*$/, ''), subs: [], tc: -1, rc: -1, sc: -1, tmax: 0 };
      for (let j = s; j < e; j++) {
        const t = cl(r1[j]); if (!t) continue;
        if (SKIP.test(t)) continue;
        if (/^total/i.test(t)) { b.tc = j; b.tmax = maxOf(t); }
        else if (/result/i.test(t)) b.sc = j;
        else if (/rank/i.test(t)) b.rc = j;
        else if (!NOSUB.test(t)) b.subs.push({ n: subName(t), j, mx: maxOf(t) });
      }
      b.subs.sort((x, y) => sord(x.n) - sord(y.n) || x.j - y.j);
      if (b.subs.length) { b.fa = /^F/i.test(b.k); ex.push(b); }
    });
    if (!ex.length) throw new Error('No exam columns found. Exam names (e.g. FA-1, SA-1) must be in the first header row above the subject names.');
    const gv = v => { const g = gr(v); return /^([A-E][12+]?|AB|F)$/.test(g) ? g : '-'; };
    const stu = [];
    for (const r of rows.slice(h + hd)) {
      if (!r || !cl(r[cN])) continue; if (cR >= 0 && (cl(r[cR]) === '' || isNaN(cl(r[cR])))) continue;
      const k0 = cK >= 0 ? cl(r[cK]).replace(/^class\s*/i, '') : '', s0 = cC >= 0 ? cl(r[cC]) : '';
      const s = { name: cl(r[cN]), c: k0, cls: cK >= 0 ? (k0 ? k0 + (s0 ? '-' + s0 : '') : s0) : s0, sec: s0, roll: cR >= 0 ? cl(r[cR]) : '', father: cF >= 0 ? cl(r[cF]) : '', apaar: cA >= 0 ? cl(r[cA]) : '',
        ph: cP >= 0 ? cl(r[cP]).replace(/\D/g, '') : '', gen: cG >= 0 ? cl(r[cG]).toUpperCase().charAt(0) : '', dob: cD >= 0 ? cl(r[cD]) : '', ex: {} };
      ex.forEach(b => {
        let subs = b.subs.map(x => ({ n: x.n, m: mk(r[x.j]), g: gv(r[x.j + 1]), mx: x.mx }));
        if (!subs.some(x => x.m === 'AB' || isN(x.m) && x.m > 0)) return;
        subs = subs.filter(x => x.m !== '-' || x.g !== '-');           // e.g. EVS left blank for Classes 1 & 2
        // AB in a subject = fail in that subject (D2 / C); grade column already says so
        let tm = b.tc >= 0 ? mk(r[b.tc]) : '-';
        if (!isN(tm)) { const v = subs.filter(x => isN(x.m)); tm = v.length ? v.reduce((a, x) => a + x.m, 0) : subs.every(x => x.m === 'AB') ? 'AB' : '-'; }
        const tmax = subs.reduce((a, x) => a + (x.mx || 0), 0) || b.tmax;
        s.ex[b.k] = { subs, tm, tmax, tg: b.tc >= 0 ? gv(r[b.tc + 1]) : '-', res: b.sc >= 0 ? cl(r[b.sc]).toUpperCase().replace(/^OK$/, '') : '', rk: b.rc >= 0 ? mk(r[b.rc]) : '-' };
      });
      if (att) {
        const ms = att.ms.map(x => ({ m: x.m, wd: x.wd, at: mk(r[x.j]) })).filter(x => isN(x.at));
        if (ms.length) { const ta = ms.reduce((a, x) => a + x.at, 0), sw = ms.reduce((a, x) => a + x.wd, 0); s.att = { ms, ta, tw: sw || att.tw || 0 }; }
        else if (att.tc >= 0 && isN(mk(r[att.tc]))) s.att = { ms: [], ta: mk(r[att.tc]), tw: att.tw || 0 };
      }
      stu.push(s);
    }
    if (!stu.length) throw new Error('No student rows found below the header.');
    const same = (a, o) => cK < 0 || a.c === o.c;
    if (cK >= 0) stu.forEach(s => { s.cn = stu.filter(o => o.c === s.c).length; });
    ex.forEach(b => { stu.forEach(s => { const e = s.ex[b.k]; if (e && !isN(e.rk) && isN(e.tm)) e.rk = 1 + stu.filter(o => same(s, o) && o.ex[b.k] && isN(o.ex[b.k].tm) && o.ex[b.k].tm > e.tm).length; }); });
    const exU = ex.filter(b => stu.some(s => s.ex[b.k]));
    const anyG = stu.flatMap(s => Object.values(s.ex).flatMap(e => e.subs.map(x => x.g)));
    const scale = anyG.some(g => /\+/.test(g)) || exU.some(b => b.subs.some(x => /evs/i.test(x.n))) ? 'P' : 'HS';
    window.SSAT_SCALE = scale;
    const classes = cK >= 0 ? [...new Set(stu.map(s => s.c))].sort((a, b) => (parseFloat(a) || 99) - (parseFloat(b) || 99) || String(a).localeCompare(b)) : [];
    return { stu, ex: exU, meta: { scale, model: exU.some(b => b.subs.some(x => x.mx)), hasCls: cK >= 0, classes } };
  }

  // Whole workbook: prefer the DATA tab; class number comes from the RANK LIST tab (cell I1)
  // One-file school sheet: a tab per class ("Class 6" …). Each tab is parsed on its own and merged.
  const EXO = ['FA-1', 'FA-2', 'SA-1', 'FA-3', 'FA-4', 'SA-2', 'PRE-FINAL'];
  function fromSchoolBook(wb, tabs) {
    const X = window.XLSX, parts = [];
    tabs.forEach(n => { const c = String(n).match(/\d+/)[0];
      try { const r = parse(X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null })); if (r.stu.length) parts.push({ c, r }); } catch (e) {} });
    if (!parts.length) throw new Error('No student names found. Type the names in the Class tabs, or make the sheet from your UDISE+ list.');
    const stu = [], exBy = {}, ex = [];
    parts.forEach(({ c, r }) => {
      const rn = v => { const n = parseFloat(v); return isNaN(n) ? 1e9 : n; };
      r.stu.sort((a, b) => rn(a.roll) - rn(b.roll));
      r.stu.forEach(s => { s.c = c; s.cls = c + (s.sec ? '-' + s.sec : ''); s.scale = r.meta.scale; s.cn = r.stu.length; stu.push(s); });
      exBy[c] = r.ex;
      r.ex.forEach(b => { let u = ex.find(x => x.k === b.k);
        if (!u) { u = Object.assign({}, b, { subs: [] }); ex.push(u); }
        b.subs.forEach(x => { if (!u.subs.some(y => y.n === x.n)) u.subs.push(Object.assign({}, x)); }); });
    });
    ex.sort((a, b) => (EXO.indexOf(a.k) + 1 || 99) - (EXO.indexOf(b.k) + 1 || 99));
    const classes = parts.map(p => p.c), sc = [...new Set(parts.map(p => p.r.meta.scale))];
    const rl = wb.Sheets['RANK LIST'], school = rl && rl.A2 ? cl(rl.A2.v) : '';
    window.SSAT_CLS = classes.length === 1 ? classes[0] : '';
    return { stu, ex, meta: { scale: sc.length === 1 ? sc[0] : 'MIX', model: parts.some(p => p.r.meta.model), hasCls: true, classes, exBy, cls: classes.join(', '),
      school: /type your school/i.test(school) ? '' : school } };
  }

  function fromWorkbook(wb) {
    const X = window.XLSX;
    const tabs = wb.SheetNames.filter(n => /^class\s*\d{1,2}$/i.test(String(n).trim()));
    if (tabs.length) return fromSchoolBook(wb, tabs);
    const names = wb.SheetNames.slice().sort((a, b) => (/^data$/i.test(b) ? 1 : 0) - (/^data$/i.test(a) ? 1 : 0));
    let res = null, last = null;
    for (const n of names) { try { res = parse(X.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null })); break; } catch (e) { last = last || e; } }
    if (!res) throw last || new Error('No usable sheet found.');
    const rl = wb.Sheets['RANK LIST'];
    const cls = rl && rl.I1 ? cl(rl.I1.v) : '';
    const school = rl && rl.A2 ? cl(rl.A2.v) : '';
    res.meta.school = /type your school/i.test(school) ? '' : school;
    if (res.meta.hasCls && res.meta.classes.some(c => c)) {
      // CLASS column filled: every student carries own class; blanks fall back to the selected class
      res.stu.forEach(s => { if (!s.c && cls) { s.c = cls; s.cls = cls + (s.sec ? '-' + s.sec : ''); } });
      res.meta.classes = [...new Set(res.stu.map(s => s.c))].sort((a, b) => (parseFloat(a) || 99) - (parseFloat(b) || 99));
      res.meta.cls = res.meta.classes.join(', ');
      res.stu.forEach(s => { s.cn = res.stu.filter(o => o.c === s.c).length; });
      window.SSAT_CLS = res.meta.classes.length === 1 ? res.meta.classes[0] : '';
    } else {
      res.meta.cls = cls; window.SSAT_CLS = cls;
      if (cls) res.stu.forEach(s => { s.c = cls; s.cls = cls + (s.sec ? '-' + s.sec : ''); });
      res.meta.classes = cls ? [cls] : []; res.meta.hasCls = false;
      if (res.stu.some(s => s.cn)) res.stu.forEach(s => { delete s.cn; });
    }
    return res;
  }

  // Grade points so that A1…D2 and A+…C can be compared on one scale
  const GP = { A1: 10, A2: 9, B1: 8, B2: 7, C1: 6, C2: 5, D1: 4, D2: 3, 'A+': 10, A: 8.5, 'B+': 7, B: 5.5, C: 4 };
  // ===== honest teacher voice: every sentence follows the child's real numbers =====
  const gpo = g => (GP[g] != null ? GP[g] : null);
  function rankLine(rk, n, lang) {
    if (!isN(rk)) return '';
    const te = lang !== 'en', p = n ? rk / n : null, of = n ? (te ? ` (${n} మందిలో)` : ` of ${n}`) : '';
    if (rk === 1) return te ? 'తరగతిలో మొదటి స్థానం సాధించావు, అభినందనలు! ఇదే స్థాయిని కొనసాగించు.' : 'First in the class, congratulations! Keep it up.';
    if (rk <= 3) return te ? `తరగతిలో ${rk}వ స్థానం${of}. మొదటి స్థానానికి కొంచెం దూరమే; ఇంకొంచెం కృషి చేస్తే చేరవచ్చు.` : `Rank ${rk}${of}. The first place is within reach.`;
    if (p == null) return te ? `తరగతిలో ${rk}వ స్థానం.` : `Rank ${rk}.`;
    if (p <= .25) return te ? `తరగతిలో ${rk}వ స్థానం${of}. మంచి స్థానం; బలహీనమైన సబ్జెక్టులపై కొంచెం ఎక్కువ శ్రద్ధ పెడితే ఇంకా పైకి వెళ్లవచ్చు.` : `Rank ${rk}${of}. A good position; a little more attention to the weaker subjects can take you higher.`;
    if (p <= .6) return te ? `తరగతిలో ${rk}వ స్థానం${of}. మధ్య స్థాయిలో ఉన్నావు; బలహీన సబ్జెక్టులపై రోజూ కొంత సమయం పెడితే ర్యాంకు మెరుగుపడుతుంది.` : `Rank ${rk}${of}. You are in the middle of the class; a little daily time on the weaker subjects will improve your rank.`;
    if (p <= .85) return te ? `తరగతిలో ${rk}వ స్థానం${of}. తరగతి సగటు కంటే వెనుక ఉన్నావు; క్రమం తప్పకుండా ప్రతిరోజూ చదివితే ముందుకు రావచ్చు.` : `Rank ${rk}${of}. You are behind the class average; studying regularly every day will bring you forward.`;
    return te ? `తరగతిలో ${rk}వ స్థానం${of}. తరగతిలో చివరి వరుసలో ఉన్నావు. ఇది గమనించాల్సిన విషయం; ఉపాధ్యాయుల సహాయంతో పునాది పాఠాలను మళ్ళీ నేర్చుకుని, రోజూ చదివితే తప్పకుండా మెరుగుపడతావు.` : `Rank ${rk}${of}. You are in the last group of the class. This needs attention; relearn the basics with your teachers' help and study daily, and you will improve.`;
  }
  function rankTrend(fk, fr, lk, lr, n, lang) {
    const te = lang !== 'en', d = fr - lr, sig = Math.max(3, Math.round((n || 30) * .1));
    if (d >= sig) return te ? `${fk} లో ${fr}వ ర్యాంకు నుండి ${lk} లో ${lr}వ ర్యాంకుకు మెరుగయ్యావు. మంచి పురోగతి; ఇదే కొనసాగించు.` : `Your rank improved from ${fr} in ${fk} to ${lr} in ${lk}. Good progress; keep it up.`;
    if (d > 0) return te ? `ర్యాంకు కొద్దిగా మెరుగుపడింది (${fr} నుండి ${lr}); ఇదే క్రమం కొనసాగించు.` : `Your rank improved slightly (${fr} to ${lr}); keep going the same way.`;
    if (d === 0) return lr === 1 ? (te ? `${fk} నుండి ${lk} వరకు మొదటి ర్యాంకు నిలబెట్టుకున్నావు, అద్భుతం!` : `You kept the first rank from ${fk} to ${lk}, excellent!`)
      : (te ? `ర్యాంకు ${lr} వద్ద అలాగే ఉంది; ముందుకు వెళ్లడానికి ఇంకొంచెం కృషి అవసరం.` : `Your rank stayed at ${lr}; a little more effort is needed to move ahead.`);
    if (d > -sig) return te ? `ర్యాంకు కొద్దిగా తగ్గింది (${fr} నుండి ${lr}); ఏ సబ్జెక్టులో మార్కులు తగ్గాయో చూసుకుని సరిదిద్దుకో.` : `Your rank slipped slightly (${fr} to ${lr}); check which subject lost marks and correct it.`;
    return te ? `ర్యాంకు ${fr} నుండి ${lr} కి గణనీయంగా తగ్గింది. ఇది హెచ్చరిక సంకేతం: చదివే పద్ధతిని, హాజరును ఒకసారి సమీక్షించుకుని, ఉపాధ్యాయులతో మాట్లాడి మళ్ళీ పైకి రావడానికి ప్రణాళిక వేసుకో. ఇది తప్పకుండా సాధ్యమే.` : `Your rank fell sharply from ${fr} to ${lr}. This is a warning sign: review how you study and how regularly you attend, talk to your teachers, and make a plan to climb back. It is certainly possible.`;
  }
  function opening(lang, e, GPm, failN) {
    const te = lang !== 'en';
    let g = GPm[e && e.tg];
    if (g == null && e && isN(e.tm) && e.tmax > 0) { const q = e.tm * 100 / e.tmax; g = q >= 90 ? 10 : q >= 75 ? 8 : q >= 60 ? 6.5 : q >= 50 ? 5.5 : q >= 35 ? 4.5 : 3; }
    if (g == null && !failN) return '';
    if (failN || g == null || g < 4.5) return te ? 'ఈ పరీక్షల ఫలితాలు ఆశించినంతగా లేవు. నిజాయితీగా చెప్పాలంటే, ఇప్పుడే శ్రద్ధ పెట్టడం అవసరం. ' : 'The results in these exams are not what they should be. To be honest, attention is needed right now. ';
    if (g < 6.5) return te ? 'మార్కులు సగటు స్థాయిలోనే ఉన్నాయి; ఇంకా మెరుగుపడాల్సిన అవకాశం ఉంది. ' : 'Marks are at an average level; there is room to improve. ';
    return te ? 'ఫలితాలు సంతృప్తికరంగా ఉన్నాయి, కానీ ఏ సబ్జెక్టులోనూ ఇంకా ఉన్నత స్థాయి చేరలేదు; క్రమబద్ధమైన సాధనతో ఇంకా పెరుగుతాయి. ' : 'Results are satisfactory, but no subject has reached the top level yet; regular practice will raise them further. ';
  }
  function gradeTrend(lang, fk, lk, pg, eg, GPm) {
    const te = lang !== 'en', d = GPm[eg] - GPm[pg];
    if (!d || isNaN(d)) return '';
    if (d >= 2) return te ? `${fk} నుండి ${lk} కి మొత్తం గ్రేడ్ ${pg} నుండి ${eg} కి బాగా మెరుగుపడింది, శభాష్!` : `Your overall grade rose well from ${pg} in ${fk} to ${eg} in ${lk}, well done!`;
    if (d > 0) return te ? `${fk} నుండి ${lk} కి మొత్తం గ్రేడ్ ${pg} నుండి ${eg} కి కొద్దిగా మెరుగుపడింది.` : `Your overall grade improved a little from ${pg} to ${eg}.`;
    if (d > -2) return te ? `${fk} తో పోలిస్తే ${lk} లో మొత్తం గ్రేడ్ ${pg} నుండి ${eg} కి కొద్దిగా తగ్గింది; కారణం చూసుకుని సరిదిద్దుకో.` : `Your overall grade slipped a little from ${pg} to ${eg}; find the reason and correct it.`;
    return te ? `${fk} తో పోలిస్తే ${lk} లో మొత్తం గ్రేడ్ ${pg} నుండి ${eg} కి గణనీయంగా తగ్గింది. ఇది గమనించాల్సిన విషయం; ఏ సబ్జెక్టులు తగ్గించాయో చూసి ప్రణాళికతో సరిదిద్దుకో.` : `Your overall grade fell clearly from ${pg} to ${eg}. This needs attention; see which subjects pulled it down and correct them with a plan.`;
  }
  function attVerdict(lang, pc) {
    const te = lang !== 'en';
    if (pc >= 90) return te ? 'చాలా మంచి హాజరు! ఇదే క్రమశిక్షణను కొనసాగించు.' : 'Very good attendance! Keep up this discipline.';
    if (pc >= 75) return te ? 'హాజరు బాగానే ఉంది; 90% పైగా వస్తే పాఠాలు పూర్తిగా అర్థమై మార్కులు ఇంకా పెరుగుతాయి.' : 'Attendance is fine; above 90% you will follow every lesson and score even more.';
    if (pc >= 60) return te ? 'హాజరు 75% కంటే తక్కువగా ఉంది. తరచుగా బడికి రాకపోతే పాఠాలు తప్పిపోయి చదువులో వెనుకబడతావు. ఇకపై ప్రతిరోజూ తప్పకుండా బడికి రా.' : 'Attendance is below 75%. Missing school means missing lessons and falling behind. Come to school every day from now on.';
    return te ? 'హాజరు చాలా తక్కువగా ఉంది. ఇంత తక్కువ హాజరుతో చాలా పాఠాలు తప్పిపోతాయి, అది నేరుగా మార్కులను దెబ్బతీస్తుంది. కారణాలేమిటో తల్లిదండ్రులు, ఉపాధ్యాయులు కలిసి మాట్లాడుకుని సరిచేయడం అవసరం.' : 'Attendance is very low. Missing so many days means missing many lessons, and that hurts marks directly. Parents and teachers should talk about the reasons and fix them.';
  }
  const V = { rankLine, rankTrend, opening, gradeTrend, attVerdict };
  // A tool opened from the Home page with &cls= / &sec= shows only that class / section.
  function pickRes(res) {
    const q = new URLSearchParams(location.search), c = q.get('cls'), sec = q.get('sec');
    if (!c || !/(report-card|progress-card|rank-sheets|subject-analysis)\.html/.test(location.pathname)) return res;
    const keep = res.stu.filter(s => String(s.c) === c && (!sec || String(s.sec).toUpperCase() === sec.toUpperCase()));
    if (!keep.length) return res;
    res.stu = keep; res.meta.classes = [c]; res.meta.cls = c; res.meta.picked = { c, sec: sec || '' }; window.SSAT_CLS = c;
    return res;
  }
  function fromWorkbookPicked(wb) { return pickRes(fromWorkbook(wb)); }

  /* ---- Read the Excel file ONCE, keep the result on this phone, and let every tool reuse it ----
     Same device only (IndexedDB, next to the file itself); nothing is sent anywhere.
     PV must be changed whenever the reading rules above change, so an old saved result is never reused. */
  const PV = '2026-11-26a';
  function hashBuf(buf) {
    const u = new Uint8Array(buf); let h = 2166136261 >>> 0;
    for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; }
    return u.length + ':' + h;
  }
  function idbOpen() {
    return new Promise((ok, no) => { try { const r = indexedDB.open('ssat', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  }
  async function cacheGet() {
    try { const d = await idbOpen(); return await new Promise(ok => { const g = d.transaction('files', 'readonly').objectStore('files').get('parsed'); g.onsuccess = () => ok(g.result || null); g.onerror = () => ok(null); }); } catch (e) { return null; }
  }
  async function cachePut(v) {
    try { const d = await idbOpen(); await new Promise(ok => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(v, 'parsed'); t.oncomplete = ok; t.onerror = ok; t.onabort = ok; }); } catch (e) {}
  }
  function needXLSX() {
    return window.XLSX ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = ok; s.onerror = () => no(new Error('The spreadsheet tool did not load. Check the internet connection and reload.')); document.head.appendChild(s); });
  }
  async function load(buf) {
    const h = PV + '|' + hashBuf(buf), c = await cacheGet();
    let all;
    if (c && c.h === h && c.res) { all = c.res; window.SSAT_SCALE = c.scale; window.SSAT_CLS = c.cls; }
    else {
      await needXLSX();
      all = fromWorkbook(XLSX.read(buf, { type: 'array' }));
      if (typeof structuredClone === 'function') { try { cachePut({ h, res: structuredClone(all), scale: window.SSAT_SCALE, cls: window.SSAT_CLS }); } catch (e) {} }
    }
    return pickRes(all);
  }
  window.SSAT = { parse, fromWorkbook: fromWorkbookPicked, fromWorkbookAll: fromWorkbook, load, GP, rankLine, cl, mk, V };

  /* ---- the big PDF library is loaded only when it is needed (or quietly in idle time), so tools open faster ---- */
  (function () {
    const LIB = { html2pdf: 'vendor/html2pdf.bundle.min.js' };
    Object.keys(LIB).forEach(function (n) {
      if (n in window) return;
      let val, syncTried = false, pre = false;
      function sync() { if (syncTried) return; syncTried = true; try { const x = new XMLHttpRequest(); x.open('GET', LIB[n], false); x.send(); if (x.status === 200 || x.status === 0) (0, eval)(x.responseText); } catch (e) {} }
      Object.defineProperty(window, n, { configurable: true, get() { if (val === undefined) sync(); return val; }, set(v) { val = v; } });
      if (/(report-card|progress-card|rank-sheets|subject-analysis)\.html/.test(location.pathname) && !/[#&?]d=/.test(location.hash + '&' + location.search)) {
        const go = () => { if (val !== undefined || pre || syncTried) return; pre = true; const s = document.createElement('script'); s.src = LIB[n]; document.head.appendChild(s); };
        addEventListener('load', () => (window.requestIdleCallback || (f => setTimeout(f, 1500)))(go, { timeout: 10000 }));
      }
    });
  })();
})();
