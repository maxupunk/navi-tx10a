// v7: redireciona chamadas diretas de ícone e texto na barra inferior para NaviAjuste
// (evita relayout/redesenhos repetidos na base FIMI Navi 3.0 V1.2.31+, sem depender de números de linha).
// Uso: node barra-inferior.js <pasta do apktool>
'use strict';

const fs = require('fs');
const path = require('path');
const { carregarPerfil } = require('../perfis/carregar');

const ESPERADO_ICONES = 15;
const ESPERADO_TEXTOS = 13;

const RE_ICONE_DIRETO =
  /invoke-virtual \{([vp]\d+(?:,\s*[vp]\d+){4})\}, Landroid\/widget\/TextView;->setCompoundDrawablesWithIntrinsicBounds\(IIII\)V/g;
const RE_TEXTO_DIRETO =
  /invoke-virtual \{([vp]\d+,\s*[vp]\d+)\}, Landroid\/widget\/TextView;->setText\((Ljava\/lang\/CharSequence;|I)\)V/g;

const RE_ICONE_AJUSTADO =
  /invoke-static \{[vp]\d+(?:,\s*[vp]\d+){4}\}, Lnavi\/ajuste\/NaviAjuste;->icones\(Landroid\/widget\/TextView;IIII\)V/g;
const RE_TEXTO_AJUSTADO =
  /invoke-static \{[vp]\d+,\s*[vp]\d+\}, Lnavi\/ajuste\/NaviAjuste;->texto\(Landroid\/widget\/TextView;(?:Ljava\/lang\/CharSequence;|I)\)V/g;

/**
 * Conta ocorrências de uma expressão regular global em uma string.
 * @param {string} texto
 * @param {RegExp} regex
 * @returns {number}
 */
function contar(texto, regex) {
  const m = texto.match(regex);
  return m ? m.length : 0;
}

/**
 * Aplica o patch da barra inferior no smali correspondente ao perfil detectado/solicitado.
 * @param {string} raiz Pasta raiz descompilada pelo apktool
 * @param {string} [perfilSolicitado]
 * @returns {{ perfil: string, arquivo: string, alterado: boolean, icones: number, textos: number }}
 */
function aplicarBarraInferior(raiz, perfilSolicitado) {
  if (typeof raiz !== 'string' || raiz.trim().length === 0) {
    throw new Error('barra-inferior: informe a pasta descompilada do apktool.');
  }

  const perfil = carregarPerfil(raiz, perfilSolicitado);
  const rel = path.join('smali_classes2', ...perfil.bottomBarClass.split('/')) + '.smali';
  const arquivo = path.join(raiz, rel);

  let conteudo;
  try {
    conteudo = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`barra-inferior: falha ao ler ${rel}: ${msg}`);
  }

  const diretasIcones = contar(conteudo, RE_ICONE_DIRETO);
  const diretasTextos = contar(conteudo, RE_TEXTO_DIRETO);
  const ajustadasIcones = contar(conteudo, RE_ICONE_AJUSTADO);
  const ajustadasTextos = contar(conteudo, RE_TEXTO_AJUSTADO);

  if (
    diretasIcones === 0 &&
    diretasTextos === 0 &&
    ajustadasIcones === ESPERADO_ICONES &&
    ajustadasTextos === ESPERADO_TEXTOS
  ) {
    return {
      perfil: perfil.id,
      arquivo: rel,
      alterado: false,
      icones: ajustadasIcones,
      textos: ajustadasTextos,
    };
  }

  if (
    diretasIcones !== ESPERADO_ICONES ||
    diretasTextos !== ESPERADO_TEXTOS ||
    ajustadasIcones !== 0 ||
    ajustadasTextos !== 0
  ) {
    throw new Error(
      `barra-inferior (${perfil.id} / ${rel}): contagem inesperada ` +
        `(esperado ${ESPERADO_ICONES} ícones + ${ESPERADO_TEXTOS} textos diretos e 0 ajustados; ` +
        `encontrado ${diretasIcones}+${diretasTextos} diretos e ${ajustadasIcones}+${ajustadasTextos} ajustados).`
    );
  }

  const atualizado = conteudo
    .replace(
      RE_ICONE_DIRETO,
      'invoke-static {$1}, Lnavi/ajuste/NaviAjuste;->icones(Landroid/widget/TextView;IIII)V'
    )
    .replace(
      RE_TEXTO_DIRETO,
      'invoke-static {$1}, Lnavi/ajuste/NaviAjuste;->texto(Landroid/widget/TextView;$2)V'
    );

  const restIcones = contar(atualizado, RE_ICONE_DIRETO);
  const restTextos = contar(atualizado, RE_TEXTO_DIRETO);
  const finIcones = contar(atualizado, RE_ICONE_AJUSTADO);
  const finTextos = contar(atualizado, RE_TEXTO_AJUSTADO);

  if (
    restIcones !== 0 ||
    restTextos !== 0 ||
    finIcones !== ESPERADO_ICONES ||
    finTextos !== ESPERADO_TEXTOS
  ) {
    throw new Error(
      `barra-inferior (${perfil.id} / ${rel}): pós-validação falhou ` +
        `(restantes=${restIcones}+${restTextos}, ajustadas=${finIcones}+${finTextos}).`
    );
  }

  fs.writeFileSync(arquivo, atualizado, 'utf8');
  return {
    perfil: perfil.id,
    arquivo: rel,
    alterado: true,
    icones: finIcones,
    textos: finTextos,
  };
}

if (require.main === module) {
  try {
    const res = aplicarBarraInferior(process.argv[2]);
    const estado = res.alterado ? 'aplicado' : 'já aplicado';
    console.log(
      `barra-inferior: ${estado} (${res.perfil}; ${res.icones} ícones + ${res.textos} textos = ${res.icones + res.textos})`
    );
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : String(erro));
    process.exit(1);
  }
}

module.exports = {
  ESPERADO_ICONES,
  ESPERADO_TEXTOS,
  aplicarBarraInferior,
};
