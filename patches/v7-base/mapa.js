// v6: pausa o desenho do mapa enquanto o quadro dele está escondido.
// Suporta perfis multi-versão (V1.1.27 e V1.2.31) via patches/perfis/carregar.js.
// Uso: node mapa.js <pasta do apktool já com enxugar.js>
'use strict';

const fs = require('fs');
const path = require('path');
const { carregarPerfil } = require('../perfis/carregar');

/**
 * Injeta chamada NaviAjuste.poupaMapa no controlador de mapa/vídeo.
 * @param {string} raiz
 * @param {string} [perfilSolicitado]
 * @returns {{ perfil: string, arquivo: string, chamada: string }}
 */
function aplicarMapa(raiz, perfilSolicitado) {
  if (typeof raiz !== 'string' || raiz.trim().length === 0) {
    throw new Error('mapa: informe a pasta descompilada do apktool.');
  }

  const p = carregarPerfil(raiz, perfilSolicitado);
  const rel = path.join('smali_classes2', ...p.mapControllerClass.split('/')) + '.smali';
  const arquivo = path.join(raiz, rel);
  const mapaDesc = `L${p.mapControllerClass};`;
  const absDesc = `L${p.absMapClass};`;

  let s;
  try {
    s = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
  } catch (erro) {
    const msg = erro instanceof Error ? erro.message : String(erro);
    throw new Error(`mapa: falha ao ler ${rel}: ${msg}`);
  }

  const k = `    invoke-direct {p0}, ${mapaDesc}->F()V\n`;
  if (s.includes('poupaMapa')) {
    throw new Error(`mapa (${p.id} / ${rel}): poupaMapa já aplicado`);
  }
  if (s.split(k).length !== 2) {
    throw new Error(`mapa (${p.id} / ${rel}): esperava 1 chamada única de ${mapaDesc}->F()V`);
  }
  if (!s.includes(`a:${absDesc}`)) {
    throw new Error(`mapa (${p.id} / ${rel}): campo a:${absDesc} não encontrado`);
  }
  if (!s.includes('d:Landroid/widget/RelativeLayout;')) {
    throw new Error(`mapa (${p.id} / ${rel}): campo d:Landroid/widget/RelativeLayout; não encontrado`);
  }

  const b = /invoke-(?:virtual|interface) \{v\d+\}, (L[\w/]+;->b\(\)Landroid\/view\/View;)/.exec(s);
  if (!b) {
    throw new Error(`mapa (${p.id} / ${rel}): chamada b()Landroid/view/View; não encontrada`);
  }

  const tipo = b[0].split(' ')[0];
  const atualizado = s.replace(
    k,
    () =>
      k +
      `\n    iget-object v0, p0, ${mapaDesc}->a:${absDesc}\n` +
      `    ${tipo} {v0}, ${b[1]}\n` +
      '    move-result-object v0\n' +
      `    iget-object v1, p0, ${mapaDesc}->d:Landroid/widget/RelativeLayout;\n` +
      '    invoke-static {v0, v1}, Lnavi/ajuste/NaviAjuste;->poupaMapa(Landroid/view/View;Landroid/view/View;)V\n'
  );

  fs.writeFileSync(arquivo, atualizado, 'utf8');
  return { perfil: p.id, arquivo: rel, chamada: b[0] };
}

if (require.main === module) {
  try {
    const res = aplicarMapa(process.argv[2]);
    console.log(`mapa (${res.perfil}): ${res.chamada}`);
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : String(erro));
    process.exit(1);
  }
}

module.exports = { aplicarMapa };
