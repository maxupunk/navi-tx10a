// Transforma a v8 na v9: ligação com o rádio que ignora o cabo externo e religa sozinha.
// Suporta múltiplos perfis de base FIMI Navi (v1.1.27 e v1.2.31) via patches/perfis/carregar.js.
// Uso: node radio.js <pasta do apktool com a v8>
//   (env opcionais: NAVI_BASE_PROFILE, NAVI_LABEL — se NAVI_LABEL ausente e rótulo for "Navi v8", troca para "Navi v9")
'use strict';

const fs = require('fs');
const path = require('path');
const { carregarPerfil } = require('../perfis/carregar');

const raiz = process.argv[2];
if (typeof raiz !== 'string' || raiz.trim().length === 0) {
  throw new Error('Uso: node radio.js <pasta do apktool>');
}

const perfil = carregarPerfil(raiz);
const { commManagerClass, hostConnectClass, sessionManagerClass } = perfil;
if (
  typeof commManagerClass !== 'string' ||
  typeof hostConnectClass !== 'string' ||
  typeof sessionManagerClass !== 'string'
) {
  throw new Error(`radio.js: perfil "${perfil.id}" sem classes de rádio válidas.`);
}

const L = 'Lnavi/ajuste/LigacaoRadio;';
const S = 'Lcom/fimi/common/services/UsbHostService;';
const O = 'Ljava/lang/Object;';
const COMM = `L${commManagerClass};`;
const P = `L${hostConnectClass};`;
const PB = `L${hostConnectClass}$b;`;
const H = `L${sessionManagerClass};`;
const D = 'smali_classes2/';
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const gravar = [];

/**
 * Aplica substituições em um arquivo smali garantindo que cada alvo ocorra exatamente 1 vez.
 * Só agenda a escrita em memória; nada é gravado no disco se qualquer etapa falhar.
 * @param {string} arquivo Caminho relativo à pasta raiz do apktool
 * @param {Array<[string, RegExp, (...args: string[]) => string]>} trocas
 */
function editar(arquivo, trocas) {
  const f = path.join(raiz, arquivo);
  let s;
  try {
    s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`radio.js: falha ao ler ${arquivo}: ${msg}`);
  }
  for (const [nome, re, novo] of trocas) {
    const n = (s.match(new RegExp(re.source, 'g')) || []).length;
    if (n !== 1) {
      throw new Error(`${arquivo}: ${nome} encontrado ${n} vezes`);
    }
    s = s.replace(re, novo);
  }
  gravar.push(() => fs.writeFileSync(f, s));
}

const V = '(?:\\s|\\.line \\d+)*'; // espaços e números de linha entre instruções
const ligar = `${S}->a(${S}Z)V`;

editar(`${D}com/fimi/common/services/UsbHostService$a.smali`, [
  ['permissão', new RegExp(`(invoke-static \\{p1, v0\\}, )${esc(ligar)}`), (m, a) => `${a}${L}->evento(${S}Z)V`],
  ['cabo', new RegExp(`("android\\.hardware\\.usb\\.action\\.USB_STATE"[\\s\\S]*?invoke-static \\{p1, v1\\}, )${esc(ligar)}`), (m, a) => `${a}${L}->evento(${S}Z)V`],
  ['rádio surgiu', new RegExp(`("usb host device attached"[\\s\\S]*?invoke-static \\{p1, v1\\}, )${esc(ligar)}`), (m, a) => `${a}${L}->abrir(${S}Z)V`],
]);

editar(`${D}com/fimi/common/services/UsbHostService.smali`, [
  ['acesso', new RegExp(`\\.method static (?:bridge )?synthetic a\\(${esc(S)}Z\\)V`), () => `.method public static a(${S}Z)V`],
  ['início', new RegExp(`(\\.method public onCreate\\(\\)V[\\s\\S]*?iput-object v0, p0, ${esc(S)}->a:Landroid/hardware/usb/UsbManager;)`), (m, a) => `${a}\n\n    invoke-static {p0}, ${L}->iniciar(${S})V`],
  ['fim', /(\.method public onDestroy\(\)V\n    \.locals 2\n)/, (m, a) => `${a}\n    invoke-static {}, ${L}->parar()V\n`],
  ['aberta', new RegExp(`(\\.method private e\\([\\s\\S]*?->openDevice\\(Landroid/hardware/usb/UsbDevice;\\)Landroid/hardware/usb/UsbDeviceConnection;${V}move-result-object v7\\n)`), (m, a) => `${a}\n    invoke-static {v7}, ${L}->abriu(Landroid/hardware/usb/UsbDeviceConnection;)V\n`],
]);

editar(`${D}${commManagerClass}.smali`, [
  ['nova', new RegExp(`(iput-object v0, p0, ${esc(COMM)}->c:${esc(P)}\\n)`), (m, a) => `${a}\n    invoke-static {v0}, ${L}->nova(${O})V\n`],
]);

editar(`${D}${hostConnectClass}.smali`, [
  ['leitura', new RegExp(`(->requestWait\\(\\)Landroid/hardware/usb/UsbRequest;${V}move-result-object v8\\n)`), (m, a) => `${a}\n    invoke-static {p0, v8}, ${L}->chegou(${O}Landroid/hardware/usb/UsbRequest;)V\n`],
  ['sessão', new RegExp(`invoke-static \\{\\}, ${esc(H)}->d\\(\\)${esc(H)}${V}move-result-object v0${V}invoke-virtual \\{v0\\}, ${esc(H)}->g\\(\\)V`), () => `invoke-static {p0}, ${L}->soltar(${O})V`],
]);

{ // A leitura avisa quando termina, com ou sem erro.
  const runnerRel = `${D}${hostConnectClass}$b.smali`;
  const f = path.join(raiz, runnerRel);
  let s;
  try {
    s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`radio.js: falha ao ler ${runnerRel}: ${msg}`);
  }
  const i = s.indexOf('.method public run()V');
  const corpo = i >= 0 ? s.slice(i) : '';
  if (i < 0 || corpo.split('    return-void').length !== 3 || !corpo.includes('.locals 3')) {
    throw new Error(`${hostConnectClass}$b: run diferente do esperado`);
  }
  s = s.slice(0, i) + corpo.replaceAll(
    '    return-void',
    `    iget-object v0, p0, ${PB}->a:${P}\n\n    invoke-static {v0}, ${L}->caiu(${O})V\n\n    return-void`
  );
  gravar.push(() => fs.writeFileSync(f, s));
}

// No pipeline legado (v8 -> v9), atualiza "Navi v8" para "Navi v9".
// No pipeline unificado, NAVI_LABEL já foi aplicado por correcao.js.
if (!process.env.NAVI_LABEL) {
  const fm = path.join(raiz, 'AndroidManifest.xml');
  let m;
  try {
    m = fs.readFileSync(fm, 'utf8').replace(/\r\n/g, '\n');
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`radio.js: falha ao ler AndroidManifest.xml: ${msg}`);
  }
  if (m.includes('android:label="Navi v8"')) {
    gravar.push(() => fs.writeFileSync(fm, m.replaceAll('android:label="Navi v8"', 'android:label="Navi v9"')));
  }
}

for (const escrever of gravar) {
  escrever();
}
console.log(`radio (${perfil.id}): ok`);
