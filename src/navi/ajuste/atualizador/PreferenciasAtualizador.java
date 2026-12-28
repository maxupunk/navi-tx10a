package navi.ajuste.atualizador;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

/** Encapsula persistencia local do atualizador em SharedPreferences dedicado. */
public final class PreferenciasAtualizador {
    private static final String CHAVE_ULTIMA_VERIFICACAO = "ultima_verificacao_ms";
    private static final String CHAVE_VERSAO_IGNORADA = "versao_ignorada";
    private static final String CHAVE_ADIADO_ATE = "adiado_ate_ms";

    private final SharedPreferences prefs;

    public PreferenciasAtualizador(Context context) {
        SharedPreferences p = null;
        if (context != null) {
            try {
                p = context.getApplicationContext()
                        .getSharedPreferences(ConfigAtualizador.PREFS_NOME, Context.MODE_PRIVATE);
            } catch (RuntimeException e) {
                Log.w(ConfigAtualizador.TAG_LOG, "Nao foi possivel abrir preferencias", e);
            }
        }
        this.prefs = p;
    }

    public long getUltimaVerificacaoMs() {
        return prefs == null ? 0L : lerLong(CHAVE_ULTIMA_VERIFICACAO, 0L);
    }

    public void setUltimaVerificacaoMs(long timestampMs) {
        gravarLong(CHAVE_ULTIMA_VERIFICACAO, Math.max(0L, timestampMs));
    }

    public int getVersaoIgnorada() {
        if (prefs == null) return 0;
        try {
            return prefs.getInt(CHAVE_VERSAO_IGNORADA, 0);
        } catch (ClassCastException e) {
            return 0;
        }
    }

    public void setVersaoIgnorada(int versionCode) {
        if (prefs == null) return;
        try {
            prefs.edit().putInt(CHAVE_VERSAO_IGNORADA, Math.max(0, versionCode)).apply();
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Falha ao salvar versao ignorada", e);
        }
    }

    public long getAdiadoAteMs() {
        return prefs == null ? 0L : lerLong(CHAVE_ADIADO_ATE, 0L);
    }

    public void adiarPor(long agoraMs, long duracaoMs) {
        long ate = agoraMs + Math.max(0L, duracaoMs);
        gravarLong(CHAVE_ADIADO_ATE, ate);
    }

    public void limparAdiamento() {
        gravarLong(CHAVE_ADIADO_ATE, 0L);
    }

    private long lerLong(String chave, long padrao) {
        try {
            return prefs.getLong(chave, padrao);
        } catch (ClassCastException e) {
            return padrao;
        }
    }

    private void gravarLong(String chave, long valor) {
        if (prefs == null) return;
        try {
            prefs.edit().putLong(chave, valor).apply();
        } catch (RuntimeException e) {
            Log.w(ConfigAtualizador.TAG_LOG, "Falha ao salvar preferencia " + chave, e);
        }
    }
}
