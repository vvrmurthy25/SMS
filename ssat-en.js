/* Smart School AI Tools — card language (Telugu / English) and class-aware wording.
   Uses the page's own helpers (S, esc, isN, list, apc, n1, skey, tipLv) at call time. */
function RL() { if (window.__RL) return window.__RL; var q = new URLSearchParams(location.search).get('lang'); if (q === 'en' || q === 'te') return q; try { return localStorage.getItem('ssat_rlang') || 'te'; } catch (e) { return 'te'; } }
function clsNum(s) { const m = String((s && s.cls) || window.SSAT_CLS || '').match(/\d+/); return m ? +m[0] : 0; }
const ENM = { JAN: 'January', FEB: 'February', MAR: 'March', APR: 'April', MAY: 'May', JUN: 'June', JUL: 'July', AUG: 'August', SEP: 'September', OCT: 'October', NOV: 'November', DEC: 'December' };
const enM = m => ENM[String(m).slice(0, 3).toUpperCase()] || m;

/* Class 10 talks about public exams and 600 marks; other classes get annual-exam wording */
function adaptTxt(t, s, e) {
  const c = clsNum(s); if (!c || c === 10) return t;
  const fm = e && e.tmax ? e.tmax + '/' + e.tmax : 'full marks';
  return String(t)
    .replace(/పాత పబ్లిక్ ప్రశ్నాపత్రాలను/g, 'పాత ప్రశ్నాపత్రాలను').replace(/పబ్లిక్ పరీక్ష/g, 'వార్షిక పరీక్ష')
    .replace(/old public exam papers/g, 'old question papers').replace(/public exams?/g, m => m.endsWith('s') ? 'annual exams' : 'annual exam')
    .replace(/600\/600/g, fm);
}
function bpGeneric(e, s) {
  const GP = SSAT.GP, v = e.subs.filter(x => GP[x.g]).sort((a, b) => GP[a.g] - GP[b.g]), w = v[0], en = RL() === 'en';
  if (!w) return en ? 'Finish the important lessons first and practise old question papers.' : 'ముఖ్యమైన పాఠాలు ముందుగా పూర్తి చేసి, పాత ప్రశ్నాపత్రాలు సాధన చేయి.';
  if (GP[w.g] >= 9) return en ? `A grades in every subject, excellent! Keep revising ${esc(w.n)} so that no mark is lost.` : `అన్ని సబ్జెక్టుల్లో A గ్రేడ్ సాధించావు, అద్భుతం! ${esc(w.n)}లో ఒక్క మార్కు కూడా పోకుండా పునశ్చరణ చేయి.`;
  return en ? `${esc(w.n)} has your lowest grade (${w.m} marks, ${w.g}). Spend extra time on it every day and ask your teacher about anything you find hard.`
    : `${esc(w.n)}లో నీ గ్రేడ్ తక్కువగా ఉంది (${w.m} మార్కులు, ${w.g}). ఈ సబ్జెక్టుకు రోజూ అదనపు సమయం కేటాయించి, కష్టమైనవి టీచర్‌ని అడిగి తెలుసుకో.`;
}

/* ---------- English analysis (same logic as the Telugu one) ---------- */
const TOP_EN = { mat: 'Probability (13 marks), Statistics (12), Pair of Linear Equations (11), Coordinate Geometry (10), Real Numbers (9)', ps: 'Carbon and its Compounds, Light, Electricity (11 marks each), Acids Bases and Salts (10)', bs: 'Life Processes (14 + 8 choice), How do Organisms Reproduce, Heredity, Our Environment (10 each)', ss: 'Rise of Nationalism in Europe (9), Development (9), Water Resources, Nationalism in India, Power Sharing, Sectors of Indian Economy (8 each), the map question (8)', eng: 'Grammar and Vocabulary (40 marks), Reading Comprehension (30), Creative Expression (30)', hin: 'Bhasha ki Baat grammar (15 one-mark questions), the prose and poetry lessons, letter and essay', tel: 'language and grammar (32 marks), poetry (20), prose (20), supplementary reader (20) and the creative question (8)' };
const TS_EN = { mat: 'Probability, Statistics, Linear Equations', ps: 'Carbon Compounds, Light, Electricity', bs: 'Life Processes, Reproduction, Heredity', sci: 'Carbon Compounds, Light, Electricity, Life Processes', ss: 'Nationalism, Development, Water Resources, the map question', eng: 'Grammar & Vocabulary (40 marks), Reading', hin: 'grammar, letter, essay', tel: 'language and grammar (32 marks), poetry' };

