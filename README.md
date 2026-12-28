# navi-tx10a

Melhorias independentes para o aplicativo usado no controle **FIMI TX10A** com o drone **X8 Pro 2024**.

O app modificado é instalado **ao lado** do Navi original (pacote próprio `com.fimi.navi.giro`), permitindo manter o aplicativo de fábrica intacto como plano B.

- **v1–v7:** elimina redesenhos desnecessários da telemetria, pausa o mapa oculto e sincroniza a entrega dos quadros com a tela.
- **v8:** vídeo em camada própria, entregue já girado em 720p (metade da carga na GPU).
- **v9:** correção da ligação USB/rádio — mexer no cabo USB não derruba mais o vídeo e a conexão volta sozinha se cair.
- **v10:** pipeline unificado de compilação, CI/CD e módulo de **auto-update seguro** (HTTPS + SHA-256 + `PackageInstaller`).

---

## Motivação

Este é um projeto independente, **sem qualquer vínculo, endosso ou patrocínio da FIMI**.

Ele nasceu porque o aplicativo oficial para o TX10A apresenta falhas sérias no uso real — engasgos constantes no vídeo ao vivo e queda da conexão do rádio ao movimentar o cabo USB — e o suporte da FIMI não fornece mais manutenção efetiva nem respostas com solução quando contatado por e-mail.

## Avisos de segurança e consciência de uso

> **Use por sua conta e risco.**

- **Teste sempre em bancada/chão** (ambiente seguro, sem risco de acidente) antes de qualquer voo.
- **Nunca atualize o aplicativo com o drone ligado ou em voo.**
- **Mantenha o Navi original instalado ao lado** como alternativa imediata.
- Nenhuma correção deste projeto altera comandos de voo, protocolos críticos de rádio ou travas de segurança do drone. Mesmo assim, qualquer software não oficial exige cautela redobrada.

## Transparência e política de remoção

Este repositório público contém **apenas** código original, patches mínimos, scripts de automação, testes e documentação.

- **Não inclui** APKs proprietários, firmware, chaves privadas, senhas, dados pessoais nem código completo da FIMI no histórico Git.
- Cada usuário deve extrair o APK base **V1.1.27** a partir do próprio equipamento para compilar localmente.
- Se a **FIMI** ou um representante legal solicitar a remoção deste repositório, ele será tornado privado ou removido prontamente. Consulte [SECURITY.md](SECURITY.md).

---

## Resultados reais na bancada

### Fluidez do vídeo (gravações de 8 s — evolução até v7)

| Versão | Quadros perdidos em 8 s | Quadros por segundo na tela |
|---|---|---|
| Navi original V1.1.27 | 17 a 24 | cerca de 27 |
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

O rádio interno do TX10A é um dispositivo USB. No app original, qualquer evento do cabo USB externo reabria o rádio e derrubava o vídeo/telemetria.

- **Cabo USB retirado 5 vezes e recolocado 5 vezes** com o drone ligado: **nenhuma queda** (15 avisos ignorados no registro `NaviRadio`).
- **Queda provocada 3 vezes** abrindo o Navi original por cima: religou sozinha em **0,4 s**, **1,0 s** e **1,2 s** após voltar ao app.
- **Uso a frio** (mais de 2 h desligado em ambiente climatizado): aberto das 16:21 às 16:32 sem nenhuma queda.
- **Voo de mais de 15 minutos** aprovado, com ida ao Navi original e volta (religou em 0,4 s).

---

## Estrutura do repositório

```text
navi-tx10a/
├── .github/
│   ├── ISSUE_TEMPLATE/        # Template de relato de bug com checklist de segurança
│   ├── pull_request_template.md
│   └── workflows/
│       ├── ci.yml             # Testes, sintaxe e higiene do repositório
│       └── release.yml        # Pacote de patches + build/release opcional do APK
├── native/
│   ├── giro.c                 # Biblioteca nativa mínima (libgirovideo.so)
│   └── compilar-nativo.sh     # Compilação com Android NDK (Windows Git Bash e Linux)
├── patches/
│   ├── v7-base/               # Patches de telemetria, mapa, ritmo e interface enxuta
│   ├── v8-video/              # Camada própria de vídeo, ajuste de fase e gesto lateral
│   ├── v9-radio/              # Correção da ligação USB/rádio
│   └── v10-atualizador/       # Gancho do auto-update no manifest e Activity principal
├── scripts/
│   ├── montar.sh              # Pipeline único: descompila, aplica patches, compila e assina
│   ├── instalar.sh            # Instalação segura via ADB com conferência SHA-256
│   ├── gerar-manifesto.sh     # Geração do atualizacao.json
│   └── medicao/               # Utilitários de medição de fluidez de vídeo
├── src/navi/ajuste/
│   ├── *.java                 # Vídeo, giro, ritmo, mapa e ligação do rádio
│   └── atualizador/           # Módulo de auto-update seguro (Java 8 puro)
├── tests/
│   ├── radio/                 # 21 casos automatizados com rádio e Android simulados
│   ├── giro/                  # Teste mínimo do giro sem drone
│   └── atualizador/           # Testes do parser, política, SHA-256 e download HTTP local
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── SECURITY.md
```

---

## Como compilar a partir do seu próprio APK V1.1.27

### Pré-requisitos

