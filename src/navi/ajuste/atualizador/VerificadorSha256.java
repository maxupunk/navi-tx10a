package navi.ajuste.atualizador;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

/** Utilitario puro para calculo e comparacao em tempo constante de hashes SHA-256. */
public final class VerificadorSha256 {
    private static final char[] HEX = "0123456789abcdef".toCharArray();
    private static final int TAMANHO_HEX = 64;

    private VerificadorSha256() {}

    /** Cria uma instancia de MessageDigest configurada para SHA-256. */
    public static MessageDigest novoDigest() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Algoritmo SHA-256 indisponivel neste ambiente", e);
        }
    }

    /** Verifica se a string contem exatamente 64 caracteres hexadecimais. */
    public static boolean ehHashHexValido(String hash) {
        if (hash == null || hash.length() != TAMANHO_HEX) return false;
        for (int i = 0; i < TAMANHO_HEX; i++) {
            char c = hash.charAt(i);
            boolean ok = (c >= '0' && c <= '9')
                    || (c >= 'a' && c <= 'f')
                    || (c >= 'A' && c <= 'F');
            if (!ok) return false;
        }
        return true;
    }

    /** Normaliza um hash SHA-256 hexadecimal para minusculas ou lanca erro se invalido. */
    public static String normalizar(String hash) {
        if (hash == null) throw new IllegalArgumentException("Hash SHA-256 ausente");
        String limpo = hash.trim();
        if (!ehHashHexValido(limpo)) {
            throw new IllegalArgumentException("Hash SHA-256 invalido: esperado 64 caracteres hexadecimais");
        }
        return limpo.toLowerCase(Locale.ROOT);
    }

    /** Converte bytes em representacao hexadecimal minuscula. */
    public static String bytesParaHex(byte[] bytes) {
        if (bytes == null) throw new IllegalArgumentException("Bytes ausentes para conversao hexadecimal");
        char[] out = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xFF;
            out[i * 2] = HEX[v >>> 4];
            out[i * 2 + 1] = HEX[v & 0x0F];
        }
        return new String(out);
    }

    /** Calcula o SHA-256 hexadecimal minusculo de um arquivo em disco. */
    public static String calcularHex(File arquivo) throws IOException {
        if (arquivo == null) throw new IllegalArgumentException("Arquivo nulo");
        try (InputStream in = new BufferedInputStream(new FileInputStream(arquivo), ConfigAtualizador.BUFFER_BYTES)) {
            return calcularHex(in);
        }
    }

    /** Calcula o SHA-256 hexadecimal minusculo consumindo todo o stream fornecido. */
    public static String calcularHex(InputStream in) throws IOException {
        if (in == null) throw new IllegalArgumentException("Stream nulo");
        MessageDigest digest = novoDigest();
        byte[] buffer = new byte[ConfigAtualizador.BUFFER_BYTES];
        int lidos;
        while ((lidos = in.read(buffer)) != -1) {
            if (lidos > 0) digest.update(buffer, 0, lidos);
        }
        return bytesParaHex(digest.digest());
    }

    /** Compara dois hashes SHA-256 hexadecimais sem diferenciar maiusculas/minusculas em tempo constante. */
    public static boolean compararTempoConstante(String esperado, String obtido) {
        if (esperado == null || obtido == null) return false;
        String e = esperado.trim();
        String o = obtido.trim();
        if (!ehHashHexValido(e) || !ehHashHexValido(o)) return false;
        byte[] be = e.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII);
        byte[] bo = o.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(be, bo);
    }

    /** Confere se o arquivo em disco corresponde ao SHA-256 esperado. */
    public static boolean arquivoCorresponde(File arquivo, String sha256Esperado) throws IOException {
        if (arquivo == null || !arquivo.isFile() || !ehHashHexValido(sha256Esperado == null ? null : sha256Esperado.trim())) {
            return false;
        }
        String calculado = calcularHex(arquivo);
        return compararTempoConstante(sha256Esperado, calculado);
    }
}
