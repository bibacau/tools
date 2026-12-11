# Tools 1.6.0 — whiteboard, Lucky Wheel and Voice Record

The update retains Android package `com.bibacau.personalos.next`, its pinned signing certificate, existing rules, encrypted Notes, preferences and saved boards/wheels. The APK is versionCode 9. There is no replacement signing key or destructive migration.

## Whiteboard

- Full screen retains Undo, Redo, Select, Pen, Grab, Eraser and Text. Pen/text settings expand inside it; color, opacity, thickness, font and text size remain accessible. Text can be entered using a normal text field on phones or Fabric's canvas text editor. Exit full screen returns to the same board. Browser fullscreen is used when supported; a fixed in-app workspace is the fallback. Android Back closes this workspace first.
- Pan is renamed **Grab**. One finger draws with Pen/Pencil/Highlighter, or moves the view with Grab. Two fingers move and pinch-zoom the entire viewport. A second finger cancels the pending ink stroke, so navigation does not leave an accidental mark; lifting one finger after a two-finger gesture does not resume drawing until all fingers have lifted. Mouse/keyboard controls and existing shapes, images, grouping, exports and projects remain.
- Pure white or white with grids can be selected per board and survives reopening/exporting/importing. Old projects remain compatible and default to grid guides. Fabric's background is no longer transformed with the drawing, and grid coordinates update with canvas rendering rather than waiting for pointer release. Grid lines are editor guides, not included in exported images.
- Zoom ranges from 10% to 1000%. Eraser retains the existing whole-stroke/object behavior. Full-screen settings can scroll independently on smaller phones. Touch/pen hardware, palm rejection and the Android keyboard still need physical-device testing; no pressure sensitivity is promised.

## Lucky Wheel

The wheel now renders responsive SVG wedges rather than a fixed-size gradient with fixed-distance labels. Wedges match positive entry weights; zero-weight wedges are omitted, single-entry wheels render a complete circle, and zero-total wheels cannot spin. Labels use contrasting text colors and truncate visually with full names available in the SVG title and entry list. Pointer/rotation alignment and cryptographic weighted selection remain intact. The pointer and rim fit narrow phones. Existing entries, colors, weights, duplicate/export/remove-winner options and history are preserved. Reduced motion avoids the long spin animation.

## Voice Record

The new **Voice Record** tool participates in the catalog, search, favorites, recent tools, categories and automatic tool count (now 19). Its implementation is lazy loaded and uses bundled code and browser APIs, without external recording services or uploads.

Record requests microphone access only after a user presses Record. Pause/resume and Stop are available. Stop opens a keep/discard dialog with an optional name; Skip name & save uses Recording 1, Recording 2, etc. The counter and clip insertion share a transaction; deleting a clip does not reset numbering, and automatically generated names skip existing names. Discard does not persist the unsaved audio. Saved clips support selecting, renaming, deleting with confirmation, audio downloads, play/pause, seeking with a slider or dragging the waveform, speed changes, elapsed/total time, file size, format and date.

Waveforms are sampled from the actual microphone signal and retained as a peak envelope. Playback can show a live waveform/frequency-energy spectrum from an analyser; it is a visualizer, not a calibrated instrument. If live analysis is unavailable, recording can still proceed with an explanation. The encoder is MediaRecorder: Chrome/Android normally produces WebM/Opus, Safari commonly MP4/AAC; download extensions match the real MIME type. Android downloads use the existing save/share chooser; website downloads use the browser. There is no fake MP3 conversion or renamed file format.

Recordings are kept in the separate local IndexedDB database `tools-voice-recordings`; audio is never added to server synchronization or the general JSON backup. Download clips to back them up. Browser storage persistence is requested when saving where supported, but users can still clear app/site data and browsers may evict storage under pressure. A failed save retains the unsaved recording and offers a download/retry. Unsaved audio is held in memory; process termination or a crash can lose it. In-app navigation/Android Back asks before discarding an unsaved recording; normal page unload asks where the browser supports it. OS kills and every browser-history navigation cannot be intercepted reliably.

