package navi.ajuste.atualizador;

import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Cliente HTTP puro (sem dependencias externas) para consulta de `atualizacao.json`
 * e download seguro de APK com streaming, progresso, cancelamento e SHA-256 incremental.
 */
public final class ClienteAtualizacao {
    public interface ProgressoListener {
        void aoProgredir(long bytesBaixados, long totalBytes, int percentual);
    }

    public static final class ErroAtualizacao extends IOException {
        private static final long serialVersionUID = 1L;

        public enum Tipo {
            REDE,
            HTTP,
            CANCELADO,
            INTEGRIDADE,
            TAMANHO,
            URL_INVALIDA,
            MANIFESTO
        }

        private final Tipo tipo;
        private final int codigoHttp;

        public ErroAtualizacao(Tipo tipo, String mensagem) {
            this(tipo, mensagem, 0, null);
        }

        public ErroAtualizacao(Tipo tipo, String mensagem, int codigoHttp) {
            this(tipo, mensagem, codigoHttp, null);
        }

        public ErroAtualizacao(Tipo tipo, String mensagem, Throwable causa) {
            this(tipo, mensagem, 0, causa);
        }

        public ErroAtualizacao(Tipo tipo, String mensagem, int codigoHttp, Throwable causa) {
            super(mensagem, causa);
            this.tipo = tipo;
            this.codigoHttp = codigoHttp;
        }

        public Tipo getTipo() { return tipo; }
        public int getCodigoHttp() { return codigoHttp; }
    }

    private final boolean permitirHttpLoopback;

    public ClienteAtualizacao() {
        this(false);
    }

    /** Uso exclusivo de testes locais com HttpServer em loopback. */
    ClienteAtualizacao(boolean permitirHttpLoopback) {
        this.permitirHttpLoopback = permitirHttpLoopback;
    }

