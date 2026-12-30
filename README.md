# Voice keyboard prototype

A test page for one idea: you talk, your words land in the text box, and the keyboard turns into those words so you can touch one and say the fix. English, Korean and Cantonese, recognized on the device by [TinyASR](https://github.com/dkaraush/tinyasr).

Run it from this folder, then open `http://localhost:8123/`:

```bash
python3 -m http.server 8123
```

A phone needs an `https` address, because browsers block the microphone otherwise.

- Hold the button to talk, or tap it to keep listening until you tap again.
- Tap a word, or slide across several, then hold the button and say the replacement.
- "Scratch that" removes the last sentence (Korean "방금 거 지워 줘", Cantonese "刪除上一句").
- **Test log** shows what was heard, what was changed and how long it took. It stays in the browser.

Models (32 to 40 MB each) download from Hugging Face on first use and are then kept for offline use.

| File | What it does |
|---|---|
| `text.js` | Words to keys, cleanup, commands, replacing. No browser code; tested by `node --test test/text.test.mjs` |
| `mic.js` | Microphone and playback |
| `engine.js`, `helper.js` | TinyASR in a worker, on several cores where the browser allows it |
| `app.js` | The keyboard and the pretend chat |
| `sw.js` | Offline use, and the headers that allow several cores |

## Confidence

Each word key shows how sure the recognizer is. A dashed key is worth checking; a pink one is probably wrong. The number is the model's own estimate, not a promise. Measured on [FLEURS](https://huggingface.co/datasets/google/fleurs) test sentences without digits:

| | Words marked | Wrong words that get marked | Marked words that are wrong |
|---|---|---|---|
| English | 8% | 61% | 46% |
| Korean | 9% | 52% | 27% |
| Cantonese | 19% | 60% | 44% |

`vendor/` holds TinyASR (Apache-2.0), changed to report these numbers: see `vendor/README.md`.