The recording limit is 30 minutes or approximately 64 MB. Timing is measured while recording, excluding explicit pauses; container/encoder timing can differ slightly. Keep the tool visible until saved. Hiding the app pauses recording where supported. This release does not implement a foreground microphone service or guarantee background/locked-screen recording.

## Permissions, keeping the screen awake and support

Android declares microphone/audio-settings permissions and requests the runtime microphone permission in this tool. The existing secure PersonalOS bridge sets `FLAG_KEEP_SCREEN_ON` while recording/paused and clears it after Stop/exit; that flag needs no additional dangerous permission. Browser screen wake lock is requested while the tool is visible, released afterward, and reports unavailable/system-released status. No browser can override a user locking the phone, an OS restriction or force-stop. Other tools still open unlocked; Notes retains its separate protection.

Recent Chrome, Firefox, Safari and Android System WebView with MediaRecorder, getUserMedia and IndexedDB are required. Browser microphone access requires HTTPS or localhost; an ordinary HTTP LAN address cannot provide it. Denied/missing/busy microphones and unsupported APIs receive errors. Browser fullscreen and wake lock have differing support, especially in WebViews; in-app full screen and Android keep-awake provide the native fallbacks. The main app's CSP permits local blob audio; the isolated Playground retains its own stricter sandbox.

## Verification

Passed: **55 Vitest unit tests, 33 Playwright browser scenarios, 16 existing Android/Robolectric regressions, ESLint, TypeScript/Vite web build, native web build, Capacitor mobile-browser harness and signed Android release build**. New scenarios exercise real CDP touch events, pen-to-two-finger gesture transitions, background pixels after movement, zoom/undo/redo, text/font editing and grid persistence; narrow weighted-wheel layout/selection; and actual MediaRecorder encoding with Chromium's simulated microphone, keep/discard, naming, seeking, audio downloads, rename/delete, offline persistence, microphone-denial handling and wake-lock lifecycle (mocked).

The full gallery audit captured **81 states across 27 routes**, without horizontal overflow, broken images, runtime exceptions or flagged text contrast. Twelve additional desktop/mobile captures of the full-screen board/settings, wheel, recording, keep/discard and player were visually inspected. Native microphone/keep-screen calls are checked through a mocked Capacitor boundary. APK packaging verifies version 1.6.0/code 9, Tools label, non-debug status, unchanged package and pinned certificate before publishing; canonical and old-link aliases share the release checksum. Original 1.1.0 APKs remain unchanged. All audio in browser automation is from Chromium's simulated microphone: actual MediaRecorder encoding and media playback are exercised, but real microphone hardware, audible speaker output, Android permission dialogs, system keyboard, physical touch/palm rejection and the phone screen remaining awake have not been observed on a device. The native mobile harness mocks the Capacitor boundary and checks the request/release calls; it does not prove hardware behavior.

Screenshots use synthetic boards and microphone tones, never user drawings or recordings:

- [Phone whiteboard full screen](verification/tools-1.6.0/mobile-whiteboard-fullscreen.png) · [Settings](verification/tools-1.6.0/mobile-whiteboard-settings.png)
- [Phone wheel](verification/tools-1.6.0/mobile-wheel.png)
- [Recording](verification/tools-1.6.0/mobile-recording.png) · [Keep/discard](verification/tools-1.6.0/mobile-keep-recording.png) · [Saved player](verification/tools-1.6.0/mobile-voice-player.png)
- [Desktop whiteboard](verification/tools-1.6.0/desktop-whiteboard-fullscreen.png) · [Desktop player](verification/tools-1.6.0/desktop-voice-player.png)

The full route screenshot gallery also includes the new tool: <https://bibacau.github.io/tools/theme-review/>.
