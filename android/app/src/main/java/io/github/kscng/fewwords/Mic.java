package io.github.kscng.fewwords;

import android.annotation.SuppressLint;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import java.util.Arrays;

/** One recording: runs until stop(), a long enough quiet, or a minute. */
final class Mic extends Thread {
    interface Done { void done(float[] pcm); }
    private final AudioRecord rec;
    private final Sound.Quiet quiet;
    private final Done done;
    private volatile boolean stop, cancel;

    @SuppressLint("MissingPermission") // checked by the caller
    Mic(float pause, Done done) {
        super("mic");
        this.quiet = new Sound.Quiet(pause);
        this.done = done;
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
        while (!stop && n < Speech.RATE * 60) {
            int k = rec.read(in, 0, in.length);
            if (k <= 0) break;
            for (int i = 0; i < k; i++) f[i] = in[i] / 32768f;
            if (n + k > all.length) all = Arrays.copyOf(all, all.length * 2);
            System.arraycopy(f, 0, all, n, k);
            n += k;
            if (quiet.done(f, k)) break;
        }
        rec.release();
        if (!cancel) done.done(Arrays.copyOf(all, n));
    }
}