    /** Consulta e valida o arquivo JSON de atualizacao. */
    public VersaoInfo buscarManifesto(String urlManifesto, String versaoLocal) throws ErroAtualizacao {
        if (!ConfigAtualizador.validarUrl(urlManifesto, permitirHttpLoopback)) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.URL_INVALIDA,
                    "Endereço de atualização inválido ou inseguro (exige HTTPS).");
        }
        HttpURLConnection conn = null;
        try {
            conn = abrirComRedirects(
                    urlManifesto.trim(),
                    montarUserAgent(versaoLocal),
                    "application/json",
                    ConfigAtualizador.TIMEOUT_LEITURA_JSON_MS,
                    null);
            long contentLength = lerContentLength(conn);
            if (contentLength > ConfigAtualizador.MAX_JSON_BYTES) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.TAMANHO,
                        "Resposta de atualização maior que o limite permitido.");
            }
            String json = lerTextoLimitado(conn.getInputStream(), ConfigAtualizador.MAX_JSON_BYTES);
            try {
                return VersaoInfo.fromJsonParaTeste(json, permitirHttpLoopback);
            } catch (IllegalArgumentException e) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.MANIFESTO,
                        "Metadados de atualização inválidos: " + e.getMessage(), e);
            }
        } catch (ErroAtualizacao e) {
            throw e;
        } catch (IOException e) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.REDE,
                    "Sem conexão com o servidor de atualizações.", e);
        } finally {
            desconectar(conn);
        }
    }

    /**
     * Baixa o APK para um arquivo temporario, calcula SHA-256 durante a transferencia,
     * valida tamanho e integridade, e so promove para `destinoFinal` se tudo estiver valido.
     * Em erro ou cancelamento, remove qualquer arquivo parcial.
     */
    public File baixarApk(
            VersaoInfo info,
            File destinoFinal,
            String versaoLocal,
            AtomicBoolean cancelado,
            ProgressoListener listener) throws ErroAtualizacao {
        if (info == null || destinoFinal == null) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.MANIFESTO,
                    "Dados da atualização ausentes.");
        }
        if (!ConfigAtualizador.validarUrl(info.getDownloadUrl(), permitirHttpLoopback)) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.URL_INVALIDA,
                    "Link de download inválido ou inseguro (exige HTTPS).");
        }
        if (!VerificadorSha256.ehHashHexValido(info.getSha256())) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.INTEGRIDADE,
                    "Hash SHA-256 de referência inválido.");
        }
        long tamanhoEsperado = info.getSizeBytes();
        if (tamanhoEsperado <= 0 || tamanhoEsperado > ConfigAtualizador.MAX_APK_BYTES) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.TAMANHO,
                    "Tamanho do pacote fora do limite permitido.");
        }

        File pasta = destinoFinal.getParentFile();
        if (pasta != null && !pasta.exists() && !pasta.mkdirs()) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.REDE,
                    "Não foi possível preparar a pasta temporária para download.");
        }

        File temp = new File(destinoFinal.getAbsolutePath() + ".part");
        apagarSilencioso(temp);

        HttpURLConnection conn = null;
        boolean sucesso = false;
        try {
            verificarCancelado(cancelado);
            conn = abrirComRedirects(
                    info.getDownloadUrl(),
                    montarUserAgent(versaoLocal),
                    "application/vnd.android.package-archive, application/octet-stream, */*",
                    ConfigAtualizador.TIMEOUT_LEITURA_DOWNLOAD_MS,
                    cancelado);

            long contentLength = lerContentLength(conn);
            if (contentLength > ConfigAtualizador.MAX_APK_BYTES) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.TAMANHO,
                        "Arquivo remoto maior que o limite permitido.");
            }
            if (contentLength > 0 && contentLength != tamanhoEsperado) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.INTEGRIDADE,
                        "O tamanho informado pelo servidor não confere com o manifesto.");
            }

            MessageDigest digest = VerificadorSha256.novoDigest();
            long totalBaixado = 0L;
            int ultimoPercentual = -1;
            byte[] buffer = new byte[ConfigAtualizador.BUFFER_BYTES];

            try (InputStream in = conn.getInputStream();
                 OutputStream out = new BufferedOutputStream(new FileOutputStream(temp), ConfigAtualizador.BUFFER_BYTES)) {
                int lidos;
                while ((lidos = in.read(buffer)) != -1) {
                    verificarCancelado(cancelado);
                    if (lidos == 0) continue;
                    totalBaixado += lidos;
                    if (totalBaixado > tamanhoEsperado || totalBaixado > ConfigAtualizador.MAX_APK_BYTES) {
                        throw new ErroAtualizacao(ErroAtualizacao.Tipo.TAMANHO,
                                "Download excedeu o tamanho esperado e foi interrompido por segurança.");
                    }
                    digest.update(buffer, 0, lidos);
                    out.write(buffer, 0, lidos);

                    int pct = (int) ((totalBaixado * 100L) / tamanhoEsperado);
                    if (pct > 100) pct = 100;
                    if (listener != null && pct != ultimoPercentual) {
                        ultimoPercentual = pct;
                        listener.aoProgredir(totalBaixado, tamanhoEsperado, pct);
                    }
                }
                out.flush();
            }

            verificarCancelado(cancelado);
            if (totalBaixado != tamanhoEsperado) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.INTEGRIDADE,
                        "Download incompleto. Tente novamente.");
            }

            String hashCalculado = VerificadorSha256.bytesParaHex(digest.digest());
            if (!VerificadorSha256.compararTempoConstante(info.getSha256(), hashCalculado)) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.INTEGRIDADE,
                        "Falha na verificação de integridade (SHA-256). O arquivo foi descartado.");
            }

            if (destinoFinal.exists() && !destinoFinal.delete()) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.REDE,
                        "Não foi possível substituir o arquivo de atualização anterior.");
            }
            if (!temp.renameTo(destinoFinal)) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.REDE,
                        "Não foi possível finalizar o arquivo baixado.");
            }
            sucesso = true;
            return destinoFinal;
        } catch (ErroAtualizacao e) {
            throw e;
        } catch (IOException e) {
            if (cancelado != null && cancelado.get()) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.CANCELADO, "Download cancelado.", e);
            }
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.REDE,
                    "Erro de conexão durante o download. Tente novamente.", e);
        } finally {
            desconectar(conn);
            if (!sucesso) {
                apagarSilencioso(temp);
            }
        }
    }

    private HttpURLConnection abrirComRedirects(
            String urlInicial,
            String userAgent,
            String accept,
            int timeoutLeituraMs,
            AtomicBoolean cancelado) throws IOException {
        String atual = urlInicial;
        for (int salto = 0; salto <= ConfigAtualizador.MAX_REDIRECTS; salto++) {
            verificarCancelado(cancelado);
            if (!ConfigAtualizador.validarUrl(atual, permitirHttpLoopback)) {
                throw new ErroAtualizacao(ErroAtualizacao.Tipo.URL_INVALIDA,
                        "Redirecionamento para endereço inseguro bloqueado.");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(atual).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(ConfigAtualizador.TIMEOUT_CONEXAO_MS);
            conn.setReadTimeout(timeoutLeituraMs);
            conn.setRequestMethod("GET");
            conn.setUseCaches(false);
            conn.setRequestProperty("User-Agent", userAgent);
            conn.setRequestProperty("Accept", accept);
            conn.setRequestProperty("Accept-Encoding", "identity");

            int status = conn.getResponseCode();
            if (status >= 200 && status < 300) {
                return conn;
            }
            if (ehRedirect(status)) {
                String destino = conn.getHeaderField("Location");
                desconectar(conn);
                if (destino == null || destino.trim().isEmpty()) {
                    throw new ErroAtualizacao(ErroAtualizacao.Tipo.HTTP,
                            "Redirecionamento inválido do servidor.", status);
                }
                atual = new URL(new URL(atual), destino.trim()).toString();
                continue;
            }
            desconectar(conn);
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.HTTP,
                    mensagemHttp(status), status);
        }
        throw new ErroAtualizacao(ErroAtualizacao.Tipo.HTTP,
                "Excesso de redirecionamentos ao acessar o servidor.");
    }

    private static boolean ehRedirect(int status) {
        return status == HttpURLConnection.HTTP_MOVED_PERM
                || status == HttpURLConnection.HTTP_MOVED_TEMP
                || status == HttpURLConnection.HTTP_SEE_OTHER
                || status == 307
                || status == 308;
    }

    private static String mensagemHttp(int status) {
        if (status == 404) return "Nenhuma atualização publicada encontrada (HTTP 404).";
        if (status == 403 || status == 429) return "Servidor limitou as requisições temporariamente (HTTP " + status + ").";
        if (status >= 500) return "Servidor de atualizações indisponível no momento (HTTP " + status + ").";
        return "Falha ao acessar servidor de atualizações (HTTP " + status + ").";
    }

    private static String lerTextoLimitado(InputStream in, int maxBytes) throws IOException {
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int total = 0;
            int lidos;
            while ((lidos = stream.read(buffer)) != -1) {
                if (lidos == 0) continue;
                total += lidos;
                if (total > maxBytes) {
                    throw new ErroAtualizacao(ErroAtualizacao.Tipo.TAMANHO,
                            "Arquivo de atualização excede o tamanho máximo.");
                }
                out.write(buffer, 0, lidos);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static long lerContentLength(HttpURLConnection conn) {
        String raw = conn.getHeaderField("Content-Length");
        if (raw == null) return -1L;
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException e) {
            return -1L;
        }
    }

    private static void verificarCancelado(AtomicBoolean cancelado) throws ErroAtualizacao {
        if (cancelado != null && cancelado.get()) {
            throw new ErroAtualizacao(ErroAtualizacao.Tipo.CANCELADO, "Download cancelado.");
        }
    }

    private static String montarUserAgent(String versaoLocal) {
        if (versaoLocal == null || versaoLocal.trim().isEmpty()) {
            return ConfigAtualizador.USER_AGENT_PREFIXO + "desconhecida";
        }
        StringBuilder sb = new StringBuilder(ConfigAtualizador.USER_AGENT_PREFIXO);
        String limpa = versaoLocal.trim();
        for (int i = 0; i < limpa.length() && sb.length() < 64; i++) {
            char c = limpa.charAt(i);
            if (c >= 0x21 && c <= 0x7E) sb.append(c);
        }
        return sb.toString();
    }

    private static void desconectar(HttpURLConnection conn) {
        if (conn != null) {
            try {
                conn.disconnect();
            } catch (RuntimeException ignored) {
                // Evita mascara de erro original ao encerrar socket.
            }
        }
    }

    private static void apagarSilencioso(File arquivo) {
        if (arquivo != null && arquivo.exists()) {
            //noinspection ResultOfMethodCallIgnored
            arquivo.delete();
        }
    }
}
