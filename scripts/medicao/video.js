// Segue só os quadros do vídeo: entrada na fila (MediaCodec), consumo (RenderThread) e apresentação
const fs=require('fs');const V=1000/58;
for(const f of process.argv.slice(2)){const Q=[],C=[],P=[];let ant=0; // o nome da thread às vezes falta no trace; se o contador desce o quadro foi consumido; se sobe ou repete, entrou outro

 for(const l of fs.readFileSync(f,'utf8').split(/\r?\n/)){
  let m=/^\s*(.+?)-(\d+)\s.*?\s([\d.]+): tracing_mark_write: (.*)$/.exec(l);if(!m)continue;const t=+m[3]*1000,th=m[1].trim(),x=m[4];let c;
  if((c=/^C\|\d+\|SurfaceTexture-\d+-\d+-\d+\|(\d+)/.exec(x))){const n=+c[1];if(n<ant)C.push(t);else Q.push(t);ant=n}
  else if(/^B\|\d+\|(onMessageRefresh)/.test(x)&&/surfaceflinger/.test(th))P.push(t)}
 // quadro consumido = último enfileirado antes do consumo
 const used=[];let qi=-1,lost=0;const wait=[];for(const c of C){let k=qi;while(k+1<Q.length&&Q[k+1]<=c)k++;if(k>qi){lost+=k-qi-1;used.push([k,c]);wait.push(c-Q[k]);qi=k}}
 const D=(Math.max(...Q)-Math.min(...Q))/1000;const st=(a)=>{const h={};for(let i=1;i<a.length;i++){const k=Math.max(0,Math.round((a[i]-a[i-1])/V));h[k]=(h[k]||0)+1}return JSON.stringify(h)};
 if(!Q.length||!wait.length){console.log(f,'SEM VÍDEO nesta gravação (entraram '+Q.length+')');continue}
 const s=wait.sort((a,b)=>a-b),p=q=>s[Math.floor(s.length*q)].toFixed(1);
 console.log(f.replace('medicoes/','').padEnd(28),`entram ${(Q.length/D).toFixed(1)}/s | aparecem ${(used.length/D).toFixed(1)}/s | PERDIDOS ${lost} (${(100*lost/Q.length).toFixed(1)}%) | espera p50 ${p(.5)} p90 ${p(.9)}\n   ritmo entrada ${st(Q)}\n   ritmo exibido ${st(used.map(u=>u[1]))}`)}
