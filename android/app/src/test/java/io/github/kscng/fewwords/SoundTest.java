package io.github.kscng.fewwords;

import static org.junit.Assert.*;
import org.junit.Test;

public class SoundTest {
    private static float[] sound(float... levels) { // tenths of a second at each level
        float[] out = new float[levels.length * 1600];
        for (int i = 0; i < out.length; i++) out[i] = levels[i / 1600] * (float) Math.sin(i * 0.2);
        return out;
    }
    private static int endsAfter(Sound.Quiet q, float[] pcm) { // tenths of a second, or -1
        float[] part = new float[1600];
        for (int i = 0; i + 1600 <= pcm.length; i += 1600) { System.arraycopy(pcm, i, part, 0, 1600); if (q.done(part, 1600)) return i / 1600 + 1; }
        return -1;
    }
    private static float[] talk(int quiet, int speech, int pause, int more, int after) {
        float[] l = new float[quiet + speech + pause + more + after];
        java.util.Arrays.fill(l, 0.001f);
        java.util.Arrays.fill(l, quiet, quiet + speech, 0.2f);
        java.util.Arrays.fill(l, quiet + speech + pause, quiet + speech + pause + more, 0.2f);
        return sound(l);
    }
    @Test public void waitsThroughAPauseThenEnds() {
        assertEquals(5 + 5 + 30 + 5 + 40, endsAfter(new Sound.Quiet(4), talk(5, 5, 30, 5, 60)), 1);
    }
    @Test public void noticesAShortPauseLongBeforeTheEnd() {
        Sound.Quiet q = new Sound.Quiet(4);
        float[] pcm = talk(5, 5, 10, 5, 30), part = new float[1600];
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < pcm.length; i += 1600) { System.arraycopy(pcm, i, part, 0, 1600); q.done(part, 1600); s.append(q.speaking() ? 's' : q.paused() ? 'p' : '.'); }
        assertTrue(s.toString(), s.toString().matches("\\.{5}s{5}\\.{5,6}p{4,5}s{5}\\.{5,6}p+"));
    }
    @Test public void givesTimeToStart() {
        assertEquals(-1, endsAfter(new Sound.Quiet(2), talk(200, 0, 0, 0, 0)));
        assertEquals(250, endsAfter(new Sound.Quiet(2), talk(300, 0, 0, 0, 0)), 1);
    }
    @Test public void keepsOnlySpeech() {
        assertEquals(0, Sound.speech(sound(0, 0, 0)).length);
        assertEquals(1.0, Sound.speech(talk(20, 5, 0, 0, 20)).length / 16000.0, 0.06);
    }
}
