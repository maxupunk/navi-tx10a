package navi.ajuste;

import android.app.ActivityManager;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbRequest;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import com.fimi.common.services.UsbHostService;

/** Mantém a ligação USB com o rádio: ignora o cabo externo e religa sozinho quando ela cai. */
public final class LigacaoRadio {
    private static final String TAG = "NaviRadio";
    private static final long SEM_DADOS = 3000;
    private static final long[] ESPERA = {300, 600, 1000, 2000};
    private static final Handler H = new Handler(Looper.getMainLooper());
    private static final Runnable RELIGAR = LigacaoRadio::religar;

    private static UsbHostService servico;
    private static UsbDeviceConnection aberta;
    private static Object atual, solta;
    private static volatile boolean viva;
    private static volatile long ultimo;
    private static volatile int tentativas;
    private static int vazias;

    private LigacaoRadio() {}

    public static void iniciar(UsbHostService s) { servico = s; tentativas = 0; agendar(2000); }

    public static void parar() { servico = null; H.removeCallbacks(RELIGAR); }

    /** Mudança no cabo externo ou permissão concedida: só abre se a ligação não estiver funcionando. */
    public static void evento(UsbHostService s, boolean pedir) {
        if (viva && SystemClock.uptimeMillis() - ultimo < SEM_DADOS) { Log.i(TAG, "ligação em uso: evento ignorado"); return; }
        abrir(s, pedir);
    }

    /** O rádio (ou outro aparelho USB) acabou de aparecer. */
    public static void abrir(UsbHostService s, boolean pedir) {
        UsbHostService.a(s, pedir);
        // Abriu, mas não conseguiu todos os canais: o Navi original deixava aberta e desistia.
        if (aberta != null) { aberta.close(); aberta = null; Log.w(TAG, "abertura incompleta"); }
        if (!viva) agendar(espera());
    }

    public static void abriu(UsbDeviceConnection c) { aberta = c; }

    public static synchronized void nova(Object l) {
        aberta = null; atual = l; vazias = 0; ultimo = SystemClock.uptimeMillis(); viva = true;
        Log.i(TAG, "ligação aberta");
    }

    /** Cada leitura do rádio. Leituras vazias seguidas significam que ele sumiu; sem isso o laço giraria para sempre. */
    public static void chegou(Object l, UsbRequest r) {
        if (r != null) { if (l == atual) { vazias = 0; ultimo = SystemClock.uptimeMillis(); tentativas = 0; } return; }
        if (l != atual || ++vazias >= 20) throw new IllegalStateException("rádio sem resposta");
    }

    /** Encerra a sessão só se ela for desta ligação; antes, a velha apagava a nova. */
    public static synchronized void soltar(Object l) {
        if (l != atual || l == solta) return;
        solta = l; PonteRadio.soltarSessao();
    }

    /** A leitura terminou, por qualquer motivo. */
    public static void caiu(Object l) {
        boolean era;
        synchronized (LigacaoRadio.class) { era = l == atual; if (era) viva = false; }
        PonteRadio.fechar(l);
        if (!era) return;
        Log.w(TAG, "ligação caiu");
        agendar(espera());
    }

    private static long espera() { int n = tentativas; tentativas = n + 1; return ESPERA[Math.min(n, ESPERA.length - 1)]; }

    private static void agendar(long ms) { H.removeCallbacks(RELIGAR); H.postDelayed(RELIGAR, ms); }

    private static void religar() {
        UsbHostService s = servico;
        if (s == null || viva) return;
        // Fora da tela, não disputa o rádio com outro aplicativo.
        if (naTela()) abrir(s, false); else agendar(2000);
    }

    private static boolean naTela() {
        ActivityManager.RunningAppProcessInfo i = new ActivityManager.RunningAppProcessInfo();
        ActivityManager.getMyMemoryState(i);
        return i.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
    }
}
