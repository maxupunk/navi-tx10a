// O que a RenderThread e a GPU faziam nos quadros lentos. Uso: node desenho.js <trace> [ms mínimos]
const fs=require('fs');const [f,min=25]=process.argv.slice(2);const st={},o=[];
for(const l of fs.readFileSync(f,'utf8').split(/\r?\n/)){if(!l.includes('tracing_mark_write'))continue;const m=/^\s*(.+?)-(\d+)\s.*?\s([\d.]+): tracing_mark_write: (.*)$/.exec(l);if(!m||!/RenderThread/.test(m[1]))continue;const t=+m[3]*1000,b=/^B\|\d+\|(.*)$/.exec(m[4]);
 if(b)(st[m[2]]??=[]).push({n:b[1],t,c:[]});else if(/^E/.test(m[4])&&st[m[2]]?.length){const s=st[m[2]].pop();s.d=t-s.t;const p=st[m[2]].at(-1);if(p)p.c.push(s);else if(s.d>=min)o.push(s);}}
const pr=(x,i)=>{console.log(' '.repeat(i)+x.d.toFixed(1)+' ms '+x.n.slice(0,120));[...x.c].sort((a,b)=>b.d-a.d).filter(y=>y.d>2).slice(0,3).forEach(y=>pr(y,i+3));};
o.forEach(s=>{console.log('\n@'+(s.t/1000).toFixed(2));pr(s,0);});console.log(o.length,'quadros lentos');
