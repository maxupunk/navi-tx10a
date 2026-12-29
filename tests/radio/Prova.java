import android.app.ActivityManager; import android.hardware.usb.*; import android.os.*; import h9.p; import com.fimi.common.services.UsbHostService; import navi.ajuste.LigacaoRadio; import e9.h;
/** Testa a religação com um rádio simulado. */
public class Prova {
    static UsbHostService s = new UsbHostService(); static int ok;
    static void confere(String nome, boolean v) { if (!v) throw new AssertionError("FALHOU: " + nome); ok++; System.out.println("ok  " + nome); }
    static boolean ligada() { p l = UsbHostService.ultima; return l != null && !l.c.fechada && h.d().sessao == l; }
    static void dado() { LigacaoRadio.chegou(UsbHostService.ultima, new UsbRequest()); }
    static int vazando() { int n = 0; for (UsbDeviceConnection c : UsbHostService.todas) if (!c.fechada) n++; return n; }
    public static void main(String[] a) throws Exception {
        LigacaoRadio.iniciar(s); LigacaoRadio.evento(s, true); confere("abre ao iniciar", ligada());
        int n = UsbHostService.aberturas; p l = UsbHostService.ultima;
        for (int i = 0; i < 50; i++) { dado(); LigacaoRadio.evento(s, true); Handler.avancar(100); }
        confere("50 trocas de cabo não mexem na ligação", n == UsbHostService.aberturas && ligada() && UsbHostService.ultima == l);
        LigacaoRadio.caiu(l); confere("queda encerra a sessão uma vez", h.d().sessao == null && h.d().encerradas == 1);
        Handler.avancar(300); confere("religa em 0,3 s", ligada() && UsbHostService.ultima != l);
        p nova = UsbHostService.ultima; l.r(); LigacaoRadio.caiu(l); confere("a ligação velha não derruba a nova", ligada() && UsbHostService.ultima == nova);
        dado(); UsbHostService.falhas = 3; LigacaoRadio.caiu(nova); Handler.avancar(299); confere("sem pressa antes da hora", !ligada());
        Handler.avancar(4000); confere("religa depois de 3 aberturas incompletas", ligada()); confere("nenhuma conexão esquecida aberta", vazando() == 1);
        l = UsbHostService.ultima; boolean caiu = false; for (int i = 0; i < 25 && !caiu; i++) try { LigacaoRadio.chegou(l, null); } catch (IllegalStateException e) { caiu = i == 19; }
        confere("20 leituras vazias contam como queda", caiu); UsbHostService.presente = false; LigacaoRadio.caiu(l);
        Handler.avancar(60000); confere("rádio ausente: espera", !ligada()); UsbHostService.presente = true; Handler.avancar(2000); confere("rádio de volta: religa", ligada());
        for (int i = 0; i < 19; i++) LigacaoRadio.chegou(UsbHostService.ultima, null); dado(); for (int i = 0; i < 19; i++) LigacaoRadio.chegou(UsbHostService.ultima, null);
        confere("leituras vazias isoladas não derrubam", ligada());
        ActivityManager.importancia = 400; n = UsbHostService.aberturas; LigacaoRadio.caiu(UsbHostService.ultima); Handler.avancar(60000);
        confere("fora da tela não disputa o rádio", n == UsbHostService.aberturas); ActivityManager.importancia = 100; Handler.avancar(2000); confere("volta para a tela: religa", ligada());
        UsbHostService.permissao = false; LigacaoRadio.caiu(UsbHostService.ultima); Handler.avancar(60000); confere("sem permissão não fica pedindo", UsbHostService.pedidos == 0);
        LigacaoRadio.abrir(s, true); confere("rádio novo pede permissão uma vez", UsbHostService.pedidos == 1); UsbHostService.permissao = true; LigacaoRadio.evento(s, false); confere("permissão concedida: abre", ligada());
        Handler.avancar(5000); n = UsbHostService.aberturas; l = UsbHostService.ultima; LigacaoRadio.evento(s, true); confere("sem dados há 5 s: o cabo reabre, como no original", UsbHostService.aberturas == n + 1); LigacaoRadio.caiu(l); confere("e a velha não derruba", ligada());
        LigacaoRadio.parar(); n = UsbHostService.aberturas; UsbHostService.ultima.r(); LigacaoRadio.caiu(UsbHostService.ultima); Handler.avancar(60000); confere("Navi fechado: não religa", n == UsbHostService.aberturas && vazando() == 0);
        // Disputa real entre a linha que lê (fechando a velha) e a principal (abrindo a nova).
        LigacaoRadio.iniciar(s);
        for (int i = 0; i < 20000; i++) { LigacaoRadio.abrir(s, false); p velha = UsbHostService.ultima; Thread t = new Thread(() -> { velha.r(); }); t.start(); LigacaoRadio.abrir(s, false); t.join(); if (!ligada()) throw new AssertionError("FALHOU: disputa " + i); }
        confere("20.000 disputas entre velha e nova", true);
        System.out.println("TODOS OS " + ok + " CASOS PASSARAM");
    }
}
