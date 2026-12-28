package com.urfrequency.mechanical;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Shows the offline app page and saves its files in the Downloads folder. */
public class MainActivity extends Activity {
  private WebView web;
  private Uri last;
  private String lastType;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    web.setBackgroundColor(0xFFEEF2EE);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setTextZoom(100);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Saver(), "URApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if ("https".equals(u.getScheme())) { try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { } return true; }
        return !"file".equals(u.getScheme());
      }
    });
    setContentView(web);
    if (b == null || web.restoreState(b) == null) web.loadUrl("file:///android_asset/index.html");
    if (Build.VERSION.SDK_INT < 29 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE, Manifest.permission.READ_EXTERNAL_STORAGE}, 1);
  }

  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }

  @Override public void onBackPressed() {
    web.evaluateJavascript("urBack()", v -> { if (!"true".equals(v)) finish(); });
  }

  class Saver {
    @JavascriptInterface public String save(String name, String type, String data) {
      try {
        byte[] d = Base64.decode(data, Base64.DEFAULT);
        String n = name.replaceAll("[^A-Za-z0-9._-]", "_");
        last = null; lastType = type;
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.MediaColumns.DISPLAY_NAME, n);
          v.put(MediaStore.MediaColumns.MIME_TYPE, type);
          v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Mechanical");
          Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
          try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(d); }
          last = u;
        } else {
          if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE, Manifest.permission.READ_EXTERNAL_STORAGE}, 1));
            return "please allow storage and press again";
          }
          File f = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Mechanical");
          f.mkdirs();
          try (OutputStream o = new FileOutputStream(new File(f, n))) { o.write(d); }
        }
        return "ok";
      } catch (Exception e) { return String.valueOf(e.getMessage()); }
    }
    @JavascriptInterface public boolean canOpen() { return last != null; }
    @JavascriptInterface public void open() {
      if (last == null) return;
      Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(last, lastType).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      try { startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); } catch (ActivityNotFoundException e) { }
    }
  }
}
