package navi.ajuste.atualizador;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Suite de testes em JVM pura para o modulo de auto-update do Navi TX10A.
 * Sem dependencias externas: usa apenas java.* e com.sun.net.httpserver.HttpServer.
 */
public final class TesteAtualizador {
    private static int passaram;
    private static int falharam;

    private static final String HASH_VAZIO =
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    private static final String HASH_EXEMPLO =
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    public static void main(String[] args) throws Exception {
        testarUrlSegura();
        testarSha256();
        testarParserJson();
        testarPoliticaAtualizacao();
        testarClienteHttp();

        System.out.println();
        System.out.println("Resultado: " + passaram + " passaram, " + falharam + " falharam.");
        if (falharam > 0) {
            System.exit(1);
        }
    }

    private static void testarUrlSegura() {
        caso("url_https_valida", () -> {
            exigir(ConfigAtualizador.ehUrlHttpsSegura(
                    "https://github.com/maxupunk/navi-tx10a/releases/latest/download/atualizacao.json"),
                    "URL HTTPS valida foi rejeitada");
        });

        caso("url_http_rejeitada", () -> {
            exigir(!ConfigAtualizador.ehUrlHttpsSegura(
                    "http://github.com/maxupunk/navi-tx10a/atualizacao.json"),
                    "URL HTTP nao pode ser aceita em producao");
        });

        caso("url_com_credenciais_rejeitada", () -> {
            exigir(!ConfigAtualizador.ehUrlHttpsSegura(
                    "https://usuario:senha@github.com/atualizacao.json"),
                    "URL com userinfo deveria ser rejeitada");
        });

        caso("url_com_espaco_ou_controle_rejeitada", () -> {
            exigir(!ConfigAtualizador.ehUrlHttpsSegura("https://github.com/a\nb.json"),
                    "URL com quebra de linha deveria ser rejeitada");
            exigir(!ConfigAtualizador.ehUrlHttpsSegura("ftp://github.com/a.json"),
                    "URL FTP deveria ser rejeitada");
        });
    }

    private static void testarSha256() {
        caso("sha256_arquivo_vazio", () -> {
            File tmp = File.createTempFile("navi-vazio-", ".bin");
            try {
                String hex = VerificadorSha256.calcularHex(tmp);
                igual(HASH_VAZIO, hex, "SHA-256 de arquivo vazio incorreto");
                exigir(VerificadorSha256.arquivoCorresponde(tmp, HASH_VAZIO.toUpperCase(Locale.ROOT)),
                        "Comparacao case-insensitive falhou");
            } finally {
                tmp.delete();
            }
        });

        caso("sha256_match_e_mismatch", () -> {
            byte[] dados = "Navi TX10A firmware test".getBytes(StandardCharsets.UTF_8);
            File tmp = File.createTempFile("navi-sha-", ".bin");
            try {
                Files.write(tmp.toPath(), dados);
                String calc = VerificadorSha256.calcularHex(tmp);
                exigir(VerificadorSha256.ehHashHexValido(calc), "Hash calculado invalido");
                exigir(VerificadorSha256.compararTempoConstante(calc, calc.toUpperCase(Locale.ROOT)),
                        "Hashes iguais deveriam bater");
                String alterado = (calc.startsWith("a") ? "b" : "a") + calc.substring(1);
                exigir(!VerificadorSha256.compararTempoConstante(calc, alterado),
                        "Hashes diferentes nao deveriam bater");
                exigir(!VerificadorSha256.compararTempoConstante(calc, "curto"),
                        "Hash curto deveria ser rejeitado");
                exigir(!VerificadorSha256.compararTempoConstante(null, calc),
                        "Hash nulo deveria ser rejeitado");
            } finally {
                tmp.delete();
            }
        });
    }

