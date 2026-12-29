# navi-tx10a

Melhorias independentes para o aplicativo **FIMI Navi 3.0 (V1.2.31+)** usado no controle **FIMI TX10A** com o drone **X8 Pro 2024**.

O app modificado é instalado **ao lado** do Navi original (pacote próprio `com.fimi.navi.giro`), permitindo manter o aplicativo de fábrica intacto como plano B.

- **v1–v7:** elimina redesenhos desnecessários da telemetria, pausa o mapa oculto e sincroniza a entrega dos quadros com a tela.
- **v8:** vídeo em camada própria, entregue já girado em 720p (metade da carga na GPU).
- **v9:** correção da ligação USB/rádio — mexer no cabo USB não derruba mais o vídeo e a conexão volta sozinha se cair.
- **v10:** pipeline unificado sobre **FIMI Navi 3.0 V1.2.31** (`targetSdk 35`), arquitetura extensível de perfis, CI/CD e módulo de **auto-update seguro** (HTTPS + SHA-256 + `PackageInstaller` com resiliência BAL para Android 14/15).

---

## Motivação

Este é um projeto independente, **sem qualquer vínculo, endosso ou patrocínio da FIMI**.

Ele nasceu porque o aplicativo oficial para o TX10A apresenta falhas sérias no uso real — engasgos constantes no vídeo ao vivo e queda da conexão do rádio ao movimentar o cabo USB — e o suporte da FIMI não fornece mais manutenção efetiva nem respostas com solução quando contatado por e-mail.

Análise direta do APK **FIMI Navi 3.0 V1.2.31** confirmou que a FIMI **não corrigiu nenhum desses defeitos**: os engasgos de vídeo (`TextureView` + temporizador de 5 ms + telemetria sem cache), o mapa oculto em `SurfaceView` e **todos os 4 bugs da ligação USB/rádio** continuam presentes na V1.2.31.

## Avisos de segurança e consciência de uso

> **Use por sua conta e risco.**

- **Teste sempre em bancada/chão** (ambiente seguro, sem risco de acidente) antes de qualquer voo.
- **Teste também totalmente offline (Wi-Fi desligado):** a base **V1.2.31** inclui o fluxo regulatório chinês **CAAC UOM** (alarme `4010` / `UOMManager`) adicionado pela FIMI. Antes do primeiro voo, valide o aplicativo em bancada com o TX10A sem internet — cenário normal em campo — para garantir que nenhum aviso interfira na operação.
- **Nunca atualize o aplicativo com o drone ligado ou em voo.**
- **Mantenha o Navi original instalado ao lado** como alternativa imediata.
- Nenhuma correção deste projeto altera comandos de voo, protocolos críticos de rádio ou travas de segurança do drone. Mesmo assim, qualquer software não oficial exige cautela redobrada.

## Transparência e política de remoção

Este repositório público contém **apenas** código original, patches mínimos, scripts de automação, testes e documentação.

- **Não inclui** APKs proprietários, firmware, chaves privadas, senhas, dados pessoais nem código completo da FIMI no histórico Git.
- Cada usuário deve extrair o APK base **FIMI Navi 3.0 V1.2.31** a partir do próprio equipamento para compilar localmente.
- Se a **FIMI** ou um representante legal solicitar a remoção deste repositório, ele será tornado privado ou removido prontamente. Consulte [SECURITY.md](SECURITY.md).

---

## Resultados reais na bancada

As correções aplicadas na V1.2.31 resolvem os mesmos gargalos de vídeo, GPU e ligação USB/rádio validados anteriormente em bancada e em voo no TX10A:

### Fluidez do vídeo (gravações de 8 s — evolução até v7)

| Versão | Quadros perdidos em 8 s | Quadros por segundo na tela |
|---|---|---|
| Navi original | 17 a 24 | cerca de 27 |
| Navi teste v2 | 6 e 8 | 29,1 a 29,4 |
| Navi teste v3 | 0 a 4 (média 2, 6 amostras) | 29,6 a 30,1 |
| Navi teste v5 | 0 a 12 (média 5, 14 amostras) | 28,6 a 30,1 |
| Navi teste v6 | 0 a 6 (média 2,5, 12 amostras) | 29,4 a 30,1 |
| Navi teste v7 | 0 a 3 (média 1,7, 12 amostras) | 29,6 a 30,1 |

Na v7, o resto da irregularidade vem da tela do TX10A, que só oferece o modo de 58 Hz enquanto o vídeo chega a 30 fps.

### Vídeo em camada própria com giro nativo (gravações de 20 s — v8, 2026-12-23)

Drone parado, gravações de 20 s:

