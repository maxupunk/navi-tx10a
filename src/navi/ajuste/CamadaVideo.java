package navi.ajuste;
import android.content.Context; import android.graphics.Bitmap; import android.os.*; import android.util.Log;
import android.view.*; import java.util.concurrent.*;
/** Vídeo ao vivo em camada própria, entregue já girado (GiroVideo). Se o giro falhar, entrega o vídeo sem girar e o Android gira. */
public final class CamadaVideo extends SurfaceView implements SurfaceHolder.Callback {
  /** Quem alimenta a camada com o vídeo. */
  public interface Fonte {
    void surgiu(Surface s);
    /** A camada vai acabar. Devolve a fila do player, para esperar que ele a solte. */
    Handler sumiu(); }
  private static final String TAG="CamadaVideo";
  private static final int FOTO_LARGURA=1280, FOTO_ALTURA=720, TENTATIVAS=3;
  private static final long ESPERA_MS=300;
  private final Handler principal=new Handler(Looper.getMainLooper()); private Fonte fonte; private GiroVideo giro;
  public CamadaVideo(Context c){ super(c); getHolder().addCallback(this); }
  public void setFonte(Fonte f){ fonte=f; }
  @Override public void surfaceCreated(SurfaceHolder h){
    if(fonte==null)return;
    GiroVideo g=new GiroVideo(); Surface entrada=g.iniciar(h.getSurface(),getDisplay()==null?Surface.ROTATION_0:getDisplay().getRotation());
    giro=entrada==null?null:g; fonte.surgiu(entrada==null?h.getSurface():entrada); }
  @Override public void surfaceChanged(SurfaceHolder h,int formato,int l,int a){}
  /** Depois deste retorno o Android destrói a camada; decodificador e giro precisam ter parado de usá-la. */
  @Override public void surfaceDestroyed(SurfaceHolder h){
    if(fonte!=null)esperar(fonte.sumiu());
    if(giro!=null){ giro.parar(); giro=null; } }
  private static void esperar(Handler fila){
    final CountDownLatch solta=new CountDownLatch(1);
    if(fila==null||!fila.post(new Runnable(){ public void run(){ solta.countDown(); }}))return;
    try{ if(!solta.await(ESPERA_MS,TimeUnit.MILLISECONDS))Log.w(TAG,"player demorou a soltar a camada"); }
    catch(InterruptedException e){ Thread.currentThread().interrupt(); } }
  /** Foto do vídeo. Pode ser chamado de qualquer thread; a resposta sai na principal. */
  public void fotografar(final Object destino){ if(destino!=null)principal.post(new Runnable(){ public void run(){ tentar(destino,TENTATIVAS); }}); }
  private void tentar(final Object destino,final int restam){
    if(restam==0||!getHolder().getSurface().isValid()){ Log.w(TAG,"foto do vídeo indisponível"); return; }
    final Bitmap b=Bitmap.createBitmap(FOTO_LARGURA,FOTO_ALTURA,Bitmap.Config.ARGB_8888);
    PixelCopy.request(this,b,new PixelCopy.OnPixelCopyFinishedListener(){ public void onPixelCopyFinished(int r){
      if(r==PixelCopy.SUCCESS)PonteFoto.entregar(destino,b); else{ b.recycle(); tentar(destino,restam-1); } }},principal); }
}