function bpPointEN(e, st) {
  const GP = SSAT.GP;
  const v = e.subs.filter(x => skey(x.n) && (GP[x.g] || !isNaN(parseFloat(x.m)))).sort((a, b) => (GP[a.g] || 0) - (GP[b.g] || 0) || parseFloat(a.m) - parseFloat(b.m));
  const top = k => k === 'sci' ? TS_EN.sci : (TOP_EN[k] || TS_EN[k]), w = v[0], w2 = v[1];
  if (!w) return 'Finish the lessons that carry the most marks in the public exam first, and practise old question papers.';
  const g = GP[w.g] || 0, mk = `${esc(w.n)}: ${w.m} marks (${w.g} grade)`;
  if (g >= 9) return `A grades in every subject, excellent! To score even more in the public exam, practise ${top(skey(w.n))} in ${esc(w.n)} more deeply.`;
  if (g >= 7) return `${mk}. You are close to an A grade; master the high-scoring lessons ${top(skey(w.n))} and the A grade is yours.`;
  return `${mk} only. Finish the high-scoring lessons ${top(skey(w.n))} first and your grade will rise quickly.` + (w2 && (GP[w2.g] || 0) < 8 && skey(w2.n) !== skey(w.n) ? ` Then focus on ${top(skey(w2.n))} in ${esc(w2.n)}.` : '');
}

function attTxtEN(A) {
  const pc = apc(A.ta, A.tw), ab = n1(A.tw - A.ta), ms = A.ms.filter(x => x.wd);
  let c = (ms.length > 1 ? `From ${enM(ms[0].m)} to ${enM(ms[ms.length - 1].m)}, ` : ms.length ? `In ${enM(ms[0].m)}, ` : '') + `you came to school on ${n1(A.ta)} of ${A.tw} working days (${pc}%)` + (ab > 0 ? ` and were absent for ${ab} day${ab === 1 ? '' : 's'}. ` : `, without a single day absent! `);
  if (ms.length > 1) {
    const q = ms.map(x => ({ m: x.m, p: apc(x.at, x.wd) })), hi = q.reduce((a, x) => x.p > a.p ? x : a), lo = q.reduce((a, x) => x.p < a.p ? x : a);
    if (hi.p !== lo.p) c += `Attendance was highest in ${enM(hi.m)} (${hi.p}%) and lowest in ${enM(lo.m)} (${lo.p}%). `;
    const l = q[q.length - 1], f = q[0];
    if (q.length > 2 && l.p < f.p - 10) c += 'Attendance has been falling in recent months; please take care. ';
    else if (q.length > 2 && l.p > f.p + 10) c += pc >= 75 ? 'Attendance is improving month by month; keep it up. ' : 'Attendance is improving a little, but it needs to rise much more. ';
  }
  c += SSAT.V.attVerdict('en', pc);
  return c;
}

