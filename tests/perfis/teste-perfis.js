// Testes unitários e dry-run da camada de perfis (V1.2.31+) e patches v7-base.
// Executa sem dependências externas em Linux (CI) e Windows.
'use strict';

const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ_REPO = path.resolve(__dirname, '..', '..');
const CARREGAR_PATH = path.join(RAIZ_REPO, 'patches', 'perfis', 'carregar.js');
const {
  PERFIS_SUPORTADOS,
  CHAVES_ESPERADAS,
  validarPerfil,
  detectarPerfil,
  carregarPerfil,
} = require(CARREGAR_PATH);
const { aplicarBarraInferior, ESPERADO_ICONES, ESPERADO_TEXTOS } = require(
  path.join(RAIZ_REPO, 'patches', 'v7-base', 'barra-inferior.js')
);
const { aplicarCorrecao, atualizarApktoolYml } = require(
  path.join(RAIZ_REPO, 'patches', 'v7-base', 'correcao.js')
);
const { aplicarMapa } = require(
  path.join(RAIZ_REPO, 'patches', 'v7-base', 'mapa.js')
);

let passados = 0;

/**
 * Executa um caso de teste isolado.
 * @param {string} nome
 * @param {() => void} fn
 */
function caso(nome, fn) {
  try {
    fn();
    passados++;
    console.log(`  [OK] ${nome}`);
  } catch (erro) {
    console.error(`  [FALHA] ${nome}`);
    throw erro;
  }
}

/**
 * Cria arquivo (e diretórios pais) dentro de um diretório temporário.
 * @param {string} base
 * @param {string} rel
 * @param {string} conteudo
 */
function criarArquivo(base, rel, conteudo) {
  const destino = path.join(base, ...rel.split('/'));
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, conteudo, 'utf8');
  return destino;
}

/**
 * Gera um fixture mínimo de barra inferior com contagens configuráveis.
 * @param {string} classeSmali
 * @param {number} nIcones
 * @param {number} nTextosCharSeq
 * @param {number} nTextosInt
 */
function gerarSmaliBarra(classeSmali, nIcones, nTextosCharSeq, nTextosInt) {
  const linhas = [
    `.class public L${classeSmali};`,
    '.super Ljava/lang/Object;',
    '',
    '.method public atualizar()V',
    '    .locals 5',
  ];
  for (let i = 0; i < nIcones; i++) {
    linhas.push(
      '    invoke-virtual {v0, p1, v1, v1, v1}, Landroid/widget/TextView;->setCompoundDrawablesWithIntrinsicBounds(IIII)V'
    );
  }
  for (let i = 0; i < nTextosCharSeq; i++) {
    linhas.push('    invoke-virtual {v0, p1}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;)V');
  }
  for (let i = 0; i < nTextosInt; i++) {
    linhas.push('    invoke-virtual {v0, v1}, Landroid/widget/TextView;->setText(I)V');
  }
  linhas.push('    return-void', '.end method', '');
  return linhas.join('\n');
}

/**
 * Cria estrutura mínima para testar correcao.js.
 * @param {string} dir
 * @param {string} apktoolYml
 * @param {boolean} [strokeJaAplicado]
 */
function criarFixtureCorrecao(dir, apktoolYml, strokeJaAplicado = false) {
  const stroke = strokeJaAplicado
    ? [
        '.class public Lcom/fimi/common/widget/StrokeTextView;',
        '.field private c:F',
        '.field private manter:Z',
        '.method public setText(Ljava/lang/CharSequence;Landroid/widget/TextView$BufferType;)V',
        '    return-void',
        '.end method',
      ].join('\n')
    : [
        '.class public Lcom/fimi/common/widget/StrokeTextView;',
        '.field private c:F',
        '.method public setText(Ljava/lang/CharSequence;Landroid/widget/TextView$BufferType;)V',
        '    .locals 1',
        '    invoke-super {p0, p1, p2}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;Landroid/widget/TextView$BufferType;)V',
        '    return-void',
        '.end method',
      ].join('\n');

  const manifest = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.fimi.app.x8p">',
    '    <permission android:name="com.fimi.app.x8p.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"/>',
    '    <application android:label="@string/app_product_name">',
    '        <provider android:authorities="com.fimi.app.x8p.androidx-startup" android:name="androidx.startup.InitializationProvider"/>',
    '        <provider android:authorities="com.fimi.app.x8p.zendesk.messaging.provider" android:name="zendesk.Provider"/>',
    '    </application>',
    '</manifest>',
    '',
  ].join('\n');

  criarArquivo(dir, 'smali_classes2/com/fimi/common/widget/StrokeTextView.smali', stroke);
  criarArquivo(dir, 'AndroidManifest.xml', manifest);
  criarArquivo(dir, 'apktool.yml', apktoolYml);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'navi-perfis-test-'));

