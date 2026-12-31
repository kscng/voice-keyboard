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

## Few Words

[Few Words](https://kscng.github.io/voice-keyboard/few-words/) uses the same recognizer for people who find a keyboard too much: tap, say a few words, pick what you meant. Its code is in `few-words/`; tests: `node --test test/search.test.mjs`.


### As an Android keyboard

`android/` is the same thing as a keyboard, so it works inside other apps: tap a search box, tap Talk, tap a choice, and
the words go into that box. It has no internet permission. The keyboard is as tall as Android's standard one. Its pages
share `text.js` and `few-words/` with the web version; Java does the recording, the recognition (TinyASR through
`native/speech.c`) and the typing. `android/build.sh` builds it and says what it needs.

## Confidence

Each word key shows how sure the recognizer is. A dashed key is worth checking; a pink one is probably wrong. The number is the model's own estimate, not a promise. Measured on [FLEURS](https://huggingface.co/datasets/google/fleurs) test sentences without digits:

| | Words marked | Wrong words that get marked | Marked words that are wrong |
|---|---|---|---|
| English | 8% | 61% | 46% |
| Korean | 9% | 52% | 27% |
| Cantonese | 19% | 60% | 44% |

## Other readings

Tap one word to see up to four other things it may have heard, and tap one to swap it in. At each unsure spot the recognizer goes back, takes a rival instead, and listens on until it is back on the original text, so a reading fits its sentence and may change a neighbouring word too. On the same sentences:

| | Marked wrong words with the right one offered | Offered first |
|---|---|---|
| English | 56% of 68 | 35% |
| Korean | 59% of 17 | 47% |
| Cantonese | 73% of 92 | 48% |

`vendor/` holds TinyASR (Apache-2.0), changed to report these numbers and readings: see `vendor/README.md`.
