## Resumo

<!-- Descreva de forma objetiva o que este PR altera e por quê. -->

## Tipo de mudança

- [ ] Correção de bug (`fix`)
- [ ] Nova funcionalidade (`feat`)
- [ ] Refatoração / melhoria interna (`refactor`)
- [ ] CI/CD ou scripts (`ci` / `build`)
- [ ] Documentação (`docs`)

## Testes executados

- [ ] `bash tests/perfis/rodar.sh`
- [ ] `bash tests/radio/rodar.sh`
- [ ] `bash tests/atualizador/rodar.sh`
- [ ] `bash -n` nos scripts `.sh` alterados
- [ ] `node --check` nos scripts `.js` alterados
- [ ] Testado em bancada/chão no TX10A (incluindo teste offline sem Wi-Fi)

<!-- Detalhes dos testes em bancada/voo (opcional): -->

## Checklist de segurança e privacidade

- [ ] Não contém arquivos proibidos (`.apk`, `.jks`, `.keystore`, `.b64`, `serial.local`, dumps completos).
- [ ] Não expõe credenciais, tokens, e-mails pessoais, caminhos absolutos pessoais, seriais ou coordenadas GPS.
- [ ] Não altera comandos de voo, protocolos de rádio críticos ou travas de segurança do drone.
- [ ] Mantém `javac --release 8` e zero dependências externas desnecessárias.
