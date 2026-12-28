# Changelog

Histórico das melhorias independentes para o aplicativo do controle **FIMI TX10A** (com drone **X8 Pro 2024**), com suporte oficial aos APKs base **V1.1.27** e **V1.2.31** extraídos do próprio equipamento.

## [v10.1] — Suporte oficial multi-versão (V1.1.27 e V1.2.31) e Apktool 2.12.0+

### Adicionado
- **Camada de perfis multi-versão (`patches/perfis/`):** `v1.1.27.json`, `v1.2.31.json` e detector automático `carregar.js` (`--profile auto|v1.1.27|v1.2.31` em `scripts/montar.sh` e input `base_profile` em `.github/workflows/release.yml`).
- **Pontes Java sem reflexão por perfil (`src/navi/ajuste/perfis/{v1127,v1231}/`):** `PonteFoto.java` (`f7.g` vs `l7.g`) e `PonteRadio.java` (`a9.p`/`x8.h` vs `h9.p`/`e9.h`), desacoplando `CamadaVideo.java` e `LigacaoRadio.java` de nomes ofuscados.
- `patches/v7-base/barra-inferior.js`: substituição por perfil e idempotente das 28 chamadas de telemetria (`15` ícones + `13` textos), eliminando a fragilidade de números de linha do `.patch` anterior.
- Suíte de testes `tests/perfis/rodar.sh` (12 casos cobrindo auto-detecção, schema, CLI, `barra-inferior.js`, `mapa.js` e `correcao.js` para Apktool 2.11.1 e 2.12.0+).
- Compilação Java completa no CI (`ci.yml`) validando `v1127` e `v1231` contra `android.jar` com `javac --release 8 -Xlint:all,-options -Werror`.
- Suporte a **Apktool 2.12.0+** em `patches/v7-base/correcao.js` e `scripts/montar.sh` (insere `renameManifestPackage` sob `packageInfo:` quando omitido).
- Alinhamento ELF de 16 KB (`-Wl,-z,max-page-size=16384`) em `native/compilar-nativo.sh`.

### Alterado / Fortalecido
- `patches/v7-base/{enxugar,mapa}.js`, `patches/v8-video/{camada,ajuste-telacheia}.js` e `patches/v9-radio/radio.js` migrados para perfis dinâmicos e assinaturas `static (bridge )?synthetic` do AGP 8.9.3/R8.
- `ResultadoInstalacaoReceiver.java` fortalecido para `targetSdkVersion 35` (Android 14/15 BAL) com notificação clicável de fallback quando o app perde foco durante o download, mantendo compatibilidade total com API 26–32 (TX10A).
- `tests/radio/contrato/` reorganizado em `comum/`, `v1127/` e `v1231/`; `tests/radio/rodar.sh` executa os 21 casos + smoke de compilação para ambos os perfis.
- Workflows do GitHub Actions atualizados para actions baseadas em Node 24 (`checkout@v5`, `setup-java@v5`, `setup-node@v5`) e `apktool_2.12.0.jar` pinado por SHA-256 em `release.yml`.

### Notas importantes sobre a base V1.2.31
- Todos os bugs de vídeo, mapa oculto e os 4 bugs de ligação USB/rádio continuam presentes na V1.2.31 original da FIMI e são corrigidos pelos patches.
- A FIMI migrou o banco local de GreenDAO para **ObjectBox 4.3.1** (dados locais da V1.1.27 não migram automaticamente) e adicionou o fluxo **CAAC UOM** (alarme `4010`); teste em bancada **totalmente offline** antes de voar.

## [v10] — Unificação, Auto-update seguro e CI/CD

### Adicionado
- Estrutura pública unificada e limpa (`patches/`, `src/`, `native/`, `tests/`, `scripts/`).
- Pipeline único e reproduzível de montagem (`scripts/montar.sh`) partindo diretamente do APK base.
- Módulo de **auto-update seguro** em Java 8 puro (sem bibliotecas externas):
  - Busca `atualizacao.json` via HTTPS com timeouts curtos e fallback silencioso offline.
  - Validação estrita de URL HTTPS e hash **SHA-256** em hexadecimal (64 caracteres) antes da instalação.
  - Instalação via `PackageInstaller` Session API (Android 8+, sem `FileProvider`).
  - Diálogos claros em PT-BR com aviso de segurança (*"Não atualize com o drone ligado ou em voo"*), progresso com cancelamento e opções *Atualizar agora*, *Mais tarde* e *Ignorar versão*.
