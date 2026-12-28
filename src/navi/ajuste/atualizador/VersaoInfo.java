package navi.ajuste.atualizador;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Modelo imutavel de metadados de uma versao publicada (`atualizacao.json`),
 * com parser JSON proprio e defensivo (sem org.json, testavel em JVM pura).
 */
public final class VersaoInfo {
    private final String versionName;
    private final int versionCode;
    private final String downloadUrl;
    private final String sha256;
    private final long sizeBytes;
    private final String releaseNotes;
    private final String tagName;
    private final int minSupportedCode;
    private final String assetName;
    private final String releaseUrl;

    public VersaoInfo(
            String versionName,
            int versionCode,
            String downloadUrl,
            String sha256,
            long sizeBytes,
            String releaseNotes,
            String tagName,
            int minSupportedCode) {
        this(versionName, versionCode, downloadUrl, sha256, sizeBytes, releaseNotes, tagName, minSupportedCode, "", "");
    }

    public VersaoInfo(
            String versionName,
            int versionCode,
            String downloadUrl,
            String sha256,
            long sizeBytes,
            String releaseNotes,
            String tagName,
            int minSupportedCode,
            String assetName,
            String releaseUrl) {
        this(versionName, versionCode, downloadUrl, sha256, sizeBytes, releaseNotes, tagName, minSupportedCode, assetName, releaseUrl, false);
    }

    private VersaoInfo(
            String versionName,
            int versionCode,
            String downloadUrl,
            String sha256,
            long sizeBytes,
            String releaseNotes,
            String tagName,
            int minSupportedCode,
            String assetName,
            String releaseUrl,
            boolean permitirHttpLoopback) {
        this.versionName = exigirTexto(versionName, "versionName", 64);
        if (versionCode <= 0) {
            throw new IllegalArgumentException("versionCode deve ser maior que zero");
        }
        this.versionCode = versionCode;
        if (!ConfigAtualizador.validarUrl(downloadUrl, permitirHttpLoopback)) {
            throw new IllegalArgumentException("downloadUrl deve ser uma URL HTTPS valida");
        }
        this.downloadUrl = downloadUrl.trim();
        this.sha256 = VerificadorSha256.normalizar(sha256);
        if (sizeBytes <= 0 || sizeBytes > ConfigAtualizador.MAX_APK_BYTES) {
            throw new IllegalArgumentException("sizeBytes fora do intervalo permitido");
        }
        this.sizeBytes = sizeBytes;
        this.releaseNotes = limitarTexto(releaseNotes == null ? "" : releaseNotes.trim(), ConfigAtualizador.MAX_NOTAS_CHARS);
        String tag = tagName == null ? "" : tagName.trim();
        this.tagName = tag.isEmpty() ? this.versionName : limitarTexto(tag, 64);
        if (minSupportedCode < 0) {
            throw new IllegalArgumentException("minSupportedCode nao pode ser negativo");
        }
        this.minSupportedCode = minSupportedCode;
        this.assetName = limitarTexto(assetName == null ? "" : assetName.trim(), 128);
        String rel = releaseUrl == null ? "" : releaseUrl.trim();
        if (!rel.isEmpty() && !ConfigAtualizador.validarUrl(rel, permitirHttpLoopback)) {
            throw new IllegalArgumentException("releaseUrl deve ser uma URL HTTPS valida");
        }
        this.releaseUrl = rel;
    }

    public String getVersionName() { return versionName; }
    public int getVersionCode() { return versionCode; }
    public String getDownloadUrl() { return downloadUrl; }
    public String getSha256() { return sha256; }
    public long getSizeBytes() { return sizeBytes; }
    public String getReleaseNotes() { return releaseNotes; }
    public String getTagName() { return tagName; }
    public int getMinSupportedCode() { return minSupportedCode; }
    public String getAssetName() { return assetName; }
    public String getReleaseUrl() { return releaseUrl; }

