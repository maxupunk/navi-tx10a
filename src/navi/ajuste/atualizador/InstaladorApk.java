package navi.ajuste.atualizador;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Instalador de APK via PackageInstaller Session API (Android 8+ / API 26+).
 * Nao depende de FileProvider nem cria authorities que possam colidir com o app original.
 */
public final class InstaladorApk {
    private InstaladorApk() {}

    /** Pasta interna privada para armazenar temporariamente o APK baixado. */
    public static File obterPastaDownloads(Context context) {
        File base = context.getCacheDir();
        return new File(base, ConfigAtualizador.PASTA_DOWNLOADS);
    }

    public static File obterArquivoDestino(Context context) {
        return new File(obterPastaDownloads(context), ConfigAtualizador.ARQUIVO_APK_DESTINO);
    }

    /** Verifica se o app tem permissao para instalar pacotes desconhecidos no Android 8+. */
    public static boolean podeInstalarPacotes(Context context) {
        if (context == null) return false;
        if (Build.VERSION.SDK_INT < 26) return true;
        try {
            return context.getPackageManager().canRequestPackageInstalls();
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Erro ao verificar permissao de instalacao", e);
            return false;
        }
    }

    /** Abre a tela do Android para liberar "Instalar apps desconhecidos" para este app. */
    public static void abrirConfiguracaoPermissao(Activity activity) {
        if (activity == null) return;
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
            activity.startActivity(intent);
        } catch (RuntimeException e) {
            try {
                activity.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS));
            } catch (RuntimeException ignored) {
                Log.w(ConfigAtualizador.TAG_LOG, "Nao foi possivel abrir configuracoes de seguranca", ignored);
            }
        }
    }

    /** Envia o APK validado para uma sessao do PackageInstaller e solicita confirmacao do usuario. */
    public static void instalar(Context context, File apk) throws IOException {
        if (context == null || apk == null || !apk.isFile() || apk.length() <= 0) {
            throw new IOException("Arquivo APK indisponível para instalação.");
        }

        PackageInstaller installer = context.getApplicationContext()
                .getPackageManager()
                .getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setSize(apk.length());
        params.setAppPackageName(context.getPackageName());

        int sessionId = -1;
        PackageInstaller.Session session = null;
        try {
            sessionId = installer.createSession(params);
            session = installer.openSession(sessionId);

            try (InputStream in = new BufferedInputStream(new FileInputStream(apk), ConfigAtualizador.BUFFER_BYTES);
                 OutputStream out = session.openWrite("navi-update.apk", 0, apk.length())) {
                byte[] buffer = new byte[ConfigAtualizador.BUFFER_BYTES];
                int lidos;
                while ((lidos = in.read(buffer)) != -1) {
                    if (lidos > 0) out.write(buffer, 0, lidos);
                }
                session.fsync(out);
            }

            Intent intent = new Intent(context.getApplicationContext(), ResultadoInstalacaoReceiver.class);
            intent.setAction(ConfigAtualizador.ACTION_INSTALACAO);
            intent.putExtra(ConfigAtualizador.EXTRA_ARQUIVO_APK, apk.getAbsolutePath());

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) {
                flags |= PendingIntent.FLAG_MUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getBroadcast(
                    context.getApplicationContext(),
                    sessionId,
                    intent,
                    flags);

            session.commit(pendingIntent.getIntentSender());
        } catch (IOException | RuntimeException e) {
            if (session != null) {
                try {
                    session.abandon();
                } catch (RuntimeException ignored) {
                    // Melhor esforco ao cancelar sessao com erro.
                }
            } else if (sessionId >= 0) {
                try {
                    installer.abandonSession(sessionId);
                } catch (RuntimeException ignored) {
                    // Melhor esforco ao cancelar sessao com erro.
                }
            }
            if (e instanceof IOException) throw (IOException) e;
            throw new IOException("Falha ao iniciar o instalador do Android.", e);
        } finally {
            if (session != null) {
                try {
                    session.close();
                } catch (RuntimeException ignored) {
                    // Evita ocultar excecao anterior.
                }
            }
        }
    }

    /** Remove APKs antigos do diretorio de cache de atualizacoes. */
    public static void limparCache(Context context) {
        if (context == null) return;
        File pasta = obterPastaDownloads(context);
        File[] arquivos = pasta.listFiles();
        if (arquivos == null) return;
        for (File f : arquivos) {
            if (f != null && f.isFile()) {
                apagarSilencioso(f);
            }
        }
    }

    static void apagarSilencioso(File arquivo) {
        if (arquivo != null && arquivo.exists()) {
            //noinspection ResultOfMethodCallIgnored
            arquivo.delete();
        }
    }
}
