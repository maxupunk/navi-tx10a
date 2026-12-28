package navi.ajuste;
import android.app.Activity; import android.content.Context; import android.view.*; import android.widget.Toast;
import android.text.*; import android.widget.TextView;
/** Evita remontar a tela quando nada mudou. */
public final class NaviAjuste {
  private static final int CHAVE = 0x7f7f0001;
  public static void icones(TextView v,int e,int c,int d,int b){
    String k=e+","+c+","+d+","+b; if(k.equals(v.getTag(CHAVE)))return;
    v.setCompoundDrawablesWithIntrinsicBounds(e,c,d,b); v.setTag(CHAVE,k); }
  public static void texto(TextView v,CharSequence t){
    if(t!=null&&!(t instanceof Spanned)&&!(v.getText() instanceof Spanned)&&TextUtils.equals(t,v.getText()))return; v.setText(t); }
  public static void texto(TextView v,int id){ texto(v,v.getResources().getText(id)); }
  /** Número que não coube: reserva ~12% de folga para não remontar a cada dígito. */
  public static void folga(TextView v,CharSequence t){
    if(v.getWidth()<=0||t==null||t.length()>16)return; boolean n=false;
    for(int i=0;i<t.length();i++)if(Character.isDigit(t.charAt(i))){n=true;break;} if(!n)return;
    int w=(int)Math.ceil(Layout.getDesiredWidth(t,v.getPaint()));int p=v.getCompoundPaddingLeft()+v.getCompoundPaddingRight();
    if(w+p>v.getWidth())v.setMinWidth((int)(w*1.12f)+p); }
  /** Verdadeiro entre a abertura do app e a primeira entrada na tela de voo. */
  private static boolean direto;
  public static void abriu(){ direto=true; }
  public static void entrou(){ direto=false; }
  /** Toca em "Entrar" uma vez por abertura. Não age se houver outra tela na frente ou firmware obrigatório. */
  public static void entrar(final Activity a,final View botao){
    if(!direto)return;
    botao.postDelayed(new Runnable(){ public void run(){
      if(direto&&a.hasWindowFocus()&&botao.isEnabled())botao.performClick(); }},500); }
  /** Pula a tela de login pelo próprio botão "sem login". */
  public static void tocar(final View v){ v.post(new Runnable(){ public void run(){ v.performClick(); }}); }
  public static void outroDrone(Context c){ Toast.makeText(c,"Este app aceita somente o FIMI X8 Pro",Toast.LENGTH_LONG).show(); }
  /** O quadro do mapa fica invisível, mas a SurfaceView dentro dele não herda isso e o mapa segue gastando GPU.
   *  Aqui a superfície acompanha o quadro: some junto com ele e volta quando o mapa aparece. */
  public static void poupaMapa(View mapa,final View quadro){
    if(!(mapa instanceof ViewGroup)||((ViewGroup)mapa).getChildCount()==0||!(((ViewGroup)mapa).getChildAt(0) instanceof SurfaceView))return;
    final View sup=((ViewGroup)mapa).getChildAt(0);
    quadro.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener(){ public boolean onPreDraw(){
      int v=quadro.getVisibility()==View.VISIBLE?View.VISIBLE:View.INVISIBLE;
      if(sup.getVisibility()!=v){sup.setVisibility(v);android.util.Log.i("NaviAjuste",v==View.VISIBLE?"mapa ligado":"mapa pausado");}
      return true; }}); }
}
