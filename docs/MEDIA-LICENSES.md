# Local audio engine notices

- `@ffmpeg/ffmpeg` 0.12.15 — MIT. Source/license: https://github.com/ffmpegwasm/ffmpeg.wasm/tree/main/packages/ffmpeg
- `@ffmpeg/core` 0.12.10, single-thread WebAssembly — GPL-2.0-or-later (npm package license). This project distributes it under GPLv3-compatible terms with the AGPLv3 application. Upstream core bundles additional codec libraries including FFmpeg and LAME; their license notices and corresponding build sources are available in the upstream project.
- Core release and downloadable build sources: https://github.com/ffmpegwasm/ffmpeg.wasm/releases/tag/%40ffmpeg%2Fcore%400.12.10
- Full upstream build system, Dockerfiles and dependency source references: https://github.com/ffmpegwasm/ffmpeg.wasm
- FFmpeg source and licensing: https://ffmpeg.org/download.html and https://ffmpeg.org/legal.html
- LAME source: https://lame.sourceforge.io/
- GPLv3 text: https://www.gnu.org/licenses/gpl-3.0.html

The application source, pinned npm lockfile and Vite asset-emission code are in https://github.com/bibacau/tools. `npm ci && npm run build` copies unmodified npm core files into `media-engine/`; `npm run android:sync` bundles the same files in the APK. Conversion uses the core's existing libmp3lame encoder; no server, paid conversion service or FFmpegKit binary is included.

Existing background-removal model/library licenses and limitations remain documented in README.md. The original Pocket Post snail SVG is part of this repository under its AGPL-3.0 license.
