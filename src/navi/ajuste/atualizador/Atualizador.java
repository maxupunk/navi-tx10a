package navi.ajuste.atualizador;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.TypedValue;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.File;
import java.io.IOException;
import java.lang.ref.WeakReference;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Fachada principal do sistema de auto-update do Navi TX10A.
 * Projetado para ser 100% seguro offline, nao bloquear a UI e exibir dialogos
 * claros em PT-BR legiveis na tela horizontal do radio.
 */
public final class Atualizador {
    private static final Handler UI = new Handler(Looper.getMainLooper());
    private static final AtomicBoolean JA_VERIFICOU_SESSAO = new AtomicBoolean(false);
    private static final AtomicBoolean EM_EXECUCAO = new AtomicBoolean(false);

    private Atualizador() {}

    /**
     * Verificacao automatica silenciosa (uma vez por abertura do app, respeitando cooldown).
     * Nunca lanca excecao nem incomoda o usuario se estiver offline ou atualizado.
     */
    public static void verificarAutomaticamente(Activity activity) {
        try {
            if (activity == null || !activityAtiva(activity)) return;
            if (!JA_VERIFICOU_SESSAO.compareAndSet(false, true)) return;

            PreferenciasAtualizador prefs = new PreferenciasAtualizador(activity);
            long agora = System.currentTimeMillis();
            if (!PoliticaAtualizacao.deveConsultarServidor(
                    false,
                    prefs.getUltimaVerificacaoMs(),
                    prefs.getAdiadoAteMs(),
                    agora,
                    ConfigAtualizador.INTERVALO_MIN_AUTO_MS)) {
                return;
            }
            iniciarVerificacao(activity, false);
        } catch (Throwable t) {
            Log.w(ConfigAtualizador.TAG_LOG, "Erro ignorado na verificacao automatica", t);
        }
    }

    /**
     * Verificacao manual disparada pelo usuario (ignora cooldown e versao ignorada)
     * com feedback visual imediato em qualquer resultado.
     */
    public static void verificarManualmente(Activity activity) {
        try {
            if (activity == null || !activityAtiva(activity)) return;
            iniciarVerificacao(activity, true);
        } catch (Throwable t) {
            Log.w(ConfigAtualizador.TAG_LOG, "Erro na verificacao manual", t);
        }
    }

