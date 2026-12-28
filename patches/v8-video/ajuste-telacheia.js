// Desliga o gesto de arrastar para a esquerda que escondia os botões (tela cheia do Navi). É o mesmo movimento que puxa a barra
// do Android. O gesto de saída, para a direita, continua. Uso: node ajuste-telacheia.js <pasta do apktool>
const fs=require('fs'),f=process.argv[2]+'/smali_classes2/com/fimi/app/x8p/ui/activity/X8sMainActivity$u.smali';
let s=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');const MARCA='    # gesto de tela cheia desligado\n';
if(!s.includes(MARCA)){let n=0;
  s=s.replace(/(\.method public a\(I\)V\n[\s\S]*?const\/4 v0, 0x1\n[\s\S]*?)(    if-ne p1, v0, :cond_0\n[\s\S]*?x8_in_fullscreen[\s\S]*?:cond_1\n)/,(m,a,b)=>{n++;return a+MARCA+'    if-eq p1, v0, :cond_1\n\n'+b;});
  if(n!==1)throw Error('gesto não encontrado');fs.writeFileSync(f,s);}
console.log('tela cheia por gesto: desligada');
