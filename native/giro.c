// Única parte nativa: o Java não tem como avisar ao Android que a imagem já vai girada.
#include <jni.h>
#include <android/native_window_jni.h>
#include <android/hardware_buffer.h>
/** Devolve 0 se deu certo. giro: 0, 3 (180 graus), 4 (90) ou 7 (270), como em ANativeWindowTransform. */
JNIEXPORT jint JNICALL Java_navi_ajuste_GiroVideo_preparar(JNIEnv *e, jclass c, jobject s, jint l, jint a, jint giro) {
  ANativeWindow *w = ANativeWindow_fromSurface(e, s);
  if (!w) return -1;
  int r = ANativeWindow_setBuffersGeometry(w, l, a, AHARDWAREBUFFER_FORMAT_R8G8B8X8_UNORM);
  if (!r) r = ANativeWindow_setBuffersTransform(w, giro);
  ANativeWindow_release(w);
  return r;
}
