package kz.rezomarket.app;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import fi.iki.elonen.NanoHTTPD;

public class MainActivity extends Activity {
  private WebView web;
  private LocalApi api;
  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    api = new LocalApi(this);
    try { api.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false); }
    catch (Exception e) { throw new RuntimeException("Не удалось запустить локальный backend", e); }
    web = new WebView(this);
    web.setWebViewClient(new WebViewClient());
    web.setWebChromeClient(new WebChromeClient());
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setAllowFileAccess(true);
    web.getSettings().setAllowContentAccess(true);
    setContentView(web);
    web.loadUrl("http://127.0.0.1:8765/index.html");
  }
  @Override public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
  }
  @Override protected void onDestroy() {
    if (api != null) api.stop();
    if (web != null) web.destroy();
    super.onDestroy();
  }
}
