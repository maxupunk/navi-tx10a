package a9;
import navi.ajuste.LigacaoRadio;
public class p { public final android.hardware.usb.UsbDeviceConnection c; public int fechamentos; public p(android.hardware.usb.UsbDeviceConnection c) { this.c = c; } public void r() { fechamentos++; c.close(); LigacaoRadio.soltar(this); } }
