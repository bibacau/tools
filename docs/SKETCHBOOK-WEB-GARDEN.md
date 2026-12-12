# Tools 1.8.0 — Sky Meadow, Notes and whiteboard lock

The Sky Meadow design follows a ChatGPT Images reference with a sky blue background, smiling sun, grassy edge and pastel tiles. Existing titles, shortcuts, order, label preferences and manual column limits are retained. The previous garden style becomes Sky Meadow. Coral postcard and Moon garden retain their palettes.

Open **Web Shortcut**, add or edit a site, expand **Website symbol**, choose a symbol and save. There are 48 bundled Lucide symbols in six groups plus automatic selection. The Android resources and web imports come from the same catalog in `src/shortcut-symbols.json`. Run `node scripts/widget-icons.mjs` after changing the catalog. See the [Lucide license](../public/widgets/lucide-license.txt).

The phone widget fits the actual shortcut count into the available width and height. It balances row lengths and removes the previous tile size cap. The standard six-across capacity and 24-site maximum remain. Four sites can fill one wide row or two rows in a square widget. These screenshots show the in-app preview.

![Wide](verification/tools-1.8.0/meadow-wide.png)
![Square](verification/tools-1.8.0/meadow-square.png)

A tile sends the website address directly to Chrome if available or to Android's web link handler. Android may ask which browser to use or open an associated app. Tapping the surrounding background opens Tools. Open Tools once after updating to refresh pinned widgets. Launcher sizing and real browser handoff still need physical-device verification.

Notes remembers only the selected record ID locally. After unlocking, it restores that note if available. Deleting it selects an available note. No note text or title is stored in this preference.

Use the padlock in the whiteboard toolbar to suspend editing. Swiping the locked board scrolls the page. In full screen, a swipe moves the view. Unlocking restores the previous tool. This editing lock lasts while Whiteboard stays open.

# Tools 1.7.1 — Web Garden tiles

Install the signed update over Tools and open Web Shortcut → Customize your phone widget. The widget uses the same provider and shortcut preferences as 1.7.0. Existing widgets refresh from the saved configuration when Tools opens.

Each website gets a rounded square with a glossy bubble. Tap the icon, name or tile padding to open the website. Tap the title, snail, border, gaps or unused space to open Tools. In the in-app preview the background takes you to the home page. The regular Web tab stays in place when you tap its background.

The garden has a stitched edge and three gradients. A standard four-column, two-row space fits six shortcuts across. Wider and taller layouts accommodate up to 24 sites. The final row preserves its empty positions. Portrait and landscape layouts use the dimensions reported by the Android launcher, which may vary by phone.

Robolectric tests dispatched taps on a seven-link widget, including the partial second row, and checked the destination activities. Browser previews use simulated dimensions. Physical launcher behavior and browser handoff still need a phone test.

![Garden preview](verification/tools-1.7.1/garden-4x2.png)
![Moon preview](verification/tools-1.7.1/garden-4x3.png)
![Postcard preview](verification/tools-1.7.1/garden-5x2.png)

# Tools 1.7.0 — Sketchbook, recording review and Web Garden

This release updates the existing `com.bibacau.personalos.next` app, versionCode 10, using its original pinned signing certificate. Install over Tools/Personal OS Next; do not uninstall it. Existing notes, rules, boards, recordings, shortcuts and themes retain their storage and identity. The original Personal OS 1.1.0 APK is unchanged.

## Whiteboard

The drawing surface has a compact cream/forest toolbar with recognizable, labelled icons. Undo/redo, drawing/navigation and fullscreen controls form separate capsules. Shapes (including polygons), Insert, Arrange, Surface and Export open grouped flyouts rather than stacking every setting above the drawing. Color, thickness, opacity, text content, font and size remain editable. Selecting an existing text object no longer changes its saved ink/font implicitly.

Full screen makes the canvas fill the app viewport, with only the floating Undo/Redo, Pen, Grab, Eraser, Text, settings and Exit controls plus a small zoom percentage. Board management, background choice, instructions and saved status are hidden there. This deliberately uses an in-app workspace rather than requesting immersive browser fullscreen, so the Android system status bar is retained. Set white/grid in Surface before entering full screen. The previous one-finger ink, two-finger grab/pinch gestures, stroke cancellation, exports and local saving remain available. Grid guides are excluded from exported images. Eraser deletes complete objects/strokes.

[Phone fullscreen](verification/tools-1.7.0/mobile-whiteboard-fullscreen.png) · [Expanded settings](verification/tools-1.7.0/mobile-whiteboard-settings.png).

