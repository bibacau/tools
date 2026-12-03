# Tools 1.5.0 — rebrand and interface review

Tools is the new name of the existing Personal OS Next app. It keeps Android package `com.bibacau.personalos.next`, the pinned release certificate, all database and preference identifiers, the encrypted Notes key aliases and backup format. Existing Next installations should install this APK as an update without uninstalling. The separate original Personal OS 1.1.0 download is untouched.

## Changes

- New forest-green toolbox icon, developed from a generated concept into an editable SVG. Includes normal, round, adaptive, monochrome and PWA maskable assets; reproducible icon compiler in `scripts/build-brand-icons.mjs`.
- Updated app, launcher, PWA, browser title, install prompt, download website and notification branding to Tools. Internal plugin/class and storage names remain unchanged for compatibility.
- Search-first home screen with real Notes, Whiteboard, Automation and Web Shortcut quick actions; a compact website prompt replaces the empty pinned-websites card. Saved home-pinned links still appear automatically.
- Home / Tools / Automation / Web bottom navigation on phones, with active state and safe-area spacing. Desktop sidebar and section navigation remain. All existing themes and tool functions remain available.
- `tools.apk` is the primary download; `personal-os-next.apk` stays byte-identical as an old-link compatibility alias.

## Review and verification

The repeatable browser audit captures every route plus populated tool states at desktop 1440×1000 and mobile 390×844, using isolated browser storage and synthetic records. Screenshots and measurements are published in the [review gallery](https://bibacau.github.io/tools/theme-review/). The five earlier theme concepts remain as references and are explicitly labelled as predating this rename. The current icon concept is in [branding sources](branding/README.md).

Verified results: **44 unit tests, 27 Playwright browser tests, ESLint, TypeScript/Vite production build, standalone Android web build, native-boundary mobile Chromium harness, and signed Android release build all passed**. New browser coverage checks the brand/manifest, functioning quick actions, mobile navigation positioning and Notes relock/persistence. The audit recorded **79 screenshot states across 26 routes with no horizontal overflow, broken images, runtime exceptions or flagged text contrast**; all 14 overview sheets and the dashboard screenshots were visually inspected.

The packaged APK was verified as **Tools 1.5.0, versionCode 7**, package `com.bibacau.personalos.next`, non-debuggable, signed by the pinned certificate `d8e07e29e5043abb742dc517ba0933550d9ce3d39ed0640bfb44954309fec211`. Canonical and compatibility APKs match the release SHA-256 in `downloads/release.json`. Both original 1.1.0 APK paths remain byte-for-byte unchanged. Icon dimensions and the PWA maskable icon offline precache were verified. Browser measurements do not replace accessibility testing with assistive technology or physical Android testing. Native biometric hardware, background services, Android themed-icon rendering and installation over a real device's existing copy remain unverified in this cloud environment.
