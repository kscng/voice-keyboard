package io.github.kscng.fewwords;

import android.Manifest;
import android.content.pm.PackageManager;
import android.content.res.Resources;
import android.inputmethodservice.InputMethodService;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.text.InputType;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.ExtractedText;
import android.view.inputmethod.ExtractedTextRequest;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.widget.FrameLayout;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** The keyboard itself. The page draws it; this puts the words into whatever app is being used. */
public final class Keyboard extends InputMethodService {
    private final Handler main = new Handler(Looper.getMainLooper());
    private Page page;
    private Mic mic;
    private int turn; // goes up whenever a recording stops mattering, so late words are dropped
    private TextToSpeech voice;
    private volatile boolean voiceReady;

    @Override public void onCreate() {
        super.onCreate();
        voice = new TextToSpeech(this, ok -> { voiceReady = ok == TextToSpeech.SUCCESS; });
        Speech.THREAD.execute(() -> {
            try { Speech.prepare(this, new JSONObject(orElse(new Page.Bridge(this).get("options"), "{}")).optString("lang", "en")); } catch (Exception e) { Log.w("FewWords", "Model not ready", e); }
        });
    }
    private static String orElse(String s, String other) { return s == null ? other : s; }

    @Override public View onCreateInputView() {
        if (page != null) page.destroy();
        page = new Page(this, "keyboard.html", new Keys());
        int height = height();
        FrameLayout box = new FrameLayout(this);
        box.addView(page, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height));
        return box;
    }
    /** As tall as Android's standard keyboard with its row of suggestions, so switching between them moves nothing. */
    private int height() {
        Resources r = getResources();
        DisplayMetrics d = r.getDisplayMetrics();
        float least = r.getFraction(R.fraction.least, d.heightPixels, 1);
        if (least < 0) least = -r.getFraction(R.fraction.least, d.widthPixels, 1);
        return Math.round(Math.max(Math.min(r.getDimension(R.dimen.keys), d.heightPixels * 0.46f), least) + r.getDimension(R.dimen.strip));
    }
    @Override public boolean onEvaluateFullscreenMode() { return false; }
    @Override public void onStartInputView(EditorInfo info, boolean restarting) {
        super.onStartInputView(info, restarting);
        if (!restarting) { drop(); field(); }
    }
    @Override public void onFinishInputView(boolean finishing) { drop(); super.onFinishInputView(finishing); }
    @Override public void onDestroy() {
        drop();
        if (voice != null) voice.shutdown();
        if (page != null) { page.destroy(); page = null; }
        super.onDestroy();
    }
    private void drop() {
        turn++;
        if (mic != null) { mic.cancel(); mic = null; }
        if (voiceReady) voice.stop();
    }

    // ---- what is being typed into ----
    private int action() {
        EditorInfo e = getCurrentInputEditorInfo();
        return e == null || (e.imeOptions & EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0 ? 0 : e.imeOptions & EditorInfo.IME_MASK_ACTION;
    }
    private boolean searching() { int a = action(); return a == EditorInfo.IME_ACTION_SEARCH || a == EditorInfo.IME_ACTION_GO; }
    private boolean needsLetters() {
        EditorInfo e = getCurrentInputEditorInfo();
        if (e == null) return false;
        int kind = e.inputType & InputType.TYPE_MASK_CLASS, sort = e.inputType & InputType.TYPE_MASK_VARIATION;
        if (kind != InputType.TYPE_CLASS_TEXT) return kind != 0;
        return sort == InputType.TYPE_TEXT_VARIATION_PASSWORD || sort == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD || sort == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
            || sort == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || sort == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS;
    }
    private void field() {
        if (page != null) page.tell("field", "{\"letters\":" + needsLetters() + ",\"search\":" + searching() + "}");
    }

    /** In a search box the words replace what is there; anywhere else they are added at the cursor. */
    private void put(String text, boolean press) {
        InputConnection ic = getCurrentInputConnection();
        if (ic == null) return;
        ic.beginBatchEdit();
        if (searching()) {
            ExtractedText all = ic.getExtractedText(new ExtractedTextRequest(), 0);
            if (all != null && all.text != null) ic.setSelection(all.startOffset, all.startOffset + all.text.length());
            else ic.performContextMenuAction(android.R.id.selectAll);
            ic.commitText(text, 1);
        } else {
            CharSequence before = ic.getTextBeforeCursor(1, 0);
            boolean gap = before != null && before.length() > 0 && !Character.isWhitespace(before.charAt(0));
            ic.commitText((gap ? " " : "") + text, 1);
        }
        ic.endBatchEdit();
        if (press && searching()) ic.performEditorAction(action());
    }

    private void letters() {
        if (Build.VERSION.SDK_INT >= 28 && (switchToPreviousInputMethod() || switchToNextInputMethod(false))) return;
        getSystemService(InputMethodManager.class).showInputMethodPicker();
    }

    private void talk(String lang, String names, float pause) {
        drop();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { page.tell("nomic", ""); return; }
        int mine = turn;
        try {
            mic = new Mic(pause, pcm -> {
                main.post(() -> { if (mine == turn && page != null) page.tell("thinking", ""); });
                Speech.THREAD.execute(() -> {
                    JSONArray words = new JSONArray();
                    long t = System.nanoTime();
                    try { if (pcm.length > 5000) words = Speech.words(this, lang, names, pcm); } catch (Exception e) { Log.w("FewWords", "Not recognized", e); }
                    Log.i("FewWords", pcm.length / 16000f + " s of sound took " + (System.nanoTime() - t) / 1000000 + " ms");
                    String json = words.toString();
                    main.post(() -> { if (mine == turn && page != null) { mic = null; page.tell("heard", json); } });
                });
            });
            mic.start();
        } catch (RuntimeException e) { Log.w("FewWords", "Microphone", e); page.tell("nomic", ""); }
    }

    private Locale locale(String lang) { return lang.equals("ko") ? Locale.KOREAN : lang.equals("yue") ? new Locale("zh", "HK") : Locale.ENGLISH; }
    /** Only voices that work on the device: others would send the words away. */
    private Voice speaker(String lang) {
        if (!voiceReady) return null;
        Locale l = locale(lang);
        Voice best = null;
        try {
            for (Voice v : voice.getVoices()) {
                if (v.isNetworkConnectionRequired() || v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                if (!v.getLocale().getLanguage().equals(l.getLanguage()) && !(lang.equals("yue") && v.getLocale().getLanguage().equals("yue"))) continue;
                if (lang.equals("yue") && !v.getLocale().getCountry().equals("HK")) continue;
                if (best == null || v.getQuality() > best.getQuality()) best = v;
            }
        } catch (RuntimeException e) { return null; } // some speech engines return nothing at all
        return best;
    }

    final class Keys extends Page.Bridge {
        Keys() { super(Keyboard.this); }
        @JavascriptInterface public void ready() { main.post(Keyboard.this::field); }
        @JavascriptInterface public void talk(String lang, String names, float pause) { main.post(() -> Keyboard.this.talk(lang, names, pause)); }
        @JavascriptInterface public void done() { main.post(() -> { if (mic != null) mic.finish(); }); }
        @JavascriptInterface public void cancel() { main.post(Keyboard.this::drop); }
        @JavascriptInterface public void put(String text, boolean press) { main.post(() -> Keyboard.this.put(text, press)); }
        @JavascriptInterface public void go() { main.post(() -> { InputConnection ic = getCurrentInputConnection(); if (ic != null && action() > EditorInfo.IME_ACTION_NONE) ic.performEditorAction(action()); else sendDownUpKeyEvents(android.view.KeyEvent.KEYCODE_ENTER); }); }
        /** Takes out the last word before the cursor. */
        @JavascriptInterface public void back() {
            main.post(() -> {
                InputConnection ic = getCurrentInputConnection();
                if (ic == null) return;
                CharSequence chosen = ic.getSelectedText(0), s = ic.getTextBeforeCursor(60, 0);
                if (chosen != null && chosen.length() > 0) { ic.commitText("", 1); return; }
                if (s == null || s.length() == 0) return;
                int n = s.length();
                while (n > 0 && Character.isWhitespace(s.charAt(n - 1))) n--;
                while (n > 0 && !Character.isWhitespace(s.charAt(n - 1))) n--;
                while (n > 0 && Character.isWhitespace(s.charAt(n - 1))) n--;
                ic.deleteSurroundingText(s.length() - n, 0);
            });
        }
        @JavascriptInterface public void letters() { main.post(Keyboard.this::letters); }
        @JavascriptInterface public boolean canSay(String lang) { return speaker(lang) != null; }
        @JavascriptInterface public void say(String text, String lang) {
            Voice v = speaker(lang);
            if (v == null) return;
            voice.setVoice(v);
            voice.setSpeechRate(0.9f);
            voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "w");
        }
    }
}
