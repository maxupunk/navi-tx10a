package navi.ajuste.atualizador;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;
import java.io.File;

/**
 * Recebe o resultado da sessao do PackageInstaller e abre a tela nativa de
 * confirmacao do Android ou exibe feedback claro em PT-BR ao usuario.
 */
public final class ResultadoInstalacaoReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        if (!ConfigAtualizador.ACTION_INSTALACAO.equals(intent.getAction())) return;

        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String detalhe = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        String caminhoApk = intent.getStringExtra(ConfigAtualizador.EXTRA_ARQUIVO_APK);

        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            abrirConfirmacaoSistema(context, intent);
            return;
        }

        // Em qualquer desfecho final (sucesso ou falha), remove o APK temporario.
        if (caminhoApk != null && !caminhoApk.isEmpty()) {
            InstaladorApk.apagarSilencioso(new File(caminhoApk));
        }

        if (status == PackageInstaller.STATUS_SUCCESS) {
            Log.i(ConfigAtualizador.TAG_LOG, "Atualizacao instalada com sucesso.");
            mostrarToast(context, "Atualização concluída com sucesso!");
            return;
        }

        String mensagem = traduzirErro(status);
        Log.w(ConfigAtualizador.TAG_LOG,
                "Falha na instalacao (status=" + status + "): " + (detalhe == null ? "" : detalhe));
        mostrarToast(context, mensagem);
    }

    private static void abrirConfirmacaoSistema(Context context, Intent origem) {
        Intent confirmacao = lerIntentConfirmacao(origem);
        if (confirmacao == null) {
            mostrarToast(context, "Não foi possível abrir a tela de confirmação da instalação.");
            return;
        }
        try {
            confirmacao.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(confirmacao);
        } catch (RuntimeException e) {
            Log.e(ConfigAtualizador.TAG_LOG, "Erro ao abrir confirmacao do PackageInstaller", e);
            mostrarToast(context, "Erro ao abrir o instalador do Android.");
        }
    }

    @SuppressWarnings("deprecation")
    private static Intent lerIntentConfirmacao(Intent origem) {
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            return origem.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
        }
        return origem.getParcelableExtra(Intent.EXTRA_INTENT);
    }

    static String traduzirErro(int status) {
        switch (status) {
            case PackageInstaller.STATUS_FAILURE_ABORTED:
                return "Instalação cancelada.";
            case PackageInstaller.STATUS_FAILURE_BLOCKED:
                return "Instalação bloqueada pelo sistema.";
            case PackageInstaller.STATUS_FAILURE_CONFLICT:
                return "Não foi possível atualizar: a assinatura difere da versão instalada. Desinstale a versão anterior uma única vez.";
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE:
                return "Este pacote de atualização não é compatível com este aparelho.";
            case PackageInstaller.STATUS_FAILURE_INVALID:
                return "Arquivo de atualização inválido ou corrompido.";
            case PackageInstaller.STATUS_FAILURE_STORAGE:
                return "Espaço insuficiente no aparelho para concluir a atualização.";
            default:
                return "Falha ao instalar a atualização. Tente novamente.";
        }
    }

    private static void mostrarToast(Context context, final String mensagem) {
        final Context appCtx = context.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            @Override
            public void run() {
                try {
                    Toast.makeText(appCtx, mensagem, Toast.LENGTH_LONG).show();
                } catch (RuntimeException ignored) {
                    // Evita crash caso o contexto esteja indisponivel em segundo plano.
                }
            }
        });
    }
}
