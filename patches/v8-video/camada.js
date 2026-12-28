// Transforma a v7 na v8: vídeo em camada própria e mapa dentro da interface.
// Uso: node camada.js <pasta do apktool com a v7>
//   (envs opcionais: NAVI_PACKAGE=com.fimi.navi.giro, NAVI_LABEL="Navi v8", NAVI_BASE_PROFILE=auto|v1.1.27|v1.2.31)
'use strict';

const fs = require('fs');
const path = require('path');
const { carregarPerfil } = require('../perfis/carregar');

const raiz = process.argv[2];
if (!raiz) {
  throw new Error('Uso: node camada.js <pasta do apktool com a v7>');
}

const perfil = carregarPerfil(raiz);
const PACOTE = process.env.NAVI_PACKAGE || 'com.fimi.navi.giro';
const NOME = process.env.NAVI_LABEL || 'Navi v8';

const V = 'Lcom/fimi/app/x8p/media/FimiH264Video;';
const B = `L${perfil.videoTextureListenerClass};`;
const C = 'Lnavi/ajuste/CamadaVideo;';
const P = 'Lcom/fimi/media/FPVPlayer;';
const T = 'Landroid/view/TextureView;';
const S = `L${perfil.shotInterfaceClass};`;

const escaparRegex = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const metodo = ini => new RegExp('\\.method ' + escaparRegex(ini) + '[\\s\\S]*?\\.end method(?:\\n|$)');
const literal = t => new RegExp(escaparRegex(t));

const getterTextureView = new RegExp(
  `\\.method static (?:bridge )?synthetic ${escaparRegex(perfil.videoTextureGetter)}\\(${escaparRegex(V)}\\)${escaparRegex(T)}[\\s\\S]*?\\.end method(?:\\n|$)`
);

function editar(arquivo, mudancas, fim = s => s) {
  const f = path.join(raiz, arquivo);
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (const [nome, re, novo] of mudancas) {
    if ((s.match(new RegExp(re.source, 'g')) || []).length !== 1) {
      throw new Error(`${arquivo}: ${nome} não encontrado uma única vez`);
    }
    s = s.replace(re, () => novo);
  }
  const saida = fim(s);
  return () => fs.writeFileSync(f, saida, 'utf8');
}

// Nos métodos da fonte, os antigos parâmetros p1/p2 viram v0/v1 (os novos métodos têm menos parâmetros).
function ajustarRegistradoresFonte(b) {
  let achouSurgiu = false;
  let saida = b.replace(metodo('public surgiu(Landroid/view/Surface;)V'), m => {
    achouSurgiu = true;
    const i = m.indexOf('new-instance p1, Ljava/lang/StringBuilder;');
    if (i < 0) throw new Error('surgiu: StringBuilder não encontrado');
    return m.slice(0, i) + m.slice(i).replace(/\bp1\b/g, 'v0').replace(/\bp2\b/g, 'v1');
  });
  if (!achouSurgiu) throw new Error('surgiu: método não encontrado');

  let achouSumiu = false;
  saida = saida.replace(metodo('public sumiu()Landroid/os/Handler;'), m => {
    achouSumiu = true;
    const n = m
      .replace(/\bv0\b/g, 'v1')
      .replace(/\bp1\b/g, 'v0')
      .replace(
        /    const\/4 v0, 0x1[\s\S]*?return v0\n/,
        `    invoke-virtual {v0}, ${P}->getRunningHandler()Landroid/os/Handler;\n\n    move-result-object v0\n\n    return-object v0\n`
      );
    if (!n.includes('getRunningHandler')) throw new Error('sumiu: retorno não encontrado');
    return n;
  });
  if (!achouSumiu) throw new Error('sumiu: método não encontrado');

  return saida;
}