    private static void testarParserJson() {
        caso("json_valido_completo", () -> {
            String json = "{\n"
                    + "  \"versionName\": \"v10.0.1\",\n"
                    + "  \"versionCode\": 35,\n"
                    + "  \"downloadUrl\": \"https://github.com/maxupunk/navi-tx10a/releases/download/v10.0.1/navi-tx10a.apk\",\n"
                    + "  \"sha256\": \"" + HASH_EXEMPLO.toUpperCase(Locale.ROOT) + "\",\n"
                    + "  \"sizeBytes\": 211000000,\n"
                    + "  \"releaseNotes\": \"Correção de vídeo\\nLinha 2 com \\\"aspas\\\" e barra \\\\ e unicode \\u00E3\",\n"
                    + "  \"tagName\": \"v10.0.1\",\n"
                    + "  \"minSupportedCode\": 27,\n"
                    + "  \"extraObj\": {\"ignorar\": [1, 2, true, null]}\n"
                    + "}";
            VersaoInfo info = VersaoInfo.fromJson(json);
            igual("v10.0.1", info.getVersionName(), "versionName");
            igual(35, info.getVersionCode(), "versionCode");
            igual(HASH_EXEMPLO, info.getSha256(), "sha256 normalizado");
            igual(211000000L, info.getSizeBytes(), "sizeBytes");
            igual("v10.0.1", info.getTagName(), "tagName");
            igual(27, info.getMinSupportedCode(), "minSupportedCode");
            exigir(info.getReleaseNotes().contains("Correção de vídeo\nLinha 2 com \"aspas\" e barra \\ e unicode ã"),
                    "Unescape JSON incorreto: " + info.getReleaseNotes());
            igual("https://github.com/maxupunk/navi-tx10a/releases/tag/v10.0.1",
                    info.getUrlPaginaRelease(), "urlPaginaRelease");
        });

        caso("json_aceita_alias_notes_sem_tag_e_min", () -> {
            String json = "{"
                    + "\"versionName\":\"10.1\","
                    + "\"versionCode\":40,"
                    + "\"downloadUrl\":\"https://example.com/app.apk\","
                    + "\"sha256\":\"" + HASH_EXEMPLO + "\","
                    + "\"sizeBytes\":1024,"
                    + "\"notes\":\"Nota alternativa\""
                    + "}";
            VersaoInfo info = VersaoInfo.fromJson(json);
            igual("Nota alternativa", info.getReleaseNotes(), "alias notes");
            igual("10.1", info.getTagName(), "tagName fallback");
            igual(0, info.getMinSupportedCode(), "minSupportedCode default");
        });

        caso("json_rejeita_http_inseguro", () -> {
            String json = jsonBase("http://example.com/app.apk", HASH_EXEMPLO, 35, 1024);
            exigirExcecao(IllegalArgumentException.class, () -> VersaoInfo.fromJson(json),
                    "Deveria rejeitar URL HTTP");
        });

        caso("json_rejeita_sha256_invalido", () -> {
            exigirExcecao(IllegalArgumentException.class,
                    () -> VersaoInfo.fromJson(jsonBase("https://example.com/a.apk", "abc123", 35, 1024)),
                    "Deveria rejeitar hash curto");
            String naoHex = "g" + HASH_EXEMPLO.substring(1);
            exigirExcecao(IllegalArgumentException.class,
                    () -> VersaoInfo.fromJson(jsonBase("https://example.com/a.apk", naoHex, 35, 1024)),
                    "Deveria rejeitar hash nao-hex");
        });

        caso("json_rejeita_campos_faltando_e_versionCode_invalido", () -> {
            exigirExcecao(IllegalArgumentException.class, () -> VersaoInfo.fromJson("{}"),
                    "Deveria rejeitar JSON vazio");
            exigirExcecao(IllegalArgumentException.class,
                    () -> VersaoInfo.fromJson(jsonBase("https://example.com/a.apk", HASH_EXEMPLO, 0, 1024)),
                    "Deveria rejeitar versionCode 0");
            exigirExcecao(IllegalArgumentException.class,
                    () -> VersaoInfo.fromJson(jsonBase("https://example.com/a.apk", HASH_EXEMPLO, -2, 1024)),
                    "Deveria rejeitar versionCode negativo");
        });

        caso("json_rejeita_tamanho_excessivo_e_lixo_final", () -> {
            long gigante = ConfigAtualizador.MAX_APK_BYTES + 1L;
            exigirExcecao(IllegalArgumentException.class,
                    () -> VersaoInfo.fromJson(jsonBase("https://example.com/a.apk", HASH_EXEMPLO, 35, gigante)),
                    "Deveria rejeitar sizeBytes acima do limite");
            String comLixo = jsonBase("https://example.com/a.apk", HASH_EXEMPLO, 35, 1024) + " {}";
            exigirExcecao(IllegalArgumentException.class, () -> VersaoInfo.fromJson(comLixo),
                    "Deveria rejeitar lixo apos JSON");
            char[] grande = new char[ConfigAtualizador.MAX_JSON_BYTES + 10];
            Arrays.fill(grande, ' ');
            exigirExcecao(IllegalArgumentException.class, () -> VersaoInfo.fromJson(new String(grande)),
                    "Deveria rejeitar JSON acima de MAX_JSON_BYTES");
        });

        caso("json_rejeita_float_em_versionCode", () -> {
            String json = "{"
                    + "\"versionName\":\"10\","
                    + "\"versionCode\":35.5,"
                    + "\"downloadUrl\":\"https://example.com/app.apk\","
                    + "\"sha256\":\"" + HASH_EXEMPLO + "\","
                    + "\"sizeBytes\":1024"
                    + "}";
            exigirExcecao(IllegalArgumentException.class, () -> VersaoInfo.fromJson(json),
                    "Deveria rejeitar float em versionCode");
        });
    }