## Voice Record

Stop opens the existing keep/discard dialog with a new **Review recording** control. Review plays the unsaved audio without inserting it into the library. Save with a name, Skip name & save, and Discard remain separate choices.

Saved clips appear directly in a list with name, duration, file size and recording date. Tap one to open a large scrollable player dialog containing waveform, playback, speed, elapsed/total time, rename, download and delete. Closing it returns to the list. Seeking by slider or waveform pauses the audio before changing position; playback stays paused until Play is pressed again. This prevents scrubbing through playing audio.

Audio stays in the existing local IndexedDB database, outside server synchronization and general JSON backups. Download important recordings separately. Microphone permission is requested when Record is pressed; no new permission is required to review saved audio. Encoding remains the browser's real MediaRecorder format, usually WebM/Opus on Android, rather than a renamed MP3. The prior recording limit, keep-awake request, pause-on-hide and crash/storage limitations still apply: see [Voice Record support details](WHITEBOARD-VOICE-RELEASE.md).

[Review before saving](verification/tools-1.7.0/mobile-review-recording.png) · [Recording list](verification/tools-1.7.0/mobile-recording-list.png) · [Player dialog](verification/tools-1.7.0/mobile-voice-player.png).

## Web Garden shortcut widget

The Web tab now shows a little paper garden of colored website bubbles, with locally bundled icons and a small original snail illustration. Web Shortcut → **Customize your phone widget** controls its title, Garden/Post/Night colors, bubble layout and labels. Each website has an icon choice and an independent Include in phone widget option. Existing shortcut order, categories and home-screen favorites are preserved; widget ordering follows the saved shortcut order. No favicon service is contacted.

On Android, choose **Add widget to phone home screen**, then confirm in the launcher. If automatic pinning is unavailable, long-press the phone home screen → Widgets → Tools → Web Garden. The standard four-column/two-row launcher footprint fits six bubbles horizontally. Resizing changes the capacity; taller widgets add rows, up to 24 shortcuts. Launchers report dimensions differently, so a manual bubbles-per-row preference is available. The web preview offers size presets without pretending to install an Android widget. The browser/PWA version cannot add this native widget.

The widget mirrors only enabled shortcut URLs/names/icons and appearance settings into private Android preferences. It updates on shortcut/settings changes and launcher resizing; no server or periodic background service is needed. Tapping a bubble starts a private activity that opens Chrome when installed, otherwise the default browser. Only validated HTTP/HTTPS URLs without embedded credentials are accepted. Editing/deleting a shortcut updates existing widgets. Empty slots are not invented links. Android's pin confirmation is required; no notification-listener or microphone permission is needed for a shortcut widget.

[Phone Web Garden settings](verification/tools-1.7.0/mobile-web-garden-widget.png).

## Artwork and verification scope

A [ChatGPT-generated concept image](design-studies/sketchbook-web-garden.png) guided the toolbar and widget design. The transparent snail is bundled in `public/widgets/snail.png` and Android resources. The concept is a design reference, not a screenshot or proof that controls work. All functional controls are implemented separately.

Passed: ESLint, TypeScript/Vite web and native builds, 57 unit tests, 35 Playwright scenarios, 23 Android/Robolectric tests and the signed Android release build. Browser tests cover actual MediaRecorder encoding with a simulated microphone, unsaved review/discard, local library persistence, playback pause and actual seek position, downloads, rename/delete, grouped board controls, touch/zoom/undo/export, preservation of existing colored text and widget settings/responsive previews. Android tests render actual RemoteViews, check six-bubble and resized layouts, themes/labels, URL validation, invalid-config preservation and explicit tap destinations. The Capacitor mobile-browser harness checks widget configuration/pin calls alongside existing functionality; its bridge is mocked.

The full gallery audit captured **81 states across 27 routes**, with no horizontal overflow, broken images, runtime errors or flagged text contrast. Another **18 desktop/mobile captures** document the board, wheel, recording/review/list/player and widget. Screenshots use synthetic data and microphone tones, never user content. The APK packager verifies package/version, Tools label, non-debug status, pinned certificate and checksums. `tools.apk` and `personal-os-next.apk` are identical aliases.

Physical-phone installation, actual launcher pin/resize behavior, Chrome dispatch, system status-bar/keyboard behavior, stylus/palm handling, real microphone/speaker output and screen wake behavior remain unverified on hardware. Browser automation and Robolectric do not prove those behaviors. Device-specific gesture and launcher differences may require further adjustment. No real Instagram reply or live IP-provider verification was performed as part of this visual/recording/widget update.