| Média por gravação | Navi teste (v7) | Camada sem giro | v8 |
|---|---|---|---|
| Gravações | 6 | 9 | 6 |
| Quadros perdidos | 3,3 (0,56%) | 0 | **0** |
| Intervalos longos (3 ciclos ou mais) | 76 | 9 | **8** |
| Espera (decodificado -> recolhido) | 44 ms | 9 ms | 14 ms |
| Quadros que perdem a vez (> 17 ms) | todos | 0,02% | 0,9% |
| Placa gráfica ocupada (estimativa) | 19% | 25% | **8%** |
| Processador (núcleos durante gravação) | 1,65 | 1,61 | 1,59 |

A estimativa de uso da placa gráfica baseia-se no tempo de espera por ela (o aparelho não expõe o percentual exato). A v8 foi verificada no chão e em voo próximo em 2026-12-23.

### Ligação USB/rádio (v9, 2026-12-25)

O rádio interno do TX10A é um dispositivo USB. No aplicativo original da FIMI (inclusive na V1.2.31), qualquer evento do cabo USB externo reabria o rádio e derrubava o vídeo/telemetria.

- **Cabo USB retirado 5 vezes e recolocado 5 vezes** com o drone ligado: **nenhuma queda** (15 avisos ignorados no registro `NaviRadio`).
- **Queda provocada 3 vezes** abrindo o Navi original por cima: religou sozinha em **0,4 s**, **1,0 s** e **1,2 s** após voltar ao app.
- **Uso a frio** (mais de 2 h desligado em ambiente climatizado): aberto das 16:21 às 16:32 sem nenhuma queda.
- **Voo de mais de 15 minutos** aprovado, com ida ao Navi original e volta (religou em 0,4 s).

---

## Arquitetura extensível (V1.2.31+)

Para suportar a **V1.2.31** (compilada pela FIMI com AGP 8.9.3/R8) e facilitar adaptações para futuras versões **V1.2.31+**, o projeto isola todos os símbolos ofuscados em uma camada explícita, sem reflexão em tempo de execução:

- **`patches/perfis/`:** `v1.2.31.json` centraliza os 19 símbolos ofuscados da V1.2.31; `carregar.js` valida os marcadores estruturais do APK descompilado (`--profile auto|v1.2.31` ou env `NAVI_BASE_PROFILE`).
- **Pontes Java sem reflexão (`src/navi/ajuste/perfis/v1231/`):** `PonteFoto.java` (`l7.g`) e `PonteRadio.java` (`h9.p`, `e9.h`), mantendo `CamadaVideo.java` e `LigacaoRadio.java` 100% desacoplados de nomes ofuscados.
- **Contratos de compilação (`tests/radio/contrato/`):** separados em `comum/` e `v1231/`, validados no CI com `javac --release 8 -Xlint:all,-options -Werror`.

```text
navi-tx10a/
├── .github/
│   ├── ISSUE_TEMPLATE/        # Template de relato de bug com checklist de segurança
│   ├── pull_request_template.md
│   └── workflows/
│       ├── ci.yml             # Testes (perfis, rádio, auto-update), compilação Java v1231, sintaxe e higiene
│       └── release.yml        # Pacote de patches + build/release opcional do APK (--profile)
├── native/
│   ├── giro.c                 # Biblioteca nativa mínima (libgirovideo.so)
│   └── compilar-nativo.sh     # Compilação com Android NDK (16 KB ELF, Windows Git Bash e Linux)
├── patches/
│   ├── perfis/                # Perfil v1.2.31.json e carregador/detector carregar.js
│   ├── v7-base/               # StrokeTextView, barra-inferior.js, enxugar, mapa, ritmo, correcao (Apktool 2.12.0+)
│   ├── v8-video/              # Camada própria de vídeo, ajuste de fase e gesto lateral
│   ├── v9-radio/              # Correção da ligação USB/rádio
│   └── v10-atualizador/       # Gancho do auto-update no manifest e Activity principal
├── scripts/
│   ├── montar.sh              # Pipeline único para FIMI Navi 3.0 V1.2.31+ (--profile auto|v1.2.31)
│   ├── instalar.sh            # Instalação segura via ADB com conferência SHA-256
│   ├── gerar-manifesto.sh     # Geração do atualizacao.json
│   └── medicao/               # Utilitários de medição de fluidez de vídeo
├── src/navi/ajuste/
│   ├── *.java                 # Vídeo, giro, ritmo, mapa e ligação do rádio (agnósticos de ofuscação)
│   ├── perfis/v1231/          # Pontes Java sem reflexão (PonteFoto, PonteRadio)
│   └── atualizador/           # Módulo de auto-update seguro (Java 8 puro, API 26–35)
├── tests/
│   ├── perfis/                # Testes de detecção, schema, barra-inferior.js, mapa.js e correcao.js (Apktool 2.12.0+)
│   ├── radio/                 # 21 casos simulados + smoke de compilação v1231
│   ├── giro/                  # Teste mínimo do giro sem drone
│   └── atualizador/           # 21 casos: parser JSON, política, SHA-256 e servidor HTTP local
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── SECURITY.md
```

