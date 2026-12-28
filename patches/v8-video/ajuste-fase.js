// Ajusta quando o Ritmo solta o quadro, em ms depois do início do ciclo da tela.
// Aceita tanto Ritmo.smali (modo legado) quanto Ritmo.java (pipeline unificado).
// Uso: FASE=<ms> node ajuste-fase.js <pasta do apktool ou caminho do arquivo>
const fs = require('fs');
const path = require('path');

const alvo = process.argv[2];
const ms = Number(process.env.FASE ?? 4);
if (!Number.isInteger(ms) || ms < 0 || ms >= 17) {
  throw new Error('fase fora do ciclo da tela (esperado inteiro entre 0 e 16)');
}

const isDir = fs.statSync(alvo).isDirectory();
const f = isDir
  ? path.join(alvo, 'smali_classes6', 'navi', 'ajuste', 'Ritmo.smali')
  : alvo;

let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
let n = 0;

if (f.endsWith('.java')) {
  s = s.replace(/(private static final long FASE_MS\s*=\s*)\d+(\s*;)/g, (m, a, b) => {
    n++;
    return `${a}${ms}${b}`;
  });
} else {
  s = s.replace(/(\.method public doFrame\(J\)V[\s\S]*?const-wide\/16 v\d+, )0x[0-9a-f]+([\s\S]*?\.end method)/, (m, a, b) => {
    n++;
    return `${a}0x${ms.toString(16)}${b}`;
  });
  s = s.replace(/(FASE_MS:J = )0x[0-9a-f]+/, (m, a) => `${a}0x${ms.toString(16)}`);
}

if (n !== 1) throw new Error(`Ritmo não encontrado em ${f}`);
fs.writeFileSync(f, s);
console.log('fase:', ms, 'ms');
