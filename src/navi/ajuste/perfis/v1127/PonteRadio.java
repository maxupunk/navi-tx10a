package navi.ajuste;

/** Ponte do perfil V1.1.27 para as classes ofuscadas do rádio (a9.p e x8.h). */
final class PonteRadio {
    private PonteRadio() {}

    static void fechar(Object ligacao) {
        if (ligacao instanceof a9.p) {
            ((a9.p) ligacao).r();
        }
    }

    static void soltarSessao() {
        x8.h sessao = x8.h.d();
        if (sessao != null) {
            sessao.g();
        }
    }
}