---

## Como compilar a partir do seu próprio APK V1.2.31

### Pré-requisitos

- **JDK 17** (compila as classes com `--release 8`)
- **Node.js 20+**
- **Android SDK** (`build-tools 35.0.1`, `platforms;android-35` e **Android NDK**)
- **Apktool 2.12.0+** (`apktool_2.12.0.jar` SHA-256 oficial: `effb69dab2f93806cafc0d232f6be32c2551b8d51c67650f575e46c016908fdd`)
- **Bash** (Linux ou Git Bash no Windows)
- O APK original **FIMI Navi 3.0 V1.2.31** (`com.fimi.app.x8p`, `versionCode 31`, `targetSdkVersion 35`) extraído do seu próprio equipamento
- Uma keystore própria (`.jks` / PKCS12) para assinar o APK resultante

### Passo a passo

```bash
export KEYSTORE_PASS='sua-senha-local'

bash scripts/montar.sh \
  --base /caminho/para/fimi-navi-v1.2.31.apk \
  --profile auto \
  --version-name 10.1.0 \
  --version-code 100100 \
  --tag v10.1.0 \
  --repo SEU_USUARIO/navi-tx10a \
  --out dist/navi-tx10a-v10.1.0.apk \
  --work /tmp/navi-work \
  --apktool /caminho/para/apktool_2.12.0.jar \
  --keystore /caminho/para/sua-chave.jks \
  --alias seu-alias
```

Outras flags úteis: `--profile <auto|v1.2.31>` (ou env `NAVI_BASE_PROFILE`), `--label <nome>`, `--package <pkg>`, `--update-url <url>`, `--notes <texto>` (ou `--notes-file`), `--min-supported-code <num>`, `--fase-ms <0..16>`, `--skip-v7`, `--skip-v8`, `--skip-v9`, `--skip-updater`.

O script:
1. Descompila o APK base com o `apktool`, valida o perfil `v1.2.31` via `patches/perfis/carregar.js` e ajusta `versionName`/`versionCode` e `renameManifestPackage` (compatível com Apktool 2.12.0+).
2. Aplica os patches em ordem: `v7-base` (`StrokeTextView.patch`, `barra-inferior.js`, `enxugar.js`, `mapa.js`, `ritmo.js`, `correcao.js`) -> `v8-video` -> `v9-radio` -> `v10-atualizador` (use `--skip-updater` para omitir o auto-update).
3. Compila `libgirovideo.so` via `native/compilar-nativo.sh` (com alinhamento ELF de 16 KB).
4. Compila todas as classes Java (`src/navi/ajuste/*.java`, `atualizador/` e `perfis/v1231/`) com `javac --release 8` contra `tests/radio/contrato/{comum,v1231}/` e empacota via `d8` no próximo `classesN.dex` livre (`classes6.dex`).
5. Remonta, alinha (`zipalign`), assina (`apksigner`), valida a assinatura e gera `.sha256` e `atualizacao.json`.

### Instalar via ADB

Configure o serial do controle na variável `TX10A_SERIAL` ou no arquivo `serial.local` na raiz do repositório (ignorado pelo Git) e execute `scripts/instalar.sh`:

```bash
TX10A_SERIAL=<serial> bash scripts/instalar.sh dist/navi-tx10a-v10.1.0.apk
```

> **Nota sobre migração de chave de assinatura:** as builds oficiais usam uma chave dedicada (RSA 4096 bits, fingerprint SHA-256 público: `87:2F:89:4C:E6:FD:E9:DB:DB:E7:72:C9:9A:1C:26:36:40:03:38:4D:B2:20:F7:D6:23:51:7D:29:87:BC:C9:97`). Se você tinha uma versão antiga de `com.fimi.navi.giro` instalada com outra chave de testes, o Android exigirá **desinstalar o app modificado antigo uma única vez** antes de instalar a primeira versão assinada com a chave nova. O Navi original não é afetado.

---

## Como rodar os testes (sem hardware)

```bash
# Testes de perfil (V1.2.31+, barra-inferior.js, mapa.js e correcao.js com Apktool 2.12.0+)
bash tests/perfis/rodar.sh

# 21 casos da lógica de ligação do rádio + smoke de compilação v1231
bash tests/radio/rodar.sh

# 21 casos do módulo de auto-update (JSON, política, SHA-256 e servidor HTTP local)
bash tests/atualizador/rodar.sh
```

---

## Como funciona o auto-update (v10)

