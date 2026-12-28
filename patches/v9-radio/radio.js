// Transforma a v8 na v9: ligação com o rádio que ignora o cabo externo e religa sozinha.
// Uso: node radio.js <pasta do apktool com a v8>
//   (env opcional: NAVI_LABEL — se ausente e o rótulo for "Navi v8", troca para "Navi v9")
const fs = require('fs');
const path = require('path');

const raiz = process.argv[2];
const L = 'Lnavi/ajuste/LigacaoRadio;';
const S = 'Lcom/fimi/common/services/UsbHostService;';
const P = 'La9/p;';
const D = 'smali_classes2/';
const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const gravar = [];

// Cada troca precisa achar o texto exatamente o número de vezes esperado; só grava se todas acharem.
function editar(arquivo, trocas) {
  const f = path.join(raiz, arquivo);
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (const [nome, re, novo] of trocas) {
    const n = (s.match(new RegExp(re.source, 'g')) || []).length;
    if (n !== 1) throw new Error(`${arquivo}: ${nome} encontrado ${n} vezes`);
    s = s.replace(re, novo);
  }
  gravar.push(() => fs.writeFileSync(f, s));
}

const V = '(?:\\s|\\.line \\d+)*'; // espaços e números de linha entre instruções
const ligar = `${S}->a(${S}Z)V`;

editar(D + 'com/fimi/common/services/UsbHostService$a.smali', [
  ['permissão', new RegExp(`(invoke-static \\{p1, v0\\}, )${esc(ligar)}`), (m, a) => `${a}${L}->evento(${S}Z)V`],
  ['cabo', new RegExp(`("android\\.hardware\\.usb\\.action\\.USB_STATE"[\\s\\S]*?invoke-static \\{p1, v1\\}, )${esc(ligar)}`), (m, a) => `${a}${L}->evento(${S}Z)V`],
  ['rádio surgiu', new RegExp(`("usb host device attached"[\\s\\S]*?invoke-static \\{p1, v1\\}, )${esc(ligar)}`), (m, a) => `${a}${L}->abrir(${S}Z)V`],
]);

editar(D + 'com/fimi/common/services/UsbHostService.smali', [
  ['acesso', new RegExp(esc(`.method static synthetic a(${S}Z)V`)), () => `.method public static a(${S}Z)V`],
  ['início', new RegExp(`(\\.method public onCreate\\(\\)V[\\s\\S]*?iput-object v0, p0, ${esc(S)}->a:Landroid/hardware/usb/UsbManager;)`), (m, a) => `${a}\n\n    invoke-static {p0}, ${L}->iniciar(${S})V`],
  ['fim', /(\.method public onDestroy\(\)V\n    \.locals 2\n)/, (m, a) => `${a}\n    invoke-static {}, ${L}->parar()V\n`],
  ['aberta', new RegExp(`(\\.method private e\\([\\s\\S]*?->openDevice\\(Landroid/hardware/usb/UsbDevice;\\)Landroid/hardware/usb/UsbDeviceConnection;${V}move-result-object v7\\n)`), (m, a) => `${a}\n    invoke-static {v7}, ${L}->abriu(Landroid/hardware/usb/UsbDeviceConnection;)V\n`],
]);

editar(D + 'na/a.smali', [
  ['nova', new RegExp(`(iput-object v0, p0, Lna/a;->c:${P}\\n)`), (m, a) => `${a}\n    invoke-static {v0}, ${L}->nova(${P})V\n`],
]);

editar(D + 'a9/p.smali', [
  ['leitura', new RegExp(`(->requestWait\\(\\)Landroid/hardware/usb/UsbRequest;${V}move-result-object v8\\n)`), (m, a) => `${a}\n    invoke-static {p0, v8}, ${L}->chegou(${P}Landroid/hardware/usb/UsbRequest;)V\n`],
  ['sessão', new RegExp(`invoke-static \\{\\}, Lx8/h;->d\\(\\)Lx8/h;${V}move-result-object v0${V}invoke-virtual \\{v0\\}, Lx8/h;->g\\(\\)V`), () => `invoke-static {p0}, ${L}->soltar(${P})V`],
]);

{ // A leitura avisa quando termina, com ou sem erro.
  const f = path.join(raiz, D + 'a9/p$b.smali');
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const i = s.indexOf('.method public run()V');
  const corpo = s.slice(i);
  if (i < 0 || corpo.split('    return-void').length !== 3 || !corpo.includes('.locals 3')) {
    throw new Error('a9/p$b: run diferente do esperado');
  }
  s = s.slice(0, i) + corpo.replaceAll('    return-void', `    iget-object v0, p0, La9/p$b;->a:${P}\n\n    invoke-static {v0}, ${L}->caiu(${P})V\n\n    return-void`);
  gravar.push(() => fs.writeFileSync(f, s));
}

// No pipeline legado (v8 -> v9), atualiza "Navi v8" para "Navi v9".
// No pipeline unificado, NAVI_LABEL já foi aplicado por correcao.js.
if (!process.env.NAVI_LABEL) {
  const fm = path.join(raiz, 'AndroidManifest.xml');
  const m = fs.readFileSync(fm, 'utf8').replace(/\r\n/g, '\n');
  if (m.includes('android:label="Navi v8"')) {
    gravar.push(() => fs.writeFileSync(fm, m.replaceAll('android:label="Navi v8"', 'android:label="Navi v9"')));
  }
}

gravar.forEach(g => g());
console.log('radio: ok');
