package io.github.kscng.fewwords;

import java.util.Arrays;

/** What can be told from loudness alone. The same rules as engine.js and few-words/search.js. */
final class Sound {
    private Sound() {}

    /** The part with speech in it, with about 0.25 s kept each side; empty if there is none. */
    static float[] speech(float[] pcm) {
        final int frame = 320, gap = 13, n = pcm.length / frame;
        float[] level = new float[n];
        float peak = 0, top = 0;
        for (int i = 0; i < n; i++) {
            float sum = 0;
            for (int j = i * frame; j < (i + 1) * frame; j++) { sum += pcm[j] * pcm[j]; peak = Math.max(peak, Math.abs(pcm[j])); }
            level[i] = (float) Math.sqrt(sum / frame);
            top = Math.max(top, level[i]);
        }
        if (peak < 0.003f) return new float[0];
        int from = 0, to = n - 1;
        while (from < n && level[from] <= top * 0.08f) from++;
        while (to > from && level[to] <= top * 0.08f) to--;
        return Arrays.copyOfRange(pcm, Math.max(0, from - gap) * frame, Math.min(n, to + 1 + gap) * frame);
    }

    /** Ends a recording once speech has been followed by `pause` seconds of quiet. */
    static final class Quiet {
        private final float pause;
        private float floor = 0.02f, quiet, all;
        private boolean spoke;
        Quiet(float pause) { this.pause = pause; }
        boolean speaking() { return spoke && quiet == 0; }
        /** A pause between words: long enough to be worth working out what was said. */
        boolean paused() { return spoke && quiet >= 0.6f; }
        boolean done(float[] a, int n) {
            float sum = 0;
            for (int i = 0; i < n; i++) sum += a[i] * a[i];
            float level = (float) Math.sqrt(sum / n), t = n / 16000f;
            all += t;
            floor = level < floor ? level : floor + (level - floor) * t * 0.05f;
            if (level > Math.max(0.008f, floor * 3)) { spoke = true; quiet = 0; } else quiet += t;
            return spoke ? quiet >= pause : all >= 25;
        }
    }
}
