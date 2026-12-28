// v4: entra direto na tela de voo e retira login, seguro, suporte e telas de outros drones.
// Suporta perfis multi-versão (V1.1.27 e V1.2.31) via patches/perfis/carregar.js.
// Uso: node enxugar.js <pasta do apktool já com as correções da v3>
'use strict';

const fs = require('fs');
const path = require('path');
const { carregarPerfil } = require('../perfis/carregar');

const A = 'Lnavi/ajuste/NaviAjuste;';

/**
 * Escapa caracteres especiais de regex.
 * @param {string} texto
 * @returns {string}
 */
function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Aplica todas as simplificações de telas e fluxos na pasta descompilada.
 * @param {string} raiz
 * @param {string} [perfilSolicitado]
 * @returns {{ perfil: string, arquivosAlterados: number, telasRemovidas: number, sobre: string }}
 */
function aplicarEnxugar(raiz, perfilSolicitado) {
  if (typeof raiz !== 'string' || raiz.trim().length === 0) {
    throw new Error('enxugar: informe a pasta descompilada do apktool.');
  }

  const p = carregarPerfil(raiz, perfilSolicitado);
  /** @type {Record<string, string>} */
  const mud = {};

  const le = (f) => {
    if (Object.prototype.hasOwnProperty.call(mud, f)) {
      return mud[f];
    }
    return fs.readFileSync(path.join(raiz, f), 'utf8').replace(/\r\n/g, '\n');
  };

  const troca = (f, de, para) => {
    const s = le(f);
    const n = s.split(de).length - 1;
    if (n !== 1) {
      throw new Error(`${f}: esperava 1 ocorrência, achei ${n}: ${de.slice(0, 70)}`);
    }
    mud[f] = s.replace(de, () => para);
  };

  const inicio = (f, assin, cod) => {
    const s = le(f);
    const i = s.indexOf(assin + '\n');
    if (i < 0 || s.indexOf(assin + '\n', i + 1) >= 0) {
      throw new Error(`${f}: método não encontrado ou duplicado: ${assin}`);
    }
    const m = /\n    \.locals \d+\n(\s*\.annotation[\s\S]*?\.end annotation\n)?/.exec(s.slice(i));
    if (!m) {
      throw new Error(`${f}: cabeçalho .locals não encontrado em ${assin}`);
    }
    const j = i + m.index + m[0].length;
    mud[f] = s.slice(0, j) + '\n' + cod + '\n' + s.slice(j);
  };

  const D = 'smali_classes2/';
  const H = D + 'com/fimi/app/ui/HostNewMainActivity.smali';
  const hostPresenterSmali = `${D}${p.hostPresenterClass}.smali`;
  const hostPresenterDesc = `L${p.hostPresenterClass};`;
  const hostBindingDesc = `L${p.hostMainBindingClass};`;
  const settingEnumSmali = `${D}${p.settingEnumClass}.smali`;
  const settingEnumDesc = `L${p.settingEnumClass};`;
  const insuranceSmali = `${D}${p.insuranceListenerClass}.smali`;
  const bottomBarSmali = `${D}${p.bottomBarClass}.smali`;

  // Abrir direto
  inicio(D + 'com/fimi/app/ui/SplashActivity.smali', '.method private r1()V', `    invoke-static {}, ${A}->abriu()V`);
  inicio(hostPresenterSmali, '.method public i()V', `    invoke-static {}, ${A}->entrou()V`);
  {
    const s = le(H);
    const i = s.indexOf('.method protected onResume()V');
    const fim = s.indexOf('.end method', i);
    const j = s.indexOf('    return-void', i);
    if (i < 0 || j < 0 || j > fim) {
      throw new Error('HostNewMainActivity: onResume()V não encontrado');
    }
    mud[H] =
      s.slice(0, j) +
      `    iget-object v0, p0, Lcom/fimi/app/ui/HostNewMainActivity;->g:${hostBindingDesc}\n` +
      `    iget-object v0, v0, ${hostBindingDesc}->c:Landroid/widget/Button;\n` +
      `    invoke-static {p0, v0}, ${A}->entrar(Landroid/app/Activity;Landroid/view/View;)V\n\n` +
      s.slice(j);
  }

  // Outros drones: avisa em vez de abrir a tela do X8D
  inicio(
    hostPresenterSmali,
    '.method private l()V',
    `    iget-object v0, p0, ${hostPresenterDesc}->a:Landroid/content/Context;\n` +
      `    invoke-static {v0}, ${A}->outroDrone(Landroid/content/Context;)V\n` +
      '    return-void'
  );
  {
    const s = le(H);
    const i = s.indexOf('.method public switchDevice(');
    const fim = s.indexOf('.end method', i);
    const k = 'if-eq p1, v0, :cond_0\n';
    const j = s.indexOf(k, i);
    if (i < 0 || j < 0 || j > fim) {
      throw new Error('HostNewMainActivity: switchDevice não encontrado');
    }
    mud[H] =
      s.slice(0, j + k.length) +
      `\n    invoke-static {p0}, ${A}->outroDrone(Landroid/content/Context;)V\n    return-void\n` +
      s.slice(j + k.length);
  }

  // Login: usa sempre a entrada sem conta
  {
    const f = D + 'com/fimi/libperson/ui/me/login/LoginActivity.smali';
    const s = le(f);
    const i = s.indexOf('.method public Y0()V');
    const fim = s.indexOf('.end method', i);
    const j = s.indexOf('    return-void', i);
    if (i < 0 || j < 0 || j > fim) {
      throw new Error('LoginActivity: Y0()V não encontrado');
    }
    mud[f] =
      s.slice(0, j) +
      `    iget-object v0, p0, Lcom/fimi/libperson/ui/me/login/LoginActivity;->l:Landroid/widget/TextView;\n` +
      `    invoke-static {v0}, ${A}->tocar(Landroid/view/View;)V\n\n` +
      s.slice(j);
  }

  // Suporte (Zendesk) deixa de iniciar com o app
  inicio(D + 'com/fimi/app/base/HostApplication.smali', '.method private e()V', '    return-void');

  // Configurações: só "Sobre" na segunda lista
  let sobre;
  {
    const s = le(settingEnumSmali);
    const descEsc = escaparRegex(settingEnumDesc);
    const reAbout = new RegExp(
      `new-instance v\\d+, ${descEsc}[\\s\\S]*?const-string v\\d+, "ABOUT"[\\s\\S]*?sput-object v\\d+, (${descEsc}->\\w+:${descEsc})`
    );
    const b = s.match(reAbout);
    if (!b) {
      throw new Error(`${settingEnumSmali}: constante ABOUT não encontrada`);
    }
    sobre = b[1];
    mud[settingEnumSmali] =
      s.trimEnd() +
      `\n\n.method public static uteis()[${settingEnumDesc}\n` +
      '    .locals 3\n' +
      '    const/4 v0, 0x1\n' +
      `    new-array v1, v0, [${settingEnumDesc}\n` +
      '    const/4 v0, 0x0\n' +
      `    sget-object v2, ${sobre}\n` +
      '    aput-object v2, v1, v0\n' +
      '    return-object v1\n' +
      '.end method\n';
  }
  troca(
    D + 'com/fimi/libperson/ui/setting/PersonSettingNewActivity.smali',
    `${settingEnumDesc}->values()[${settingEnumDesc}`,
    `${settingEnumDesc}->uteis()[${settingEnumDesc}`
  );

  // Aviso pós-ativação do drone: o botão do seguro só fecha a janela
  {
    const s = le(insuranceSmali);
    const r =
      /    iget-object v0, p0, [^\n]*\n(?:\s*\.line \d+\n|\n)*    const-string v1, "activity:\/\/person\.insurance"[\s\S]*?->startActivity\(Landroid\/content\/Intent;\)V\n/;
    if (!r.test(s)) {
      throw new Error(`${insuranceSmali}: trecho de seguro não encontrado`);
    }
    mud[insuranceSmali] = s.replace(r, '');
  }

  // Modo noturno: remove os avisos automáticos (ligar no escuro, desligar no claro e a dica). O ajuste manual continua no menu.
  for (const metodo of p.nightMethods) {
    inicio(bottomBarSmali, `.method private ${metodo}()V`, '    return-void');
  }

  // Telas XML
  const L = 'res/layout/activity_host_new_main.xml';
  const C = 'res/layout/activity_person_new_setting.xml';
  troca(L, 'android:id="@id/tv_contract_customer"', 'android:id="@id/tv_contract_customer" android:visibility="gone"');
  troca(L, 'android:text="@string/mine"', 'android:text="Configurações"');
  troca(C, 'android:id="@id/rl_person_title"', 'android:id="@id/rl_person_title" android:visibility="gone"');
  troca(C, 'android:id="@id/view2"', 'android:id="@id/view2" android:visibility="gone"');

  const zera = (f, id) => {
    const s = le(f);
    const r = new RegExp(`(<Button[^>]*@id/${escaparRegex(id)}"[^>]*android:layout_height=")wrap_content"`);
    if (!r.test(s)) {
      throw new Error(`${f}: botão ${id} não encontrado`);
    }
    mud[f] = s.replace(r, '$10dip"');
  };
  zera(C, 'btn_back');
  zera('res/layout/libperson_activity_about.xml', 'libperson_btn_repeal');

  // Manifesto
  let telasRemovidas = 0;
  {
    const f = 'AndroidManifest.xml';
    mud[f] = le(f).replace(
      /^ *<activity [^>]*android:name="(com\.fimi\.app\.x8d\.|zendesk\.|com\.fimi\.libperson\.ui\.setting\.(Insurance|Feedback))[^>]*\/>\n/gm,
      () => {
        telasRemovidas++;
        return '';
      }
    );
    if (/<activity[^>]*"(com\.fimi\.app\.x8d\.|zendesk\.)/.test(mud[f])) {
      throw new Error('AndroidManifest.xml: sobrou tela de x8d/zendesk no manifesto');
    }
  }

  // Escrita atômica: só grava depois que todas as transformações foram validadas
  const arquivos = Object.keys(mud);
  for (const f of arquivos) {
    fs.writeFileSync(path.join(raiz, f), mud[f], 'utf8');
  }

  return {
    perfil: p.id,
    arquivosAlterados: arquivos.length,
    telasRemovidas,
    sobre,
  };
}

if (require.main === module) {
  try {
    const res = aplicarEnxugar(process.argv[2]);
    console.log(`Sobre = ${res.sobre}`);
    console.log(`${res.telasRemovidas} telas retiradas do manifesto`);
    console.log(`${res.arquivosAlterados} arquivos alterados (${res.perfil})`);
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : String(erro));
    process.exit(1);
  }
}

module.exports = { aplicarEnxugar };
