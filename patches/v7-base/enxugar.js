// v4: entra direto na tela de voo e retira login, seguro, suporte e telas de outros drones.
// Uso: node enxugar.js <pasta do apktool já com as correções da v3>
const fs=require('fs'),path=require('path');const R=process.argv[2];const A='Lnavi/ajuste/NaviAjuste;';const mud={};
const le=f=>mud[f]??fs.readFileSync(path.join(R,f),'utf8').replace(/\r\n/g,'\n');
function troca(f,de,para){const s=le(f);const n=s.split(de).length-1;if(n!==1)throw Error(`${f}: esperava 1 ocorrência, achei ${n}: ${de.slice(0,70)}`);mud[f]=s.replace(de,()=>para);}
function inicio(f,assin,cod){const s=le(f);const i=s.indexOf(assin+'\n');if(i<0||s.indexOf(assin+'\n',i+1)>=0)throw Error(f+': '+assin);
  const m=/\n    \.locals \d+\n(\s*\.annotation[\s\S]*?\.end annotation\n)?/.exec(s.slice(i));const j=i+m.index+m[0].length;mud[f]=s.slice(0,j)+'\n'+cod+'\n'+s.slice(j);}
const D='smali_classes2/',H=D+'com/fimi/app/ui/HostNewMainActivity.smali';
// Abrir direto
inicio(D+'com/fimi/app/ui/SplashActivity.smali','.method private r1()V',`    invoke-static {}, ${A}->abriu()V`);
inicio(D+'p4/a.smali','.method public i()V',`    invoke-static {}, ${A}->entrou()V`);
{const s=le(H),i=s.indexOf('.method protected onResume()V'),j=s.indexOf('    return-void',i);if(i<0||j>s.indexOf('.end method',i))throw Error('onResume');
 mud[H]=s.slice(0,j)+`    iget-object v0, p0, Lcom/fimi/app/ui/HostNewMainActivity;->g:Lo4/a;\n    iget-object v0, v0, Lo4/a;->c:Landroid/widget/Button;\n    invoke-static {p0, v0}, ${A}->entrar(Landroid/app/Activity;Landroid/view/View;)V\n\n`+s.slice(j);}
// Outros drones: avisa em vez de abrir a tela do X8D
inicio(D+'p4/a.smali','.method private l()V',`    iget-object v0, p0, Lp4/a;->a:Landroid/content/Context;\n    invoke-static {v0}, ${A}->outroDrone(Landroid/content/Context;)V\n    return-void`);
{const s=le(H),i=s.indexOf('.method public switchDevice('),k='if-eq p1, v0, :cond_0\n',j=s.indexOf(k,i);if(i<0||j<0||j>s.indexOf('.end method',i))throw Error('switchDevice');
 mud[H]=s.slice(0,j+k.length)+`\n    invoke-static {p0}, ${A}->outroDrone(Landroid/content/Context;)V\n    return-void\n`+s.slice(j+k.length);}
// Login: usa sempre a entrada sem conta
{const f=D+'com/fimi/libperson/ui/me/login/LoginActivity.smali',s=le(f),i=s.indexOf('.method public Y0()V'),j=s.indexOf('    return-void',i);if(i<0||j>s.indexOf('.end method',i))throw Error('Y0');
 mud[f]=s.slice(0,j)+`    iget-object v0, p0, Lcom/fimi/libperson/ui/me/login/LoginActivity;->l:Landroid/widget/TextView;\n    invoke-static {v0}, ${A}->tocar(Landroid/view/View;)V\n\n`+s.slice(j);}
// Suporte (Zendesk) deixa de iniciar com o app
inicio(D+'com/fimi/app/base/HostApplication.smali','.method private e()V','    return-void');
// Configurações: só "Sobre" na segunda lista
{const f=D+'v9/b$b.smali',s=le(f),b=s.match(/new-instance v\d+, Lv9\/b\$b;[\s\S]*?const-string v\d+, "ABOUT"[\s\S]*?sput-object v\d+, (Lv9\/b\$b;->\w+:Lv9\/b\$b;)/);if(!b)throw Error('ABOUT');
 mud[f]=s.trimEnd()+`\n\n.method public static uteis()[Lv9/b$b;\n    .locals 3\n    const/4 v0, 0x1\n    new-array v1, v0, [Lv9/b$b;\n    const/4 v0, 0x0\n    sget-object v2, ${b[1]}\n    aput-object v2, v1, v0\n    return-object v1\n.end method\n`;console.log('Sobre =',b[1]);}
troca(D+'com/fimi/libperson/ui/setting/PersonSettingNewActivity.smali','Lv9/b$b;->values()[Lv9/b$b;','Lv9/b$b;->uteis()[Lv9/b$b;');
// Aviso pós-ativação do drone: o botão do seguro só fecha a janela
{const f=D+'com/fimi/app/x8p/ui/activity/X8sMainActivity$d.smali',s=le(f),r=/    iget-object v0, p0, [^\n]*\n(?:\s*\.line \d+\n|\n)*    const-string v1, "activity:\/\/person\.insurance"[\s\S]*?->startActivity\(Landroid\/content\/Intent;\)V\n/;if(!r.test(s))throw Error('seguro');mud[f]=s.replace(r,'');}
// Modo noturno: remove os avisos automáticos (ligar no escuro, desligar no claro e a dica). O ajuste manual continua no menu
inicio(D+'u6/o0.smali','.method private I0()V','    return-void');inicio(D+'u6/o0.smali','.method private J0()V','    return-void');
// Telas
const L='res/layout/activity_host_new_main.xml',C='res/layout/activity_person_new_setting.xml';
troca(L,'android:id="@id/tv_contract_customer"','android:id="@id/tv_contract_customer" android:visibility="gone"');
troca(L,'android:text="@string/mine"','android:text="Configurações"');
troca(C,'android:id="@id/rl_person_title"','android:id="@id/rl_person_title" android:visibility="gone"');
troca(C,'android:id="@id/view2"','android:id="@id/view2" android:visibility="gone"');
const zera=(f,id)=>{const s=le(f),r=new RegExp(`(<Button[^>]*@id/${id}"[^>]*android:layout_height=")wrap_content"`);if(!r.test(s))throw Error(id);mud[f]=s.replace(r,'$10dip"');};
zera(C,'btn_back');zera('res/layout/libperson_activity_about.xml','libperson_btn_repeal');
// Manifesto
{const f='AndroidManifest.xml';let n=0;mud[f]=le(f).replace(/^ *<activity [^>]*android:name="(com\.fimi\.app\.x8d\.|zendesk\.|com\.fimi\.libperson\.ui\.setting\.(Insurance|Feedback))[^>]*\/>\n/gm,()=>{n++;return '';});
 if(/<activity[^>]*"(com\.fimi\.app\.x8d\.|zendesk\.)/.test(mud[f]))throw Error('sobrou tela no manifesto');console.log(n,'telas retiradas do manifesto');}
for(const f in mud)fs.writeFileSync(path.join(R,f),mud[f]);console.log(Object.keys(mud).length,'arquivos alterados');
