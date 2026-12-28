# Como Contribuir

Obrigado pelo interesse em melhorar o **navi-tx10a**! Este guia descreve as regras técnicas, de segurança e de privacidade para enviar contribuições.

## O que NUNCA commitar

O repositório utiliza `.gitignore` em modo **allowlist**, mas todo contribuidor deve revisar o `git diff --cached` antes de abrir um PR. **Nunca** envie:

- Arquivos `.apk`, `.dex`, `.aab` ou dumps completos de código decompilado da FIMI.
- Chaves privadas ou arquivos de assinatura (`.jks`, `.keystore`, `.p12`, `.b64`, `.pem`, `.key`).
- Arquivos locais de ambiente (`serial.local`, tokens, senhas, `.env`).
- Logs brutos de voo, medições com coordenadas GPS, endereços IP/MAC, UUIDs ou seriais de controle/drone.
- Caminhos absolutos pessoais ou e-mails privados.

## Diretrizes de código

- **SOLID e DRY:** mantenha classes e funções pequenas, com responsabilidade única e sem duplicação.
- **Compatibilidade Java:** código Android e utilitários Java devem compilar com `javac --release 8` (`minSdk 26` / Android 8+), sem bibliotecas externas desnecessárias.
- **Programação defensiva:** valide entradas, tipos, nulidade e limites; envolva operações de I/O, rede e parsing em `try/catch` adequados; nunca cause crash em modo offline.
- **Patches cirúrgicos:** os scripts de patch em `patches/` devem exigir correspondência exata (match único `=== 1`) e só gravar arquivos quando todas as validações passarem.
- **Segurança de voo primeiro:** nenhuma mudança deve interferir em comandos de voo, calibragem ou proteções de segurança do drone.
- **Fins de linha:** mantenha LF em `.sh`, `.patch`, `.js`, `.java`, `.yml` e `.md` (configurado via `.gitattributes`).

## Fluxo de trabalho e testes locais

Antes de abrir um Pull Request, execute os testes que não dependem de hardware:

```bash
# Testes automatizados da lógica de ligação do rádio (21 casos)
bash tests/radio/rodar.sh

# Testes automatizados do módulo de auto-update
bash tests/atualizador/rodar.sh

# Checagem rápida de sintaxe
find scripts tests native -name '*.sh' -exec bash -n {} +
find patches scripts -name '*.js' -exec node --check {} +
```

Se a mudança alterar comportamento em tempo real (vídeo, camada gráfica ou rádio USB), descreva no PR os testes feitos em bancada/chão (e se foram feitos em voo).

## Padrão de commits e Pull Requests

- Use mensagens claras e concisas em português ou inglês (ex.: `fix(radio): ...`, `feat(atualizador): ...`, `docs: ...`).
- Um PR deve resolver um problema bem delimitado.
- Preencha o checklist de segurança do template de PR e garanta que todos os checks do GitHub Actions passem.