    private static void testarPoliticaAtualizacao() {
        VersaoInfo v30 = VersaoInfo.fromJson(jsonBase("https://example.com/a.apk", HASH_EXEMPLO, 30, 1024));
        long agora = 1_000_000_000L;
        long umaHora = 3_600_000L;

        caso("politica_versao_menor_igual_maior", () -> {
            igual(PoliticaAtualizacao.Decisao.JA_ATUALIZADO,
                    PoliticaAtualizacao.avaliar(v30, 31, 0, 0, agora, false), "local maior");
            igual(PoliticaAtualizacao.Decisao.JA_ATUALIZADO,
                    PoliticaAtualizacao.avaliar(v30, 30, 0, 0, agora, false), "local igual");
            igual(PoliticaAtualizacao.Decisao.ATUALIZAR,
                    PoliticaAtualizacao.avaliar(v30, 29, 0, 0, agora, false), "remoto maior");
        });

        caso("politica_versao_ignorada_respeitada_no_auto_e_superada_no_manual", () -> {
            igual(PoliticaAtualizacao.Decisao.IGNORADA,
                    PoliticaAtualizacao.avaliar(v30, 29, 30, 0, agora, false), "auto deve ignorar");
            igual(PoliticaAtualizacao.Decisao.ATUALIZAR,
                    PoliticaAtualizacao.avaliar(v30, 29, 30, 0, agora, true), "manual deve mostrar");
            igual(PoliticaAtualizacao.Decisao.ATUALIZAR,
                    PoliticaAtualizacao.avaliar(v30, 29, 29, 0, agora, false), "nova versao nao ignorada");
        });

        caso("politica_cooldown_e_relogio_regressivo", () -> {
            exigir(!PoliticaAtualizacao.deveConsultarServidor(false, agora - umaHora, 0, agora, 12 * umaHora),
                    "Auto deveria respeitar intervalo minimo");
            exigir(PoliticaAtualizacao.deveConsultarServidor(false, agora - 13 * umaHora, 0, agora, 12 * umaHora),
                    "Auto deveria consultar apos intervalo");
            exigir(!PoliticaAtualizacao.deveConsultarServidor(false, 0, agora + umaHora, agora, 12 * umaHora),
                    "Auto deveria respeitar adiamento");
            exigir(PoliticaAtualizacao.deveConsultarServidor(true, agora, agora + umaHora, agora, 12 * umaHora),
                    "Manual sempre deve consultar");
            exigir(PoliticaAtualizacao.deveConsultarServidor(false, agora + umaHora, 0, agora, 12 * umaHora),
                    "Relogio ajustado para tras nao pode travar checagem");
        });
    }

