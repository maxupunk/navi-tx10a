package com.fimi.common.services;
import a9.p; import android.hardware.usb.UsbDeviceConnection; import navi.ajuste.LigacaoRadio;
/** Imita a abertura do Navi: abre, tenta os canais e só então cria a ligação. */
public class UsbHostService extends android.app.Service {
    public static boolean presente = true, permissao = true; public static int falhas, aberturas, pedidos; public static p ultima; public static java.util.List<UsbDeviceConnection> todas = new java.util.ArrayList<>();
    @Override public android.os.IBinder onBind(android.content.Intent i) { return null; }
    public static void a(UsbHostService s, boolean pedir) {
        if (!presente) return;
        if (!permissao) { if (pedir) pedidos++; return; }
        UsbDeviceConnection c = new UsbDeviceConnection(); todas.add(c); aberturas++; LigacaoRadio.abriu(c);
        if (falhas > 0) { falhas--; return; }
        ultima = new p(c); LigacaoRadio.nova(ultima); x8.h.d().c(ultima);
    }
}
