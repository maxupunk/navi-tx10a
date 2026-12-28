// Testes unitários e dry-run da camada de perfis (v1.1.27 / v1.2.31) e patches v7-base.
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
  console.log('Executando testes de perfis e v7-base...');

  // 1. Integridade dos JSONs
  caso('JSONs v1.1.27 e v1.2.31 possuem exatamente as mesmas 19 chaves válidas', () => {
    const p1 = carregarPerfil(tmp, 'v1.1.27');
    const p2 = carregarPerfil(tmp, 'v1.2.31');

    const chaves1 = Object.keys(p1).sort();
    const chaves2 = Object.keys(p2).sort();
    const esperadas = [...CHAVES_ESPERADAS].sort();

    assert.deepStrictEqual(chaves1, esperadas);
    assert.deepStrictEqual(chaves2, esperadas);
    assert.strictEqual(chaves1.length, 19);

    assert.strictEqual(p1.id, 'v1.1.27');
    assert.strictEqual(p1.javaDir, 'v1127');
    assert.deepStrictEqual([...p1.nightMethods], ['I0', 'J0']);
    assert.strictEqual(p1.bottomBarClass, 'u6/o0');
    assert.strictEqual(p1.shotInterfaceClass, 'f7/g');

    assert.strictEqual(p2.id, 'v1.2.31');
    assert.strictEqual(p2.javaDir, 'v1231');
    assert.deepStrictEqual([...p2.nightMethods], ['T0', 'U0']);
    assert.strictEqual(p2.bottomBarClass, 'a7/o0');
    assert.strictEqual(p2.shotInterfaceClass, 'l7/g');

    assert.ok(Object.isFrozen(p1));
    assert.ok(Object.isFrozen(p1.nightMethods));
    assert.deepStrictEqual([...PERFIS_SUPORTADOS], ['v1.1.27', 'v1.2.31']);
  });

  caso('validarPerfil rejeita chaves ausentes, extras ou tipos inválidos', () => {
    const valido = { ...carregarPerfil(tmp, 'v1.1.27'), nightMethods: ['I0', 'J0'] };
    const semChave = { ...valido };
    delete semChave.shotInterfaceClass;
    assert.throws(() => validarPerfil(semChave, 'v1.1.27'), /ausentes/);

    const comExtra = { ...valido, extraInvalida: 'x' };
    assert.throws(() => validarPerfil(comExtra, 'v1.1.27'), /não reconhecidas/);

    const nightVazio = { ...valido, nightMethods: [] };
    assert.throws(() => validarPerfil(nightVazio, 'v1.1.27'), /nightMethods/);
  });

  // 2. Detecção automática e override
  const dir1127 = path.join(tmp, 'base-1127');
  criarArquivo(dir1127, 'smali_classes2/u6/o0.smali', '.class public Lu6/o0;\n');
  criarArquivo(dir1127, 'smali_classes2/a9/p.smali', '.class public La9/p;\n');

  const dir1231 = path.join(tmp, 'base-1231');
  criarArquivo(dir1231, 'smali_classes2/a7/o0.smali', '.class public La7/o0;\n');
  criarArquivo(dir1231, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');

  const dirDesconhecida = path.join(tmp, 'base-desconhecida');
  criarArquivo(dirDesconhecida, 'smali_classes2/z9/z9.smali', '.class public Lz9/z9;\n');

  const dirAmbigua = path.join(tmp, 'base-ambigua');
  criarArquivo(dirAmbigua, 'smali_classes2/u6/o0.smali', '.class public Lu6/o0;\n');
  criarArquivo(dirAmbigua, 'smali_classes2/a9/p.smali', '.class public La9/p;\n');
  criarArquivo(dirAmbigua, 'smali_classes2/a7/o0.smali', '.class public La7/o0;\n');
  criarArquivo(dirAmbigua, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');

  caso('detectarPerfil identifica automaticamente v1.1.27 e v1.2.31', () => {
    assert.strictEqual(detectarPerfil(dir1127), 'v1.1.27');
    assert.strictEqual(detectarPerfil(dir1231), 'v1.2.31');
    assert.strictEqual(carregarPerfil(dir1127).id, 'v1.1.27');
    assert.strictEqual(carregarPerfil(dir1231).id, 'v1.2.31');
  });

  caso('carregarPerfil respeita override explícito e NAVI_BASE_PROFILE', () => {
    assert.strictEqual(carregarPerfil(dir1127, 'v1.2.31').id, 'v1.2.31');
    assert.strictEqual(carregarPerfil(dir1231, 'v1.1.27').id, 'v1.1.27');

    const anterior = process.env.NAVI_BASE_PROFILE;
    try {
      process.env.NAVI_BASE_PROFILE = 'v1.2.31';
      assert.strictEqual(carregarPerfil(dir1127).id, 'v1.2.31');
      assert.strictEqual(carregarPerfil(dir1127, 'v1.1.27').id, 'v1.1.27');
    } finally {
      if (anterior === undefined) {
        delete process.env.NAVI_BASE_PROFILE;
      } else {
        process.env.NAVI_BASE_PROFILE = anterior;
      }
    }
  });

  caso('detectarPerfil e carregarPerfil falham com erro claro em pasta desconhecida/ambígua/perfil inválido', () => {
    assert.throws(() => detectarPerfil(dirDesconhecida), /versão base desconhecida/);
    assert.throws(() => detectarPerfil(dirAmbigua), /base ambígua/);
    assert.throws(() => detectarPerfil(path.join(tmp, 'inexistente')), /pasta não encontrada/);
    assert.throws(() => carregarPerfil(dir1127, 'v9.9.9'), /perfil inválido/);
  });

  caso('CLI carregar.js suporta saída padrão, --java-dir e --json', () => {
    const envLimpo = { ...process.env };
    delete envLimpo.NAVI_BASE_PROFILE;

    const id1 = execFileSync(process.execPath, [CARREGAR_PATH, dir1127], { env: envLimpo, encoding: 'utf8' }).trim();
    const dirJava2 = execFileSync(process.execPath, [CARREGAR_PATH, dir1231, 'auto', '--java-dir'], {
      env: envLimpo,
      encoding: 'utf8',
    }).trim();
    const jsonRaw = execFileSync(process.execPath, [CARREGAR_PATH, dir1127, 'v1.2.31', '--json'], {
      env: envLimpo,
      encoding: 'utf8',
    });

    assert.strictEqual(id1, 'v1.1.27');
    assert.strictEqual(dirJava2, 'v1231');
    const parsed = JSON.parse(jsonRaw);
    assert.strictEqual(parsed.id, 'v1.2.31');
    assert.strictEqual(parsed.javaDir, 'v1231');
  });

  // 3. Dry-run de barra-inferior.js
  caso('barra-inferior.js substitui 15 ícones + 13 textos e é idempotente em v1.1.27 e v1.2.31', () => {
    for (const [id, classe, marcadorExtra] of [
      ['v1.1.27', 'u6/o0', 'a9/p.smali'],
      ['v1.2.31', 'a7/o0', 'h9/p.smali'],
    ]) {
      const dir = path.join(tmp, `barra-${id}`);
      const smali = criarArquivo(
        dir,
        `smali_classes2/${classe}.smali`,
        gerarSmaliBarra(classe, ESPERADO_ICONES, 7, 6)
      );
      criarArquivo(dir, `smali_classes2/${marcadorExtra}`, '.class public Lx;\n');

      const r1 = aplicarBarraInferior(dir);
      assert.strictEqual(r1.perfil, id);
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
    }
  });

  caso('barra-inferior.js falha quando a contagem de chamadas diverge de 15 + 13', () => {
    const dir = path.join(tmp, 'barra-invalida');
    criarArquivo(dir, 'smali_classes2/a7/o0.smali', gerarSmaliBarra('a7/o0', 14, 7, 6));
    criarArquivo(dir, 'smali_classes2/h9/p.smali', '.class public Lh9/p;\n');
    assert.throws(() => aplicarBarraInferior(dir), /contagem inesperada/);
  });

  // 4. Dry-run de mapa.js
  caso('mapa.js aplica poupaMapa corretamente em v1.1.27 e v1.2.31', () => {
    for (const [id, mapaCls, absCls, barCls, radioCls] of [
      ['v1.1.27', 'u6/t0', 'i7/e', 'u6/o0', 'a9/p'],
      ['v1.2.31', 'a7/t0', 'o7/e', 'a7/o0', 'h9/p'],
    ]) {
      const dir = path.join(tmp, `mapa-${id}`);
      criarArquivo(dir, `smali_classes2/${barCls}.smali`, '.class public Lx;\n');
      criarArquivo(dir, `smali_classes2/${radioCls}.smali`, '.class public Ly;\n');
      const smali = criarArquivo(
        dir,
        `smali_classes2/${mapaCls}.smali`,
        [
          `.class public L${mapaCls};`,
          `.field a:L${absCls};`,
          '.field private d:Landroid/widget/RelativeLayout;',
          '.method public u(Landroid/view/View;)V',
          '    .locals 3',
          `    invoke-interface {v1}, L${absCls.split('/')[0]}/h;->b()Landroid/view/View;`,
          `    invoke-direct {p0}, L${mapaCls};->F()V`,
          '    return-void',
          '.end method',
          '',
        ].join('\n')
      );

      const res = aplicarMapa(dir);
      assert.strictEqual(res.perfil, id);
      const out = fs.readFileSync(smali, 'utf8');
      assert.ok(out.includes(`iget-object v0, p0, L${mapaCls};->a:L${absCls};`));
      assert.ok(out.includes(`iget-object v1, p0, L${mapaCls};->d:Landroid/widget/RelativeLayout;`));
      assert.ok(out.includes('NaviAjuste;->poupaMapa(Landroid/view/View;Landroid/view/View;)V'));
      assert.throws(() => aplicarMapa(dir), /já aplicado/);
    }
  });

  // 5. Dry-run de correcao.js (Apktool 2.11.1, Apktool 2.12.0+ e escrita atômica)
  caso('correcao.js suporta Apktool 2.11.1 (renameManifestPackage existente)', () => {
    const dir = path.join(tmp, 'correcao-211');
    const yml211 = [
      'version: 2.11.1',
      'packageInfo:',
      "  forcedPackageId: '127'",
      '  renameManifestPackage: null',
      'versionInfo:',
      "  versionCode: '27'",
      '',
    ].join('\n');
    criarFixtureCorrecao(dir, yml211);

    const res = aplicarCorrecao([dir], { pacote: 'com.fimi.navi.giro', rotulo: 'Navi TX10A' });
    assert.strictEqual(res.strokeAlterado, true);
    assert.strictEqual(res.rots, 1);

    const ymlOut = fs.readFileSync(path.join(dir, 'apktool.yml'), 'utf8');
    assert.ok(ymlOut.includes('  renameManifestPackage: com.fimi.navi.giro'));
    assert.ok(!ymlOut.includes('renameManifestPackage: null'));

    const manifestOut = fs.readFileSync(path.join(dir, 'AndroidManifest.xml'), 'utf8');
    assert.ok(manifestOut.includes('android:authorities="com.fimi.navi.giro.androidx-startup"'));
    assert.ok(manifestOut.includes('com.fimi.navi.giro.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'));
    assert.ok(manifestOut.includes('android:label="Navi TX10A"'));

    const strokeOut = fs.readFileSync(
      path.join(dir, 'smali_classes2/com/fimi/common/widget/StrokeTextView.smali'),
      'utf8'
    );
    assert.ok(strokeOut.includes('.field private manter:Z'));
  });

  caso('correcao.js suporta Apktool 2.12.0+ (insere renameManifestPackage sob packageInfo)', () => {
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
    criarFixtureCorrecao(dir, yml212, true);

    const res = aplicarCorrecao([dir], { pacote: 'com.fimi.navi.giro', rotulo: 'Navi TX10A' });
    assert.strictEqual(res.strokeAlterado, false);

    const ymlOut = fs.readFileSync(path.join(dir, 'apktool.yml'), 'utf8');
    assert.ok(
      ymlOut.includes('packageInfo:\n  renameManifestPackage: com.fimi.navi.giro\n  forcedPackageId: 127')
    );

    // Segunda execução deve substituir em vez de duplicar
    aplicarCorrecao([dir], { pacote: 'com.fimi.navi.outro', rotulo: 'Navi TX10A' });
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
