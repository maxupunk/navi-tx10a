// Resume as gravações de comparar.sh. Uso: node comparar.js <gravações .txt>. O nome começa por "original" ou "v8".
const fs=require('fs'),path=require('path');const CICLO=1000/58;
const media=a=>a.reduce((x,y)=>x+y,0)/a.length,pct=(a,q)=>[...a].sort((x,y)=>x-y)[Math.floor(a.length*q)];
/** Um contador de fila sobe quando entra quadro e desce quando sai, na ordem de chegada.
 *  Se repete o valor, o quadro novo substituiu o que esperava; se desce mais de um, os do meio foram pulados. */
function fila(pontos){const pares=[],espera=[];let n=null,perdidos=0,entrou=0;
  for(const [t,v] of pontos){if(n!==null){
    if(v<n){const s=espera.splice(0,n-v);if(s.length){perdidos+=s.length-1;pares.push([s.at(-1),t]);}}
    else{entrou++;if(v===n&&espera.length){espera.pop();perdidos++;}espera.push(t);}}n=v;}
  return{pares,perdidos,entrou};}
function uniao(f){f.sort((a,b)=>a[0]-b[0]);let soma=0,fim=-1;for(const [a,b] of f){if(b<=fim)continue;soma+=b-Math.max(a,fim);fim=b;}return soma;}
function analisar(arq){
  const app=path.basename(arq).split('-')[0],video=[],janela=[],girado=[],gpu=[],abertos={};let t0,t1;
  for(const l of fs.readFileSync(arq,'utf8').split(/\r?\n/)){
    const m=/^\s*(.+?)-(\d+)\s.*?\s([\d.]+): tracing_mark_write: (.*)$/.exec(l);if(!m)continue;const t=+m[3]*1000,id=m[2],x=m[4];t0??=t;t1=t;let c;
    if((c=/^C\|\d+\|SurfaceTexture-\d+-\d+-\d+\|(\d+)/.exec(x)))video.push([t,+c[1]]);
    else if(app==='v8'&&(c=/^C\|\d+\|BufferTX - SurfaceView\[[^|]*\|(\d+)/.exec(x)))girado.push([t,+c[1]]);
    else if((c=/^C\|\d+\|BufferTX - com\.fimi\.(?:navi|app\.x8p)[^|]*\|(\d+)/.exec(x)))janela.push([t,+c[1]]);
    if(x[0]==='B')(abertos[id]??=[]).push([t,x]);
    else if(x[0]==='E'){const b=abertos[id]?.pop();if(b&&/waiting for GPU completion/.test(b[1]))gpu.push([b[0],t]);}}
  const v=fila(video),j=fila(janela);if(v.entrou<60)return null;
  let {pares,perdidos}=v;
  { // o quadro ainda precisa ser desenhado pelo app (na janela ou na camada girada) e recolhido pelo Android
    const d=(app==='v8'?fila(girado):j).pares,r=[];let k=0;
    for(const [e,s] of pares){while(k<d.length&&d[k][0]<s)k++;if(k>=d.length)break;if(r.length&&r[r.length-1][1]===d[k][1]){perdidos++;r.pop();}r.push([e,d[k][1]]);}pares=r;}
  const seg=(t1-t0)/1000,iv=pares.slice(1).map((p,i)=>Math.round((p[1]-pares[i][1])/CICLO)),espera=pares.map(p=>p[1]-p[0]);
  return{entram:v.entrou/seg,aparecem:pares.length/seg,seg,atrasados:100*espera.filter(x=>x>CICLO).length/espera.length,perdidos,perda:100*perdidos/v.entrou,longos:iv.filter(x=>x>=3).length,espera:pct(espera,.5),espera90:pct(espera,.9),janela:j.pares.length/seg,gpu:100*uniao(gpu)/(t1-t0)};}
/** Processador em núcleos, do par /proc antes e depois. */
function cpu(arq){try{const [a,b]=fs.readFileSync(arq.replace(/\.txt$/,'.cpu'),'utf8').split('---').map(s=>{const l=s.trim().split('\n').find(x=>x.startsWith('cpu '));const n=l.trim().split(/\s+/).slice(1).map(Number);return{ocioso:n[3]+n[4],total:n.slice(0,8).reduce((x,y)=>x+y,0)};});return 4*(1-(b.ocioso-a.ocioso)/(b.total-a.total));}catch{return NaN;}}
const cols=[['seg','segundos'],['entram','entram/s'],['aparecem','aparecem/s'],['perdidos','perdidos'],['perda','perda %'],['longos','longos'],["atrasados","atrasados %"],['espera','espera ms'],['espera90','espera p90'],['janela','redesenhos/s'],['gpu','GPU %'],['cpu','CPU núcleos']],g={};
console.log('gravação'.padEnd(14)+cols.map(c=>c[1].padStart(14)).join(''));
const linha=(n,r)=>console.log(n.padEnd(14)+cols.map(c=>r[c[0]].toFixed(2).padStart(14)).join(''));
for(const a of process.argv.slice(2)){const n=path.basename(a,'.txt'),r=analisar(a);if(!r){console.log(n,'SEM VÍDEO');continue;}r.cpu=cpu(a);linha(n,r);(g[n.split('-')[0]]??=[]).push(r);}
for(const [n,l] of Object.entries(g))linha(`MÉDIA ${n}`,Object.fromEntries(cols.map(([k])=>[k,media(l.map(r=>r[k]))])));
