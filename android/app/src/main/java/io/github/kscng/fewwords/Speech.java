package io.github.kscng.fewwords;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.GZIPInputStream;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Speech to words with TinyASR, on one thread of its own. The models come with the app. */
final class Speech {
    static { System.loadLibrary("speech"); }
    static final ExecutorService THREAD = Executors.newSingleThreadExecutor();
    static final int RATE = 16000;
    private static long model;
    private static String loaded;

    private static native long load(String model, String vad) throws IOException;
    private static native void free(long model);
    private static native byte[] run(long model, byte[] lang, byte[] names, float[] pcm) throws IOException;

    /** Must run on THREAD, as must words(). */
    static void prepare(Context c, String lang) throws IOException {
        if (lang.equals(loaded)) return;
        File vad = unpack(c, "vad"), file = unpack(c, lang);
        if (model != 0) { free(model); model = 0; loaded = null; }
        model = load(file.getPath(), vad.getPath());
        loaded = lang;
    }

    private static File unpack(Context c, String name) throws IOException {
        File out = new File(c.getNoBackupFilesDir(), name + "-1");
        if (out.exists()) return out;
        File part = new File(out.getPath() + ".part");
        try (InputStream in = new GZIPInputStream(c.getAssets().open(name + ".bin"), 1 << 16); OutputStream o = new FileOutputStream(part)) {
            byte[] b = new byte[1 << 16];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
        }
        if (!part.renameTo(out)) throw new IOException("Could not save the voice model");
        return out;
    }

    private static JSONArray recognize(String lang, String names, float[] pcm) throws IOException, JSONException {
        byte[] l = (lang + "\0").getBytes(StandardCharsets.UTF_8), w = (names + "\0").getBytes(StandardCharsets.UTF_8);
        JSONArray parts = new JSONArray(new String(run(model, l, w, pcm), StandardCharsets.UTF_8)), out = new JSONArray();
        for (int i = 0; i < parts.length(); i++) for (int k = 0; k < parts.getJSONArray(i).length(); k++) out.put(parts.getJSONArray(i).get(k));
        return out;
    }

    /**
     * The words in a recording. The library stays silent when unsure, and a word said by itself is often too little to
     * go on, so short blank recordings get two more tries, as in engine.js: trimmed, then said three times over, which
     * only counts when all three agree.
     */
    static JSONArray words(Context c, String lang, String names, float[] pcm) throws IOException, JSONException {
        prepare(c, lang);
        JSONArray words = recognize(lang, names, pcm);
        float[] part = Sound.speech(pcm);
        if (words.length() > 0 || part.length == 0 || part.length > 2.5 * RATE) return words;
        int n = part.length, pad = 1600;
        float[] once = new float[n + 2 * pad];
        System.arraycopy(part, 0, once, pad, n);
        JSONArray again = recognize(lang, names, once);
        if (again.length() == 0) {
            float peak = 0;
            for (float v : part) peak = Math.max(peak, Math.abs(v));
            float[] thrice = new float[3 * n + 10 * pad];
            for (int k = 0; k < 3; k++) for (int i = 0; i < n; i++) thrice[5 * pad + k * n + i] = part[i] * 0.25f / peak;
            JSONArray got = recognize(lang, names, thrice);
            int k = got.length() / 3;
            if (k > 0 && got.length() == 3 * k && key(got, 0, k).equals(key(got, k, k)) && key(got, 0, k).equals(key(got, 2 * k, k))) {
                for (int i = 0; i < k; i++) again.put(got.get(i));
            }
        }
        for (int i = 0; i < again.length(); i++) again.getJSONObject(i).put("untimed", true);
        return again;
    }
    private static String key(JSONArray a, int from, int n) throws JSONException {
        StringBuilder s = new StringBuilder();
        for (int i = from; i < from + n; i++) s.append(((JSONObject) a.get(i)).getString("text").toLowerCase().replaceAll("[^\\p{L}\\p{N}]", "")).append(' ');
        return s.toString();
    }
}
