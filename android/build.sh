#!/bin/bash
# Builds the Android app. Needs ANDROID_HOME (SDK 35, NDK), Rust with the Android targets, a TinyASR checkout with
# ../vendor/confidence.patch applied (TINYASR), and its models (MODELS: *.tzf.gz and silero_vad.onnx.gz).
# LANGS picks the voice models to include; ABIS the processors.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?}" "${TINYASR:?}" "${MODELS:?}"
NDK=$(ls -d "$ANDROID_HOME"/ndk/* | tail -1); BIN=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin
rm -rf libs models; mkdir -p models
one() { # ABI, Rust target, clang target
  local cc=$BIN/$3-clang env=${2//-/_}
  export "CC_$env=$cc" "CARGO_TARGET_${env^^}_LINKER=$cc"
  RUSTFLAGS="--remap-path-prefix=$TINYASR=tinyasr --remap-path-prefix=$HOME=home" cargo build -q --manifest-path "$TINYASR/Cargo.toml" --release --features c-api --target "$2"
  mkdir -p "libs/$1"
  "$cc" -O2 -Wall -shared -fPIC -s -Wl,-z,max-page-size=16384 -Wl,--exclude-libs,ALL -I "$TINYASR/include" native/speech.c "$TINYASR/target/$2/release/libtinyasr.a" -lm -ldl -llog -o "libs/$1/libspeech.so"
}
for abi in ${ABIS:-arm64-v8a armeabi-v7a}; do
  case $abi in
    arm64-v8a) one $abi aarch64-linux-android aarch64-linux-android26 ;;
    armeabi-v7a) one $abi thumbv7neon-linux-androideabi armv7a-linux-androideabi26 ;;
    x86_64) one $abi x86_64-linux-android x86_64-linux-android26 ;;
  esac
done
cp "$MODELS/silero_vad.onnx.gz" models/vad.bin
for l in ${LANGS:-en}; do case $l in en) f=en-es-it-pt ;; *) f=$l ;; esac; cp "$MODELS/$f.tzf.gz" "models/$l.bin"; done
gradle --no-daemon -q "${@:-assembleRelease}"