    /** URL amigavel para abrir a pagina da release no navegador em caso de erro no app. */
    public String getUrlPaginaRelease() {
        if (!releaseUrl.isEmpty()) return releaseUrl;
        if (!tagName.isEmpty() && ConfigAtualizador.ehUrlHttpsSegura(downloadUrl)) {
            int idx = downloadUrl.indexOf("/releases/");
            if (idx > 0) {
                return downloadUrl.substring(0, idx) + "/releases/tag/" + tagName;
            }
        }
        return ConfigAtualizador.URL_RELEASES_PADRAO;
    }

    /** Faz o parse estrito do JSON de atualizacao exigindo URL HTTPS. */
    public static VersaoInfo fromJson(String json) {
        return fromJsonInterno(json, false);
    }

    /** Uso exclusivo de testes automatizados com servidor HTTP local em loopback. */
    static VersaoInfo fromJsonParaTeste(String json, boolean permitirHttpLoopback) {
        return fromJsonInterno(json, permitirHttpLoopback);
    }

    private static VersaoInfo fromJsonInterno(String json, boolean permitirHttpLoopback) {
        if (json == null) throw new IllegalArgumentException("JSON de atualizacao nulo");
        if (json.length() > ConfigAtualizador.MAX_JSON_BYTES) {
            throw new IllegalArgumentException("JSON de atualizacao excede o limite de tamanho");
        }
        String texto = json;
        if (!texto.isEmpty() && texto.charAt(0) == '\uFEFF') {
            texto = texto.substring(1);
        }
        Map<String, Object> mapa = new LeitorJson(texto).lerObjetoRaiz();

        String versionName = lerStringObrigatoria(mapa, "versionName");
        int versionCode = lerIntObrigatorio(mapa, "versionCode");
        String downloadUrl = lerStringObrigatoria(mapa, "downloadUrl");
        String sha256 = lerStringObrigatoria(mapa, "sha256");
        long sizeBytes = lerLongObrigatorio(mapa, "sizeBytes");

        String notes = lerStringOpcional(mapa, "releaseNotes");
        if (notes == null) {
            notes = lerStringOpcional(mapa, "notes");
        }
        String tagName = lerStringOpcional(mapa, "tagName");
        int minSupportedCode = lerIntOpcional(mapa, "minSupportedCode", 0);
        String assetName = lerStringOpcional(mapa, "assetName");
        String releaseUrl = lerStringOpcional(mapa, "releaseUrl");

        return new VersaoInfo(
                versionName,
                versionCode,
                downloadUrl,
                sha256,
                sizeBytes,
                notes,
                tagName,
                minSupportedCode,
                assetName,
                releaseUrl,
                permitirHttpLoopback);
    }

    private static String exigirTexto(String valor, String campo, int max) {
        if (valor == null) throw new IllegalArgumentException("Campo obrigatorio ausente: " + campo);
        String limpo = valor.trim();
        if (limpo.isEmpty()) throw new IllegalArgumentException("Campo obrigatorio vazio: " + campo);
        if (limpo.length() > max) throw new IllegalArgumentException("Campo excede o tamanho maximo: " + campo);
        return limpo;
    }

    private static String limitarTexto(String valor, int max) {
        return valor.length() > max ? valor.substring(0, max) : valor;
    }

    private static String lerStringObrigatoria(Map<String, Object> mapa, String chave) {
        Object v = mapa.get(chave);
        if (!(v instanceof String)) {
            throw new IllegalArgumentException("Campo obrigatorio invalido ou ausente: " + chave);
        }
        return (String) v;
    }

    private static String lerStringOpcional(Map<String, Object> mapa, String chave) {
        Object v = mapa.get(chave);
        if (v == null) return null;
        if (!(v instanceof String)) {
            throw new IllegalArgumentException("Campo deve ser texto: " + chave);
        }
        return (String) v;
    }

