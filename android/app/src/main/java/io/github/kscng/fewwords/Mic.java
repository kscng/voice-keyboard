package io.github.kscng.fewwords;

import android.annotation.SuppressLint;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import java.util.Arrays;

/** One recording: runs until stop(), a long enough quiet, or a minute. */
final class Mic extends Thread {
    /** Called on this thread. */
    interface Heard {
        void pause(float[] pcm);                 // a short pause: what was said so far
        void more();                             // speech went on after that
        void done(float[] pcm, boolean worked);  // the end; worked: nothing was said since the last pause
    }
    private final AudioRecord rec;
    private final Sound.Quiet quiet;
    private final Heard heard;
    private volatile boolean stop, cancel;

    @SuppressLint("MissingPermission") // checked by the caller
    Mic(float pause, Heard heard) {
        super("mic");
        this.quiet = new Sound.Quiet(pause);
        this.heard = heard;
        int min = AudioRecord.getMinBufferSize(Speech.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, Speech.RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, Speech.RATE));
        if (rec.getState() != AudioRecord.STATE_INITIALIZED) { rec.release(); throw new IllegalStateException("The microphone is busy"); }
        try { rec.startRecording(); } catch (RuntimeException e) { rec.release(); throw e; }
        if (rec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { rec.release(); throw new IllegalStateException("The microphone is busy"); }
    }
    void finish() { stop = true; }
    void cancel() { cancel = stop = true; }

    @Override public void run() {
        short[] in = new short[1600];
        float[] f = new float[1600], all = new float[Speech.RATE * 10];
        int n = 0;
        boolean worked = false;
        while (!stop && n < Speech.RATE * 60) {
            int k = rec.read(in, 0, in.length);
            if (k <= 0) break;
            for (int i = 0; i < k; i++) f[i] = in[i] / 32768f;
            if (n + k > all.length) all = Arrays.copyOf(all, all.length * 2);
            System.arraycopy(f, 0, all, n, k);
            n += k;
            boolean end = quiet.done(f, k);
            if (worked && quiet.speaking()) { worked = false; heard.more(); }
            else if (!worked && quiet.paused()) { worked = true; if (!cancel) heard.pause(Arrays.copyOf(all, n)); }
            if (end) break;
        }
        rec.release();
        if (!cancel) heard.done(Arrays.copyOf(all, n), worked);
    }
}
