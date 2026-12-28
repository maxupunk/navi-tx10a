package navi.ajuste;
import android.graphics.SurfaceTexture; import android.opengl.*; import android.os.*; import android.os.Process; import android.util.Log; import android.view.Surface;
import java.nio.*; import java.util.concurrent.*;
/** Gira o vídeo 1280x720 para a posição física da tela e o entrega em 720x1280. O circuito da tela amplia.
 *  Assim o Android não precisa da placa gráfica para montar a tela. Uma instância por superfície. */
public final class GiroVideo implements SurfaceTexture.OnFrameAvailableListener {
  private static final String TAG="GiroVideo";
  private static final int LARGURA=1280, ALTURA=720; // do vídeo que chega do drone
  private static final int GIRO_90=4, GIRO_270=7;
  private static final String VERTICE="attribute vec2 p;attribute vec2 t;uniform mat4 m;varying vec2 v;void main(){gl_Position=vec4(p,0.,1.);v=(m*vec4(t,0.,1.)).xy;}";
  private static final String PONTO="#extension GL_OES_EGL_image_external : require\nprecision mediump float;varying vec2 v;uniform samplerExternalOES s;void main(){gl_FragColor=texture2D(s,v);}";
  private static final boolean NATIVO=carregar();
  private final HandlerThread linha=new HandlerThread("GiroVideo",Process.THREAD_PRIORITY_URGENT_DISPLAY); private Handler fila;
  private EGLDisplay egl=EGL14.EGL_NO_DISPLAY; private EGLContext contexto=EGL14.EGL_NO_CONTEXT; private EGLSurface saida=EGL14.EGL_NO_SURFACE;
  private SurfaceTexture quadros; private Surface entrada; private int matriz; private final float[] m=new float[16];
  private static native int preparar(Surface s,int largura,int altura,int giro);
  private static boolean carregar(){ try{ System.loadLibrary("girovideo"); return true; }catch(Throwable e){ Log.e(TAG,"parte nativa ausente",e); return false; } }

  /** Devolve a superfície em que o decodificador deve escrever, ou null se não der para girar. */
  public Surface iniciar(final Surface tela,int rotacaoDaTela){
    if(!NATIVO)return null;
    final int giro=rotacaoDaTela==Surface.ROTATION_180?GIRO_270:GIRO_90;
    linha.start(); fila=new Handler(linha.getLooper());
    boolean ok=esperar(new Runnable(){ public void run(){ try{ montar(tela,giro); }catch(RuntimeException e){ Log.e(TAG,"não deu para girar",e); desmontar(); } }});
    if(ok&&entrada!=null)return entrada;
    linha.quitSafely(); return null; }
  /** O decodificador já precisa ter soltado a superfície de entrada. */
  public void parar(){ esperar(new Runnable(){ public void run(){ desmontar(); }}); linha.quitSafely(); }

  private boolean esperar(final Runnable r){
    final CountDownLatch fim=new CountDownLatch(1);
    if(!fila.post(new Runnable(){ public void run(){ try{ r.run(); }finally{ fim.countDown(); } }}))return false;
    try{ return fim.await(1,TimeUnit.SECONDS); }catch(InterruptedException e){ Thread.currentThread().interrupt(); return false; } }
  private static void exigir(boolean certo,String oque){ if(!certo)throw new IllegalStateException(oque+" egl="+EGL14.eglGetError()); }

