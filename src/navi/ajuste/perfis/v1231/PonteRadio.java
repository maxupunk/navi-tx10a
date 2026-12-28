package navi.ajuste;

/** Ponte do perfil V1.2.31 para as classes ofuscadas do rádio (h9.p e e9.h). */
final class PonteRadio {
    private PonteRadio() {}

    static void fechar(Object ligacao) {
        if (ligacao instanceof h9.p) {
            ((h9.p) ligacao).r();
        }
    }

    static void soltarSessao() {
        e9.h sessao = e9.h.d();
        if (sessao != null) {
            sessao.g();
        }
    }
}