- Testes automatizados do módulo de auto-update em JVM pura (`tests/atualizador/rodar.sh`, 21 casos).
- Workflows do GitHub Actions (`ci.yml` e `release.yml`) com checagem de sintaxe, testes, auditoria básica de arquivos proibidos e build opcional assinado via secrets.
- Nova chave dedicada de assinatura (trocar da chave de testes anterior exige desinstalar o app antigo uma única vez antes da primeira instalação da v10).
- Documentação pública completa (`README.md`, `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`) e templates de issue/PR.

## [v9] — Correção da ligação USB/rádio (2026-12-25)

### Corrigido
- Ignora eventos de cabo USB externo enquanto chegam dados do rádio (nos últimos 3 s).
- Reabre a ligação automaticamente se ela cair (tentativas em 0,3 s, 0,6 s, 1 s e depois a cada 2 s).
- Só tenta reconectar com o aplicativo em primeiro plano, evitando tomar o rádio de outro app.
- Evita que uma ligação antiga feche a sessão recém-aberta e garante o fechamento de aberturas incompletas.

### Verificado
- Testes automatizados: 21 casos com rádio e Android simulados (`tests/radio/rodar.sh`).
- Bancada (2026-12-25): cabo retirado 5 vezes e recolocado 5 vezes com o drone ligado sem nenhuma queda (15 avisos ignorados no log).
- Reconexão após abertura do Navi original por cima: 0,4 s, 1,0 s e 1,2 s.
- Uso a frio (mais de 2 h desligado, em ambiente climatizado) e voo de mais de 15 minutos aprovados.

## [v8] — Vídeo em camada própria com giro nativo (2026-12-23)

### Alterado
- Vídeo renderizado em camada própria (`Surface` dedicada): o Android compõe vídeo e interface sem redesenhar tudo a cada quadro.
- Vídeo entregue já girado em 720p (via código nativo `libgirovideo.so`); a tela física vertical amplia para 1080p sem usar a GPU.
- Mapa movido para dentro da interface para evitar disputa de sobreposição com o vídeo.
- Ajuste fino do instante de liberação do quadro (4 ms após o início do ciclo da tela).
- Gesto lateral de tela cheia desativado para não conflitar com o gesto da barra do Android.

### Resultados na bancada (gravações de 20 s)
- Quadros perdidos: **0** (6 gravações).
- Quadros por segundo na tela: **29,9 a 30,0 fps**.
- Estimativa de ocupação da placa gráfica caiu de **19%** (v7) para **8%** (v8).
- Aprovada em testes no chão e em voo próximo (2026-12-23).

## [v7] — Sincronismo de quadros com a tela

### Alterado
- Liberação de cada imagem no compasso da tela em vez do temporizador de 5 ms do player (`Ritmo.java`).
- Quadros perdidos em 8 s: **0 a 3** (média 1,7 em 12 amostras); 29,6 a 30,1 fps.

## [v6] — Pausa do mapa oculto

### Alterado
- Pausa o desenho do mapa enquanto ele está escondido atrás do vídeo; retoma automaticamente ao ser aberto.
- Quadros perdidos em 8 s: **0 a 6** (média 2,5 em 12 amostras); 29,4 a 30,1 fps.

## [v5] — Interface enxuta

### Alterado
- Abertura direta na tela de voo (uma vez por abertura).
- Remoção de telas de login, seguro, suporte, telas de outros drones e avisos automáticos de modo noturno (o ajuste manual continua no menu).
- Mantidos mapa, modos de voo automático, álbum, configurações e atualização de firmware.

## [v1–v3] — Eliminação de redesenhos redundantes

### Corrigido
- Ignora regravações de textos e ícones idênticos na telemetria (`StrokeTextView.patch` e `barra-inferior.patch`).
- Reduziu os quadros perdidos em 8 s de **17 a 24** (Navi original V1.1.27, ~27 fps) para **0 a 4** (v3, média 2 em 6 amostras, 29,6 a 30,1 fps).
