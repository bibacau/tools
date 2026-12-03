# Tools brand

The app is named **Tools**. The toolbox icon was developed from the ChatGPT-generated study in `tools-icon-concept.png`, then implemented as a scalable SVG and Android vectors for sharp, reproducible platform assets.

`public/icon.svg` is the vector source. `node scripts/build-brand-icons.mjs` compiles the PWA, maskable, website and correctly sized Android density PNGs from it using Chromium's SVG renderer. Adaptive Android icons use a separate background, safe-zone foreground and monochrome silhouette.

The Android application ID, release signing key, IndexedDB database name, backup format markers, Keystore aliases and other internal compatibility identifiers remain unchanged. Existing Next installations update in place. `tools.apk` is the new download name; `personal-os-next.apk` remains a working compatibility link to the same APK. The original separate Personal OS APK stays unchanged.