- Ao abrir o aplicativo, uma verificação silenciosa roda em segundo plano (cooldown de 12 h entre checagens automáticas e 24 h ao tocar em "Mais tarde"), sem bloquear a interface e sem gerar erros se o controle estiver offline.
- Busca o manifesto `atualizacao.json` via **HTTPS** em GitHub Releases (`https://github.com/maxupunk/navi-tx10a/releases/latest/download/atualizacao.json`, configurável via `<meta-data android:name="navi.update.url">` para forks).
- Compara `versionCode` remoto com o local e respeita versões ignoradas pelo usuário.
- Caso haja novidade, exibe aviso em PT-BR com versão atual -> nova, tamanho, notas e o alerta: **"Não atualize com o drone ligado ou em voo"**.
- Opções: **Atualizar agora**, **Mais tarde** ou **Ignorar versão**.
- No download, valida **SHA-256** em tempo real; em caso de falha ou cancelamento, apaga o arquivo parcial imediatamente.
- Usa `PackageInstaller` Session API (Android 8+, sem `FileProvider`), com proteção contra bloqueios de Background Activity Launch (BAL) em Android 14/15 (`targetSdkVersion 35`) via notificação clicável de fallback caso o app perca foco durante o download. Na primeira vez, solicita permissão de "Fontes desconhecidas" com explicação prévia.

---

## Configurar GitHub Secrets para CI / Release

O workflow [release.yml](.github/workflows/release.yml) **sempre** roda os testes e publica o pacote de código/patches (`navi-tx10a-patches-<tag>.tar.gz` + `.sha256`). Em disparo manual (`workflow_dispatch`), é possível selecionar o perfil (`auto` ou `v1.2.31`).

A compilação e publicação automática do APK é **opcional** e só acontece quando os 4 secrets abaixo estão configurados em *Settings -> Secrets and variables -> Actions*:

| Secret | Descrição |
|---|---|
| `KEYSTORE_B64` | Keystore `.jks` codificada em Base64 (sem quebras de linha obrigatórias). |
| `KEYSTORE_PASS` | Senha da keystore. |
| `KEYSTORE_ALIAS` | Alias da chave dentro da keystore. |
| `BASE_APK_URL` | URL privada/temporária de onde o workflow baixa o APK base FIMI Navi 3.0 V1.2.31 (nunca é impressa nos logs). |

Sem esses secrets, a release publica apenas o código/patches e exibe um aviso claro no resumo do GitHub Actions. Os arquivos temporários (`/tmp/keystore.jks` e `/tmp/base.apk`) são removidos sempre (`if: always()`).

---

## Como remover ou voltar atrás

- **Remover o app modificado:**

  ```bash
  adb -s <serial> uninstall com.fimi.navi.giro
  ```

- **Voltar para o aplicativo de fábrica:** o Navi original permanece instalado ao lado durante todo o uso.

---

## Licença

Código original, scripts, patches, testes e documentação sob licença [MIT](LICENSE). Marcas registradas, APKs, firmware e componentes proprietários da FIMI não são abrangidos por esta licença.

---

## English Summary

**navi-tx10a** is an independent, unofficial set of patches, scripts, tests, and tooling targeting **FIMI Navi 3.0 (V1.2.31+)** for the **FIMI TX10A** controller with the **X8 Pro 2024** drone (installed side-by-side as `com.fimi.navi.giro`, keeping the stock app intact).

- **Why this exists:** the stock app suffers from severe live-video stuttering and USB/radio dropouts when the external USB cable moves, and FIMI support no longer provides effective maintenance or fixes via e-mail. Direct inspection of **V1.2.31** confirmed all of these bugs remain unfixed.
- **What it fixes:** removes redundant telemetry redraws and pauses the hidden map (`v1–v7`), renders live video on a dedicated surface pre-rotated in 720p cutting GPU load roughly in half (`v8`, 0 dropped frames across six 20 s recordings), prevents USB cable events from dropping the internal radio and auto-reconnects if dropped (`v9`, verified with 21 unit tests and flight testing), and adds a safe HTTPS + SHA-256 + `PackageInstaller` auto-updater (API 26–35 BAL-resilient), unified build scripts, extensible profile architecture (`patches/perfis/`, zero-reflection Java bridges), and CI/CD (`v10`).
- **Safety & transparency:** use at your own risk, bench-test before flying (**including a fully offline bench test with Wi-Fi off**, since FIMI's V1.2.31 includes China's CAAC UOM alarm `4010`), **never update while the drone is powered on or airborne**, and keep the stock Navi app installed as a backup. This public repository contains **no** proprietary APKs, firmware, private keys, or personal data — users build from their own legally extracted **FIMI Navi 3.0 V1.2.31** APK. If FIMI requests removal, the repository will be made private or deleted promptly. Original code is licensed under MIT.