  private void montar(Surface tela,int giro){
    exigir(preparar(tela,LARGURA,ALTURA,giro)==0,"preparar");
    egl=EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY); int[] v=new int[2]; exigir(EGL14.eglInitialize(egl,v,0,v,1),"iniciar");
    EGLConfig[] c=new EGLConfig[1];
    exigir(EGL14.eglChooseConfig(egl,new int[]{EGL14.EGL_RED_SIZE,8,EGL14.EGL_GREEN_SIZE,8,EGL14.EGL_BLUE_SIZE,8,EGL14.EGL_ALPHA_SIZE,0,EGL14.EGL_RENDERABLE_TYPE,EGL14.EGL_OPENGL_ES2_BIT,EGL14.EGL_NONE},0,c,0,1,v,0)&&v[0]>0,"formato");
    contexto=EGL14.eglCreateContext(egl,c[0],EGL14.EGL_NO_CONTEXT,new int[]{EGL14.EGL_CONTEXT_CLIENT_VERSION,2,EGL14.EGL_NONE},0); exigir(contexto!=EGL14.EGL_NO_CONTEXT,"contexto");
    saida=EGL14.eglCreateWindowSurface(egl,c[0],tela,new int[]{EGL14.EGL_NONE},0); exigir(saida!=EGL14.EGL_NO_SURFACE,"saída");
    exigir(EGL14.eglMakeCurrent(egl,saida,saida,contexto),"ligar");
    exigir(preparar(tela,LARGURA,ALTURA,giro)==0,"preparar"); // o EGL pode ter refeito a configuração ao conectar
    int prog=GLES20.glCreateProgram(); GLES20.glAttachShader(prog,compilar(GLES20.GL_VERTEX_SHADER,VERTICE)); GLES20.glAttachShader(prog,compilar(GLES20.GL_FRAGMENT_SHADER,PONTO));
    GLES20.glLinkProgram(prog); GLES20.glGetProgramiv(prog,GLES20.GL_LINK_STATUS,v,0); exigir(v[0]!=0,"programa"); GLES20.glUseProgram(prog); matriz=GLES20.glGetUniformLocation(prog,"m");
    // O desenho é direto: avisado do giro, o driver da placa gráfica (Mali) já grava a imagem girada.
    pontos(prog,"p",new float[]{-1,-1,1,-1,-1,1,1,1}); pontos(prog,"t",new float[]{0,0,1,0,0,1,1,1});
    int[] t=new int[1]; GLES20.glGenTextures(1,t,0); GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES,t[0]);
    int[][] par={{GLES20.GL_TEXTURE_MIN_FILTER,GLES20.GL_LINEAR},{GLES20.GL_TEXTURE_MAG_FILTER,GLES20.GL_LINEAR},{GLES20.GL_TEXTURE_WRAP_S,GLES20.GL_CLAMP_TO_EDGE},{GLES20.GL_TEXTURE_WRAP_T,GLES20.GL_CLAMP_TO_EDGE}};
    for(int[] x:par)GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES,x[0],x[1]);
    GLES20.glDisable(GLES20.GL_BLEND); GLES20.glDisable(GLES20.GL_DEPTH_TEST); GLES20.glDisable(GLES20.GL_DITHER); GLES20.glViewport(0,0,LARGURA,ALTURA);
    quadros=new SurfaceTexture(t[0]); quadros.setDefaultBufferSize(LARGURA,ALTURA); quadros.setOnFrameAvailableListener(this,fila); entrada=new Surface(quadros);
    Log.i(TAG,"girando no app, giro="+giro); }
  private static int compilar(int tipo,String fonte){ int s=GLES20.glCreateShader(tipo); GLES20.glShaderSource(s,fonte); GLES20.glCompileShader(s);
    int[] ok=new int[1]; GLES20.glGetShaderiv(s,GLES20.GL_COMPILE_STATUS,ok,0); if(ok[0]==0)throw new IllegalStateException(GLES20.glGetShaderInfoLog(s)); return s; }
  private static void pontos(int prog,String nome,float[] v){
    FloatBuffer b=ByteBuffer.allocateDirect(v.length*4).order(ByteOrder.nativeOrder()).asFloatBuffer(); b.put(v).position(0);
    int[] id=new int[1]; GLES20.glGenBuffers(1,id,0); GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER,id[0]); GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER,v.length*4,b,GLES20.GL_STATIC_DRAW);
    int a=GLES20.glGetAttribLocation(prog,nome); GLES20.glEnableVertexAttribArray(a); GLES20.glVertexAttribPointer(a,2,GLES20.GL_FLOAT,false,0,0); }

  @Override public void onFrameAvailable(SurfaceTexture q){
    if(saida==EGL14.EGL_NO_SURFACE||q!=quadros)return;
    Trace.beginSection("giro"); try{
      q.updateTexImage(); q.getTransformMatrix(m); GLES20.glUniformMatrix4fv(matriz,1,false,m,0);
      GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT); // evita que a placa releia o quadro anterior
      GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP,0,4);
      if(!EGL14.eglSwapBuffers(egl,saida))Log.w(TAG,"quadro não entregue: "+EGL14.eglGetError());
    }finally{ Trace.endSection(); } }
  private void desmontar(){
    if(entrada!=null){ entrada.release(); entrada=null; } if(quadros!=null){ quadros.release(); quadros=null; }
    if(egl!=EGL14.EGL_NO_DISPLAY){ EGL14.eglMakeCurrent(egl,EGL14.EGL_NO_SURFACE,EGL14.EGL_NO_SURFACE,EGL14.EGL_NO_CONTEXT);
      if(saida!=EGL14.EGL_NO_SURFACE)EGL14.eglDestroySurface(egl,saida); if(contexto!=EGL14.EGL_NO_CONTEXT)EGL14.eglDestroyContext(egl,contexto);
      EGL14.eglReleaseThread(); } // sem eglTerminate: a interface do app usa o mesmo display
    egl=EGL14.EGL_NO_DISPLAY; saida=EGL14.EGL_NO_SURFACE; contexto=EGL14.EGL_NO_CONTEXT; }
}
