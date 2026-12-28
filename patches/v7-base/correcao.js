// Aplica correções de StrokeTextView (se ainda não aplicadas via StrokeTextView.patch)
// e atualiza pacote/rótulo no AndroidManifest.xml e apktool.yml (compatível com Apktool 2.11.1 e 2.12.0+).
// Uso unificado: node correcao.js <pasta do apktool>
//   (envs opcionais: NAVI_PACKAGE=com.fimi.navi.giro, NAVI_LABEL="Navi TX10A")
// Uso legado:    node correcao.js <StrokeTextView.smali> <AndroidManifest.xml> <apktool.yml>
'use strict';

const fs = require('fs');
const path = require('path');

/**
 * Aplica a otimização de setText/requestLayout no StrokeTextView.smali (idempotente).
 * @param {string} conteudo
 * @returns {{ texto: string, alterado: boolean }}
 */
function transformarStrokeTextView(conteudo) {
  const s = conteudo.replace(/\r\n/g, '\n');
  if (s.includes('.field private manter:Z')) {
    return { texto: s, alterado: false };
  }

  const C = 'Lcom/fimi/common/widget/StrokeTextView;';
  if (!s.includes('.field private c:F')) {
    throw new Error('StrokeTextView: campo c:F não encontrado');
  }
  const re = /\.method public setText\(Ljava\/lang\/CharSequence;Landroid\/widget\/TextView\$BufferType;\)V[\s\S]*?\.end method/;
  if (!re.test(s)) {
    throw new Error('StrokeTextView: setText não encontrado');
  }

  const atualizado = s
    .replace('.field private c:F', '.field private c:F\n\n.field private manter:Z')
    .replace(re, () => `.method public setText(Ljava/lang/CharSequence;Landroid/widget/TextView$BufferType;)V
    .locals 2

    iget-object v0, p0, ${C}->a:Landroid/widget/TextView;
    if-eqz v0, :normal
    if-eqz p1, :normal
    instance-of v0, p1, Landroid/text/Spanned;
    if-nez v0, :normal

    invoke-virtual {p0}, Landroid/widget/TextView;->getText()Ljava/lang/CharSequence;
    move-result-object v0
    invoke-static {p1, v0}, Landroid/text/TextUtils;->equals(Ljava/lang/CharSequence;Ljava/lang/CharSequence;)Z
    move-result v0
    if-eqz v0, :mudou
    return-void

    :mudou
    invoke-direct {p0, p1}, ${C}->cabe(Ljava/lang/CharSequence;)Z
    move-result v0
    iput-boolean v0, p0, ${C}->manter:Z
    if-nez v0, :normal
    invoke-static {p0, p1}, Lnavi/ajuste/NaviAjuste;->folga(Landroid/widget/TextView;Ljava/lang/CharSequence;)V

    :normal
    invoke-super {p0, p1, p2}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;Landroid/widget/TextView$BufferType;)V
    const/4 v0, 0x0
    iput-boolean v0, p0, ${C}->manter:Z
    iget-object v0, p0, ${C}->a:Landroid/widget/TextView;
    if-eqz v0, :fim
    invoke-virtual {v0, p1}, Landroid/widget/TextView;->setText(Ljava/lang/CharSequence;)V
    :fim
    return-void
.end method

.method public requestLayout()V
    .locals 1
    iget-boolean v0, p0, ${C}->manter:Z
    if-eqz v0, :normal
    return-void
    :normal
    invoke-super {p0}, Landroid/widget/TextView;->requestLayout()V
    return-void
.end method

.method private cabe(Ljava/lang/CharSequence;)Z
    .locals 5
    const/4 v4, 0x0
    invoke-virtual {p0}, Landroid/view/View;->isLayoutRequested()Z
    move-result v0
    if-nez v0, :nao
    invoke-virtual {p0}, Landroid/view/View;->getWidth()I
    move-result v0
    if-lez v0, :nao

    const/16 v1, 0xa
    invoke-static {p1, v1}, Landroid/text/TextUtils;->indexOf(Ljava/lang/CharSequence;C)I
    move-result v2
    invoke-virtual {p0}, Landroid/widget/TextView;->getText()Ljava/lang/CharSequence;
    move-result-object v3
    invoke-static {v3, v1}, Landroid/text/TextUtils;->indexOf(Ljava/lang/CharSequence;C)I
    move-result v3
    xor-int/2addr v2, v3
    if-ltz v2, :nao

    invoke-virtual {p0}, Landroid/widget/TextView;->getPaint()Landroid/text/TextPaint;
    move-result-object v1
    invoke-static {p1, v1}, Landroid/text/Layout;->getDesiredWidth(Ljava/lang/CharSequence;Landroid/text/TextPaint;)F
    move-result v1
    float-to-int v1, v1
    add-int/lit8 v1, v1, 0x1
    invoke-virtual {p0}, Landroid/widget/TextView;->getCompoundPaddingLeft()I
    move-result v2
    add-int/2addr v1, v2
    invoke-virtual {p0}, Landroid/widget/TextView;->getCompoundPaddingRight()I
    move-result v2
    add-int/2addr v1, v2
    if-gt v1, v0, :nao
    const/4 v4, 0x1
    :nao
    return v4
.end method`);

  return { texto: atualizado, alterado: true };
}

