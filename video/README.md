# Demo videos

Three cuts are built from one timeline (`timeline.json`):

| Format | Output | Size | Notes |
|---|---|---|---|
| YouTube long-form | `out/youtube.mp4` + `out/youtube.srt` | 1920×1080 | full UI footage, presenter picture-in-picture, upload the .srt as captions |
| Shorts / Reels | `out/shorts.mp4` | 1080×1920 | 3D view, big burned-in captions, presenter card |
| LinkedIn | `out/linkedin.mp4` | 1080×1350 | 4:5 feed video, burned-in captions (LinkedIn autoplays muted) |

## Add your own voice

1. Read the script for the cut you want: [`scripts/youtube.md`](scripts/youtube.md), [`scripts/shorts.md`](scripts/shorts.md), [`scripts/linkedin.md`](scripts/linkedin.md).
2. Record one take per scene and save it as `voice/<format>/<scene-id>.m4a` (wav/mp3 also fine), e.g. `voice/shorts/01-hook.m4a`.
3. Render:

   ```powershell
   node video/render.mjs shorts
   ```

Every scene stretches or shrinks to the length of your take, the presenter's mouth is lip-synced to your voice's loudness, and captions are re-timed. Scenes you haven't recorded yet use the placeholder voice (if you made one with `--tts`) or stay silent.

If the mouth flaps on background noise or barely moves, adjust `MOUTH_DB` at the top of `render.mjs`.

## Change the words

Edit `text` in `timeline.json`, then `node video/render.mjs scripts` to refresh the markdown scripts.

## Re-record the screen footage

Needed only after UI changes. Start the app (`npm run dev`), install `puppeteer-core` once (`npm i -D puppeteer-core`), then:

```powershell
node video/record.cjs landscape
```

```powershell
node video/record.cjs portrait
```

The recorder signs in with a local-only demo account and clicks through the builder in headless Chrome.
