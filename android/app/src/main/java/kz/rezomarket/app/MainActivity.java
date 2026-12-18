package kz.rezomarket.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.JsResult;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import fi.iki.elonen.NanoHTTPD;

public class MainActivity extends Activity {
  private static final int FILE_PICKER = 4102;
  private WebView web;
  private LocalApi api;
  private ValueCallback<Uri[]> fileCallback;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    api = new LocalApi(this);
    try { api.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false); }
    catch (Exception e) { throw new RuntimeException("Не удалось запустить локальный backend", e); }
    web = new WebView(this);
    web.setWebViewClient(new WebViewClient());
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onJsConfirm(WebView view,String url,String message,JsResult result) {
        new AlertDialog.Builder(MainActivity.this).setMessage(message)
          .setPositiveButton(android.R.string.ok,(dialog,which)->result.confirm())
          .setNegativeButton(android.R.string.cancel,(dialog,which)->result.cancel())
          .setOnCancelListener(dialog->result.cancel()).show();
        return true;
      }
      @Override public boolean onJsAlert(WebView view,String url,String message,JsResult result) {
        new AlertDialog.Builder(MainActivity.this).setMessage(message)
          .setPositiveButton(android.R.string.ok,(dialog,which)->result.confirm())
          .setOnCancelListener(dialog->result.confirm()).show();
        return true;
      }
      @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;
        try { startActivityForResult(params.createIntent(), FILE_PICKER); return true; }
        catch (Exception e) { fileCallback = null; callback.onReceiveValue(null); return false; }
      }
    });
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setAllowFileAccess(true);
    web.getSettings().setAllowContentAccess(true);
    setContentView(web);
    web.loadUrl("http://127.0.0.1:8765/index.html");
  }
  @Override protected void onActivityResult(int requestCode,int resultCode,Intent data) {
    super.onActivityResult(requestCode,resultCode,data);
    if(requestCode==FILE_PICKER&&fileCallback!=null) {
      Uri result=(resultCode==RESULT_OK&&data!=null)?data.getData():null;
      fileCallback.onReceiveValue(result==null?null:new Uri[]{result});
      fileCallback=null;
    }
  }
  @Override public void onBackPressed() {
    if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
  }
  @Override protected void onDestroy() {
    if(fileCallback!=null){fileCallback.onReceiveValue(null);fileCallback=null;}
    if (api != null) api.stop();
    if (web != null) web.destroy();
    super.onDestroy();
  }
}
