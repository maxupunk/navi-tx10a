// Mostra o que ocupou a interface nas travadas longas. Uso: node travadas.js <trace> [ms mínimos]
const fs=require('fs');const [f,min=25]=process.argv.slice(2);const L=fs.readFileSync(f,'utf8').split(/\r?\n/);
const pil={},fr=[],pre=/^\s*(.+?)-(\d+)\s.*?\s([\d.]+): (\w+): (.*)$/;
const ev=[];for(const l of L){if(!/tracing_mark_write|sched_switch/.test(l))continue;const m=pre.exec(l);if(m)ev.push([m[1].trim(),m[2],+m[3]*1000,m[4],m[5]]);}
for(const [th,tid,t,k,x] of ev){if(k!=='tracing_mark_write')continue;const b=/^B\|(\d+)\|(.*)$/.exec(x);if(b){(pil[tid]??=[]).push({n:b[2],t,p:b[1],c:[]});}
 else if(/^E/.test(x)&&pil[tid]?.length){const s=pil[tid].pop();s.d=t-s.t;const pai=pil[tid].at(-1);if(pai)pai.c.push(s);else if(tid===s.p&&s.d>=min)fr.push([th,tid,s]);}}
for(const [th,tid,s] of fr){if(!/fimi/.test(th))continue;let rod=0,on=null;for(const e of ev){if(e[3]!=='sched_switch'||e[2]<s.t-50||e[2]>s.t+s.d+50)continue;const p=+/prev_pid=(\d+)/.exec(e[4])[1],n=+/next_pid=(\d+)/.exec(e[4])[1];
  if(n==tid)on=e[2];if(p==tid){rod+=Math.max(0,Math.min(e[2],s.t+s.d)-Math.max(on??s.t,s.t));on=null;}}if(on)rod+=Math.max(0,s.t+s.d-Math.max(on,s.t));
 const pr=(x,i)=>{console.log(' '.repeat(i)+x.d.toFixed(1)+' ms '+x.n.slice(0,110));x.c.sort((a,b)=>b.d-a.d).filter(y=>y.d>3).slice(0,3).forEach(y=>pr(y,i+3));};
 console.log(`\n@${(s.t/1000).toFixed(2)} usando CPU ${rod.toFixed(1)} ms`);pr(s,0);}
