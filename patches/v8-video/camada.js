// Transforma a v7 na v8: vídeo em camada própria e mapa dentro da interface.
// Uso: node camada.js <pasta do apktool com a v7>
//   (envs opcionais: NAVI_PACKAGE=com.fimi.navi.giro, NAVI_LABEL="Navi v8")
const fs = require('fs');
const path = require('path');

const raiz = process.argv[2];
const PACOTE = process.env.NAVI_PACKAGE || 'com.fimi.navi.giro';
const NOME = process.env.NAVI_LABEL || 'Navi v8';
const V = 'Lcom/fimi/app/x8p/media/FimiH264Video;';
const B = 'Lcom/fimi/app/x8p/media/FimiH264Video$b;';
const C = 'Lnavi/ajuste/CamadaVideo;';
const P = 'Lcom/fimi/media/FPVPlayer;';
const T = 'Landroid/view/TextureView;';

function editar(arquivo, mudancas, fim = s => s) {
  const f = path.join(raiz, arquivo);
  let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  for (const [nome, re, novo] of mudancas) {
    if ((s.match(new RegExp(re.source, 'g')) || []).length !== 1) {
      throw new Error(`${arquivo}: ${nome} não encontrado uma única vez`);
    }
    s = s.replace(re, () => novo);
  }
  return () => fs.writeFileSync(f, fim(s));
}

const metodo = ini => new RegExp('\\.method ' + ini.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?\\.end method\\n');
const literal = t => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const gravar = [
  editar('smali_classes2/com/fimi/app/x8p/media/FimiH264Video.smali', [
    ['acesso', metodo(`static synthetic j(${V})${T}`), ''],
    ['fonte', literal(`invoke-virtual {v1, v2}, ${T}->setSurfaceTextureListener(Landroid/view/TextureView$SurfaceTextureListener;)V`), `invoke-virtual {v1, v2}, ${C}->setFonte(Lnavi/ajuste/CamadaVideo$Fonte;)V`],
    ['foto', metodo('public o(Lf7/g;)V'), `.method public o(Lf7/g;)V
    .locals 1

    iput-object p1, p0, ${V}->q:Lf7/g;

    iget-object v0, p0, ${V}->a:${C}

    invoke-virtual {v0, p1}, ${C}->fotografar(Lf7/g;)V

    return-void
.end method
`],
  ], s => s.replaceAll(T, C)),
  editar('smali_classes2/com/fimi/app/x8p/media/FimiH264Video$b.smali', [
    ['interface', literal('.implements Landroid/view/TextureView$SurfaceTextureListener;'), '.implements Lnavi/ajuste/CamadaVideo$Fonte;'],
    ['surgiu', /\.method public onSurfaceTextureAvailable\(Landroid\/graphics\/SurfaceTexture;II\)V\n    \.locals 0\n/, '.method public surgiu(Landroid/view/Surface;)V\n    .locals 2\n'],
    ['registradores', /    iget-object p2, p0, [^\n]*\n[\s\S]*?new-instance p3, Landroid\/view\/Surface;[\s\S]*?invoke-static \{p2, p3\}, /, `    iget-object v0, p0, ${B}->a:${V}\n\n    invoke-static {v0, p1}, `],
    ['sumiu', literal('.method public onSurfaceTextureDestroyed(Landroid/graphics/SurfaceTexture;)Z\n    .locals 1\n'), '.method public sumiu()Landroid/os/Handler;\n    .locals 2\n'],
    ['tamanho', metodo('public onSurfaceTextureSizeChanged(Landroid/graphics/SurfaceTexture;II)V'), ''],
    ['imagem', metodo('public onSurfaceTextureUpdated(Landroid/graphics/SurfaceTexture;)V'), ''],
  ]),
  editar('smali_classes2/h7/a.smali', [
    ['mapa', literal('invoke-direct {p1, v0}, Lcom/mapbox/maps/MapView;-><init>(Landroid/content/Context;)V'), `new-instance v1, Lcom/mapbox/maps/MapInitOptions;

    invoke-direct {v1, v0}, Lcom/mapbox/maps/MapInitOptions;-><init>(Landroid/content/Context;)V

    const/4 v2, 0x1

    invoke-virtual {v1, v2}, Lcom/mapbox/maps/MapInitOptions;->setTextureView(Z)V

    invoke-direct {p1, v0, v1}, Lcom/mapbox/maps/MapView;-><init>(Landroid/content/Context;Lcom/mapbox/maps/MapInitOptions;)V`],
  ]),
  // O histograma também usa camada própria: precisa ficar acima da do vídeo.
  editar('smali_classes2/u6/j.smali', [
    ['histograma', literal('    invoke-virtual {p1}, Landroid/view/SurfaceView;->getHolder()Landroid/view/SurfaceHolder;'), `    const/4 v0, 0x1

    invoke-virtual {p1, v0}, Landroid/view/SurfaceView;->setZOrderMediaOverlay(Z)V

    invoke-virtual {p1}, Landroid/view/SurfaceView;->getHolder()Landroid/view/SurfaceHolder;`],
  ]),
  editar('smali_classes2/u6/t0.smali', [
    ['pausa', literal('Lnavi/ajuste/NaviAjuste;->poupaMapa('), 'Lnavi/ajuste/MapaNaInterface;->poupar('],
  ]),
];

// Nos métodos da fonte, os antigos parâmetros p1/p2 viram v0/v1 (os novos métodos têm menos parâmetros).
gravar.forEach(g => g());
const fb = path.join(raiz, 'smali_classes2/com/fimi/app/x8p/media/FimiH264Video$b.smali');
let b = fs.readFileSync(fb, 'utf8');
b = b.replace(metodo('public surgiu(Landroid/view/Surface;)V'), m => {
  const i = m.indexOf('new-instance p1, Ljava/lang/StringBuilder;');
  if (i < 0) throw new Error('surgiu');
  return m.slice(0, i) + m.slice(i).replace(/\bp1\b/g, 'v0').replace(/\bp2\b/g, 'v1');
});
b = b.replace(metodo('public sumiu()Landroid/os/Handler;'), m => {
  const n = m
    .replace(/\bv0\b/g, 'v1')
    .replace(/\bp1\b/g, 'v0')
    .replace(/    const\/4 v0, 0x1[\s\S]*?return v0\n/, `    invoke-virtual {v0}, ${P}->getRunningHandler()Landroid/os/Handler;\n\n    move-result-object v0\n\n    return-object v0\n`);
  if (!n.includes('getRunningHandler')) throw new Error('sumiu');
  return n;
});
fs.writeFileSync(fb, b);

// Atualiza pacote e rótulo caso ainda venham da v7 ("com.fimi.navi.teste" / "Navi teste").
// No pipeline unificado, correcao.js já pode ter definido NAVI_PACKAGE e NAVI_LABEL.
const fm = path.join(raiz, 'AndroidManifest.xml');
const m = fs.readFileSync(fm, 'utf8');
if (m.includes('com.fimi.navi.teste')) {
  let novoM = m.replaceAll('com.fimi.navi.teste', PACOTE);
  if (novoM.includes('android:label="Navi teste"')) {
    novoM = novoM.replaceAll('android:label="Navi teste"', `android:label="${NOME}"`);
  }
  fs.writeFileSync(fm, novoM);
} else if (!m.includes(PACOTE)) {
  throw new Error(`manifesto: esperado ${PACOTE} ou com.fimi.navi.teste`);
}
console.log('camada: ok');
