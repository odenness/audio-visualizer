# Audio Visualizer

Turn a song into an MP4 visual for YouTube, Shorts, TikTok or Instagram. It runs entirely in your browser, and your music and pictures are never uploaded.

## Use it

1. Choose a song, or drop one onto the page. MP3, WAV, M4A, OGG and FLAC work, up to 30 minutes.
2. Pick a look and colours. Add a background picture, title and artist if you like.
3. Choose the shape, resolution and frame rate, then select **Export MP4**.

Export draws each frame in turn instead of recording the screen, so it doesn't drop frames and the resolution is exact.

**Browser support.** Use Chrome or Edge to export. The preview works in any browser with WebGL 2. If a browser can't create MP4 files, the page says so.

**Shortcuts.** Space plays and pauses, the left and right arrows skip 5 seconds, and H hides the controls.

**Flashing.** Beat flashes are limited to three a second, and **Reduce flashing** softens them further. This is a precaution, not a certified photosensitivity test.

## Looks

Mirror bars, Radial, Waveform, Particles, Nebula, Tunnel and Terrain. All of them work with every colour scheme.

## Develop

Needs Node 22.12 or later, and Google Chrome for the browser tests.

```sh
npm install
npm run dev            # local site with live reload
npm test               # audio analysis and settings
npm run test:browser   # drawing, interface and real MP4 exports
npm run build          # type-check, then build to dist/
```

| Folder | Purpose |
| --- | --- |
| `src/audio` | Decoding, playback, frequency bands and beat detection |
| `src/render` | WebGL 2 drawing, with one file per look in `modes/` |
| `src/export` | The worker that draws and encodes the MP4 |
| `src/ui` | Controls, export panel and styles |

The whole song is analysed first. After that, any frame can be drawn from its time alone, which is why the export matches the preview. To add a look, create a file in `src/render/modes/`, then list it in `modes/index.ts` and in `MODES` in `src/settings.ts`.

## Deploy

Pushing to `main` runs the tests and publishes to GitHub Pages. In the repository settings, the Pages source must be **GitHub Actions**. The site has to be built first, so publishing straight from the branch won't work.

MP4 files are written with [Mediabunny](https://mediabunny.dev) (MPL-2.0).