    private static long lerLongObrigatorio(Map<String, Object> mapa, String chave) {
        Object v = mapa.get(chave);
        if (!(v instanceof Long)) {
            throw new IllegalArgumentException("Campo inteiro obrigatorio invalido ou ausente: " + chave);
        }
        return ((Long) v).longValue();
    }

    private static int lerIntObrigatorio(Map<String, Object> mapa, String chave) {
        long v = lerLongObrigatorio(mapa, chave);
        if (v <= 0 || v > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Campo inteiro fora do intervalo: " + chave);
        }
        return (int) v;
    }

    private static int lerIntOpcional(Map<String, Object> mapa, String chave, int padrao) {
        Object v = mapa.get(chave);
        if (v == null) return padrao;
        if (!(v instanceof Long)) {
            throw new IllegalArgumentException("Campo inteiro invalido: " + chave);
        }
        long n = ((Long) v).longValue();
        if (n < 0 || n > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Campo inteiro fora do intervalo: " + chave);
        }
        return (int) n;
    }

    /** Leitor JSON minimalista e estrito para objetos planos (ignora valores compostos em campos extras). */
    private static final class LeitorJson {
        private static final int MAX_PROFUNDIDADE = 8;
        private final String s;
        private int pos;

        LeitorJson(String s) {
            this.s = s;
        }

        Map<String, Object> lerObjetoRaiz() {
            pularEspacos();
            exigir('{');
            Map<String, Object> out = new LinkedHashMap<String, Object>();
            pularEspacos();
            if (consumirSe('}')) {
                exigirFim();
                return out;
            }
            while (true) {
                pularEspacos();
                String chave = lerString();
                pularEspacos();
                exigir(':');
                pularEspacos();
                Object valor = lerValor(0);
                out.put(chave, valor);
                pularEspacos();
                if (consumirSe(',')) continue;
                exigir('}');
                break;
            }
            exigirFim();
            return out;
        }

        private Object lerValor(int profundidade) {
            if (profundidade > MAX_PROFUNDIDADE) {
                throw new IllegalArgumentException("JSON com aninhamento excessivo");
            }
            if (pos >= s.length()) throw new IllegalArgumentException("Fim inesperado do JSON");
            char c = s.charAt(pos);
            if (c == '"') return lerString();
            if (c == '-' || (c >= '0' && c <= '9')) return lerNumero();
            if (c == 't') { exigirLiteral("true"); return Boolean.TRUE; }
            if (c == 'f') { exigirLiteral("false"); return Boolean.FALSE; }
            if (c == 'n') { exigirLiteral("null"); return null; }
            if (c == '{') { pularObjeto(profundidade + 1); return Boolean.FALSE; }
            if (c == '[') { pularArray(profundidade + 1); return Boolean.FALSE; }
            throw new IllegalArgumentException("Caractere inesperado no JSON na posicao " + pos);
        }

        private String lerString() {
            exigir('"');
            StringBuilder sb = new StringBuilder();
            while (pos < s.length()) {
                char c = s.charAt(pos++);
                if (c == '"') return sb.toString();
                if (c < 0x20) {
                    throw new IllegalArgumentException("Caractere de controle nao escapado em string JSON");
                }
                if (c == '\\') {
                    if (pos >= s.length()) throw new IllegalArgumentException("Escape incompleto no JSON");
                    char e = s.charAt(pos++);
                    switch (e) {
                        case '"': sb.append('"'); break;
                        case '\\': sb.append('\\'); break;
                        case '/': sb.append('/'); break;
                        case 'b': sb.append('\b'); break;
                        case 'f': sb.append('\f'); break;
                        case 'n': sb.append('\n'); break;
                        case 'r': sb.append('\r'); break;
                        case 't': sb.append('\t'); break;
                        case 'u': sb.append(lerUnicode()); break;
                        default:
                            throw new IllegalArgumentException("Sequencia de escape invalida no JSON: \\" + e);
                    }
                } else {
                    sb.append(c);
                }
            }
            throw new IllegalArgumentException("String JSON nao finalizada");
        }