    private static void iniciarVerificacao(Activity activity, final boolean manual) {
        if (!EM_EXECUCAO.compareAndSet(false, true)) {
            if (manual) {
                mostrarAvisoSimples(activity, "Atualização", "Uma verificação já está em andamento.");
            }
            return;
        }

        final Context appCtx = activity.getApplicationContext();
        final WeakReference<Activity> ref = new WeakReference<Activity>(activity);
        final AlertDialog progressoBusca = manual ? mostrarDialogoBuscando(activity) : null;

        Thread worker = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    executarConsulta(appCtx, ref, manual, progressoBusca);
                } catch (Throwable t) {
                    Log.w(ConfigAtualizador.TAG_LOG, "Falha inesperada ao consultar atualizacoes", t);
                    fecharNaUi(progressoBusca);
                    if (manual) {
                        final Activity act = ref.get();
                        if (activityAtiva(act)) {
                            UI.post(new Runnable() {
                                @Override
                                public void run() {
                                    mostrarErro(act, "Não foi possível verificar atualizações agora.", null, null);
                                }
                            });
                        }
                    }
                } finally {
                    EM_EXECUCAO.set(false);
                }
            }
        }, "navi-update-check");
        worker.setDaemon(true);
        worker.start();
    }

    private static void executarConsulta(
            Context appCtx,
            final WeakReference<Activity> ref,
            final boolean manual,
            final AlertDialog progressoBusca) {
        final PreferenciasAtualizador prefs = new PreferenciasAtualizador(appCtx);
        final InfoLocal local = lerInfoLocal(appCtx);
        final String urlManifesto = lerUrlManifesto(appCtx);

        ClienteAtualizacao cliente = new ClienteAtualizacao();
        final VersaoInfo remoto;
        try {
            remoto = cliente.buscarManifesto(urlManifesto, local.versionName);
        } catch (final ClienteAtualizacao.ErroAtualizacao e) {
            Log.i(ConfigAtualizador.TAG_LOG, "Verificacao de atualizacao falhou: " + e.getMessage());
            fecharNaUi(progressoBusca);
            if (manual) {
                UI.post(new Runnable() {
                    @Override
                    public void run() {
                        Activity act = ref.get();
                        if (!activityAtiva(act)) return;
                        mostrarErro(act, e.getMessage(), null, new Runnable() {
                            @Override
                            public void run() {
                                verificarManualmente(act);
                            }
                        });
                    }
                });
            }
            return;
        }

        final long agora = System.currentTimeMillis();
        prefs.setUltimaVerificacaoMs(agora);

        final PoliticaAtualizacao.Decisao decisao = PoliticaAtualizacao.avaliar(
                remoto,
                local.versionCode,
                prefs.getVersaoIgnorada(),
                prefs.getAdiadoAteMs(),
                agora,
                manual);

        fecharNaUi(progressoBusca);

        if (decisao == PoliticaAtualizacao.Decisao.ATUALIZAR) {
            UI.post(new Runnable() {
                @Override
                public void run() {
                    Activity act = ref.get();
                    if (!activityAtiva(act)) return;
                    mostrarDialogoNovaVersao(act, local, remoto, prefs);
                }
            });
            return;
        }

        if (manual && decisao == PoliticaAtualizacao.Decisao.JA_ATUALIZADO) {
            UI.post(new Runnable() {
                @Override
                public void run() {
                    Activity act = ref.get();
                    if (!activityAtiva(act)) return;
                    mostrarAvisoSimples(act, "Tudo atualizado",
                            "Você já está na versão mais recente (" + local.versionName + ").");
                }
            });
        }
    }

    private static void mostrarDialogoNovaVersao(
            final Activity activity,
            final InfoLocal local,
            final VersaoInfo remoto,
            final PreferenciasAtualizador prefs) {
        if (!activityAtiva(activity)) return;

        int pad = dp(activity, 16);
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, dp(activity, 10), pad, dp(activity, 6));

        TextView resumo = new TextView(activity);
        resumo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        StringBuilder sb = new StringBuilder();
        sb.append("Versão atual: ").append(local.versionName)
                .append("  →  Nova: ").append(remoto.getVersionName()).append('\n');
        sb.append("Tamanho: ").append(formatarMb(remoto.getSizeBytes()));
        if (PoliticaAtualizacao.abaixoDoMinimoSuportado(remoto, local.versionCode)) {
            sb.append("\nAtualização recomendada para manter compatibilidade.");
        }
        resumo.setText(sb.toString());
        box.addView(resumo);

        if (!remoto.getReleaseNotes().isEmpty()) {
            TextView tituloNotas = new TextView(activity);
            tituloNotas.setText("\nNovidades:");
            tituloNotas.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            box.addView(tituloNotas);

            TextView notas = new TextView(activity);
            notas.setText(remoto.getReleaseNotes());
            notas.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
            box.addView(notas);
        }

        TextView avisoVoo = new TextView(activity);
        avisoVoo.setText("\n⚠ Atenção: não atualize com o drone ligado ou em voo.");
        avisoVoo.setTextColor(0xFFB45309);
        avisoVoo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        box.addView(avisoVoo);

        ScrollView scroll = new ScrollView(activity);
        scroll.addView(box);

        try {
            new AlertDialog.Builder(activity)
                    .setTitle("Nova versão disponível")
                    .setView(scroll)
                    .setCancelable(true)
                    .setPositiveButton("Atualizar agora", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            iniciarDownloadEInstalacao(activity, local, remoto);
                        }
                    })
                    .setNeutralButton("Mais tarde", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            prefs.adiarPor(System.currentTimeMillis(), ConfigAtualizador.INTERVALO_COOLDOWN_MS);
                        }
                    })
                    .setNegativeButton("Ignorar versão", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            prefs.setVersaoIgnorada(remoto.getVersionCode());
                        }
                    })
                    .show();
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Activity indisponivel ao exibir nova versao", e);
        }
    }

    private static void iniciarDownloadEInstalacao(
            final Activity activity,
            final InfoLocal local,
            final VersaoInfo remoto) {
        if (!activityAtiva(activity)) return;

        if (!InstaladorApk.podeInstalarPacotes(activity)) {
            mostrarDialogoPermissaoInstalacao(activity, local, remoto);
            return;
        }

        if (!EM_EXECUCAO.compareAndSet(false, true)) {
            mostrarAvisoSimples(activity, "Atualização", "Um download já está em andamento.");
            return;
        }

        final AtomicBoolean cancelado = new AtomicBoolean(false);
        final DialogoProgresso ui = criarDialogoProgresso(activity, remoto, cancelado);
        try {
            ui.dialog.show();
        } catch (RuntimeException e) {
            EM_EXECUCAO.set(false);
            Log.w(ConfigAtualizador.TAG_LOG, "Activity indisponivel ao abrir progresso", e);
            return;
        }

        final Context appCtx = activity.getApplicationContext();
        final WeakReference<Activity> ref = new WeakReference<Activity>(activity);
        final File destino = InstaladorApk.obterArquivoDestino(appCtx);

        Thread downloadThread = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    InstaladorApk.limparCache(appCtx);
                    ClienteAtualizacao cliente = new ClienteAtualizacao();
                    final File apk = cliente.baixarApk(
                            remoto,
                            destino,
                            local.versionName,
                            cancelado,
                            new ClienteAtualizacao.ProgressoListener() {
                                @Override
                                public void aoProgredir(final long bytes, final long total, final int pct) {
                                    UI.post(new Runnable() {
                                        @Override
                                        public void run() {
                                            ui.barra.setIndeterminate(false);
                                            ui.barra.setProgress(pct);
                                            ui.detalhe.setText(formatarMb(bytes) + " / " + formatarMb(total) + " (" + pct + "%)");
                                            if (pct >= 100) {
                                                ui.status.setText("Verificando integridade (SHA-256)...");
                                            }
                                        }
                                    });
                                }
                            });

                    UI.post(new Runnable() {
                        @Override
                        public void run() {
                            ui.barra.setIndeterminate(true);
                            ui.status.setText("Preparando instalador...");
                        }
                    });

                    InstaladorApk.instalar(appCtx, apk);
                    fecharNaUi(ui.dialog);
                } catch (final ClienteAtualizacao.ErroAtualizacao e) {
                    InstaladorApk.apagarSilencioso(destino);
                    fecharNaUi(ui.dialog);
                    if (e.getTipo() != ClienteAtualizacao.ErroAtualizacao.Tipo.CANCELADO) {
                        UI.post(new Runnable() {
                            @Override
                            public void run() {
                                Activity act = ref.get();
                                if (!activityAtiva(act)) return;
                                mostrarErro(act, e.getMessage(), remoto.getUrlPaginaRelease(), new Runnable() {
                                    @Override
                                    public void run() {
                                        iniciarDownloadEInstalacao(act, local, remoto);
                                    }
                                });
                            }
                        });
                    }
                } catch (final IOException | RuntimeException e) {
                    Log.e(ConfigAtualizador.TAG_LOG, "Erro ao preparar instalacao", e);
                    InstaladorApk.apagarSilencioso(destino);
                    fecharNaUi(ui.dialog);
                    UI.post(new Runnable() {
                        @Override
                        public void run() {
                            Activity act = ref.get();
                            if (!activityAtiva(act)) return;
                            mostrarErro(act, "Falha ao preparar a instalação. Tente novamente.",
                                    remoto.getUrlPaginaRelease(), new Runnable() {
                                        @Override
                                        public void run() {
                                            iniciarDownloadEInstalacao(act, local, remoto);
                                        }
                                    });
                        }
                    });
                } finally {
                    EM_EXECUCAO.set(false);
                }
            }
        }, "navi-update-download");
        downloadThread.setDaemon(true);
        downloadThread.start();
    }

    private static void mostrarDialogoPermissaoInstalacao(
            final Activity activity,
            final InfoLocal local,
            final VersaoInfo remoto) {
        if (!activityAtiva(activity)) return;
        try {
            new AlertDialog.Builder(activity)
                    .setTitle("Permissão necessária")
                    .setMessage("Para instalar a atualização automaticamente, permita que este app instale fontes desconhecidas nas configurações do Android.\n\nDepois de ativar, volte e toque em \"Já ativei, continuar\".")
                    .setPositiveButton("Abrir configurações", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            InstaladorApk.abrirConfiguracaoPermissao(activity);
                            // Mantem um atalho pronto ao retornar das configuracoes.
                            UI.postDelayed(new Runnable() {
                                @Override
                                public void run() {
                                    if (activityAtiva(activity)) {
                                        mostrarDialogoContinuarAposPermissao(activity, local, remoto);
                                    }
                                }
                            }, 600);
                        }
                    })
                    .setNeutralButton("Abrir no navegador", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            abrirNoNavegador(activity, remoto.getUrlPaginaRelease());
                        }
                    })
                    .setNegativeButton("Cancelar", null)
                    .show();
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Activity indisponivel ao pedir permissao", e);
        }
    }

    private static void mostrarDialogoContinuarAposPermissao(
            final Activity activity,
            final InfoLocal local,
            final VersaoInfo remoto) {
        if (!activityAtiva(activity)) return;
        try {
            new AlertDialog.Builder(activity)
                    .setTitle("Continuar atualização")
                    .setMessage("Assim que ativar \"Permitir desta fonte\", toque abaixo para baixar e instalar a versão " + remoto.getVersionName() + ".")
                    .setPositiveButton("Já ativei, continuar", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface dialog, int which) {
                            iniciarDownloadEInstalacao(activity, local, remoto);
                        }
                    })
                    .setNegativeButton("Depois", null)
                    .show();
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Activity indisponivel ao exibir continuacao", e);
        }
    }

    private static DialogoProgresso criarDialogoProgresso(
            Activity activity,
            VersaoInfo remoto,
            final AtomicBoolean cancelado) {
        int pad = dp(activity, 18);
        LinearLayout box = new LinearLayout(activity);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(pad, dp(activity, 14), pad, dp(activity, 10));

        TextView status = new TextView(activity);
        status.setText("Baixando versão " + remoto.getVersionName() + "...");
        status.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        box.addView(status);

        ProgressBar barra = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        barra.setMax(100);
        barra.setIndeterminate(false);
        barra.setProgress(0);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(activity, 10);
        lp.bottomMargin = dp(activity, 6);
        box.addView(barra, lp);

        TextView detalhe = new TextView(activity);
        detalhe.setText("0,0 MB / " + formatarMb(remoto.getSizeBytes()));
        detalhe.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        box.addView(detalhe);

        AlertDialog dialog = new AlertDialog.Builder(activity)
                .setTitle("Atualizando Navi TX10A")
                .setView(box)
                .setCancelable(false)
                .setNegativeButton("Cancelar", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        cancelado.set(true);
                    }
                })
                .create();
        return new DialogoProgresso(dialog, status, barra, detalhe);
    }

    private static AlertDialog mostrarDialogoBuscando(Activity activity) {
        try {
            return new AlertDialog.Builder(activity)
                    .setTitle("Atualizações")
                    .setMessage("Buscando atualizações...")
                    .setCancelable(false)
                    .show();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static void mostrarAvisoSimples(Activity activity, String titulo, String mensagem) {
        if (!activityAtiva(activity)) return;
        try {
            new AlertDialog.Builder(activity)
                    .setTitle(titulo)
                    .setMessage(mensagem)
                    .setPositiveButton("OK", null)
                    .show();
        } catch (RuntimeException ignored) {
            // Activity fechada durante exibicao.
        }
    }

    private static void mostrarErro(
            final Activity activity,
            String mensagem,
            final String urlRelease,
            final Runnable tentarNovamente) {
        if (!activityAtiva(activity)) return;
        try {
            AlertDialog.Builder builder = new AlertDialog.Builder(activity)
                    .setTitle("Não foi possível atualizar")
                    .setMessage(mensagem == null || mensagem.isEmpty()
                            ? "Ocorreu um erro ao buscar ou baixar a atualização."
                            : mensagem)
                    .setNegativeButton("Fechar", null);
            if (tentarNovamente != null) {
                builder.setPositiveButton("Tentar novamente", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        tentarNovamente.run();
                    }
                });
            }
            if (urlRelease != null && ConfigAtualizador.ehUrlHttpsSegura(urlRelease)) {
                builder.setNeutralButton("Abrir no navegador", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        abrirNoNavegador(activity, urlRelease);
                    }
                });
            }
            builder.show();
        } catch (RuntimeException ignored) {
            // Activity fechada durante exibicao.
        }
    }

    private static void abrirNoNavegador(Activity activity, String url) {
        if (!activityAtiva(activity) || !ConfigAtualizador.ehUrlHttpsSegura(url)) return;
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Nao foi possivel abrir navegador", e);
        }
    }

    private static void fecharNaUi(final AlertDialog dialog) {
        if (dialog == null) return;
        UI.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (dialog.isShowing()) dialog.dismiss();
                } catch (RuntimeException ignored) {
                    // Ignora erro caso a janela ja tenha sido destruida.
                }
            }
        });
    }

    private static boolean activityAtiva(Activity activity) {
        return activity != null && !activity.isFinishing() && !activity.isDestroyed();
    }

    private static String lerUrlManifesto(Context context) {
        try {
            ApplicationInfo ai = context.getPackageManager()
                    .getApplicationInfo(context.getPackageName(), PackageManager.GET_META_DATA);
            if (ai != null && ai.metaData != null) {
                String custom = ai.metaData.getString(ConfigAtualizador.META_DATA_URL);
                if (custom != null && !custom.trim().isEmpty()) {
                    return custom.trim();
                }
            }
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Erro ao ler meta-data de atualizacao", e);
        }
        return ConfigAtualizador.URL_MANIFESTO_PADRAO;
    }

    @SuppressWarnings("deprecation")
    private static int lerVersionCode(PackageInfo pi) {
        if (Build.VERSION.SDK_INT >= 28) {
            return (int) Math.min(Integer.MAX_VALUE, pi.getLongVersionCode());
        }
        return pi.versionCode;
    }

    private static InfoLocal lerInfoLocal(Context context) {
        try {
            PackageInfo pi = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            int code = lerVersionCode(pi);
            String name = pi.versionName == null || pi.versionName.isEmpty()
                    ? String.valueOf(code)
                    : pi.versionName;
            return new InfoLocal(name, code);
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            return new InfoLocal("0", 0);
        }
    }

    private static String formatarMb(long bytes) {
        double mb = bytes / (1024.0 * 1024.0);
        return String.format(new Locale("pt", "BR"), "%.1f MB", mb);
    }

    private static int dp(Context context, int valor) {
        return (int) (valor * context.getResources().getDisplayMetrics().density + 0.5f);
    }

    private static final class InfoLocal {
        final String versionName;
        final int versionCode;

        InfoLocal(String versionName, int versionCode) {
            this.versionName = versionName;
            this.versionCode = versionCode;
        }
    }

    private static final class DialogoProgresso {
        final AlertDialog dialog;
        final TextView status;
        final ProgressBar barra;
        final TextView detalhe;

        DialogoProgresso(AlertDialog dialog, TextView status, ProgressBar barra, TextView detalhe) {
            this.dialog = dialog;
            this.status = status;
            this.barra = barra;
            this.detalhe = detalhe;
        }
    }
}
