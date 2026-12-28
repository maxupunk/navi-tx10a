package android.os;
import java.util.*;
/** Fila com relógio simulado. */
public class Handler {
    public static final TreeMap<Long, List<Runnable>> fila = new TreeMap<>();
    public Handler(Looper l) {}
    public synchronized void removeCallbacks(Runnable r) { for (List<Runnable> l : fila.values()) l.remove(r); }
    public synchronized boolean postDelayed(Runnable r, long ms) { fila.computeIfAbsent(SystemClock.agora + ms, k -> new ArrayList<>()).add(r); return true; }
    public static void avancar(long ms) {
        long fim = SystemClock.agora + ms;
        while (!fila.isEmpty() && fila.firstKey() <= fim) { Map.Entry<Long, List<Runnable>> e = fila.pollFirstEntry(); SystemClock.agora = Math.max(SystemClock.agora, e.getKey()); for (Runnable r : e.getValue()) r.run(); }
        SystemClock.agora = fim;
    }
}
