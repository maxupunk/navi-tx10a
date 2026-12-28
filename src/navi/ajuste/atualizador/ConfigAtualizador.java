package navi.ajuste.atualizador;

import java.net.URI;
import java.util.Locale;

/** Constantes e validacoes compartilhadas do modulo de atualizacao. */
public final class ConfigAtualizador {
    public static final String URL_MANIFESTO_PADRAO =
            "https://github.com/maxupunk/navi-tx10a/releases/latest/download/atualizacao.json";
    public static final String URL_RELEASES_PADRAO =
            "https://github.com/maxupunk/navi-tx10a/releases";

    public static final String META_DATA_URL = "navi.update.url";
    public static final String PREFS_NOME = "navi_atualizador";
    public static final String TAG_LOG = "NaviAtualizador";
    public static final String PASTA_DOWNLOADS = "atualizacoes";
    public static final String ARQUIVO_APK_DESTINO = "navi-atualizacao.apk";

    public static final String ACTION_INSTALACAO =
            "navi.ajuste.atualizador.ACTION_RESULTADO_INSTALACAO";
    public static final String EXTRA_ARQUIVO_APK =
            "navi.ajuste.atualizador.EXTRA_ARQUIVO_APK";
    public static final String CANAL_NOTIFICACAO_ID = "navi_atualizacao";
    public static final int NOTIFICACAO_INSTALACAO_ID = 10401;

    public static final int TIMEOUT_CONEXAO_MS = 4000;
    public static final int TIMEOUT_LEITURA_JSON_MS = 6000;
    public static final int TIMEOUT_LEITURA_DOWNLOAD_MS = 15000;
    public static final int MAX_REDIRECTS = 5;
    public static final int MAX_JSON_BYTES = 64 * 1024;
    public static final int MAX_NOTAS_CHARS = 16 * 1024;
    public static final long MAX_APK_BYTES = 300L * 1024L * 1024L;
    public static final int BUFFER_BYTES = 16 * 1024;

    public static final long INTERVALO_COOLDOWN_MS = 24L * 60L * 60L * 1000L;
    public static final long INTERVALO_MIN_AUTO_MS = 12L * 60L * 60L * 1000L;

    public static final String USER_AGENT_PREFIXO = "NaviTX10A/";

    private ConfigAtualizador() {}

    /** Valida que a URL usa HTTPS, possui host valido e nao tem credenciais embutidas. */
    public static boolean ehUrlHttpsSegura(String url) {
        return validarUrl(url, false);
    }

    /** Valida HTTPS ou, apenas quando explicitamente habilitado em testes, HTTP em loopback. */
    static boolean validarUrl(String url, boolean permitirHttpLoopback) {
        if (url == null) return false;
        String limpa = url.trim();
        if (limpa.isEmpty() || limpa.length() > 2048) return false;
        for (int i = 0; i < limpa.length(); i++) {
            char c = limpa.charAt(i);
            if (c <= 0x20 || c == 0x7F) return false;
        }
        try {
            URI uri = URI.create(limpa);
            String esquema = uri.getScheme();
            String host = uri.getHost();
            if (esquema == null || host == null || host.isEmpty()) return false;
            if (uri.getUserInfo() != null) return false;
            String esquemaLower = esquema.toLowerCase(Locale.ROOT);
            if ("https".equals(esquemaLower)) return true;
            if (permitirHttpLoopback && "http".equals(esquemaLower)) {
                return ehHostLoopback(host);
            }
            return false;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    static boolean ehHostLoopback(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        return "127.0.0.1".equals(h) || "localhost".equals(h) || "::1".equals(h) || "[::1]".equals(h);
    }
}
