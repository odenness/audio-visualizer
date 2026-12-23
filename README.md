<div align="center">

<img src="docs/images/hero.webp" width="960" alt="Audio Visualizer. Drop in a song. Get a music video. The title sits over seven moving visuals.">

### Turn any song into an MP4 for YouTube, Shorts, TikTok or Instagram.

**Free. No sign-up. Your music and pictures never leave your computer.**

[![Open the app](https://img.shields.io/badge/Open_the_app-ff006e?style=for-the-badge)](https://odenness.github.io/audio-visualizer/)

[![Tests](https://github.com/odenness/audio-visualizer/actions/workflows/pages.yml/badge.svg)](https://github.com/odenness/audio-visualizer/actions/workflows/pages.yml)
![Export up to 4K at 60 fps](https://img.shields.io/badge/export-up_to_4K_60_fps-00b8c4)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![WebGL 2](https://img.shields.io/badge/WebGL-2-990000?logo=webgl&logoColor=white)

</div>

## Seven looks, all driven by your song

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/images/nebula.webp" width="400" alt="Glowing green and violet clouds swirling"><br><b>Nebula</b><br>Clouds of colour that swell with the music</td>
    <td align="center" width="50%"><img src="docs/images/tunnel.webp" width="400" alt="Flying down a tunnel of lit blue panels"><br><b>Tunnel</b><br>Fly through panels lit by the song</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/terrain.webp" width="400" alt="Pink and orange ridge lines scrolling to the horizon"><br><b>Terrain</b><br>The last few moments of sound as a landscape</td>
    <td align="center"><img src="docs/images/particles.webp" width="400" alt="Rainbow dots streaming outwards"><br><b>Particles</b><br>A star field that surges with the track</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/mirror.webp" width="400" alt="Rounded bars mirrored above and below a centre line"><br><b>Mirror bars</b><br>Bass on the left, treble on the right</td>
    <td align="center"><img src="docs/images/radial.webp" width="400" alt="Bars radiating from a ring"><br><b>Radial</b><br>The whole spectrum wrapped around a ring</td>
  </tr>
  <tr>
    <td align="center" colspan="2"><img src="docs/images/waveform.webp" width="400" alt="A glowing line tracing the sound wave"><br><b>Waveform</b><br>The actual shape of the sound</td>
  </tr>
</table>

Every clip here was drawn by the app from its built-in demo tune. Each look works with every colour scheme.

## Make a video in three steps

1. **Drop in a song.** MP3, WAV, M4A, OGG and FLAC work, up to 30 minutes.
2. **Make it yours.** Pick a look and colours, then add a background picture, title and artist.
3. **Select Export MP4.** Choose the shape, resolution and frame rate first.

![The app showing the Terrain look, with playback below and controls for look, colour and text on the right](docs/images/app.webp)

## Why the exports look so clean

- **Exact resolution.** Choose 720p, 1080p or 4K, at 30 or 60 fps.
- **No dropped frames.** Each frame is drawn and encoded in turn, not recorded from the screen.
- **What you preview is what you get.** The preview and the export share the same drawing code.
- **Ready for each platform.** Export in 16:9, 9:16, 1:1, 4:3, 21:9 or a custom size.
- **Colours from your artwork.** Match the visuals to your background picture.

## Good to know

**Browser support.** Use Chrome or Edge to export. The preview works in any browser with WebGL 2. If a browser can't create MP4 files, the page says so.

**Shortcuts.** <kbd>Space</kbd> plays and pauses, <kbd>←</kbd> and <kbd>→</kbd> skip 5 seconds, and <kbd>H</kbd> hides the controls.

**Flashing.** Beat flashes are limited to three a second, and **Reduce flashing** softens them further. This is a precaution, not a certified photosensitivity test.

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