try {
  console.log('Executando testes de perfis (V1.2.31+) e v7-base...');

  // 1. Integridade do JSON v1.2.31
  caso('JSON v1.2.31 possui todas as 19 chaves válidas e imutáveis', () => {
    const p = carregarPerfil(tmp, 'v1.2.31');

    const chaves = Object.keys(p).sort();
    const esperadas = [...CHAVES_ESPERADAS].sort();

    assert.deepStrictEqual(chaves, esperadas);
    assert.strictEqual(chaves.length, 19);

    assert.strictEqual(p.id, 'v1.2.31');
    assert.strictEqual(p.javaDir, 'v1231');
    assert.deepStrictEqual([...p.nightMethods], ['T0', 'U0']);
    assert.strictEqual(p.bottomBarClass, 'a7/o0');
    assert.strictEqual(p.mapControllerClass, 'a7/t0');
    assert.strictEqual(p.absMapClass, 'o7/e');
    assert.strictEqual(p.shotInterfaceClass, 'l7/g');
    assert.strictEqual(p.hostConnectClass, 'h9/p');
    assert.strictEqual(p.sessionManagerClass, 'e9/h');

    assert.ok(Object.isFrozen(p));
    assert.ok(Object.isFrozen(p.nightMethods));
    assert.deepStrictEqual([...PERFIS_SUPORTADOS], ['v1.2.31']);
  });

  caso('validarPerfil rejeita chaves ausentes, extras ou tipos inválidos', () => {
    const valido = { ...carregarPerfil(tmp, 'v1.2.31'), nightMethods: ['T0', 'U0'] };
    const semChave = { ...valido };
    delete semChave.shotInterfaceClass;
    assert.throws(() => validarPerfil(semChave, 'v1.2.31'), /ausentes/);

    const comExtra = { ...valido, extraInvalida: 'x' };
    assert.throws(() => validarPerfil(comExtra, 'v1.2.31'), /não reconhecidas/);

    const nightVazio = { ...valido, nightMethods: [] };
    assert.throws(() => validarPerfil(nightVazio, 'v1.2.31'), /nightMethods/);
  });

  // 2. Detecção automática e override
  const dir1231 = path.join(tmp, 'base-1231');
  criarArquivo(dir1231, 'smali_classes2/a7/o0.smali', '.class public La7/o0;\n');
  criarArquivo(dir1231, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');

  const dirDesconhecida = path.join(tmp, 'base-desconhecida');
  criarArquivo(dirDesconhecida, 'smali_classes2/z9/z9.smali', '.class public Lz9/z9;\n');

  const dirParcial = path.join(tmp, 'base-parcial');
  criarArquivo(dirParcial, 'smali_classes2/a7/o0.smali', '.class public La7/o0;\n');

  caso('detectarPerfil identifica automaticamente v1.2.31', () => {
    assert.strictEqual(detectarPerfil(dir1231), 'v1.2.31');
    assert.strictEqual(carregarPerfil(dir1231).id, 'v1.2.31');
  });

  caso('carregarPerfil respeita override explícito e NAVI_BASE_PROFILE', () => {
    assert.strictEqual(carregarPerfil(dirDesconhecida, 'v1.2.31').id, 'v1.2.31');

    const anterior = process.env.NAVI_BASE_PROFILE;
    try {
      process.env.NAVI_BASE_PROFILE = 'v1.2.31';
      assert.strictEqual(carregarPerfil(dirDesconhecida).id, 'v1.2.31');
    } finally {
      if (anterior === undefined) {
        delete process.env.NAVI_BASE_PROFILE;
      } else {
        process.env.NAVI_BASE_PROFILE = anterior;
      }
    }
  });

  caso('detectarPerfil e carregarPerfil falham com erro claro em base antiga/desconhecida ou perfil inválido', () => {
    assert.throws(() => detectarPerfil(dirDesconhecida), /FIMI Navi 3\.0 V1\.2\.31/);
    assert.throws(() => detectarPerfil(dirParcial), /FIMI Navi 3\.0 V1\.2\.31/);
    assert.throws(() => detectarPerfil(path.join(tmp, 'inexistente')), /pasta não encontrada/);
    assert.throws(() => carregarPerfil(dir1231, 'v9.9.9'), /perfil inválido/);
  });

  caso('CLI carregar.js suporta saída padrão, --java-dir e --json', () => {
    const envLimpo = { ...process.env };
    delete envLimpo.NAVI_BASE_PROFILE;

    const id = execFileSync(process.execPath, [CARREGAR_PATH, dir1231], { env: envLimpo, encoding: 'utf8' }).trim();
    const dirJava = execFileSync(process.execPath, [CARREGAR_PATH, dir1231, 'auto', '--java-dir'], {
      env: envLimpo,
      encoding: 'utf8',
    }).trim();
    const jsonRaw = execFileSync(process.execPath, [CARREGAR_PATH, dirDesconhecida, 'v1.2.31', '--json'], {
      env: envLimpo,
      encoding: 'utf8',
    });

    assert.strictEqual(id, 'v1.2.31');
    assert.strictEqual(dirJava, 'v1231');
    const parsed = JSON.parse(jsonRaw);
    assert.strictEqual(parsed.id, 'v1.2.31');
    assert.strictEqual(parsed.javaDir, 'v1231');
  });

  // 3. Dry-run de barra-inferior.js
  caso('barra-inferior.js substitui 15 ícones + 13 textos e é idempotente em v1.2.31', () => {
    const dir = path.join(tmp, 'barra-v1231');
    const smali = criarArquivo(
      dir,
      'smali_classes2/a7/o0.smali',
      gerarSmaliBarra('a7/o0', ESPERADO_ICONES, 7, 6)
    );
    criarArquivo(dir, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');

    const r1 = aplicarBarraInferior(dir);
    assert.strictEqual(r1.perfil, 'v1.2.31');
    assert.strictEqual(r1.alterado, true);
    assert.strictEqual(r1.icones, 15);
    assert.strictEqual(r1.textos, 13);

    const conteudoApos1 = fs.readFileSync(smali, 'utf8');
    assert.ok(!conteudoApos1.includes('setCompoundDrawablesWithIntrinsicBounds'));
    assert.ok(!conteudoApos1.includes('->setText('));
    assert.strictEqual((conteudoApos1.match(/NaviAjuste;->icones/g) || []).length, 15);
    assert.strictEqual((conteudoApos1.match(/NaviAjuste;->texto/g) || []).length, 13);

    const mtimeAntes = fs.statSync(smali).mtimeMs;
    const r2 = aplicarBarraInferior(dir);
    const mtimeDepois = fs.statSync(smali).mtimeMs;
    assert.strictEqual(r2.alterado, false);
    assert.strictEqual(r2.icones, 15);
    assert.strictEqual(r2.textos, 13);
    assert.strictEqual(mtimeDepois, mtimeAntes);
  });

  caso('barra-inferior.js falha quando a contagem de chamadas diverge de 15 + 13', () => {
    const dir = path.join(tmp, 'barra-invalida');
    criarArquivo(dir, 'smali_classes2/a7/o0.smali', gerarSmaliBarra('a7/o0', 14, 7, 6));
    criarArquivo(dir, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');
    assert.throws(() => aplicarBarraInferior(dir), /contagem inesperada/);
  });

  // 4. Dry-run de mapa.js
  caso('mapa.js aplica poupaMapa corretamente em v1.2.31', () => {
    const dir = path.join(tmp, 'mapa-v1231');
    criarArquivo(dir, 'smali_classes2/a7/o0.smali', '.class public La7/o0;\n');
    criarArquivo(dir, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');
    const smali = criarArquivo(
      dir,
      'smali_classes2/a7/t0.smali',
      [
        '.class public La7/t0;',
        '.field a:Lo7/e;',
        '.field private d:Landroid/widget/RelativeLayout;',
        '.method public u(Landroid/view/View;)V',
        '    .locals 3',
        '    invoke-interface {v1}, Lo7/h;->b()Landroid/view/View;',
        '    invoke-direct {p0}, La7/t0;->F()V',
        '    return-void',
        '.end method',
        '',
      ].join('\n')
    );

    const res = aplicarMapa(dir);
    assert.strictEqual(res.perfil, 'v1.2.31');
    const out = fs.readFileSync(smali, 'utf8');
    assert.ok(out.includes('iget-object v0, p0, La7/t0;->a:Lo7/e;'));
    assert.ok(out.includes('iget-object v1, p0, La7/t0;->d:Landroid/widget/RelativeLayout;'));
    assert.ok(out.includes('NaviAjuste;->poupaMapa(Landroid/view/View;Landroid/view/View;)V'));
    assert.throws(() => aplicarMapa(dir), /já aplicado/);
  });

  // 5. Dry-run de correcao.js (Apktool 2.12.0+ com chave omitida, substituição de chave existente e escrita atômica)
  caso('correcao.js insere renameManifestPackage sob packageInfo no Apktool 2.12.0+ e substitui sem duplicar', () => {
    const dir = path.join(tmp, 'correcao-212');
    const yml212 = [
      'version: 2.12.0',
      'packageInfo:',
      '  forcedPackageId: 127',
      'versionInfo:',
      '  versionCode: 31',
      '  versionName: V1.2.31.20502',
      '',
    ].join('\n');
    criarFixtureCorrecao(dir, yml212, false);

    const res = aplicarCorrecao([dir], { pacote: 'com.fimi.navi.giro', rotulo: 'Navi TX10A' });
    assert.strictEqual(res.strokeAlterado, true);
    assert.strictEqual(res.rots, 1);

    const ymlOut = fs.readFileSync(path.join(dir, 'apktool.yml'), 'utf8');
    assert.ok(
      ymlOut.includes('packageInfo:\n  renameManifestPackage: com.fimi.navi.giro\n  forcedPackageId: 127')
    );

    const manifestOut = fs.readFileSync(path.join(dir, 'AndroidManifest.xml'), 'utf8');
    assert.ok(manifestOut.includes('android:authorities="com.fimi.navi.giro.androidx-startup"'));
    assert.ok(manifestOut.includes('com.fimi.navi.giro.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'));
    assert.ok(manifestOut.includes('android:label="Navi TX10A"'));

    const strokeOut = fs.readFileSync(
      path.join(dir, 'smali_classes2/com/fimi/common/widget/StrokeTextView.smali'),
      'utf8'
    );
    assert.ok(strokeOut.includes('.field private manter:Z'));

    // Segunda execução deve substituir em vez de duplicar e manter StrokeTextView idempotente
    const res2 = aplicarCorrecao([dir], { pacote: 'com.fimi.navi.outro', rotulo: 'Navi TX10A' });
    assert.strictEqual(res2.strokeAlterado, false);
    const ymlOut2 = fs.readFileSync(path.join(dir, 'apktool.yml'), 'utf8');
    assert.strictEqual((ymlOut2.match(/renameManifestPackage:/g) || []).length, 1);
    assert.ok(ymlOut2.includes('  renameManifestPackage: com.fimi.navi.outro'));
  });

  caso('correcao.js valida antes de gravar (escrita atômica quando apktool.yml falha)', () => {
    const dir = path.join(tmp, 'correcao-atomica');
    criarFixtureCorrecao(dir, 'version: 2.12.0\n# sem packageInfo\n', false);

    const strokePath = path.join(dir, 'smali_classes2/com/fimi/common/widget/StrokeTextView.smali');
    const manifestPath = path.join(dir, 'AndroidManifest.xml');
    const strokeAntes = fs.readFileSync(strokePath, 'utf8');
    const manifestAntes = fs.readFileSync(manifestPath, 'utf8');

    assert.throws(
      () => aplicarCorrecao([dir], { pacote: 'com.fimi.navi.giro', rotulo: 'Navi TX10A' }),
      /packageInfo não encontrados/
    );

    assert.strictEqual(fs.readFileSync(strokePath, 'utf8'), strokeAntes);
    assert.strictEqual(fs.readFileSync(manifestPath, 'utf8'), manifestAntes);
    assert.throws(() => atualizarApktoolYml('version: 2.12.0\n', 'com.teste'), /packageInfo/);
  });

  console.log(`\nTodos os ${passados} testes de perfis/v7-base passaram!`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
