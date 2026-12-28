package navi.ajuste.atualizador;

/** Regras puras de decisao para verificacao e exibicao de atualizacoes. */
public final class PoliticaAtualizacao {
    public enum Decisao {
        ATUALIZAR,
        JA_ATUALIZADO,
        IGNORADA,
        AGUARDANDO_COOLDOWN
    }

    private PoliticaAtualizacao() {}

    /** Indica se vale consultar o servidor agora (manual sempre consulta). */
    public static boolean deveConsultarServidor(
            boolean manual,
            long ultimaVerificacaoMs,
            long adiadoAteMs,
            long agoraMs,
            long intervaloMinimoMs) {
        if (manual) return true;
        if (adiadoAteMs > 0 && agoraMs < adiadoAteMs) return false;
        long intervalo = intervaloMinimoMs <= 0 ? ConfigAtualizador.INTERVALO_MIN_AUTO_MS : intervaloMinimoMs;
        if (ultimaVerificacaoMs > 0 && agoraMs >= ultimaVerificacaoMs) {
            return (agoraMs - ultimaVerificacaoMs) >= intervalo;
        }
        return true;
    }

    /** Decide o que fazer com o manifesto remoto retornado. */
    public static Decisao avaliar(
            VersaoInfo remoto,
            int localVersionCode,
            int versaoIgnorada,
            long adiadoAteMs,
            long agoraMs,
            boolean manual) {
        if (remoto == null || localVersionCode < 0 || remoto.getVersionCode() <= localVersionCode) {
            return Decisao.JA_ATUALIZADO;
        }
        if (!manual && versaoIgnorada > 0 && remoto.getVersionCode() == versaoIgnorada) {
            return Decisao.IGNORADA;
        }
        if (!manual && adiadoAteMs > 0 && agoraMs < adiadoAteMs) {
            return Decisao.AGUARDANDO_COOLDOWN;
        }
        return Decisao.ATUALIZAR;
    }

    /** Indica se a versao local esta abaixo do minimo suportado sugerido pelo manifesto. */
    public static boolean abaixoDoMinimoSuportado(VersaoInfo remoto, int localVersionCode) {
        return remoto != null
                && remoto.getMinSupportedCode() > 0
                && localVersionCode < remoto.getMinSupportedCode();
    }
}