    private static void testarClienteHttp() throws Exception {
        final byte[] payload = criarPayload(256 * 1024);
        final File tempHash = File.createTempFile("navi-src-", ".bin");
        Files.write(tempHash.toPath(), payload);
        final String shaCorreto = VerificadorSha256.calcularHex(tempHash);
        tempHash.delete();

        final AtomicInteger hitsApk = new AtomicInteger(0);
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        final int porta = server.getAddress().getPort();
        final String base = "http://127.0.0.1:" + porta;

        server.createContext("/manifesto-ok.json", responder(200, "application/json",
                jsonBase(base + "/app.apk", shaCorreto, 35, payload.length).getBytes(StandardCharsets.UTF_8)));
        server.createContext("/manifesto-hash-ruim.json", responder(200, "application/json",
                jsonBase(base + "/app.apk", HASH_EXEMPLO, 35, payload.length).getBytes(StandardCharsets.UTF_8)));
        server.createContext("/redirect-inseguro", exchange -> {
            exchange.getResponseHeaders().add("Location", "http://example.com/malicioso.apk");
            exchange.sendResponseHeaders(302, -1);
            exchange.close();
        });
        server.createContext("/erro-404", responder(404, "text/plain", "nao encontrado".getBytes(StandardCharsets.UTF_8)));
        server.createContext("/erro-500", responder(500, "text/plain", "falha".getBytes(StandardCharsets.UTF_8)));
        server.createContext("/app.apk", exchange -> {
            hitsApk.incrementAndGet();
            exchange.getResponseHeaders().add("Content-Type", "application/octet-stream");
            exchange.sendResponseHeaders(200, payload.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(payload);
            }
        });
        server.createContext("/app-lento.apk", exchange -> {
            exchange.getResponseHeaders().add("Content-Type", "application/octet-stream");
            exchange.sendResponseHeaders(200, payload.length);
            try (OutputStream out = exchange.getResponseBody()) {
                int chunk = 8192;
                for (int off = 0; off < payload.length; off += chunk) {
                    int len = Math.min(chunk, payload.length - off);
                    out.write(payload, off, len);
                    out.flush();
                    try {
                        Thread.sleep(25);
                    } catch (InterruptedException ignored) {
                        break;
                    }
                }
            } catch (IOException ignored) {
                // Conexao fechada pelo cancelamento do cliente.
            }
        });
        server.start();

        try {
            final ClienteAtualizacao clienteLocal = new ClienteAtualizacao(true);
            final ClienteAtualizacao clienteProducao = new ClienteAtualizacao();
            final File pastaTmp = Files.createTempDirectory("navi-dl-test-").toFile();

            try {
                caso("http_producao_bloqueia_loopback_http", () -> {
                    exigirExcecao(ClienteAtualizacao.ErroAtualizacao.class,
                            () -> clienteProducao.buscarManifesto(base + "/manifesto-ok.json", "v9"),
                            "Cliente de producao deveria bloquear HTTP");
                });

                caso("http_download_sucesso_com_sha256_valido", () -> {
                    VersaoInfo info = clienteLocal.buscarManifesto(base + "/manifesto-ok.json", "v9");
                    File destino = new File(pastaTmp, "ok.apk");
                    AtomicInteger maxPct = new AtomicInteger(-1);
                    File baixado = clienteLocal.baixarApk(info, destino, "v9", new AtomicBoolean(false),
                            (b, t, pct) -> maxPct.set(Math.max(maxPct.get(), pct)));
                    exigir(baixado.isFile(), "APK final nao foi criado");
                    igual((long) payload.length, baixado.length(), "Tamanho do APK final");
                    igual(100, maxPct.get(), "Progresso deve chegar a 100%");
                    exigir(VerificadorSha256.arquivoCorresponde(baixado, shaCorreto), "SHA-256 final invalido");
                    exigir(!new File(destino.getAbsolutePath() + ".part").exists(),
                            "Arquivo .part nao deveria sobrar apos sucesso");
                });

                caso("http_download_hash_invalido_remove_arquivos", () -> {
                    VersaoInfo info = clienteLocal.buscarManifesto(base + "/manifesto-hash-ruim.json", "v9");
                    File destino = new File(pastaTmp, "ruim.apk");
                    try {
                        clienteLocal.baixarApk(info, destino, "v9", new AtomicBoolean(false), null);
                        throw new AssertionError("Deveria falhar por SHA-256 divergente");
                    } catch (ClienteAtualizacao.ErroAtualizacao e) {
                        igual(ClienteAtualizacao.ErroAtualizacao.Tipo.INTEGRIDADE, e.getTipo(), "Tipo de erro esperado");
                    }
                    exigir(!destino.exists(), "APK corrompido nao pode existir");
                    exigir(!new File(destino.getAbsolutePath() + ".part").exists(),
                            "Arquivo parcial deveria ter sido removido");
                });

                caso("http_404_e_500_e_redirect_inseguro", () -> {
                    try {
                        clienteLocal.buscarManifesto(base + "/erro-404", "v9");
                        throw new AssertionError("Esperava HTTP 404");
                    } catch (ClienteAtualizacao.ErroAtualizacao e) {
                        igual(404, e.getCodigoHttp(), "codigo 404");
                    }
                    try {
                        clienteLocal.buscarManifesto(base + "/erro-500", "v9");
                        throw new AssertionError("Esperava HTTP 500");
                    } catch (ClienteAtualizacao.ErroAtualizacao e) {
                        igual(500, e.getCodigoHttp(), "codigo 500");
                    }
                    try {
                        clienteLocal.buscarManifesto(base + "/redirect-inseguro", "v9");
                        throw new AssertionError("Esperava bloqueio de redirect inseguro");
                    } catch (ClienteAtualizacao.ErroAtualizacao e) {
                        igual(ClienteAtualizacao.ErroAtualizacao.Tipo.URL_INVALIDA, e.getTipo(), "redirect bloqueado");
                    }
                });

                caso("http_download_cancelamento_remove_parcial", () -> {
                    VersaoInfo info = VersaoInfo.fromJsonParaTeste(
                            jsonBase(base + "/app-lento.apk", shaCorreto, 35, payload.length), true);
                    File destino = new File(pastaTmp, "cancelado.apk");
                    AtomicBoolean cancelado = new AtomicBoolean(false);
                    try {
                        clienteLocal.baixarApk(info, destino, "v9", cancelado, (b, t, pct) -> {
                            if (b > 0) cancelado.set(true);
                        });
                        throw new AssertionError("Download deveria ter sido cancelado");
                    } catch (ClienteAtualizacao.ErroAtualizacao e) {
                        igual(ClienteAtualizacao.ErroAtualizacao.Tipo.CANCELADO, e.getTipo(), "Tipo CANCELADO");
                    }
                    exigir(!destino.exists(), "Arquivo final nao deve existir apos cancelamento");
                    exigir(!new File(destino.getAbsolutePath() + ".part").exists(),
                            "Arquivo parcial deve ser removido apos cancelamento");
                });
            } finally {
                File[] arquivos = pastaTmp.listFiles();
                if (arquivos != null) {
                    for (File f : arquivos) f.delete();
                }
                pastaTmp.delete();
            }
        } finally {
            server.stop(0);
        }
    }

