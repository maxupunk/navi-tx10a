package navi.ajuste;
import android.util.Log; import android.view.*;
/** O mapa é desenhado dentro da interface, para não disputar com a camada do vídeo qual fica por cima.
 *  Escondido, sai da tela e para de gastar GPU; volta quando o quadro dele aparece. */
public final class MapaNaInterface {
  private MapaNaInterface(){}
  public static void poupar(View mapa,final View quadro){
    if(!(mapa instanceof ViewGroup)||!(((ViewGroup)mapa).getChildAt(0) instanceof TextureView))return;
    final ViewGroup pai=(ViewGroup)mapa; final View desenho=pai.getChildAt(0);
    final Runnable ajustar=new Runnable(){ public void run(){
      boolean visivel=quadro.getVisibility()==View.VISIBLE, presente=desenho.getParent()!=null;
      if(visivel==presente)return;
      if(visivel)pai.addView(desenho,0); else pai.removeView(desenho);
      Log.i("NaviAjuste",visivel?"mapa ligado":"mapa pausado"); }};
    quadro.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener(){ public boolean onPreDraw(){
      if((quadro.getVisibility()==View.VISIBLE)!=(desenho.getParent()!=null))quadro.post(ajustar);
      return true; }}); }
}