- **JDK 17** (compila as classes com `--release 8`)
- **Node.js 20+**
- **Android SDK** (`build-tools 35.0.1`, `platforms;android-34` e **Android NDK**)
- **apktool 2.11.1** (SHA-256 oficial: `56d59c524fc764263ba8d345754d8daf55b1887818b15cd3b594f555d249e2db`)
- **Bash** (Linux ou Git Bash no Windows)
- O APK original **V1.1.27** (`versionCode 27`, `targetSdkVersion 34`) extraído do seu próprio TX10A *(atenção: os patches v7–v10 têm como base a V1.1.27; versões mais recentes como V1.2.31 têm estrutura diferente)*
- Uma keystore própria (`.jks` / PKCS12) para assinar o APK resultante

### Passo a passo

```bash
export KEYSTORE_PASS='sua-senha-local'

bash scripts/montar.sh \
  --base /caminho/para/navi-v1.1.27.apk \
  --version-name 10.0.0 \
  --version-code 100000 \
  --tag v10.0.0 \
  --repo SEU_USUARIO/navi-tx10a \
  --out dist/navi-tx10a-v10.0.0.apk \
  --work /tmp/navi-work \
  --apktool /caminho/para/apktool_2.11.1.jar \
  --keystore /caminho/para/sua-chave.jks \
  --alias seu-alias
```

Outras flags úteis: `--label <nome>`, `--package <pkg>`, `--update-url <url>`, `--notes <texto>` (ou `--notes-file`), `--min-supported-code <num>`, `--fase-ms <0..16>`, `--skip-v7`, `--skip-v8`, `--skip-v9`, `--skip-updater`.

O script:
1. Descompila o APK base com o `apktool` e ajusta `versionName`/`versionCode` e pacote (`com.fimi.navi.giro`).
2. Aplica os patches em ordem: `v7-base` -> `v8-video` -> `v9-radio` -> `v10-atualizador` (use `--skip-updater` se quiser omitir o auto-update).
3. Compila `libgirovideo.so` via `native/compilar-nativo.sh`.
4. Compila todas as classes Java com `javac --release 8` e empacota via `d8` sem colidir com os DEX existentes.
5. Remonta, alinha (`zipalign`), assina (`apksigner`), valida a assinatura e gera `.sha256` e `atualizacao.json`.

### Instalar via ADB

Configure o serial do controle na variável `TX10A_SERIAL` ou no arquivo `serial.local` na raiz do repositório (ignorado pelo Git) e execute `scripts/instalar.sh`:

```bash
TX10A_SERIAL=<serial> bash scripts/instalar.sh dist/navi-tx10a-v10.0.0.apk
```

> **Nota sobre migração de chave de assinatura:** as builds oficiais usam uma chave dedicada (RSA 4096 bits, fingerprint SHA-256 público: `87:2F:89:4C:E6:FD:E9:DB:DB:E7:72:C9:9A:1C:26:36:40:03:38:4D:B2:20:F7:D6:23:51:7D:29:87:BC:C9:97`). Se você tinha uma versão antiga de `com.fimi.navi.giro` instalada com outra chave de testes, o Android exigirá **desinstalar o app modificado antigo uma única vez** antes de instalar a primeira versão assinada com a chave nova. O Navi original não é afetado.

---

## Como rodar os testes (sem hardware)

```bash
# 21 casos da lógica de ligação do rádio
bash tests/radio/rodar.sh

# Testes do módulo de auto-update (JSON, política, SHA-256 e servidor HTTP local)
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
- Usa `PackageInstaller` Session API (Android 8+, sem `FileProvider`). Na primeira vez, solicita permissão de "Fontes desconhecidas" com explicação prévia.

---

## Configurar GitHub Secrets para CI / Release

O workflow [release.yml](.github/workflows/release.yml) **sempre** roda os testes e publica o pacote de código/patches (`navi-tx10a-patches-<tag>.tar.gz` + `.sha256`).

A compilação e publicação automática do APK é **opcional** e só acontece quando os 4 secrets abaixo estão configurados em *Settings -> Secrets and variables -> Actions*:

| Secret | Descrição |
|---|---|
| `KEYSTORE_B64` | Keystore `.jks` codificada em Base64 (sem quebras de linha obrigatórias). |
| `KEYSTORE_PASS` | Senha da keystore. |
| `KEYSTORE_ALIAS` | Alias da chave dentro da keystore. |
| `BASE_APK_URL` | URL privada/temporária de onde o workflow baixa o APK base V1.1.27 (nunca é impressa nos logs). |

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

**navi-tx10a** is an independent, unofficial set of patches, scripts, tests, and tooling for the companion app used on the **FIMI TX10A** controller with the **X8 Pro 2024** drone (installed side-by-side as `com.fimi.navi.giro`, keeping the stock app intact).

- **Why this exists:** the stock app suffers from severe live-video stuttering and USB/radio dropouts when the external USB cable moves, and FIMI support no longer provides effective maintenance or fixes via e-mail.
- **What it fixes:** removes redundant telemetry redraws and pauses the hidden map (`v1–v7`), renders live video on a dedicated surface pre-rotated in 720p cutting GPU load roughly in half (`v8`, 0 dropped frames across six 20 s recordings), prevents USB cable events from dropping the internal radio and auto-reconnects if dropped (`v9`, verified with 21 unit tests and flight testing), and adds a safe HTTPS + SHA-256 + `PackageInstaller` auto-updater plus unified build scripts and CI/CD (`v10`).
- **Safety & transparency:** use at your own risk, bench-test before flying, **never update while the drone is powered on or airborne**, and keep the stock Navi app installed as a backup. This public repository contains **no** proprietary APKs, firmware, private keys, or personal data — users build from their own legally extracted **V1.1.27** APK. If FIMI requests removal, the repository will be made private or deleted promptly. Original code is licensed under MIT.
