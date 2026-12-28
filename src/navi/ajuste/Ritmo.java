package navi.ajuste;
import android.os.*; import android.view.Choreographer; import java.util.Collection;
/** Solta cada imagem do vídeo no compasso da tela, no lugar do relógio de 5 ms do player.
 *  Só acorda quando há imagem esperando. Tudo roda na thread do decodificador. */
public final class Ritmo implements Choreographer.FrameCallback, Runnable {
  /** Solta 4 ms após o início do ciclo (validado na v8): dá tempo para o giro terminar antes do próximo desenho. */
  private static final long FASE_MS = 4;
  /** Entre 1 e 2 ciclos da tela (17,2 e 34,5 ms). */
  private static final long DOIS_CICLOS_NS = 26000000L;
  private final Runnable liberar; private final Collection<?> prontos, entradasLivres;
  private Choreographer tela; private Handler fila; private boolean marcado; private long ciclo, ultimo;
  public Ritmo(Runnable liberar,Collection<?> prontos,Collection<?> entradasLivres){
    this.liberar=liberar; this.prontos=prontos; this.entradasLivres=entradasLivres; }
  /** Uma imagem acabou de ser decodificada e já está em "prontos". */
  public void chegou(){
    Choreographer c=Choreographer.getInstance();
    if(c!=tela){ tela=c; fila=new Handler(Looper.myLooper()); marcado=false; }
    if(prontos.size()>3)liberar.run(); // segurança: tela apagada ou sem compasso
    marcar(); }
  private void marcar(){ if(!marcado&&!prontos.isEmpty()){ marcado=true; tela.postFrameCallback(this); } }
  @Override public void doFrame(long t){ ciclo=t; fila.postAtTime(this,t/1000000L+FASE_MS); }
  @Override public void run(){
    marcado=false;
    if(!prontos.isEmpty()&&(ciclo-ultimo>=DOIS_CICLOS_NS||prontos.size()>1||entradasLivres.isEmpty())){ ultimo=ciclo; liberar.run(); }
    marcar(); }
}
