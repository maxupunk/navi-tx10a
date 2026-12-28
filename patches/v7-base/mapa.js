// v6: pausa o desenho do mapa enquanto o quadro dele está escondido. Uso: node mapa.js <pasta do apktool já com enxugar.js>
const fs=require('fs'),f=process.argv[2]+'/smali_classes2/u6/t0.smali';let s=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const k='    invoke-direct {p0}, Lu6/t0;->F()V\n';if(s.split(k).length!==2||s.includes('poupaMapa'))throw Error('t0');
const b=/invoke-(?:virtual|interface) \{v\d+\}, (L[\w\/]+;->b\(\)Landroid\/view\/View;)/.exec(s);if(!b)throw Error('b()');const tipo=b[0].split(' ')[0];
s=s.replace(k,()=>k+`\n    iget-object v0, p0, Lu6/t0;->a:Li7/e;\n    ${tipo} {v0}, ${b[1]}\n    move-result-object v0\n    iget-object v1, p0, Lu6/t0;->d:Landroid/widget/RelativeLayout;\n    invoke-static {v0, v1}, Lnavi/ajuste/NaviAjuste;->poupaMapa(Landroid/view/View;Landroid/view/View;)V\n`);
fs.writeFileSync(f,s);console.log('mapa:',b[0]);
