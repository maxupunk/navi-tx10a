// Injeta o modulo de auto-update seguro (v10) na pasta descompilada pelo apktool.
// Uso: node atualizador.js <pasta do apktool> [--url https://.../atualizacao.json]
// Tambem aceita NAVI_UPDATE_URL via variavel de ambiente (para forks/CI).
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const raiz = args[0];
if (!raiz) {
  throw new Error('Uso: node atualizador.js <pasta do apktool> [--url https://.../atualizacao.json]');
}

let updateUrl = (process.env.NAVI_UPDATE_URL || '').trim();
for (let i = 1; i < args.length; i++) {
  if (args[i] === '--url' && args[i + 1]) {
    updateUrl = args[i + 1].trim();
    i++;
  } else {
    throw new Error(`Argumento invalido: ${args[i]}`);
  }
}

const ATUALIZADOR = 'Lnavi/ajuste/atualizador/Atualizador;';
const RECEIVER = 'navi.ajuste.atualizador.ResultadoInstalacaoReceiver';
const PERMISSAO_INSTALL = 'android.permission.REQUEST_INSTALL_PACKAGES';
const META_NAME = 'navi.update.url';
const D = 'smali_classes2/';
const ACTIVITY_PRINCIPAL = D + 'com/fimi/app/x8p/ui/activity/X8sMainActivity.smali';
const MANIFEST = 'AndroidManifest.xml';

const gravacoes = [];

function escaparXml(valor) {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function validarUrlHttps(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch (e) {
    throw new Error(`URL de atualizacao invalida: ${url}`);
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    throw new Error(`URL de atualizacao deve usar HTTPS: ${url}`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL de atualizacao nao pode conter credenciais embutidas.');
  }
  return parsed.toString();
}

function editar(arquivoRel, trocas) {
  const full = path.join(raiz, arquivoRel);
  if (!fs.existsSync(full)) {
    throw new Error(`Arquivo nao encontrado: ${arquivoRel}`);
  }
  let s = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  const original = s;
  for (const [nome, re, novo] of trocas) {
    const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
    const matches = s.match(new RegExp(re.source, flags)) || [];
    if (matches.length !== 1) {
      throw new Error(`${arquivoRel}: ${nome} encontrado ${matches.length} vezes (esperado 1)`);
    }
    s = s.replace(re, novo);
  }
  if (s !== original) {
    gravacoes.push(() => fs.writeFileSync(full, s, 'utf8'));
  }
}

function prepararManifesto() {
  const full = path.join(raiz, MANIFEST);
  if (!fs.existsSync(full)) {
    throw new Error(`Arquivo nao encontrado: ${MANIFEST}`);
  }
  const s = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  const trocas = [];

  if (!s.includes(`android:name="${PERMISSAO_INSTALL}"`)) {
    trocas.push([
      'permissao REQUEST_INSTALL_PACKAGES',
      /(<uses-permission android:name="android\.permission\.INTERNET"\s*\/>)/,
      (m, p) => `${p}\n    <uses-permission android:name="${PERMISSAO_INSTALL}"/>`,
    ]);
  }

  let blocoAppExtra = '';
  if (!s.includes(`android:name="${RECEIVER}"`)) {
    blocoAppExtra += `        <receiver android:name="${RECEIVER}" android:exported="false"/>\n`;
  }

  if (updateUrl) {
    const urlValidada = validarUrlHttps(updateUrl);
    const metaTag = `<meta-data android:name="${META_NAME}" android:value="${escaparXml(urlValidada)}"/>`;
    if (s.includes(`android:name="${META_NAME}"`)) {
      trocas.push([
        'atualizar meta-data navi.update.url',
        new RegExp(`<meta-data[^>]*android:name="${META_NAME.replace(/\./g, '\\.')}"[^>]*/>`),
        () => metaTag,
      ]);
    } else {
      blocoAppExtra += `        ${metaTag}\n`;
    }
  }

  if (blocoAppExtra) {
    trocas.push([
      'fechamento </application>',
      /(    <\/application>)/,
      (m, fim) => `${blocoAppExtra}${fim}`,
    ]);
  }

  if (trocas.length > 0) {
    editar(MANIFEST, trocas);
  }
}

function prepararActivityPrincipal() {
  const full = path.join(raiz, ACTIVITY_PRINCIPAL);
  if (!fs.existsSync(full)) {
    throw new Error(`Arquivo nao encontrado: ${ACTIVITY_PRINCIPAL}`);
  }
  const s = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n');
  const chamada = `invoke-static {p0}, ${ATUALIZADOR}->verificarAutomaticamente(Landroid/app/Activity;)V`;
  if (s.includes(chamada)) {
    return;
  }
  // X8sMainActivity e a tela de voo aberta diretamente apos SplashActivity/HostNewMainActivity (enxugar.js).
  // Usa apenas p0 (sem alterar .locals); Atualizador possui guarda unica por abertura e try/catch interno.
  editar(ACTIVITY_PRINCIPAL, [
    [
      'hook onResume em X8sMainActivity',
      /(\.method protected onResume\(\)V\n    \.locals \d+\n(?:\s*\.line \d+\n|\n)*    invoke-super \{p0\}, Lcom\/fimi\/app\/x8p\/ui\/activity\/X8BaseActivity;->onResume\(\)V\n)/,
      (m, topo) => `${topo}\n    ${chamada}\n`,
    ],
  ]);
}

prepararManifesto();
prepararActivityPrincipal();

// So grava qualquer arquivo depois que todas as validacoes passaram.
gravacoes.forEach((fn) => fn());
console.log(`atualizador: ok (${gravacoes.length} arquivo(s) atualizado(s))`);