function tipPointEN(s, e, GP, att) {
  const v = e.subs.filter(x => GP[x.g]).sort((a, b) => GP[a.g] - GP[b.g]), w = v[0], fl = v.filter(x => x.g === 'D2').map(x => x.n);
  const pc = s.att && s.att.tw ? Math.round(s.att.ta * 100 / s.att.tw) : null, wn = w ? esc(w.n) : '', fn = list(fl.map(esc));
  const lv = tipLv(s, GP), me = S.indexOf(s);
  let idx = s._ti != null ? s._ti : me >= 0 ? S.slice(0, me).filter(x => tipLv(x, GP) === lv).length : 0;
  if (s._ti == null && me < 0) for (const ch of String(s.name)) idx = (idx * 31 + ch.charCodeAt(0)) % 997;
  const P = (a, k) => a[(Math.floor(idx / 3 ** k) + (k ? idx : 0)) % a.length];
  const o = [];
  if (lv === 2) {
    o.push(P(['Stay completely away from the phone and TV until the public exams and keep up this effort; 600/600 is within your reach.', 'For someone of your ability 600/600 is not too hard; put the phone and TV aside and use that time fully for practice.', 'Keep away from the phone and TV and give every minute to study, and the 600/600 target is within reach.', 'You can make the school proud at district level; stay away from the phone and TV and even 600/600 is possible.'], 0));
    o.push(P(['Write one full model paper every week with a timer, and correct the mistakes you make.', 'Small slips (spelling, units, missing steps) also cost marks; make a habit of writing answers neatly and in order.', 'Practise old public exam papers and note how much time each question takes.'], 1));
    if (wn) o.push(P([`Make sure not a single mark is lost in ${wn} too, and your goal is complete.`, `Like your other subjects, full marks in ${wn} is now your goal.`], 2));
    o.push(P(['We have full faith in you. Best wishes!', 'Your success will make the whole school proud. Best wishes!', 'Keep going with the same enthusiasm. Best wishes!'], 3));
  } else if (lv === 1) {
    o.push(P([`Stay away from the phone and TV until the public exams and give that time to ${wn || 'your studies'}; your marks will rise and you can reach an A grade.`, `Away from the phone and TV you gain at least two hours a day; give them to ${wn || 'your weakest subject'} and your marks will surely rise.`, 'You have what it takes to get an A grade; keep the phone and TV away until the public exams and it will happen.'], 0));
    if (w) o.push(P([`${wn} is now at ${esc(w.g)}; taking it to an A grade is your first goal.`, `To climb above ${esc(w.m)} marks in ${wn}, practise a few questions every day.`], 2));
    o.push(P(['Study for an hour early in the morning; lessons stay in memory better.', 'Read again, the same day, every lesson you learnt in class.', 'Write important formulas and points in a small notebook and read it every day.'], 1));
    o.push(P(['With hard work you will reach a higher level. Best wishes!', 'Study with determination and good results will surely follow. Best wishes!', 'Don\u2019t stop trying; success will be yours. Best wishes!'], 3));
  } else {
    o.push(P([`Stay completely away from the phone and TV until the public exams and practise ${fn || wn || 'your weak subjects'} every day; you will surely pass and score good marks too.`, `Without keeping away from the phone and TV, passing will be hard; put them aside and focus on ${fn || wn || 'your studies'} and you will not only pass but score well.`, `Keep the phone and TV away from today; give that time to ${fn || wn || 'your studies'} and passing the public exam is certain.`], 0));
    o.push(P(['Learn the easy lessons and the important questions first; ask your teacher at once about anything you don\u2019t understand.', 'Write the answer to one important question every day and show it to your teacher; writing will become easy.', 'Study together with friends and make a habit of asking about what you don\u2019t understand.'], 1));
    if (pc != null && pc < 75) o.push('Coming to school every single day is also very important for you to pass.');
    o.push(P(['You can do it, and we are all with you. Best wishes!', 'The effort of these few months will change your life. Best wishes!', 'It is not too late; start today. Best wishes!'], 3));
  }
  return adaptTxt(o.join(' '), s, e);
}

