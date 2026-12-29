# Política de Segurança

## Segurança operacional (voo e bancada)

Este projeto modifica a interface de vídeo, o gerenciamento da ligação USB/rádio e adiciona verificação de atualizações ao aplicativo **FIMI Navi 3.0 (V1.2.31+)** utilizado no controle **FIMI TX10A**.

- **Use por sua conta e risco.** Sempre faça testes completos em bancada/chão (com as hélices removidas ou em ambiente seguro) antes de qualquer voo.
- **Teste também totalmente offline (Wi-Fi desligado):** a base **V1.2.31** inclui o fluxo regulatório chinês **CAAC UOM** (alarme `4010`) adicionado pela FIMI. Antes do primeiro voo, valide o aplicativo sem conexão à internet para confirmar que nenhum aviso interfere na operação em campo.
- **Nunca atualize com o drone ligado ou em voo.** Interrupções no aplicativo durante a operação aérea podem causar perda de imagem ou de telemetria.
- **Mantenha o Navi original instalado** ao lado do aplicativo modificado como plano B imediato.
- Nenhuma correção deste projeto altera comandos de voo, protocolos de rádio ou proteções de segurança do drone — ainda assim, bugs imprevistos sempre são possíveis em software não oficial.

## Integridade de atualizações e assinatura

- O verificador de atualizações aceita **apenas URLs HTTPS** e bloqueia downgrades para HTTP em redirects.
- O manifesto `atualizacao.json` exige hash **SHA-256** em hexadecimal (64 caracteres).
- Todo APK baixado tem tamanho e SHA-256 verificados em streaming (comparação em tempo constante) antes de ser enviado ao `PackageInstaller` do Android; arquivos corrompidos, truncados ou com divergência de hash são descartados imediatamente.
- As compilações oficiais do projeto são assinadas com uma única chave dedicada (RSA 4096 bits, PKCS12, validade até `2054-05-15`). O Android impede a instalação por cima caso a assinatura não coincida.
  - **Fingerprint SHA-256 público do certificado oficial:** `87:2F:89:4C:E6:FD:E9:DB:DB:E7:72:C9:9A:1C:26:36:40:03:38:4D:B2:20:F7:D6:23:51:7D:29:87:BC:C9:97`
  - **Migração de chave anterior:** se você já tinha `com.fimi.navi.giro` instalado com uma chave de testes anterior, será necessário desinstalá-lo **uma única vez** antes de instalar a primeira versão assinada com a chave oficial.
  - Você pode conferir a assinatura de qualquer APK baixado com: `apksigner verify --print-certs navi-tx10a-<tag>.apk`.
- Ao publicar uma release no GitHub Actions, o `apktool` tem seu SHA-256 verificado antes do uso, secrets de assinatura e a URL do APK base nunca são impressos em logs, e os arquivos temporários (`/tmp/keystore.jks` e `/tmp/base.apk`) são removidos sempre (`if: always()`).
- O `BroadcastReceiver` responsável pelo retorno do `PackageInstaller` (`ResultadoInstalacaoReceiver`) é declarado com `android:exported="false"`, usa `Intent` explícito no `PendingIntent` e conta com notificação clicável de fallback contra bloqueios de Background Activity Launch (BAL) em Android 14/15 (`targetSdkVersion 35`).

## Como reportar vulnerabilidades

Se você identificar uma falha de segurança (por exemplo: risco de execução indevida, bypass de verificação de integridade, vazamento de credencial, ou regressão crítica que possa afetar a operação segura do rádio/vídeo):

1. **Não publique** chaves, tokens, APKs proprietários, números de série ou coordenadas GPS em issues públicas.
2. Abra um aviso privado via **GitHub Security Advisories** do repositório (aba *Security* -> *Advisories* -> *Report a vulnerability*).
3. Caso o recurso não esteja disponível, abra uma issue **sem detalhes exploráveis nem anexos sensíveis** pedindo contato privado com os mantenedores.

## Remoção e contato do fabricante (takedown)

Este repositório público contém apenas código próprio, patches mínimos, testes automatizados e documentação. **Não inclui** APKs proprietários, firmware, chaves privadas ou dados pessoais no histórico Git.

Se a **FIMI** ou um representante legal solicitar a remoção ou restrição deste repositório, basta abrir uma issue ou entrar em contato pelos canais oficiais do perfil mantenedor no GitHub. Após confirmação, o repositório será tornado privado ou removido prontamente.
