# Sunday Picnic implementation and visual review

Personal OS Next **1.4.0 / versionCode 6**. Existing `com.bibacau.personalos.next` application ID and pinned Next signing certificate are retained.

The request was to generate five images, turn them into a theme for every page, apply it, and personally inspect screenshots and working behavior. All five references were generated, and the real interactive app uses the new shared theme. Notes, record IDs, favorites, projects, automations and saved websites are preserved.

## Theme and saved preferences

- Sunday Picnic is the new applied look: buttercream paper, forest ink, sage/coral/cornflower accents, subtle gingham and a generated transparent picnic illustration.
- All 18 tools and the seven main views use the shared stylesheet. The public guest race also receives the theme without opening private records.
- Existing Dark, Light, System, Cozy forest and Pocket Post choices remain. Explicit theme choices made after this rollout persist normally. The prior saved theme is not mutated merely by viewing the new theme; subsequent preference writes retain `previousTheme` and a rollout marker alongside the existing fields.
- Fixed-palette themes display their actual accent in Settings and explain that custom accent overrides apply to Dark/Light/System. Previously saved custom accent values are retained.
- Canvas drawing content, image transparency and sandboxed user HTML retain their own colors. The surrounding editors and controls are themed. New code-editor sessions use a light default for light palettes, while the editor's Dark/Light control remains functional.
- The generated art is local and PWA-cached; no hosted fonts, image service or new runtime dependency is required. Reference mockups are not bundled in the APK.

## What visual review found and fixed

1. Catalog category text and keyboard hints were too faint on cream. Their colors/backgrounds now meet the sampled contrast checks.
2. Main tabs inherited a vertical sidebar layout. The new theme gives Tools / Automation / Web a real three-column tab row, including on phones.
3. Mobile search had no stable accessible name when its text was hidden. It now has a labelled search button and a tested dialog flow.
4. The code editor initially had a dark default and some low-contrast syntax colors on light paper. It now uses a coordinated light default and readable semantic syntax colors while preserving the Dark option.
5. Graph exports originally used a hard-coded dark background. The SVG and PNG export now use the current theme's graph palette, with darker default curves on cream.
6. Manual screenshot inspection caught clipped mobile graph controls despite an initially passing width comparison. The grid now uses explicit minimum sizing, the equation fields shrink correctly, and the audit compares against the **configured** viewport width rather than an auto-expanded mobile layout viewport. A regression check covers the graph controls at 390px.
7. The Web Shortcut's Unicode launch glyph was replaced with an existing Lucide SVG icon for reliable rendering.
8. Full-page editor captures are scrolled into the sandboxed preview before capture to ensure off-screen iframe contents are painted; the captured sample HTML is formatted using the tool's real formatter.

## Coverage and result

**26 app routes**, each captured on desktop (**1440 × 1000**) and mobile (**390 × 844**), plus populated states: **79 reviewed views** in total. Each has a full-page and a viewport PNG; overview sheets support checking consistency across all routes. All example notes, links and rules are synthetic, in an isolated browser profile and test database.

The final automated scan reports zero detected document overflow, off-viewport content, broken images, uncaught page errors or sampled text-contrast flags. I visually inspected all route overview sheets, representative full-page editors, and the corrected graph/settings/Web screens. The scan is not a complete WCAG audit or a physical-device performance certification.

