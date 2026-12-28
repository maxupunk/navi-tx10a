# Como Contribuir

Obrigado pelo interesse em melhorar o **navi-tx10a**! Este guia descreve as regras técnicas, de segurança e de privacidade para enviar contribuições.

## O que NUNCA commitar

O repositório utiliza `.gitignore` em modo **allowlist**, mas todo contribuidor deve revisar o `git diff --cached` antes de abrir um PR. **Nunca** envie:

- Arquivos `.apk`, `.dex`, `.aab`, `.so`, `.jar` ou dumps completos de código decompilado da FIMI.
- Chaves privadas ou arquivos de assinatura (`.jks`, `.keystore`, `.p12`, `.b64`, `.pem`, `.key`).
- Arquivos locais de ambiente (`serial.local`, `local.properties`, tokens, senhas, `.env`).
- Logs brutos de voo, medições com coordenadas GPS, endereços IP/MAC, UUIDs ou seriais de controle/drone.
- Caminhos absolutos pessoais ou e-mails privados.

## Diretrizes de código e arquitetura multi-versão

- **SOLID e DRY:** mantenha classes e funções pequenas, com responsabilidade única e sem duplicação.
- **Compatibilidade Java:** código Android e utilitários Java devem compilar sem warnings com `javac --release 8 -Xlint:all,-options -Werror` (`minSdk 26` / Android 8+, compatível com `targetSdk 34` e `35`), sem bibliotecas externas desnecessárias.
- **Perfis multi-versão sem reflexão:**
  - Símbolos ofuscados específicos de cada base ficam exclusivamente em `patches/perfis/<versao>.json` (atualmente `v1.1.27.json` e `v1.2.31.json`), carregados por `patches/perfis/carregar.js`.
  - Pontes Java que acessam tipos ofuscados da FIMI ficam isoladas em `src/navi/ajuste/perfis/<javaDir>/` (`PonteFoto.java` e `PonteRadio.java`) com contratos correspondentes em `tests/radio/contrato/{comum,<javaDir>}/`.
  - Nunca introduza acoplamento direto a nomes ofuscados em `CamadaVideo.java`, `LigacaoRadio.java` ou `src/navi/ajuste/atualizador/`.
- **Programação defensiva:** valide entradas, tipos, nulidade e limites; envolva operações de I/O, rede e parsing em `try/catch` adequados; nunca cause crash em modo offline.
- **Patches cirúrgicos:** os scripts em `patches/` devem exigir correspondência exata (match único `=== 1`), validar em memória antes de gravar e preservar idempotência (incluindo compatibilidade com **Apktool 2.11.1** e **2.12.0+**).
- **Segurança de voo primeiro:** nenhuma mudança deve interferir em comandos de voo, calibragem ou proteções de segurança do drone.
- **Fins de linha:** mantenha LF em `.sh`, `.patch`, `.js`, `.java`, `.c`, `.yml`, `.json` e `.md` (configurado via `.gitattributes`).

## Fluxo de trabalho e testes locais

Antes de abrir um Pull Request, execute todos os testes que não dependem de hardware:

```bash
# Testes dos perfis multi-versão (V1.1.27 e V1.2.31) e patches v7-base
bash tests/perfis/rodar.sh

# Testes automatizados da lógica de ligação do rádio (21 casos + smoke v1127/v1231)
bash tests/radio/rodar.sh

# Testes automatizados do módulo de auto-update (21 casos)
bash tests/atualizador/rodar.sh

# Checagem rápida de sintaxe
find scripts tests native -name '*.sh' -exec bash -n {} +
find patches scripts tests -name '*.js' -exec node --check {} +
```

Se a mudança alterar comportamento em tempo real (vídeo, camada gráfica ou rádio USB), descreva no PR os testes feitos em bancada/chão (incluindo teste offline no TX10A caso toque na base V1.2.31).

## Padrão de commits e Pull Requests

- Use mensagens claras e concisas em português ou inglês (ex.: `fix(radio): ...`, `feat(perfis): ...`, `docs: ...`).
- Um PR deve resolver um problema bem delimitado.
- Preencha o checklist de segurança do template de PR e garanta que todos os checks do GitHub Actions passem.
