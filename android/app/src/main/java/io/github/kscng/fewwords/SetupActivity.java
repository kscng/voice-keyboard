package io.github.kscng.fewwords;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.view.inputmethod.InputMethodInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/** For a grown-up: turning the keyboard on, and its settings. */
public final class SetupActivity extends Activity {
    private Page page;
    private ValueCallback<Uri[]> picking;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        page = new Page(this, "setup.html", new Setup());
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = done;
                try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), 1); } catch (ActivityNotFoundException e) { picking = null; return false; }
                return true;
            }
        });
        setContentView(page);
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != 1 || picking == null) return;
        picking.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[] { data.getData() } : null);
        picking = null;
    }
    // Choosing a keyboard happens in a system window, which takes the focus and gives it back.
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) page.tell("check", ""); }
    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        page.tell("check", "");
        if (r.length > 0 && r[0] != PackageManager.PERMISSION_GRANTED && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
        }
    }
    @Override protected void onDestroy() { page.destroy(); super.onDestroy(); }

    final class Setup extends Page.Bridge {
        Setup() { super(SetupActivity.this); }
        /** The first step still to do: 1 turn on, 2 microphone, 3 choose, 0 none. */
        @JavascriptInterface public int step() {
            boolean on = false;
            for (InputMethodInfo i : getSystemService(InputMethodManager.class).getEnabledInputMethodList()) on |= i.getPackageName().equals(getPackageName());
            if (!on) return 1;
            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return 2;
            ComponentName now = ComponentName.unflattenFromString(String.valueOf(Settings.Secure.getString(getContentResolver(), Settings.Secure.DEFAULT_INPUT_METHOD)));
            return now != null && now.getPackageName().equals(getPackageName()) ? 0 : 3;
        }
        @JavascriptInterface public void turnOn() { runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_INPUT_METHOD_SETTINGS))); }
        @JavascriptInterface public void microphone() { runOnUiThread(() -> requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, 2)); }
        @JavascriptInterface public void choose() { runOnUiThread(() -> getSystemService(InputMethodManager.class).showInputMethodPicker()); }
    }
}