        private char lerUnicode() {
            if (pos + 4 > s.length()) throw new IllegalArgumentException("Escape \\u incompleto no JSON");
            int val = 0;
            for (int i = 0; i < 4; i++) {
                char c = s.charAt(pos++);
                int d = Character.digit(c, 16);
                if (d < 0) throw new IllegalArgumentException("Escape \\u invalido no JSON");
                val = (val << 4) | d;
            }
            return (char) val;
        }

        private Object lerNumero() {
            int inicio = pos;
            if (s.charAt(pos) == '-') pos++;
            if (pos >= s.length()) throw new IllegalArgumentException("Numero invalido no JSON");
            char primeiro = s.charAt(pos);
            if (primeiro == '0') {
                pos++;
            } else if (primeiro >= '1' && primeiro <= '9') {
                while (pos < s.length() && s.charAt(pos) >= '0' && s.charAt(pos) <= '9') pos++;
            } else {
                throw new IllegalArgumentException("Numero invalido no JSON");
            }
            boolean decimal = false;
            if (pos < s.length() && s.charAt(pos) == '.') {
                decimal = true;
                pos++;
                int dig = 0;
                while (pos < s.length() && s.charAt(pos) >= '0' && s.charAt(pos) <= '9') { pos++; dig++; }
                if (dig == 0) throw new IllegalArgumentException("Numero decimal invalido no JSON");
            }
            if (pos < s.length() && (s.charAt(pos) == 'e' || s.charAt(pos) == 'E')) {
                decimal = true;
                pos++;
                if (pos < s.length() && (s.charAt(pos) == '+' || s.charAt(pos) == '-')) pos++;
                int dig = 0;
                while (pos < s.length() && s.charAt(pos) >= '0' && s.charAt(pos) <= '9') { pos++; dig++; }
                if (dig == 0) throw new IllegalArgumentException("Expoente invalido no JSON");
            }
            String token = s.substring(inicio, pos);
            if (decimal) {
                try {
                    return Double.valueOf(Double.parseDouble(token));
                } catch (NumberFormatException e) {
                    throw new IllegalArgumentException("Numero decimal fora do limite no JSON");
                }
            }
            try {
                return Long.valueOf(Long.parseLong(token));
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("Numero inteiro fora do limite no JSON");
            }
        }

        private void pularObjeto(int profundidade) {
            exigir('{');
            pularEspacos();
            if (consumirSe('}')) return;
            while (true) {
                pularEspacos();
                lerString();
                pularEspacos();
                exigir(':');
                pularEspacos();
                lerValor(profundidade);
                pularEspacos();
                if (consumirSe(',')) continue;
                exigir('}');
                return;
            }
        }

        private void pularArray(int profundidade) {
            exigir('[');
            pularEspacos();
            if (consumirSe(']')) return;
            while (true) {
                pularEspacos();
                lerValor(profundidade);
                pularEspacos();
                if (consumirSe(',')) continue;
                exigir(']');
                return;
            }
        }

        private void exigirLiteral(String literal) {
            if (!s.startsWith(literal, pos)) {
                throw new IllegalArgumentException("Literal invalido no JSON na posicao " + pos);
            }
            pos += literal.length();
        }

        private void exigir(char esperado) {
            if (pos >= s.length() || s.charAt(pos) != esperado) {
                throw new IllegalArgumentException("Esperado '" + esperado + "' no JSON na posicao " + pos);
            }
            pos++;
        }

        private boolean consumirSe(char c) {
            if (pos < s.length() && s.charAt(pos) == c) { pos++; return true; }
            return false;
        }

        private void exigirFim() {
            pularEspacos();
            if (pos != s.length()) {
                throw new IllegalArgumentException("Conteudo extra apos o objeto JSON na posicao " + pos);
            }
        }

        private void pularEspacos() {
            while (pos < s.length()) {
                char c = s.charAt(pos);
                if (c == ' ' || c == '\t' || c == '\n' || c == '\r') pos++;
                else break;
            }
        }
    }
}