/**
 * Atualiza authorities, permissões dinâmicas e rótulo no AndroidManifest.xml.
 * @param {string} conteudo
 * @param {string} pacote
 * @param {string} rotulo
 * @returns {string}
 */
function transformarManifesto(conteudo, pacote, rotulo) {
  return conteudo
    .replace(/\r\n/g, '\n')
    .replace(/android:authorities="com\.fimi\.app\.x8p\./g, `android:authorities="${pacote}.`)
    .replace(/com\.fimi\.app\.x8p\.DYNAMIC_RECEIVER/g, `${pacote}.DYNAMIC_RECEIVER`)
    .replace(/(<application[^>]*?android:label=")[^"]*"/, `$1${rotulo}"`)
    .replace(
      /(<activity[^>]*?)android:label="[^"]*"([^>]*android:name="com\.fimi\.app\.ui\.SplashActivity")/,
      `$1android:label="${rotulo}"$2`
    );
}

/**
 * Atualiza ou insere `renameManifestPackage` em `apktool.yml`.
 * Compatível com Apktool 2.11.1 (`renameManifestPackage: null`) e Apktool 2.12.0+ (chave omitida).
 * @param {string} conteudo
 * @param {string} pacote
 * @returns {string}
 */
function atualizarApktoolYml(conteudo, pacote) {
  const a = conteudo.replace(/\r\n/g, '\n');

  if (/^[ \t]*renameManifestPackage:.*$/m.test(a)) {
    return a.replace(/^([ \t]*)renameManifestPackage:.*$/m, `$1renameManifestPackage: ${pacote}`);
  }

  if (/^[ \t]*packageInfo:[ \t]*$/m.test(a)) {
    return a.replace(/^([ \t]*)packageInfo:[ \t]*$/m, `$1packageInfo:\n$1  renameManifestPackage: ${pacote}`);
  }

  throw new Error('apktool.yml: campo renameManifestPackage e bloco packageInfo não encontrados');
}

/**
 * Executa todas as transformações com validação prévia (escrita atômica: só grava se tudo passar).
 * @param {string[]} args
 * @param {{ pacote?: string, rotulo?: string }} [opcoes]
 */
function aplicarCorrecao(args, opcoes) {
  if (!Array.isArray(args) || (args.length !== 1 && args.length !== 3)) {
    throw new Error('Informe a pasta do apktool (ou os 3 arquivos no modo legado).');
  }

  const [f, m, y] =
    args.length === 1
      ? [
          path.join(args[0], 'smali_classes2', 'com', 'fimi', 'common', 'widget', 'StrokeTextView.smali'),
          path.join(args[0], 'AndroidManifest.xml'),
          path.join(args[0], 'apktool.yml'),
        ]
      : args;

  const pacote =
    (opcoes && opcoes.pacote) ||
    process.env.NAVI_PACKAGE ||
    (args.length === 1 ? 'com.fimi.navi.giro' : 'com.fimi.navi.teste');
  const rotulo =
    (opcoes && opcoes.rotulo) ||
    process.env.NAVI_LABEL ||
    (args.length === 1 ? 'Navi TX10A' : 'Navi teste');

  if (typeof pacote !== 'string' || pacote.trim().length === 0) {
    throw new Error('correcao: pacote inválido.');
  }
  if (typeof rotulo !== 'string' || rotulo.trim().length === 0) {
    throw new Error('correcao: rótulo inválido.');
  }

  // 1. Leitura e transformação em memória (sem modificar o disco se houver qualquer erro)
  const strokeOriginal = fs.readFileSync(f, 'utf8');
  const manifestoOriginal = fs.readFileSync(m, 'utf8');
  const apktoolOriginal = fs.readFileSync(y, 'utf8');

  const stroke = transformarStrokeTextView(strokeOriginal);
  const manifesto = transformarManifesto(manifestoOriginal, pacote, rotulo);
  const apktool = atualizarApktoolYml(apktoolOriginal, pacote);

  // 2. Gravação após todas as validações passarem
  if (stroke.alterado) {
    fs.writeFileSync(f, stroke.texto, 'utf8');
  }
  fs.writeFileSync(m, manifesto, 'utf8');
  fs.writeFileSync(y, apktool, 'utf8');

  const rels = (manifesto.match(/android:name="\.[^"]*"/g) || []).length;
  const rotEsc = rotulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rots = (manifesto.match(new RegExp(rotEsc, 'g')) || []).length;

  return { pacote, rotulo, rels, rots, strokeAlterado: stroke.alterado };
}

if (require.main === module) {
  try {
    const res = aplicarCorrecao(process.argv.slice(2));
    console.log(
      `correcao: ok (${res.pacote} / "${res.rotulo}"; ${res.rels} nomes relativos; ${res.rots} rótulos)`
    );
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : String(erro));
    process.exit(1);
  }
}

module.exports = {
  transformarStrokeTextView,
  transformarManifesto,
  atualizarApktoolYml,
  aplicarCorrecao,
};
