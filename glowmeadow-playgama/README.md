# Glowmeadow for Playgama

Builds the web game in `../glowmeadow` for [Playgama](https://playgama.com) with the
[Playgama Bridge SDK](https://wiki.playgama.com/playgama/bridge-sdk/getting-started.md) (2.5.3, bundled from npm).

```bash
npm install
npm run build        # dist/glowmeadow-playgama.zip (index.html at the root)
```

What the build does:
- `playgama-bridge.js` is the first script in `<head>`; `bridge.initialize()` finishes and the save
  is read with `bridge.storage.get` before `engine.js` and `game.js` load (Playgama's required startup order).
- Fonts and the SDK ship inside the zip: qualification blocks every external request.
- `playgama-bridge-config.json` declares one interstitial placement, `level_completed`.

What `game.js` does when it runs with the Bridge (it is unchanged on the web page and in the Android app):
- saves through `bridge.storage` (batched), never localStorage;
- mutes for `isAudioEnabled` / `AUDIO_STATE_CHANGED`, pauses the clock and sound for `PAUSE_STATE_CHANGED`;
- sends `game_ready`, `level_started`, `level_completed`;
- shows an interstitial after a win, from level 4 on (not in the tutorial or first levels);
- ignores Esc (Playgama reserves it for leaving full screen).
