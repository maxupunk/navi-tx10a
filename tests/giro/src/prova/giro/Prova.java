package prova.giro;
import android.app.Activity; import android.graphics.*; import android.os.*; import android.view.*; import android.widget.*; import java.io.*; import navi.ajuste.CamadaVideo;
/** Imita o drone: desenha uma imagem de teste em 1280x720 a 30 por segundo e passa pela mesma camada do Navi. */
public final class Prova extends Activity implements CamadaVideo.Fonte {
  private HandlerThread t; private Handler f; private CamadaVideo v; private volatile Surface s; private int n;
  @Override protected void onCreate(Bundle b){ super.onCreate(b); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON|WindowManager.LayoutParams.FLAG_FULLSCREEN);
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN);
    t=new HandlerThread("fonte"); t.start(); f=new Handler(t.getLooper()); v=new CamadaVideo(this); v.setFonte(this);
    FrameLayout r=new FrameLayout(this); r.addView(v); Button x=new Button(this); x.setText("Botão por cima"); r.addView(x,new FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL)); setContentView(r);
    v.postDelayed(new Runnable(){ public void run(){ v.fotografar(new f7.g(){ public void a(Bitmap b){ try(OutputStream o=new FileOutputStream(new File(getExternalFilesDir(null),"foto.png"))){ b.compress(Bitmap.CompressFormat.PNG,100,o); }catch(IOException e){ throw new RuntimeException(e); } }}); }},4000); }
  public void surgiu(Surface x){ s=x; f.post(quadro); } public Handler sumiu(){ s=null; return f; }
  private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
  private final Runnable quadro=new Runnable(){ public void run(){ Surface x=s; if(x==null)return; f.postDelayed(this,33);
    Canvas c=x.lockCanvas(null); c.drawColor(0xFF203050); p.setTextSize(90); p.setColor(Color.WHITE); c.drawText("CIMA ESQUERDA",20,90,p); p.setColor(Color.YELLOW); c.drawText("BAIXO DIREITA",600,700,p);
    p.setColor(Color.RED); c.drawCircle(640,360,150,p); p.setColor(Color.GREEN); c.drawRect(n%1280,440,n%1280+40,560,p); n+=8; x.unlockCanvasAndPost(c); }};
}
