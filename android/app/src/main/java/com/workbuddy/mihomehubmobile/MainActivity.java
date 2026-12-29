package com.workbuddy.mihomehubmobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.text.InputType;
import android.view.KeyEvent;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;

/** 轻量 WebView 壳：连接你在电脑/NAS 上运行的 MiHomeHub Mobile 服务 */
public class MainActivity extends Activity {
    private static final String PREF = "mihomehub_prefs";
    private static final String KEY_URL = "server_url";
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b0e1d"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        web.setWebViewClient(new WebViewClient());

        String url = prefs().getString(KEY_URL, "");
        if (url == null || url.trim().isEmpty()) {
            askServerUrl();
        } else {
            web.loadUrl(url.trim());
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREF, Context.MODE_PRIVATE);
    }

    private void askServerUrl() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.1.2:18910");
        LinearLayout box = new LinearLayout(this);
        box.setPadding(48, 24, 48, 8);
        box.addView(input);
        new AlertDialog.Builder(this)
                .setTitle("连接 MiHomeHub Mobile 服务")
                .setMessage("先在电脑或 NAS 上运行 start.sh，再填入它的局域网地址（手机需与它在同一 Wi-Fi）")
                .setView(box)
                .setCancelable(false)
                .setPositiveButton("连接", (d, w) -> {
                    String v = input.getText().toString().trim();
                    if (!v.startsWith("http://") && !v.startsWith("https://")) {
                        v = "http://" + v;
                    }
                    prefs().edit().putString(KEY_URL, v).apply();
                    web.loadUrl(v);
                })
                .show();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && web.canGoBack()) {
            web.goBack();
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
