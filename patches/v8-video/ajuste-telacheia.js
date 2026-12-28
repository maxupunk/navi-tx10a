// Desliga o gesto de arrastar para a esquerda que escondia os botões (tela cheia do Navi). É o mesmo movimento que puxa a barra
// do Android. O gesto de saída, para a direita, continua. Uso: node ajuste-telacheia.js <pasta do apktool>
'use strict';

const fs = require('fs');
const path = require('path');
const { carregarPerfil } = require('../perfis/carregar');

const raiz = process.argv[2];
if (!raiz) {
  throw new Error('Uso: node ajuste-telacheia.js <pasta do apktool>');
}

const perfil = carregarPerfil(raiz);
const arquivo = path.join(raiz, 'smali_classes2', `${perfil.gestureListenerClass}.smali`);
let conteudo = fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');

const MARCA = '    # gesto de tela cheia desligado\n';
if (!conteudo.includes(MARCA)) {
  let ocorrencias = 0;
  conteudo = conteudo.replace(
    /(\.method public a\(I\)V\n[\s\S]*?const\/4 v0, 0x1\n[\s\S]*?)(    if-ne p1, v0, :cond_0\n[\s\S]*?x8_in_fullscreen[\s\S]*?:cond_1\n)/,
    (m, antes, bloco) => {
      ocorrencias++;
      return `${antes}${MARCA}    if-eq p1, v0, :cond_1\n\n${bloco}`;
    }
  );
  if (ocorrencias !== 1) {
    throw new Error(`gesto não encontrado em ${perfil.gestureListenerClass}.smali`);
  }
  fs.writeFileSync(arquivo, conteudo, 'utf8');
}
console.log(`tela cheia por gesto: desligada (${perfil.id})`);
