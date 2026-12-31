package io.github.kscng.fewwords;

import android.annotation.SuppressLint;
import android.content.Context;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONArray;

/** Shows one of the app's own pages. Nothing else can be opened in it, and nothing is fetched. */
@SuppressLint({"SetJavaScriptEnabled", "ViewConstructor"})
final class Page extends WebView {
    private static final String HOME = "https://fewwords.invalid/";

    /** What every page can use. Settings are kept in the app's private files. */
    static class Bridge {
        final Context app;
        Bridge(Context c) { app = c.getApplicationContext(); }
        private File file(String key) { return new File(app.getFilesDir(), key.replaceAll("[^a-z]", "") + ".json"); }
        @JavascriptInterface public synchronized String get(String key) {
            try { return new String(Files.readAllBytes(file(key).toPath()), StandardCharsets.UTF_8); } catch (IOException e) { return null; }
        }
        @JavascriptInterface public synchronized boolean set(String key, String value) {
            File f = file(key), part = new File(f.getPath() + ".part");
            try (FileOutputStream o = new FileOutputStream(part)) { o.write(value.getBytes(StandardCharsets.UTF_8)); } catch (IOException e) { return false; }
            return part.renameTo(f);
        }
        @JavascriptInterface public String langs() {
            JSONArray out = new JSONArray();
            try { for (String s : app.getAssets().list("")) if (s.endsWith(".bin") && !s.equals("vad.bin")) out.put(s.replace(".bin", "")); } catch (IOException ignored) { }
            return out.toString();
        }
    }

    Page(Context c, String page, Bridge bridge) {
        super(c);
        setBackgroundColor(0xffe9f0ee);
        WebSettings s = getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        setOverScrollMode(OVER_SCROLL_NEVER);
        setHapticFeedbackEnabled(false);
        addJavascriptInterface(bridge, "Native");
        setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String url = r.getUrl().toString();
                if (!url.startsWith(HOME)) return url.startsWith("data:") || url.startsWith("blob:") ? null : none();
                String path = url.substring(HOME.length());
                String type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : path.endsWith(".html") ? "text/html" : "application/octet-stream";
                try { return new WebResourceResponse(type, "utf-8", c.getAssets().open(path)); } catch (IOException e) { return none(); }
            }
            private WebResourceResponse none() { return new WebResourceResponse("text/plain", "utf-8", 404, "Not here", null, new ByteArrayInputStream(new byte[0])); }
        });
        loadUrl(HOME + "android/" + page);
    }
    /** Calls page.name(argument), where the argument is JSON. */
    void tell(String name, String json) {
        post(() -> evaluateJavascript("globalThis.page?." + name + "(" + json + ")", null));
    }
}