function analysisEN(s, ex, n) {
  const ks = ex.map(e => e.k).filter(k => s.ex[k]), k = ks[ks.length - 1]; if (!k) return '';
  const e = s.ex[k], GP = SSAT.GP, sb = {};
  ks.forEach(q => s.ex[q].subs.forEach(x => { (sb[x.n] = sb[x.n] || []).push({ q, g: x.g, m: x.m }); }));
  const good = [], fail = [], low = []; let ab = 0;
  Object.entries(sb).forEach(([nm, a]) => {
    ab += a.filter(x => x.m === 'AB').length; const v = a.filter(x => GP[x.g]); if (!v.length) return;
    const av = v.reduce((t, x) => t + GP[x.g], 0) / v.length, fx = v.filter(x => x.g === 'D2').map(x => x.q);
    if (fx.length) fail.push(`${nm} (${fx.join(', ')})`); else { if (av < 6) low.push(nm); if (av >= 8) good.push(nm); }
  });
  const nS = Object.keys(sb).length, lm = e.subs.filter(x => isN(x.m)).sort((x, y) => y.m - x.m), bst = lm[0], wst = lm[lm.length - 1];
  let a = good.length ? `You scored very well ${good.length === nS && nS > 2 ? 'in all subjects' : 'in ' + list(good)} across all the exams, congratulations! ` : SSAT.V.opening('en', e, GP, fail.length);
  if (bst) a += `In ${k}, your highest mark was ${bst.m} in ${bst.n}. `;
  if (ab) a += 'You missed some exams; make sure to write every exam from now on. ';
  if (fail.length) a += `You did not pass in ${list(fail)}; give these at least one hour every day and ask your teachers about your doubts. `;
  if (low.length) a += `Marks in ${list(low)} are a little low; a little more effort will surely improve them. `;
  if (!fail.length && !low.length && wst && bst && wst.n !== bst.n && wst.m < bst.m) a += `A little more practice in ${wst.n} (${wst.m} marks) will make all subjects equally strong. `;
  const p = ks.length > 1 ? s.ex[ks[0]] : null;
  if (p && GP[p.tg] && GP[e.tg]) a += SSAT.V.gradeTrend('en', ks[0], k, p.tg, e.tg, GP);
  a = a.trim();
  const c = s.att && s.att.tw ? attTxtEN(s.att) : '';
  const d = tipPointEN(s, e, GP, c);
  let r = ''; const rk = ks.filter(q => isN(s.ex[q].rk));
  if (rk.length) {
    const lk = rk[rk.length - 1], lr = s.ex[lk].rk, N = n || S.length;
    r = `Ranks: ${rk.map(q => `${esc(q)} – ${s.ex[q].rk}`).join(', ')} (out of ${N} students). `;
    r += isN(lr) ? `${lk}: ` + SSAT.rankLine(lr, N, 'en') + ' ' : '';
    if (rk.length > 1) {
      const fk = rk[0], fr = s.ex[fk].rk;
      r += SSAT.V.rankTrend(fk, fr, lk, lr, N, 'en');
    }
  }
  const bq = clsNum(s) && clsNum(s) !== 10 ? bpGeneric(e, s) : adaptTxt(bpPointEN(e, s), s, e);
  s._an = { a, b: '', r, c, d, p: bq };
  const pts = [['💪', a], ['🏆', r || 'Rank details are not in this sheet.'], ['📅', c || 'Attendance details are not in this sheet.'], ['📘', bq, 'bp'], ['📝', d]];
  return `<p class="in">Dear ${esc(s.name)},</p>${pts.map(([t, x, cc], i) => `<p class="pt${cc ? ' ' + cc : ''}"><i>${i + 1}</i><span><b class="tg">${t}</b>${x}</span></p>`).join('')}`;
}

