// v7: troca o relógio de 5 ms do player pelo compasso da tela (Ritmo.java). Uso: node ritmo.js <pasta do apktool já com mapa.js>
const fs=require('fs'),f=process.argv[2]+'/smali_classes2/com/fimi/media/FPVDecoder.smali';let s=fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const D='Lcom/fimi/media/FPVDecoder;',R='Lnavi/ajuste/Ritmo;';if(s.includes(R))throw Error('já aplicado');
const troca=(nome,re,novo)=>{if((s.match(new RegExp(re.source,'g'))||[]).length!==1)throw Error(nome);s=s.replace(re,()=>novo);};
troca('campo',/\.field private surface:Landroid\/view\/Surface;\n/,`.field private ritmo:${R}\n\n.field private surface:Landroid/view/Surface;\n`);
troca('doRender',/\.method private doRender\(Ljava\/lang\/Integer;\)V[\s\S]*?\n    :goto_1\n/,`.method private doRender(Ljava/lang/Integer;)V
    .locals 6

    if-eqz p1, :cond_0
    iget-object v0, p0, ${D}->renderCache:Ljava/util/ArrayList;
    invoke-virtual {v0, p1}, Ljava/util/ArrayList;->add(Ljava/lang/Object;)Z
    iget-object v0, p0, ${D}->ritmo:${R}
    if-eqz v0, :cond_4
    invoke-virtual {v0}, ${R}->chegou()V
    return-void

    :cond_0
    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J
    move-result-wide v0
    iget-object p1, p0, ${D}->renderCache:Ljava/util/ArrayList;
    invoke-virtual {p1}, Ljava/util/ArrayList;->isEmpty()Z
    move-result p1
    if-nez p1, :cond_4
`);
s=s.replace(/(\.method private doRender[\s\S]*?)\n    :goto_2\n/,'$1\n');
const a=s.indexOf('if-nez v0, :cond_0',s.indexOf('.method protected doStart()V')),g='invoke-virtual {v0}, Lcom/fimi/common/foundation/d;->g()V',b=s.indexOf(g,a);
if(a<0||b<0||!s.slice(a,b).includes('# 0.005'))throw Error('doStart');
s=s.slice(0,a)+`if-nez v0, :cond_0
    new-instance v0, Lcom/fimi/media/FPVDecoder$2;
    invoke-direct {v0, p0}, Lcom/fimi/media/FPVDecoder$2;-><init>(${D})V
    new-instance v4, ${R}
    iget-object v5, p0, ${D}->renderCache:Ljava/util/ArrayList;
    iget-object v1, p0, ${D}->idleIndexs:Ljava/util/HashSet;
    invoke-direct {v4, v0, v5, v1}, ${R}-><init>(Ljava/lang/Runnable;Ljava/util/Collection;Ljava/util/Collection;)V
    iput-object v4, p0, ${D}->ritmo:${R}
    const/4 v1, 0x1`+s.slice(b+g.length);
fs.writeFileSync(f,s);console.log('ritmo: ok');
