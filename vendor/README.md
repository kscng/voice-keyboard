# TinyASR, modified

WebAssembly builds of [TinyASR](https://github.com/dkaraush/tinyasr) at commit `c2e03f26442ab2e4b9e14c3919a85eede2f86d84`, with `confidence.patch` applied. License: Apache-2.0, in `LICENSE-tinyasr`.

The patch adds `toks` to every word in the JSON: one `[offset, time, P, sure]` per piece. `P` is the raw probability. `sure` leaves out rivals that don't make the word unsure: "nothing yet", punctuation, other capitals or spacing, and shorter pieces of the same text.

The first word of each stretch also gets `alts`: other readings of unsure places, each `[letters before the change, letters it replaces, new text, probability against the best reading]`.

To rebuild, apply the patch in a TinyASR checkout, run its `web/build.sh`, and copy the four `web/*.wasm` files here.
