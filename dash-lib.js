/* shared helpers for the dashboards */
const $=s=>document.querySelector(s), isN=v=>typeof v==='number';
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const GPT=(window.SSAT&&SSAT.GP)||{};
const GCOL={A1:'#15803D',A2:'#65A30D',B1:'#0EA5E9',B2:'#6366F1',C1:'#F59E0B',C2:'#F97316',D1:'#EF4444',D2:'#B91C1C','A+':'#15803D',A:'#65A30D','B+':'#0EA5E9',B:'#F59E0B',C:'#EF4444'};
const GREEN='#15803D',AMBER='#F59E0B',RED='#DC2626',BLUE='#2563EB',GRAY='#94A3B8';
function idbGet(key){return new Promise(res=>{try{const r=indexedDB.open('ssat',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');
  r.onsuccess=()=>{try{const g=r.result.transaction('files','readonly').objectStore('files').get(key);g.onsuccess=()=>res(g.result||null);g.onerror=()=>res(null)}catch(e){res(null)}};r.onerror=()=>res(null)}catch(e){res(null)}})}
let D=null;

/* ---------- reading one student's exam ---------- */
const hsOf=s=>(s.scale||D.meta.scale)!=='P';
const pctOf=e=>{if(!e||!isN(e.tm))return null;const mx=e.tmax||e.subs.reduce((a,x)=>a+(x.mx||0),0);return mx>0?e.tm/mx*100:null};
const failedSubs=(s,e)=>e.subs.filter(x=>x.m==='AB'||(hsOf(s)?(x.g==='D2'||x.g==='F'):x.g==='C'));
function outcome(s,e){if(!e)return null;const r=(e.res||'').toUpperCase();
  if(r==='ABSENT'||e.tm==='AB')return'AB'; if(!isN(e.tm))return null;
  return(r==='FAIL'||failedSubs(s,e).length)?'F':'P'}
const gpOf=g=>GPT[g]!=null?GPT[g]:null;
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const colFor=p=>p>=75?GREEN:p>=50?BLUE:p>=35?AMBER:RED;

/* ---------- numbers for one exam ---------- */
function examStats(S,k){
  const o={k,P:0,F:0,A:0,grades:{},bands:[0,0,0,0],pcts:[],shine:0,rise:0,nf:[0,0,0],subs:{}};
  S.forEach(s=>{const e=s.ex[k],oc=outcome(s,e);if(oc==null)return;
    if(oc==='AB'){o.A++;return}
    oc==='P'?o.P++:o.F++;
    const p=pctOf(e);if(p!=null){o.pcts.push(p);o.bands[p<35?0:p<50?1:p<75?2:3]++}
    if(e.tg&&e.tg!=='-'){o.grades[e.tg]=(o.grades[e.tg]||0)+1;const g=gpOf(e.tg);if(g!=null){g>=7?o.shine++:o.rise++}}
    const nf=failedSubs(s,e).length;if(nf)o.nf[Math.min(nf,3)-1]++;
    e.subs.forEach(x=>{const t=o.subs[x.n]||(o.subs[x.n]={n:x.n,sum:0,cnt:0,P:0,F:0,A:0});
      if(x.m==='AB'){t.A++;return}
      if(!isN(x.m))return;
      t.cnt++;if(x.mx)t.sum+=x.m/x.mx*100;
      (hsOf(s)?(x.g==='D2'||x.g==='F'):x.g==='C')?t.F++:t.P++});
  });
  o.n=o.P+o.F;o.pass=o.n?o.P/o.n*100:null;o.avg=mean(o.pcts);return o}

/* ---------- attendance ---------- */
function attStats(S){
  const rows=S.filter(s=>s.att&&s.att.tw>0).map(s=>({s,p:s.att.ta/s.att.tw*100}));
  if(!rows.length)return null;
  const mon={},order=[];
  S.forEach(s=>{if(!s.att)return;s.att.ms.forEach(x=>{if(!(x.wd>0)||!isN(x.at))return;
    if(!mon[x.m]){mon[x.m]={m:x.m,a:0,w:0};order.push(x.m)}mon[x.m].a+=x.at;mon[x.m].w+=x.wd})});
  return{avg:mean(rows.map(r=>r.p)),low:rows.filter(r=>r.p<75),n:rows.length,months:order.map(m=>({m,p:mon[m].a/mon[m].w*100}))}}

/* ---------- small drawings ---------- */
function ring(p,col,txt,sub){const C=263.89;
  return`<svg viewBox="0 0 100 100" class="rg" role="img" aria-label="${esc(txt)} ${esc(sub||'')}"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--track)" stroke-width="11"/><circle cx="50" cy="50" r="42" fill="none" stroke="${col}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-Math.max(0,Math.min(100,p))/100)}" transform="rotate(-90 50 50)"/><text x="50" y="${sub?50:57}" text-anchor="middle" class="rn">${txt}</text>${sub?`<text x="50" y="66" text-anchor="middle" class="rs">${esc(sub)}</text>`:''}</svg>`}
function gauge(p,col){const L=125.66,off=L*(1-Math.max(0,Math.min(100,p))/100);
  return`<svg viewBox="0 0 100 58" class="gz"><path d="M10 50A40 40 0 0 1 90 50" fill="none" stroke="var(--track)" stroke-width="10" stroke-linecap="round"/><path d="M10 50A40 40 0 0 1 90 50" fill="none" stroke="${col}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${off}"/><text x="50" y="48" text-anchor="middle" class="gn">${Math.round(p)}</text></svg>`}
function donut(map,total){const C=263.89;let acc=0;
  const order=Object.keys(map).sort((a,b)=>(gpOf(b)??-1)-(gpOf(a)??-1));
  const segs=order.map(g=>{const len=C*map[g]/total,s=`<circle cx="50" cy="50" r="42" fill="none" stroke="${GCOL[g]||GRAY}" stroke-width="15" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-acc}" transform="rotate(-90 50 50)"/>`;acc+=len;return s}).join('');
  return{order,svg:`<svg viewBox="0 0 100 100" class="rg"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--track)" stroke-width="15"/>${segs}<text x="50" y="50" text-anchor="middle" class="rn">${total}</text><text x="50" y="64" text-anchor="middle" class="rs">students</text></svg>`}}
function lineChart(ex,series){const W=320,H=160,l=28,r=14,t=16,b=26,n=ex.length;
  const all=series.flatMap(s=>s.v).filter(v=>v!=null);
  const lo=Math.max(0,Math.floor((Math.min(...all)-12)/10)*10),hi=Math.min(100,Math.max(lo+30,Math.ceil((Math.max(...all)+8)/10)*10));
  const x=i=>n<2?W/2:l+(W-l-r)*i/(n-1),y=v=>H-b-(H-b-t)*(v-lo)/(hi-lo);
  let g='';for(let v=lo;v<=hi;v+=10){g+=`<line x1="${l}" x2="${W-r}" y1="${y(v)}" y2="${y(v)}" stroke="var(--hair)"/><text x="${l-4}" y="${y(v)+3}" text-anchor="end" font-size="8" fill="var(--muted)">${v}</text>`}
  ex.forEach((k,i)=>{g+=`<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--muted)">${esc(k)}</text>`});
  series.forEach((s,si)=>{const pts=s.v.map((v,i)=>v==null?null:[x(i),y(v)]);
    g+=`<polyline fill="none" stroke="${s.c}" stroke-width="2.6" stroke-linejoin="round" points="${pts.filter(Boolean).map(p=>p.join(',')).join(' ')}"/>`;
    pts.forEach((p,i)=>{if(!p)return;const other=series[1-si]&&series[1-si].v[i],up=other==null?true:(si===0?s.v[i]>=other:s.v[i]>other);
      g+=`<circle cx="${p[0]}" cy="${p[1]}" r="3.6" fill="${s.c}"/><text x="${p[0]}" y="${p[1]+(up?-7:14)}" text-anchor="middle" font-size="9" font-weight="800" fill="${s.c}">${Math.round(s.v[i])}</text>`})});
  return`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${g}</svg>`}

