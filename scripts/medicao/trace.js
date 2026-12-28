// Ritmo de cada etapa do vídeo a partir do atrace
const fs=require('fs');const [f,pid]=process.argv.slice(2);const L=fs.readFileSync(f,'utf8').split(/\r?\n/);
const re=/^\s*(.+)-(\d+)\s+(?:\(\s*([\d-]+)\)\s+)?\[(\d+)\]\s+\S+\s+([\d.]+): (\w+): (.*)$/;
const run={},on={},off={},ev={},q={},fr={};let t0=1e18,t1=0;
for(const l of L){const m=re.exec(l);if(!m)continue;const t=+m[5]*1000;t0=Math.min(t0,t);t1=Math.max(t1,t);
 if(m[6]==='sched_switch'){const s=/prev_comm=(.*?) prev_pid=(\d+).*next_comm=(.*?) next_pid=(\d+)/.exec(m[7]);if(s){const a=s[1]+'-'+s[2],b=s[3]+'-'+s[4];if(on[a]){run[a]=(run[a]||0)+t-on[a]}on[b]=t;(ev[b]=ev[b]||[]).push(t)}}
 else if(m[6]==='cpu_frequency'){const s=/state=(\d+) cpu_id=(\d+)/.exec(m[7]);if(s&&s[2]==='0')fr[s[1]]=(fr[s[1]]||0)+1}
 else if(m[6]==='tracing_mark_write'){const s=/^B\|(\d+)\|(.*)$/.exec(m[7]);if(s){const k=(s[1]===pid?'app ':'')+m[1].trim()+' :: '+s[2].replace(/0x[0-9a-f]+/g,'').replace(/\d{3,}/g,'#').slice(0,70);(q[k]=q[k]||[]).push(t)}}}
const D=(t1-t0)/1000;console.log('##',f,'duração',D.toFixed(1),'s');
const st=a=>{const d=[];for(let i=1;i<a.length;i++)d.push(a[i]-a[i-1]);d.sort((x,y)=>x-y);const p=x=>(d[Math.floor(d.length*x)]||0).toFixed(1);return `${(a.length/D).toFixed(1)}/s p10 ${p(.1)} p50 ${p(.5)} p90 ${p(.9)} max ${p(.999)} >50ms ${d.filter(x=>x>50).length}`};
const bursts=a=>{const o=[];let l=-1e9;for(const t of a){if(t-l>8)o.push(t);l=t}return o};
console.log('-- CPU por thread (%)');Object.entries(run).filter(x=>!x[0].startsWith('swapper')).sort((a,b)=>b[1]-a[1]).slice(0,16).forEach(([k,v])=>console.log((v/D/10).toFixed(1).padStart(6),k));
console.log('-- rajadas de atividade (8 ms de silêncio separa)');for(const k of Object.keys(ev))if(/video_thread|FPlayer|fpvDeco|rkvdec|Mpi|C2RK|mpp|RenderThread/.test(k)&&ev[k].length>30)console.log(k.padEnd(28),st(bursts(ev[k])));
console.log('-- marcas ~20-70/s');Object.entries(q).filter(x=>x[1].length/D>15&&x[1].length/D<75).sort((a,b)=>b[1].length-a[1].length).slice(0,40).forEach(([k,v])=>console.log(k.padEnd(90),st(v)));