const gravar = [
  editar('smali_classes2/com/fimi/app/x8p/media/FimiH264Video.smali', [
    ['acesso', getterTextureView, ''],
    [
      'fonte',
      literal(`invoke-virtual {v1, v2}, ${T}->setSurfaceTextureListener(Landroid/view/TextureView$SurfaceTextureListener;)V`),
      `invoke-virtual {v1, v2}, ${C}->setFonte(Lnavi/ajuste/CamadaVideo$Fonte;)V`,
    ],
    [
      'foto',
      metodo(`public o(${S})V`),
      `.method public o(${S})V
    .locals 1

    iput-object p1, p0, ${V}->q:${S}

    iget-object v0, p0, ${V}->a:${C}

    invoke-virtual {v0, p1}, ${C}->fotografar(Ljava/lang/Object;)V

    return-void
.end method
`,
    ],
  ], s => s.replaceAll(T, C)),
  editar(`smali_classes2/${perfil.videoTextureListenerClass}.smali`, [
    ['interface', literal('.implements Landroid/view/TextureView$SurfaceTextureListener;'), '.implements Lnavi/ajuste/CamadaVideo$Fonte;'],
    [
      'surgiu',
      /\.method public onSurfaceTextureAvailable\(Landroid\/graphics\/SurfaceTexture;II\)V\n    \.locals 0\n/,
      '.method public surgiu(Landroid/view/Surface;)V\n    .locals 2\n',
    ],
    [
      'registradores',
      /    iget-object p2, p0, [^\n]*\n[\s\S]*?new-instance p3, Landroid\/view\/Surface;[\s\S]*?invoke-static \{p2, p3\}, /,
      `    iget-object v0, p0, ${B}->a:${V}\n\n    invoke-static {v0, p1}, `,
    ],
    [
      'sumiu',
      literal('.method public onSurfaceTextureDestroyed(Landroid/graphics/SurfaceTexture;)Z\n    .locals 1\n'),
      '.method public sumiu()Landroid/os/Handler;\n    .locals 2\n',
    ],
    ['tamanho', metodo('public onSurfaceTextureSizeChanged(Landroid/graphics/SurfaceTexture;II)V'), ''],
    ['imagem', metodo('public onSurfaceTextureUpdated(Landroid/graphics/SurfaceTexture;)V'), ''],
  ], ajustarRegistradoresFonte),
  editar(`smali_classes2/${perfil.boxMapClass}.smali`, [
    [
      'mapa',
      literal('invoke-direct {p1, v0}, Lcom/mapbox/maps/MapView;-><init>(Landroid/content/Context;)V'),
      `new-instance v1, Lcom/mapbox/maps/MapInitOptions;

    invoke-direct {v1, v0}, Lcom/mapbox/maps/MapInitOptions;-><init>(Landroid/content/Context;)V

    const/4 v2, 0x1

    invoke-virtual {v1, v2}, Lcom/mapbox/maps/MapInitOptions;->setTextureView(Z)V

    invoke-direct {p1, v0, v1}, Lcom/mapbox/maps/MapView;-><init>(Landroid/content/Context;Lcom/mapbox/maps/MapInitOptions;)V`,
    ],
  ]),
  // O histograma também usa camada própria: precisa ficar acima da do vídeo.
  editar(`smali_classes2/${perfil.histogramClass}.smali`, [
    [
      'histograma',
      literal('    invoke-virtual {p1}, Landroid/view/SurfaceView;->getHolder()Landroid/view/SurfaceHolder;'),
      `    const/4 v0, 0x1

    invoke-virtual {p1, v0}, Landroid/view/SurfaceView;->setZOrderMediaOverlay(Z)V

    invoke-virtual {p1}, Landroid/view/SurfaceView;->getHolder()Landroid/view/SurfaceHolder;`,
    ],
  ]),
  editar(`smali_classes2/${perfil.mapControllerClass}.smali`, [
    ['pausa', literal('Lnavi/ajuste/NaviAjuste;->poupaMapa('), 'Lnavi/ajuste/MapaNaInterface;->poupar('],
  ]),
];

// Atualiza pacote e rótulo caso ainda venham da v7 ("com.fimi.navi.teste" / "Navi teste").
// No pipeline unificado, correcao.js já pode ter definido NAVI_PACKAGE e NAVI_LABEL.
const fm = path.join(raiz, 'AndroidManifest.xml');
const manifesto = fs.readFileSync(fm, 'utf8');
let gravarManifesto = null;
if (manifesto.includes('com.fimi.navi.teste')) {
  let novoManifesto = manifesto.replaceAll('com.fimi.navi.teste', PACOTE);
  if (novoManifesto.includes('android:label="Navi teste"')) {
    novoManifesto = novoManifesto.replaceAll('android:label="Navi teste"', `android:label="${NOME}"`);
  }
  gravarManifesto = () => fs.writeFileSync(fm, novoManifesto, 'utf8');
} else if (!manifesto.includes(PACOTE)) {
  throw new Error(`manifesto: esperado ${PACOTE} ou com.fimi.navi.teste`);
}

gravar.forEach(g => g());
if (gravarManifesto) gravarManifesto();
console.log(`camada: ok (${perfil.id})`);
