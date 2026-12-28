package navi.ajuste;

import android.graphics.Bitmap;

/** Ponte tipada para entrega da captura de vídeo na base FIMI Navi V1.2.31 (`l7.g`). */
final class PonteFoto {
  private PonteFoto() {}

  static void entregar(Object retorno, Bitmap imagem) {
    if (retorno instanceof l7.g) {
      ((l7.g) retorno).a(imagem);
    } else if (imagem != null && !imagem.isRecycled()) {
      imagem.recycle();
    }
  }
}
