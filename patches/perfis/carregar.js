// Detecta e carrega o perfil de símbolos ofuscados da base FIMI Navi (v1.1.27 ou v1.2.31).
// API:
//   const { detectarPerfil, carregarPerfil } = require('../perfis/carregar');
// CLI:
//   node patches/perfis/carregar.js <src_dir> [auto|v1.1.27|v1.2.31] [--java-dir|--json]
'use strict';

const fs = require('fs');
const path = require('path');

/** @type {readonly string[]} */
const PERFIS_SUPORTADOS = Object.freeze(['v1.1.27', 'v1.2.31']);

/** @type {Readonly<Record<string, readonly string[]>>} */
const MARCADORES = Object.freeze({
  'v1.1.27': Object.freeze(['u6/o0.smali', 'a9/p.smali']),
  'v1.2.31': Object.freeze(['a7/o0.smali', 'h9/p.smali']),
});

/** @type {readonly string[]} */
const CHAVES_STRING = Object.freeze([
  'id',
  'javaDir',
  'bottomBarClass',
  'mapControllerClass',
  'absMapClass',
  'boxMapClass',
  'histogramClass',
  'gestureListenerClass',
  'hostPresenterClass',
  'hostMainBindingClass',
  'settingEnumClass',
  'insuranceListenerClass',
  'videoTextureListenerClass',
  'videoTextureGetter',
  'shotInterfaceClass',
  'commManagerClass',
  'hostConnectClass',
  'sessionManagerClass',
]);

/** @type {readonly string[]} */
const CHAVES_ESPERADAS = Object.freeze([...CHAVES_STRING, 'nightMethods']);

/**
 * Valida o schema de um objeto de perfil carregado de JSON.
 * @param {unknown} dados
 * @param {string} idEsperado
 * @returns {Readonly<Record<string, unknown>>}
 */
function validarPerfil(dados, idEsperado) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    throw new Error(`Perfil "${idEsperado}": JSON deve ser um objeto.`);
  }

  const obj = /** @type {Record<string, unknown>} */ (dados);
  const chavesPresentes = Object.keys(obj);
  const faltando = CHAVES_ESPERADAS.filter((k) => !Object.prototype.hasOwnProperty.call(obj, k));
  const extras = chavesPresentes.filter((k) => !CHAVES_ESPERADAS.includes(k));

  if (faltando.length > 0) {
    throw new Error(`Perfil "${idEsperado}": chaves obrigatórias ausentes: ${faltando.join(', ')}`);
  }
  if (extras.length > 0) {
    throw new Error(`Perfil "${idEsperado}": chaves não reconhecidas: ${extras.join(', ')}`);
  }

  for (const chave of CHAVES_STRING) {
    const valor = obj[chave];
    if (typeof valor !== 'string' || valor.trim().length === 0) {
      throw new Error(`Perfil "${idEsperado}": campo "${chave}" deve ser uma string não vazia.`);
    }
  }

  if (obj.id !== idEsperado) {
    throw new Error(`Perfil "${idEsperado}": campo "id" divergente ("${obj.id}").`);
  }

  if (
    !Array.isArray(obj.nightMethods) ||
    obj.nightMethods.length === 0 ||
    obj.nightMethods.some((m) => typeof m !== 'string' || m.trim().length === 0)
  ) {
    throw new Error(`Perfil "${idEsperado}": campo "nightMethods" deve ser um array não vazio de strings.`);
  }

  const copia = { ...obj, nightMethods: Object.freeze([...obj.nightMethods]) };
  return Object.freeze(copia);
}

/**
 * Verifica se todos os marcadores estruturais de um perfil existem em `smali_classes2/`.
 * @param {string} smali2Dir
 * @param {readonly string[]} marcadores
 * @returns {boolean}
 */
function possuiMarcadores(smali2Dir, marcadores) {
  return marcadores.every((rel) => {
    const destino = path.join(smali2Dir, ...rel.split('/'));
    return fs.existsSync(destino);
  });
}

/**
 * Detecta automaticamente o perfil da base descompilada pelo apktool.
 * @param {string} raiz Pasta raiz descompilada pelo apktool
 * @returns {string} Identificador do perfil ('v1.1.27' ou 'v1.2.31')
 */
