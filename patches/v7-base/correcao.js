// Aplica correções de StrokeTextView (se ainda não aplicadas via StrokeTextView.patch)
// e atualiza pacote/rótulo no AndroidManifest.xml e apktool.yml.
// Uso unificado: node correcao.js <pasta do apktool>
//   (envs opcionais: NAVI_PACKAGE=com.fimi.navi.giro, NAVI_LABEL="Navi TX10A")
// Uso legado:    node correcao.js <StrokeTextView.smali> <AndroidManifest.xml> <apktool.yml>
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
if (args.length === 0) throw new Error('Informe a pasta do apktool (ou os 3 arquivos no modo legado).');

const [f, m, y] = args.length === 1
  ? [
      path.join(args[0], 'smali_classes2', 'com', 'fimi', 'common', 'widget', 'StrokeTextView.smali'),
      path.join(args[0], 'AndroidManifest.xml'),
      path.join(args[0], 'apktool.yml'),
    ]
  : args;

const PACOTE = process.env.NAVI_PACKAGE || (args.length === 1 ? 'com.fimi.navi.giro' : 'com.fimi.navi.teste');
const ROTULO = process.env.NAVI_LABEL || (args.length === 1 ? 'Navi TX10A' : 'Navi teste');

let s = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
if (!s.includes('.field private manter:Z')) {
  const C = 'Lcom/fimi/common/widget/StrokeTextView;';
  if (!s.includes('.field private c:F')) throw new Error('StrokeTextView: campo c:F não encontrado');
  s = s.replace('.field private c:F', '.field private c:F\n\n.field private manter:Z');
  const re = /\.method public setText\(Ljava\/lang\/CharSequence;Landroid\/widget\/TextView\$BufferType;\)V[\s\S]*?\.end method/;
  if (!re.test(s)) throw new Error('StrokeTextView: setText não encontrado');
  s = s.replace(re, () => `.method public setText(Ljava/lang/CharSequence;Landroid/widget/TextView$BufferType;)V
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
  fs.writeFileSync(f, s);
}

let x = fs.readFileSync(m, 'utf8').replace(/\r\n/g, '\n');
x = x
  .replace(/android:authorities="com\.fimi\.app\.x8p\./g, `android:authorities="${PACOTE}.`)
  .replace(/com\.fimi\.app\.x8p\.DYNAMIC_RECEIVER/g, `${PACOTE}.DYNAMIC_RECEIVER`)
  .replace(/(<application[^>]*?android:label=")[^"]*"/, `$1${ROTULO}"`)
  .replace(/(<activity[^>]*?)android:label="[^"]*"([^>]*android:name="com\.fimi\.app\.ui\.SplashActivity")/, `$1android:label="${ROTULO}"$2`);
fs.writeFileSync(m, x);

let a = fs.readFileSync(y, 'utf8').replace(/\r\n/g, '\n');
if (a.includes('renameManifestPackage: null')) {
  a = a.replace('renameManifestPackage: null', `renameManifestPackage: ${PACOTE}`);
} else if (/renameManifestPackage:\s*\S+/.test(a)) {
  a = a.replace(/renameManifestPackage:\s*\S+/, `renameManifestPackage: ${PACOTE}`);
} else {
  throw new Error('apktool.yml: campo renameManifestPackage não encontrado');
}
fs.writeFileSync(y, a);

const rels = (x.match(/android:name="\.[^"]*"/g) || []).length;
const rotEsc = ROTULO.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rots = (x.match(new RegExp(rotEsc, 'g')) || []).length;
console.log(`correcao: ok (${PACOTE} / "${ROTULO}"; ${rels} nomes relativos; ${rots} rótulos)`);
