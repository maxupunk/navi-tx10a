package navi.ajuste.atualizador;

import android.app.ActivityManager;
import android.app.ActivityOptions;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;
import java.io.File;

/**
 * Recebe o resultado da sessao do PackageInstaller e abre a tela nativa de
 * confirmacao do Android (com fallback por notificacao contra bloqueio de BAL
 * no Android 14/15) ou exibe feedback claro em PT-BR ao usuario.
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

        cancelarNotificacao(context);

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
        confirmacao.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

        boolean emPrimeiroPlano = appEmPrimeiroPlano();
        // Em API 26-28 ou com o app em primeiro plano, tenta abrir direto o instalador.
        if (emPrimeiroPlano || Build.VERSION.SDK_INT < 29) {
            if (iniciarAtividadeConfirmacao(context, confirmacao)) {
                return;
            }
            if (publicarNotificacaoConfirmacao(context, confirmacao)) {
                mostrarToast(context, "Toque na notificação para confirmar a instalação.");
                return;
            }
            mostrarToast(context, "Erro ao abrir o instalador do Android.");
            return;
        }

        // Em API 29+ (especialmente Android 14/15 com targetSdk 35), BAL pode bloquear
        // silenciosamente startActivity em segundo plano: publica notificacao clicavel.
        if (publicarNotificacaoConfirmacao(context, confirmacao)) {
            return;
        }
        if (!iniciarAtividadeConfirmacao(context, confirmacao)) {
            mostrarToast(context, "Volte ao Navi TX10A para concluir a instalação da atualização.");
        }
    }

    private static boolean iniciarAtividadeConfirmacao(Context context, Intent confirmacao) {
        Bundle opcoes = criarOpcoesBal(false);
        if (opcoes != null) {
            try {
                context.startActivity(confirmacao, opcoes);
                return true;
            } catch (RuntimeException e) {
                Log.w(ConfigAtualizador.TAG_LOG, "Fallback startActivity sem opcoes BAL", e);
            }
        }
        try {
            context.startActivity(confirmacao);
            return true;
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Nao foi possivel abrir confirmacao direto", e);
            return false;
        }
    }

    private static boolean publicarNotificacaoConfirmacao(Context context, Intent confirmacao) {
        Context appCtx = context.getApplicationContext();
        try {
            NotificationManager nm = (NotificationManager) appCtx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null || !nm.areNotificationsEnabled()) {
                return false;
            }
            garantirCanalNotificacao(nm);

            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            Bundle opcoes = criarOpcoesBal(true);
            PendingIntent acao = opcoes != null
                    ? PendingIntent.getActivity(appCtx, ConfigAtualizador.NOTIFICACAO_INSTALACAO_ID, confirmacao, flags, opcoes)
                    : PendingIntent.getActivity(appCtx, ConfigAtualizador.NOTIFICACAO_INSTALACAO_ID, confirmacao, flags);

            Notification notificacao = construirNotificacao(appCtx, acao);
            nm.notify(ConfigAtualizador.NOTIFICACAO_INSTALACAO_ID, notificacao);
            return true;
        } catch (SecurityException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Sem permissao POST_NOTIFICATIONS para fallback de instalacao", e);
            return false;
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Falha ao publicar notificacao de confirmacao", e);
            return false;
        }
    }

    private static void garantirCanalNotificacao(NotificationManager nm) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationChannel canal = new NotificationChannel(
                ConfigAtualizador.CANAL_NOTIFICACAO_ID,
                "Atualizações do Navi",
                NotificationManager.IMPORTANCE_HIGH);
        canal.setDescription("Confirmação para concluir a instalação de novas versões do Navi TX10A.");
        nm.createNotificationChannel(canal);
    }

    @SuppressWarnings("deprecation")
    private static Notification construirNotificacao(Context appCtx, PendingIntent acao) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(appCtx, ConfigAtualizador.CANAL_NOTIFICACAO_ID)
                : new Notification.Builder(appCtx);
        return builder
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("Atualização do Navi TX10A pronta")
                .setContentText("Toque para confirmar a instalação.")
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_STATUS)
                .setContentIntent(acao)
                .build();
    }

    @SuppressWarnings("deprecation")
    private static Bundle criarOpcoesBal(boolean paraCriadorPendingIntent) {
        if (Build.VERSION.SDK_INT < 34) return null;
        try {
            ActivityOptions opts = ActivityOptions.makeBasic();
            if (paraCriadorPendingIntent) {
                opts.setPendingIntentCreatorBackgroundActivityStartMode(
                        ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
            } else {
                opts.setPendingIntentBackgroundActivityStartMode(
                        ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
            }
            return opts.toBundle();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static boolean appEmPrimeiroPlano() {
        try {
            ActivityManager.RunningAppProcessInfo info = new ActivityManager.RunningAppProcessInfo();
            ActivityManager.getMyMemoryState(info);
            return info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
        } catch (RuntimeException e) {
            return true;
        }
    }

    private static void cancelarNotificacao(Context context) {
        try {
            NotificationManager nm = (NotificationManager) context.getApplicationContext()
                    .getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(ConfigAtualizador.NOTIFICACAO_INSTALACAO_ID);
            }
        } catch (RuntimeException ignored) {
            // Melhor esforco ao limpar notificacao pendente.
        }
    }

    @SuppressWarnings("deprecation")
    private static Intent lerIntentConfirmacao(Intent origem) {
        if (Build.VERSION.SDK_INT >= 33) {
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