[Open the published gallery](https://bibacau.github.io/tools/theme-review/) · [Raw measurements](../site/theme-review/report.json)

| Page | Desktop full page | Mobile full page | Review |
| --- | --- | --- | --- |
| Dashboard | [PNG](../site/theme-review/screenshots/desktop/dashboard.png) | [PNG](../site/theme-review/screenshots/mobile/dashboard.png) | Reviewed; no detected issues |
| All tools | [PNG](../site/theme-review/screenshots/desktop/all.png) | [PNG](../site/theme-review/screenshots/mobile/all.png) | Reviewed; no detected issues |
| Favorites | [PNG](../site/theme-review/screenshots/desktop/favorites.png) | [PNG](../site/theme-review/screenshots/mobile/favorites.png) | Reviewed; no detected issues |
| History & records | [PNG](../site/theme-review/screenshots/desktop/history.png) | [PNG](../site/theme-review/screenshots/mobile/history.png) | Reviewed; no detected issues |
| Settings | [PNG](../site/theme-review/screenshots/desktop/settings.png) | [PNG](../site/theme-review/screenshots/mobile/settings.png) | Reviewed; no detected issues |
| Automation | [PNG](../site/theme-review/screenshots/desktop/automation.png) | [PNG](../site/theme-review/screenshots/mobile/automation.png) | Reviewed; no detected issues |
| Web | [PNG](../site/theme-review/screenshots/desktop/web.png) | [PNG](../site/theme-review/screenshots/mobile/web.png) | Reviewed; no detected issues |
| Web Shortcut | [PNG](../site/theme-review/screenshots/desktop/web-shortcut.png) | [PNG](../site/theme-review/screenshots/mobile/web-shortcut.png) | Reviewed; no detected issues |
| MP4 to MP3 | [PNG](../site/theme-review/screenshots/desktop/mp4-mp3.png) | [PNG](../site/theme-review/screenshots/mobile/mp4-mp3.png) | Reviewed; no detected issues |
| Wi-Fi Speed Test | [PNG](../site/theme-review/screenshots/desktop/wifi-speed.png) | [PNG](../site/theme-review/screenshots/mobile/wifi-speed.png) | Reviewed; no detected issues |
| IP Explorer | [PNG](../site/theme-review/screenshots/desktop/ip.png) | [PNG](../site/theme-review/screenshots/mobile/ip.png) | Reviewed; no detected issues |
| Whiteboard | [PNG](../site/theme-review/screenshots/desktop/whiteboard.png) | [PNG](../site/theme-review/screenshots/mobile/whiteboard.png) | Reviewed; no detected issues |
| HTML/CSS Playground | [PNG](../site/theme-review/screenshots/desktop/playground.png) | [PNG](../site/theme-review/screenshots/mobile/playground.png) | Reviewed; no detected issues |
| Image Format Converter | [PNG](../site/theme-review/screenshots/desktop/image-converter.png) | [PNG](../site/theme-review/screenshots/mobile/image-converter.png) | Reviewed; no detected issues |
| Background Remover | [PNG](../site/theme-review/screenshots/desktop/background-remover.png) | [PNG](../site/theme-review/screenshots/mobile/background-remover.png) | Reviewed; no detected issues |
| URL Cleaner | [PNG](../site/theme-review/screenshots/desktop/url-cleaner.png) | [PNG](../site/theme-review/screenshots/mobile/url-cleaner.png) | Reviewed; no detected issues |
| Notes | [PNG](../site/theme-review/screenshots/desktop/notes.png) | [PNG](../site/theme-review/screenshots/mobile/notes.png) | Reviewed; no detected issues |
| QR Generator | [PNG](../site/theme-review/screenshots/desktop/qr.png) | [PNG](../site/theme-review/screenshots/mobile/qr.png) | Reviewed; no detected issues |
| Unit Converter | [PNG](../site/theme-review/screenshots/desktop/units.png) | [PNG](../site/theme-review/screenshots/mobile/units.png) | Reviewed; no detected issues |
| Graph Plotter | [PNG](../site/theme-review/screenshots/desktop/graph.png) | [PNG](../site/theme-review/screenshots/mobile/graph.png) | Reviewed; no detected issues |
| Lucky Wheel | [PNG](../site/theme-review/screenshots/desktop/wheel.png) | [PNG](../site/theme-review/screenshots/mobile/wheel.png) | Reviewed; no detected issues |
| Reaction Time | [PNG](../site/theme-review/screenshots/desktop/reaction.png) | [PNG](../site/theme-review/screenshots/mobile/reaction.png) | Reviewed; no detected issues |
| CPS Test | [PNG](../site/theme-review/screenshots/desktop/cps.png) | [PNG](../site/theme-review/screenshots/mobile/cps.png) | Reviewed; no detected issues |
| Typing Test | [PNG](../site/theme-review/screenshots/desktop/wpm.png) | [PNG](../site/theme-review/screenshots/mobile/wpm.png) | Reviewed; no detected issues |
| Speech to Text | [PNG](../site/theme-review/screenshots/desktop/speech.png) | [PNG](../site/theme-review/screenshots/mobile/speech.png) | Reviewed; no detected issues |
| Guest typing race | [PNG](../site/theme-review/screenshots/desktop/race.png) | [PNG](../site/theme-review/screenshots/mobile/race.png) | Reviewed; no detected issues |

Additional reviewed states: Automation editor and saved rules; unlocked Notes with synthetic content; Whiteboard shapes/controls; formatted CodeMirror editor and live sandbox preview; an editable wheel; saved Web Shortcuts and Web tiles; cleaned URL output; converted images with transparency; an actual MP3 result; local IP facts; desktop/mobile search palettes; and the mobile navigation drawer.

## Working-function verification

- **44 unit tests** pass, including theme rollout/preference preservation and the existing URL, image/conversion, encryption, utility and race logic.
- **25 Playwright scenarios** pass, including every existing regression scenario plus theme switching/persistence, accessible mobile navigation/search, themed graph PNG pixels and phone-width graph controls. Existing real conversion/download, offline reload, encrypted note migration/conflicts, whiteboard exports, sandbox isolation and LAN race checks remain intact.
- ESLint, TypeScript/Vite production build, native web build, Android release assembly and the standalone mobile browser harness pass.
- APK packaging verifies the pinned certificate, package ID, versionCode, non-debug status and checksum. The original separate Personal OS APK remains unchanged.

The mobile browser harness mocks the native boundary. Physical Android installation, hardware biometrics, message replies, Spotify playback and background-service behavior are not certified by these theme checks. Existing network-provider and background-model limitations remain as previously documented.

## Reproduce captures

Build once, run an isolated production server on port 8002, then run:

```sh
node scripts/review-sunday-picnic.mjs
```

`REVIEW_BASE_URL` can point to another local test server. `REVIEW_ONLY=playground-editor` refreshes that state while preserving the other existing review entries. Do not replace `dist/` while screenshots or offline tests are running. The review outputs live in `site/theme-review/` and are published with the existing APK download website.
