// TinyASR for Java. Text crosses as UTF-8 bytes: Java's own string functions use a different encoding.
#define _GNU_SOURCE
#include <jni.h>
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "tinyasr.h"

static int number(const char *what, int cpu) {
    char path[96];
    int v = 0;
    snprintf(path, sizeof path, "/sys/devices/system/cpu/cpu%d/%s", cpu, what);
    FILE *f = fopen(path, "r");
    if (!f) return -1;
    if (fscanf(f, "%d", &v) != 1) v = -1;
    fclose(f);
    return v;
}
// The calling thread keeps to the fastest cores, as tinyasr.h advises. Older tablets don't tell a core's capacity, so
// its top speed is used there. Returns how many threads to use.
static int pin_to_big_cores(void) {
    int n = (int)sysconf(_SC_NPROCESSORS_CONF), big = 0, max = 0, cap[64];
    if (n > 64) n = 64;
    const char *what = number("cpu_capacity", 0) > 0 ? "cpu_capacity" : "cpufreq/cpuinfo_max_freq";
    for (int i = 0; i < n; i++) if ((cap[i] = number(what, i)) > max) max = cap[i];
    if (max <= 0) return n >= 4 ? 2 : 1;
    cpu_set_t set;
    CPU_ZERO(&set);
    for (int i = 0; i < n; i++) if (cap[i] * 10LL >= max * 9LL) { CPU_SET(i, &set); big++; }
    sched_setaffinity(0, sizeof set, &set);
    return big > 4 ? 4 : big;
}

static jbyteArray bytes(JNIEnv *env, const char *s, size_t n) {
    jbyteArray a = (*env)->NewByteArray(env, (jsize)n);
    if (a) (*env)->SetByteArrayRegion(env, a, 0, (jsize)n, (const jbyte *)s);
    return a;
}
static void fail(JNIEnv *env, const char *why) {
    (*env)->ThrowNew(env, (*env)->FindClass(env, "java/io/IOException"), why);
}

JNIEXPORT jlong JNICALL Java_io_github_kscng_fewwords_Speech_load(JNIEnv *env, jclass c, jstring model, jstring vad) {
    char err[512] = "";
    const char *m = (*env)->GetStringUTFChars(env, model, 0), *v = (*env)->GetStringUTFChars(env, vad, 0);
    tinyasr_models *p = tinyasr_load_file(m, v, err, sizeof err);
    (*env)->ReleaseStringUTFChars(env, model, m);
    (*env)->ReleaseStringUTFChars(env, vad, v);
    if (!p) fail(env, "Could not load the voice model");
    else tinyasr_set_threads(p, pin_to_big_cores());
    return (jlong)(intptr_t)p;
}
JNIEXPORT void JNICALL Java_io_github_kscng_fewwords_Speech_free(JNIEnv *env, jclass c, jlong p) {
    tinyasr_free((tinyasr_models *)(intptr_t)p);
}

// lang and names end in a zero byte. Returns a JSON array of the library's word arrays.
JNIEXPORT jbyteArray JNICALL Java_io_github_kscng_fewwords_Speech_run(JNIEnv *env, jclass c, jlong p, jbyteArray lang, jbyteArray names, jfloatArray pcm) {
    char err[512] = "";
    jbyte *l = (*env)->GetByteArrayElements(env, lang, 0), *w = (*env)->GetByteArrayElements(env, names, 0);
    tinyasr_file *f = tinyasr_file_new((tinyasr_models *)(intptr_t)p, (char *)l, 4, err, sizeof err);
    if (f && w[0]) tinyasr_file_set_context(f, (char *)w, 0, 0, 0);
    (*env)->ReleaseByteArrayElements(env, lang, l, JNI_ABORT);
    (*env)->ReleaseByteArrayElements(env, names, w, JNI_ABORT);
    if (!f) { fail(env, "Could not start recognition"); return 0; }
    jfloat *a = (*env)->GetFloatArrayElements(env, pcm, 0);
    tinyasr_file_push(f, a, (size_t)(*env)->GetArrayLength(env, pcm));
    (*env)->ReleaseFloatArrayElements(env, pcm, a, JNI_ABORT);
    tinyasr_file_finish(f);
    size_t n = 1;
    char *out = malloc(2);
    out[0] = '[';
    for (const char *s; (s = tinyasr_file_next(f));) {
        size_t k = strlen(s);
        out = realloc(out, n + k + 2);
        if (n > 1) out[n++] = ',';
        memcpy(out + n, s, k);
        n += k;
    }
    out[n++] = ']';
    tinyasr_file_free(f);
    jbyteArray r = bytes(env, out, n);
    free(out);
    return r;
}