/* ---------- Parent link card (Digital Progress Card) in English ---------- */
const L2 = (te, en) => RL() === 'en' ? en : te;
const c10 = s => !clsNum(s) || clsNum(s) === 10;
const SUBTIP_EN = {
  mat: 'Solve at least 10 sums every day without help; write all formulas in a small notebook and look at it daily; Probability and Statistics sums bring full marks easily.',
  ps: 'Practise balancing chemical equations, ray diagrams, circuit diagrams and formula sums every day; write out the procedure of each experiment.',
  bs: 'Practise drawing and labelling the important diagrams (heart, brain, flower, nephron); write down the experiments and differences in each lesson.',
  sci: 'Practise a little every day: diagrams, equations, formula sums and experiments.',
  ss: 'Practise locating places on the India and world maps every day (the map question is 8 marks); write a timeline of key events; learn to read tables and graphs.',
  eng: 'Read one short lesson aloud every day and write its meaning; practise grammar (tenses, voice, speech, articles, prepositions) daily; write a letter, diary or story twice a week.',
  hin: 'Practise a little Hindi grammar every day; read unseen passages and answer the questions; write model letters and essays and show them to the teacher.',
  tel: 'Learn the marked poems by heart and practise writing their word meanings and summary; do a few sandhi, samasam, alankaram and chandassu questions daily; write letters and conversations.'
};
const GEN_TIP_EN = 'Revise each lesson on the same day it is taught and practise a few questions every day; the marks will surely rise.';
const GEN_TIP_TE = 'ప్రతి పాఠాన్ని అదే రోజు ఒకసారి మళ్ళీ చదివి, రోజూ కొన్ని ప్రశ్నలు సాధన చేస్తే మార్కులు తప్పకుండా పెరుగుతాయి.';