    private static HttpHandler responder(final int status, final String contentType, final byte[] corpo) {
        return new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                exchange.getResponseHeaders().add("Content-Type", contentType);
                exchange.sendResponseHeaders(status, corpo.length);
                try (OutputStream out = exchange.getResponseBody()) {
                    out.write(corpo);
                }
            }
        };
    }

    private static String jsonBase(String url, String sha, int code, long size) {
        return "{"
                + "\"versionName\":\"v10\","
                + "\"versionCode\":" + code + ","
                + "\"downloadUrl\":\"" + url + "\","
                + "\"sha256\":\"" + sha + "\","
                + "\"sizeBytes\":" + size
                + "}";
    }

    private static byte[] criarPayload(int tamanho) {
        byte[] dados = new byte[tamanho];
        for (int i = 0; i < tamanho; i++) {
            dados[i] = (byte) ((i * 31 + 7) & 0xFF);
        }
        return dados;
    }

    @FunctionalInterface
    private interface AcaoTeste {
        void executar() throws Exception;
    }

    private static void caso(String nome, AcaoTeste acao) {
        try {
            acao.executar();
            passaram++;
            System.out.println("ok - " + nome);
        } catch (Throwable t) {
            falharam++;
            System.out.println("FALHA - " + nome + ": " + t.getMessage());
        }
    }

    private static void exigir(boolean condicao, String mensagem) {
        if (!condicao) throw new AssertionError(mensagem);
    }

    private static void igual(Object esperado, Object obtido, String campo) {
        if (esperado == null ? obtido != null : !esperado.equals(obtido)) {
            throw new AssertionError(campo + ": esperado=" + esperado + " obtido=" + obtido);
        }
    }

    private static void exigirExcecao(Class<? extends Throwable> tipo, AcaoTeste acao, String mensagem) {
        try {
            acao.executar();
        } catch (Throwable t) {
            if (tipo.isInstance(t)) return;
            throw new AssertionError(mensagem + " (recebeu " + t.getClass().getSimpleName() + ": " + t.getMessage() + ")");
        }
        throw new AssertionError(mensagem);
    }
}
