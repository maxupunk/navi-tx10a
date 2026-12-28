// Resume o framestats: duração por etapa, em ms
const L=require('fs').readFileSync(process.argv[2],'utf8').split(/\r?\n/);let h=null,r=[];
for(const l of L){if(l.startsWith('Flags,')){h=l.split(',');continue}if(h&&/^\d+,/.test(l)){const v=l.split(',').map(Number),o={};h.forEach((k,i)=>o[k]=v[i]);if(o.Flags===0)r.push(o)}else if(h&&l.startsWith('---'))h=null}
const p=(a,q)=>a.sort((x,y)=>x-y)[Math.floor(a.length*q)]?.toFixed(1);
const S={'fila UI':['IntendedVsync','HandleInputStart'],'entrada+anim+layout':['HandleInputStart','DrawStart'],'draw UI':['DrawStart','SyncQueued'],'espera sync':['SyncQueued','SyncStart'],'sync':['SyncStart','IssueDrawCommandsStart'],'comandos GPU':['IssueDrawCommandsStart','SwapBuffers'],'swap ate fim':['SwapBuffers','FrameCompleted'],'total':['IntendedVsync','FrameCompleted']};
console.log('quadros',r.length);for(const[k,[a,b]]of Object.entries(S)){const x=r.map(o=>(o[b]-o[a])/1e6).filter(v=>v>=0&&v<5000);console.log(k.padEnd(22),'p50',p(x,.5),'p90',p(x,.9),'max',p(x,.999))}