function subSumEN(R) {
  const ok = R.filter(x => isN(x.m) && x.max), ab = R.filter(x => x.m === 'AB').map(x => x.k), pc = x => Math.round(x.m * 100 / x.max), t = [];
  if (!ok.length) return ab.length ? `Absent for ${ab.join(', ')}.` : 'Marks are not available.';
  const f = ok[0], l = ok[ok.length - 1], pf = pc(f), pl = pc(l), av = Math.round(ok.reduce((s, x) => s + x.m, 0) * 100 / ok.reduce((s, x) => s + x.max, 0));
  if (ok.length > 1) { const d = pl - pf; t.push(d >= 5 ? `Improved from ${pf}% in ${f.k} to ${pl}% in ${l.k}, good progress.` : d <= -5 ? `It was ${pf}% in ${f.k} and came down to ${pl}% in ${l.k}.` : `Marks are steady (${pl}%) from ${f.k} to ${l.k}.`); }
  else t.push(`Scored ${l.m}/${l.max} (${pl}%) in ${l.k}.`);
  t.push(av >= 85 ? 'Excellent performance in this subject.' : av >= 70 ? 'Doing well in this subject; with a little more practice an A grade is possible.' : av >= 50 ? 'Performance is fair; daily practice at home will raise the marks.' : av >= 35 ? 'Marks are low; please make sure this subject is studied every day.' : 'Behind in this subject; special attention and the teacher\u2019s help are needed.');
  const fl = ok.filter(x => x.g && x.g !== '-' ? x.g === 'D2' : pc(x) < 35).map(x => x.k); if (fl.length && av >= 35) t.push(`Pass marks were not reached in ${fl.join(', ')}; please take care.`);
  if (ab.length) t.push(`Absent for ${ab.join(', ')}.`);
  return t.join(' ');
}
function overallEN(s) {
  const c = PC || cfg(), k = lastEx(s); if (!k) return '';
  const b = E.find(x => x.k === k), e = s.ex[k], tx = e.tmax || (b.fa ? c.faT : c.saT), p = isN(e.tm) && tx ? Math.round(e.tm * 100 / tx) : null;
  let t = `${s.name} scored ${e.tm}/${tx} marks in ${k}${p != null ? ` (${p}%)` : ''}${e.tg && e.tg !== '-' ? `, ${e.tg} grade` : ''}. `;
  if (isN(e.rk)) t += `Rank ${e.rk} among ${(s.cn||c.n)} students in the class. `;
  if (s.att && s.att.tw) t += `Attendance so far is ${Math.round(s.att.ta * 100 / s.att.tw)}%. `;
  return t;
}
function bpTipEN(s) {
  const ks = E.map(e => e.k).filter(k => s.ex[k]), e = ks.length ? s.ex[ks[ks.length - 1]] : null; if (!e) return 'This is not on the report card.';
  const v = e.subs.filter(x => !isNaN(parseFloat(x.m))).sort((a, b) => parseFloat(a.m) - parseFloat(b.m)).slice(0, 2); if (!v.length) return 'This is not on the report card.';
  const head = `In ${ks[ks.length - 1]}, ${s.name}'s lowest marks were in ${v.map(x => x.n).join(', ')}. `;
  if (!c10(s)) return head + GEN_TIP_EN;
  const out = v.map(x => { const f = BPK.find(([, r]) => r.test(String(x.n).trim())); const t = !f ? null : f[0] === 'sci' ? TOP_EN.ps + '; ' + TOP_EN.bs : TOP_EN[f[0]]; return t ? `High-scoring parts of ${x.n}: ${t}.` : `Chapter details for ${x.n} are not in the app.`; });
  return head + out.join(' ') + ' As per the 2026-27 SSC blueprint, studying these chapters first raises the marks quickly.';
}
function weakAnsEN(s) {
  const k = lastEx(s); if (!k) return 'Marks are not available.'; const e = s.ex[k], GP = SSAT.GP;
  const v = e.subs.filter(x => GP[x.g]).sort((a, b) => GP[a.g] - GP[b.g] || (+a.m) - (+b.m)); if (!v.length) return 'Grades are not available.';
  const w = v.filter(x => GP[x.g] <= 7).slice(0, 3); let t;
  if (!w.length) t = `Good grades in all subjects in ${k}. Of these, ${v[0].n} (${v[0].m} marks, ${v[0].g} grade) is a little lower; a little more practice there will make all grades A. `;
  else t = `In ${k}, ${w.map(x => `${x.n} (${x.m} marks, ${x.g} grade)`).join(', ')} need${w.length > 1 ? '' : 's'} to improve. ` + (w.some(x => x.g === 'D2') ? 'Give immediate special attention to the subject without pass marks and take the teacher\u2019s help. ' : '');
  return t + bpTipEN(s);
}
function subAnsEN(s, k) {
  const GP = SSAT.GP, ks = E.map(e => e.k).filter(q => s.ex[q]), hit = [];
  ks.forEach(q => s.ex[q].subs.forEach(x => { const sk = skey(x.n); if (sk === k || (k === 'sci' && (sk === 'ps' || sk === 'bs')) || (sk === 'sci' && (k === 'ps' || k === 'bs'))) hit.push({ q, x }); }));
  let t = '';
  if (hit.length) {
    const nm = hit[0].x.n; t += `${s.name}'s marks in ${nm}: ` + hit.map(h => `${h.q}: ${h.x.m} (${h.x.g} grade)`).join(', ') + '. ';
    const Lx = hit[hit.length - 1].x, g = GP[Lx.g];
    t += Lx.m === 'AB' ? 'Absent for the last exam; it must be written. ' : !g ? '' : g >= 9 ? 'Doing very well in this subject; keep it up. ' : g >= 7 ? 'Good; with a little more effort an A grade is possible. ' : g >= 5 ? 'Marks are average; give this subject special time every day. ' : 'Marks are low in this subject; it needs more attention. ';
    if (hit.length > 1 && hit[0].q !== Lx.q && !isNaN(parseFloat(hit[0].x.m)) && !isNaN(parseFloat(Lx.m))) t += GP[Lx.g] > GP[hit[0].x.g] ? (GP[Lx.g] - GP[hit[0].x.g] >= 2 ? 'The grade has improved a lot since the first exam, well done! ' : 'The grade has improved a little since the first exam. ') : GP[Lx.g] < GP[hit[0].x.g] ? 'The grade has dropped since the first exam; please take care. ' : '';
  } else t += `There are no ${SN[k]} marks on the report card. `;
  if (!c10(s)) return t + GEN_TIP_EN;
  const top = k === 'sci' ? TOP_EN.ps + '; ' + TOP_EN.bs : TOP_EN[k];
  return t + `As per the 2026-27 SSC blueprint, the high-scoring parts of ${SN[k]} are: ${top}. ${SUBTIP_EN[k]} Writing the government model papers in full with a clock brings good marks in the public exam.`;
}