function detectarPerfil(raiz) {
  if (typeof raiz !== 'string' || raiz.trim().length === 0) {
    throw new Error('detectarPerfil: informe o caminho da pasta descompilada do apktool.');
  }
  if (!fs.existsSync(raiz)) {
    throw new Error(`detectarPerfil: pasta não encontrada: ${raiz}`);
  }

  const smali2 = path.join(raiz, 'smali_classes2');
  if (!fs.existsSync(smali2)) {
    throw new Error(`detectarPerfil: pasta smali_classes2 não encontrada em: ${raiz}`);
  }

  const encontrados = PERFIS_SUPORTADOS.filter((id) => possuiMarcadores(smali2, MARCADORES[id]));

  if (encontrados.length === 1) {
    return encontrados[0];
  }
  if (encontrados.length > 1) {
    throw new Error(
      `detectarPerfil: base ambígua em "${raiz}" (marcadores de ${encontrados.join(' e ')} presentes simultaneamente). Informe o perfil explicitamente.`
    );
  }

  const esperado = PERFIS_SUPORTADOS
    .map((id) => `${id} (${MARCADORES[id].join(' + ')})`)
    .join('; ');
  throw new Error(
    `detectarPerfil: versão base desconhecida em "${raiz}". Marcadores esperados em smali_classes2/: ${esperado}.`
  );
}

/**
 * Carrega e valida o perfil solicitado (ou via NAVI_BASE_PROFILE / detecção automática).
 * @param {string} raiz Pasta raiz descompilada pelo apktool
 * @param {string} [solicitado] 'auto', 'v1.1.27' ou 'v1.2.31'
 * @returns {Readonly<Record<string, any>>}
 */
function carregarPerfil(raiz, solicitado) {
  const bruto =
    (typeof solicitado === 'string' && solicitado.trim().length > 0 ? solicitado : null) ||
    (typeof process.env.NAVI_BASE_PROFILE === 'string' && process.env.NAVI_BASE_PROFILE.trim().length > 0
      ? process.env.NAVI_BASE_PROFILE
      : null) ||
    'auto';

  const modo = bruto.trim();
  let id;

  if (modo === 'auto') {
    id = detectarPerfil(raiz);
  } else if (PERFIS_SUPORTADOS.includes(modo)) {
    id = modo;
  } else {
    throw new Error(
      `carregarPerfil: perfil inválido "${modo}". Use "auto" ou um de: ${PERFIS_SUPORTADOS.join(', ')}.`
    );
  }

  const arquivo = path.join(__dirname, `${id}.json`);
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8');
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`carregarPerfil: falha ao ler ${arquivo}: ${msg}`);
  }

  let dados;
  try {
    dados = JSON.parse(texto);
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`carregarPerfil: JSON inválido em ${arquivo}: ${msg}`);
  }

  return validarPerfil(dados, id);
}

/**
 * Executa a interface de linha de comando.
 * @param {string[]} argv
 */
function executarCli(argv) {
  let formato = 'id';
  const posicionais = [];

  for (const arg of argv) {
    if (arg === '--java-dir') {
      formato = 'javaDir';
    } else if (arg === '--json') {
      formato = 'json';
    } else if (arg.startsWith('-')) {
      throw new Error(`Opção desconhecida: ${arg}. Use --java-dir ou --json.`);
    } else {
      posicionais.push(arg);
    }
  }

  if (posicionais.length === 0 || posicionais.length > 2) {
    throw new Error('Uso: node patches/perfis/carregar.js <src_dir> [auto|v1.1.27|v1.2.31] [--java-dir|--json]');
  }

  const [raiz, solicitado] = posicionais;
  const perfil = carregarPerfil(raiz, solicitado);

  if (formato === 'javaDir') {
    console.log(perfil.javaDir);
  } else if (formato === 'json') {
    console.log(JSON.stringify(perfil, null, 2));
  } else {
    console.log(perfil.id);
  }
}

if (require.main === module) {
  try {
    executarCli(process.argv.slice(2));
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : String(erro));
    process.exit(1);
  }
}

module.exports = {
  PERFIS_SUPORTADOS,
  MARCADORES,
  CHAVES_ESPERADAS,
  validarPerfil,
  detectarPerfil,
  carregarPerfil,
};
