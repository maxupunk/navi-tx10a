const L=require('fs').readFileSync(process.argv[2],'utf8').split(/\r?\n/);const G={};let cur=null;
const fim=()=>{if(!cur)return;const s=cur.s.filter(x=>!/requestLayout|java\.lang\.Throwable|NAVIDIAG/.test(x));const k=s.slice(0,7).join('\n      ');(G[k]=G[k]||[]).push(cur.t);cur=null};
for(const l of L){const m=/^\S+ (\d+):(\d+):([\d.]+)\s+\d+\s+\d+ W NAVIDIAG: (.*)$/.exec(l);if(!m)continue;const t=m[1]*3600+m[2]*60+ +m[3];if(/^layout/.test(m[4])){fim();cur={t,s:[]}}else if(cur){const a=/at (.*)$/.exec(m[4]);if(a)cur.s.push(a[1])}}fim();
Object.entries(G).sort((a,b)=>b[1].length-a[1].length).slice(0,14).forEach(([k,v])=>console.log(`${v.length}x  (${v.slice(0,7).map(t=>(t%100).toFixed(2)).join(' ')})\n      ${k}\n`));
