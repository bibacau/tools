# Tools

[![Download APK — Tools for Android](site/assets/download-apk.svg)](https://bibacau.github.io/tools/tools.apk)

[Open the Android download website](https://bibacau.github.io/tools/). Tap the button on your phone, open the downloaded APK, then tap Install.

A private, offline-first workspace with nineteen everyday tools. React + TypeScript + Vite; an Express server; Prisma's JavaScript query engine over SQLite; IndexedDB for device-local records; a versioned Workbox PWA. No CDN assets or hosted fonts for the application shell; background removal optionally downloads its model/runtime. Runs on **port 8002**.

## Docker

```sh
cp .env.example .env
docker compose up -d --build
```

Open **http://localhost:8002**. Tools open without a global lock; connect private synchronization in Settings and create your single-user server account (new passwords require at least 8 ASCII letters/numbers only). The first person to access an uninitialized server becomes the owner: initialize on a trusted network before remote exposure. No default account or password is shipped. Set `PORT` in `.env` to change the host port. The container still listens on 8002.

The `personal-os-data` named volume retains SQLite across container replacement. Transactional, checksummed SQL migrations run automatically before startup; applied migrations are never edited or reset. An embedded migration runner avoids requiring Prisma engine downloads at runtime. Prisma handles application queries. Container runs as a non-root user with dropped capabilities and a database health check.

Initial builds need npm, Debian and container registries. Subsequent `docker compose up -d --no-build` works without internet when images and volumes are present. Do not run `docker compose down -v` unless you intend to delete server data.

## Local development

Node 22.12+ (22 LTS recommended), npm, and a working native build toolchain if `better-sqlite3` has no prebuilt binary for your platform.

```sh
cp .env.example .env
npm ci
npm run dev
```

Vite serves 8002 and proxies `/api` to Express on 8003. `npm run build && npm start` serves the production PWA on 8002. Development mode does not install the service worker; test offline functionality using the production build. No additional service is required for the browser-only tools.

```sh
npm run lint
npm test
npm run build
npm run test:e2e
```

Browser tests use system Chromium at `/usr/bin/chromium`; override with `CHROMIUM_PATH`. They run a separate server on 8004 and test database at `/tmp/personal-os-e2e-<pid>.db`, with a test-only password. These credentials never initialize your production database. Delete that test database between clean test runs if desired. Tests cover utility constants and safety, account setup/login, API privacy, IndexedDB notes, cached PWA reload, disconnected editing, reconnection, revision conflict rejection, mobile navigation, multiple wheels, QR generation, offline graphs and provider failures. This is representative coverage, not certification across all devices or exhaustive coverage of every feature.

## Offline and synchronization

Visit once over localhost or HTTPS and allow the service worker to finish installing. All bundled tool chunks, icons, conversion constants and typing passages are precached, including lazy-loaded graph code. The first install needs the server; a fresh browser cannot bootstrap without it. Service workers and microphone APIs require a secure context. Plain HTTP LAN addresses generally cannot install the offline worker; use trusted HTTPS for phone/LAN use.

Records live in IndexedDB before synchronization. Each has a UUID, server revision, local version and dirty flag. Offline writes queue automatically. Sync runs after changes, on focus/reconnection and once a minute while visible (to detect a server returning when the browser's online hint did not change). Each server write compares its base revision transactionally. A conflict preserves a separate local conflict copy rather than overwriting the server record. Conflict copies are identified in their titles; review and merge the copies manually. Deletions are tombstones so offline clients cannot resurrect deleted records silently. Settings shows the last successful sync and storage status; the footer can retry sync.

The app shell and tools open without a global lock. **Notes alone** require a Notes passphrase in browsers or a strong biometric in the Android APK. Contents and titles are encrypted after first successful unlock; existing notes are preserved during migration. Other records are not encrypted at rest. Private server APIs still require the account/session; use Settings to connect optional sync. Disconnecting preserves local records. Server passwords remain bcrypt hashes with HttpOnly SameSite sessions; set `COOKIE_SECURE=true` behind HTTPS. Storage may be evicted: keep backups. See [Notes migration, encryption and recovery details](docs/NEXT-CAPABILITIES.md#notes-protection-and-migration).

Browser `navigator.onLine` is only a connection hint, not proof of internet access. Sync status reports the actual local-server request outcome. Currency Converter remains removed. IP Explorer has returned with local address analysis and explicitly triggered online IP information. Saved historical data remains in backups. External requests are explicitly triggered by background-removal processing or the new network-tool buttons. With the setting disabled, model access is cache-only.

## Tools and internet dependencies

All rows assume the app was installed/cached first. See the newer [capability matrix](docs/NEXT-CAPABILITIES.md) for Automation, Web Shortcut, MP4-to-MP3 and encrypted Notes. “No server” means completely disconnected operation on that previously authorized device.

| Tool           | Without internet                                                                 | Without local server                                      | Optional internet data      | Setup downloads                                   | Browser limitations                                                                                                      |
| -------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------- | --------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Notes          | Yes; local CRUD, rich text, folders, tags, pin, search, sort, TXT/Markdown       | Yes; sync queued                                          | None                        | App assets                                        | IndexedDB; storage eviction; imports treat Markdown as editable plain text, exports preserve common rich-text formatting |
| QR Generator   | Yes; text, URL, Wi-Fi, vCard; SVG/PNG                                            | Yes                                                       | None                        | Bundled QR library                                | Image clipboard needs browser support/HTTPS; maintain sufficient contrast                                                |
| Unit Converter | Yes; 17 categories, precision, density, favorites                                | Yes                                                       | None                        | Bundled constants                                 | Density presets approximate at ~20°C; standard IEEE-754 arithmetic                                                       |
| Graph Plotter  | Yes; safe expressions, multiple curves, pan/zoom, points/table, PNG, saved views | Yes                                                       | None                        | Bundled math engine                               | Sampling may miss fine/asymptotic features; finite range only                                                            |
| Lucky Wheel    | Yes; weighted choices, independent/multiple wheels, spin all, history            | Yes                                                       | None                        | App assets                                        | Sound requires browser audio permission; labels truncated visually, full labels remain editable                          |
| Reaction Time  | Yes                                                                              | Yes                                                       | None                        | App assets                                        | Device/browser/display latency affects measurements                                                                      |
| CPS Test       | Yes                                                                              | Yes                                                       | None                        | App assets                                        | Pointer input timing depends on device/browser                                                                           |
| Typing Test    | Yes; local passages, WPM/raw/accuracy/history                                    | Yes                                                       | None                        | Local passages                                    | Paste disabled; keyboard/autocorrect behavior varies                                                                     |
| Speech to Text | Yes **with local speech server and model installed**                             | Editable cached transcripts only; recognition unavailable | **None; no cloud fallback** | Optional Vosk model, Python service image, FFmpeg | Microphone needs HTTPS/localhost, permission, MediaRecorder; 25 MB / 10 minute limits                                    |

Density-based volume-to-mass conversion explicitly requires density. Graph expressions accept only an allowlist of mathematical nodes/functions and are never executed as JavaScript.

## Optional speech recognition

Speech recognition is CPU-only Vosk on your local server. It is not a browser-local recognition engine and will not transcribe when disconnected from the server. The service runs only if you enable its Compose profile. It never downloads a model during website usage, and audio is sent only to your own server when you explicitly stop recording.

1. Run `./scripts/install-speech-model.sh` to explicitly install the English model (requires curl and unzip), or download a model from the official [Vosk model catalog](https://alphacephei.com/vosk/models), e.g. `vosk-model-small-en-us-0.15` (about 40 MB download). Follow its licensing and publisher verification guidance.
2. Extract so `models/model/` contains `am`, `conf`, `graph`, etc. Use a matching installed model for additional languages; the app's language selector does not magically install or switch models.
3. Run `docker compose --profile speech up -d --build`.
4. Open Speech to Text and grant microphone access. Pause/resume records locally; Stop sends audio to the local recognizer. Edit, copy, export or save results as Notes.

Small models typically need a few hundred MB of RAM plus service overhead; accuracy depends on model, microphone and environment. No dedicated GPU, Ollama or third-party speech service is required. The optional service/model installation and real microphone transcription have **not** been validated in this cloud task. Speech stays clearly unavailable until the service health check succeeds. Limitations and setup are exposed in the interface.

## Backup, restore and upgrades

Settings → Export data saves every locally available record as JSON. Export after a successful sync to include all server records. Import validates the backup structure and creates copies, preserving existing records. Exports contain encrypted notes after migration and unencrypted other records such as QR contents. Unlock Notes once before exporting legacy notes; keep the separate Notes recovery key safely offline.

For a complete server backup (including account and sessions), stop the app briefly to take a consistent copy:

```sh
docker compose stop personal-os
mkdir -p backups
docker compose cp personal-os:/app/data/. ./backups/
docker compose start personal-os
```

Restore into a stopped container with `docker compose cp ./backups/. personal-os:/app/data/`, ensure files are writable by UID 1000, then start. Protect backups and test restoration. For upgrades, take a backup first, then `docker compose up -d --build`. Never delete the volume or alter already-applied migration SQL. The startup runner verifies checksums and fails rather than applying destructive resets.

## Remote access

The app is not published automatically. Put it behind a trusted TLS reverse proxy for remote/LAN use; set `COOKIE_SECURE=true` and preserve the original Host/Origin headers. Optionally configure Cloudflare Tunnel yourself to point to `http://personal-os:8002` with a valid HTTPS hostname. This requires a Cloudflare account/token and external connectivity; do not place tokens in source control. HTTPS is required for secure cookies, microphone and PWA functionality on non-localhost hosts. Initial account setup must happen before exposing the service.

## Expansion and current scope

Tool routes are defined in `src/catalog.ts`, routed through `src/tools.tsx` and loaded separately from the dashboard. Pure algorithms belong in separate modules with unit tests. Use `store.create/put/remove` for local-first records and add a new checksummed SQL migration for server schema changes. Server endpoints belong under authenticated `/api`; never cache private API responses in the service worker. Sanitize imported rich text before displaying it.

This implementation uses Vite/React rather than Next.js, custom CSS rather than Tailwind/shadcn, and a locally rendered SVG graph rather than Plotly. It includes twelve tool interfaces, but speech recognition requires the optional service/model above. Floating desktop windows are not included. Conflict resolution is manual via preserved copies. Background model-loading failures are tested; successful inference remains unverified because this cloud blocks staticimgly.com. Cross-browser/device coverage, real speech-model accuracy, and HTTPS/Cloudflare deployment require separate validation.

## Validation in this cloud workspace

- TypeScript check and production PWA build: passed.
- ESLint: passed.
- Vitest: 16 tests passed.
- Playwright/Chromium: 9 end-to-end scenarios passed, including actual offline reload/editing, reconnect synchronization, preservation of conflicting offline edits, all tool routes, URL restoration, image transparency/compositing/ZIP downloads, model-loading failures, wheel persistence and mobile navigation.
- Docker Compose configuration validated. The original main application image built and ran successfully as a non-root user. Authenticated writes, the health endpoint, automatic migration and account/SQLite persistence across a container restart passed.
- Optional Vosk model download was denied by the cloud's outbound policy (`alphacephei.com`, HTTP proxy 403). The required domain is saved in the environment draft. Review/save and publish that configuration to enable future setup downloads, or install the model on your Docker host following the instructions above. No TLS/checksum verification was disabled. Real speech transcription remains unverified.

After an application upgrade, close all open Personal OS tabs and reopen to activate the waiting service worker. IndexedDB remains separate from versioned asset caches. Export a backup before upgrades.

## Image and URL tools

- **Image Format Converter** (`/image-converter`): browser Canvas/createImageBitmap converts JPG/PNG/WebP. Multi-file upload/drag-drop, previews/dimensions/input-output sizes, JPG/WebP quality, alpha preservation for PNG/WebP, JPG background color, individual downloads and fflate ZIP. Settings changes invalidate outputs until reconverted. Browser color/quality handling varies; most metadata is stripped. Limits: 20 files, 25 MB/file, 40 MP. Decoding can still require substantial RAM. Files/outputs are memory-only; object URLs are revoked on removal/navigation. PNG/JPG work in modern Chromium/Firefox/Safari; unsupported WebP encoding produces a clear error.
- **URL Cleaner** (`/url-cleaner`): no visits, fetches, redirects, previews or persistence. Removes `utm_*`, `fbclid`, `gclid`, `dclid`, `msclkid`, `mc_cid`, `mc_eid` case-insensitively. Functional parameters, duplicate values, original encoding, paths and fragments remain. Restore individual tracking fields in original order. Batch copy skips invalid URLs; errors are shown per line. Only HTTP/HTTPS inputs are accepted. Modifying signed URLs may invalidate them even when a field looks like tracking. Clipboard requires a secure context/permission; selectable output is the fallback.
- **Background Remover** (`/background-remover`): real IMG.LY 1.7.0 quantized IS-Net segmentation runs in a disposable CPU Web Worker. No color-key mask, fake result or server image upload. Heavy worker/ONNX code loads only on request. First use explicitly downloads ~40 MB model plus runtime from **staticimgly.com**; enable optional internet features in Settings. Successful model GETs are cached in Cache Storage, and the PWA caches worker JS after first use. Offline inference requires every required asset already cached, HTTPS/localhost, WebAssembly and sufficient RAM. Storage eviction or partial downloads require another download. Only model assets are cached, never images. Cancel terminates the worker. Inference may need several hundred MB or more; sources are resized to a 2048 px longest edge. Before/after checkerboard previews; transparent PNG or optional solid-color PNG export. Fine hair, glass, edges and unusual scenes may show artifacts. **Successful inference and its transparent output could not be verified here: the cloud proxy denies staticimgly.com (403).** Model-loading failure handling is browser-tested; no fake success is substituted. The host addition is saved in the environment draft for review/save/publication.

| Added tool             | Without internet                     | Without server              | Browser/setup limits                                                      |
| ---------------------- | ------------------------------------ | --------------------------- | ------------------------------------------------------------------------- |
| Image Format Converter | After PWA caching                    | Yes                         | Canvas/createImageBitmap; WebP encoding varies; RAM limits                |
| URL Cleaner            | After PWA caching                    | Yes                         | Clipboard permission/HTTPS; no URL fetching                               |
| Background Remover     | After complete model/runtime caching | After worker/assets caching | Initial model download, HTTPS/localhost, WASM, RAM; output quality varies |

Choose **Cozy forest** in Settings → Theme: moss navigation, parchment backgrounds, terracotta accents, serif headings and original local fox/owl/woodland artwork inspired by the supplied reference. Dark/light/system remain; preference is saved and synced.

New account/password-change policy: **8–200 ASCII letters/numbers**, not forced truncation to eight. Existing hashes/passwords are never reset, including legacy passwords with punctuation. Use Settings → Account password with the current password to change it. Changes revoke other server sessions; they cannot revoke authorized offline caches on a disconnected device.

### Licensing

This version adds IMG.LY Background Removal under **AGPL-3.0**; the combined application is distributed under AGPL-3.0. See `LICENSE`, `licenses/README.md`, upstream notices and [corresponding source](https://github.com/bibacau/tools). ONNX Runtime and fflate are MIT licensed. No paid API is used. Preserve source availability and notices when distributing or serving modified versions. Proprietary embedding requires appropriate alternative rights or replacing the AGPL dependency.

## Android APK and download website

The signed standalone APK is committed at [`downloads/personal-os-next.apk`](downloads/personal-os-next.apk), with hashes/version information in [`downloads/release.json`](downloads/release.json). Download directly from [GitHub](https://github.com/bibacau/tools/raw/refs/heads/main/downloads/personal-os-next.apk), open on Android 7.0+ and allow installation from that browser/file manager when prompted. It is a direct APK, not a Google Play release.

The APK bundles the application shell and all ordinary tool code locally via Capacitor 8. It uses its own device-local password verifier and IndexedDB data. There is **no server connection or sync** in this standalone edition. The app asks for its local password on a fresh launch/reload; Lock preserves records. Its salted PBKDF2-SHA256 verifier is not a plaintext password, but the app lock does not encrypt the record database. Android cloud backup is disabled. Uninstallation/clear-storage deletes data; use Settings export/restore. Native exports invoke Android's share sheet (Files/other destinations) using private cache files; images and URLs are never automatically uploaded.

Background removal requires the initial optional model/runtime download, WebAssembly support and substantial memory; it has not been exercised on a physical Android device. The optional speech-recognition server is not bundled/configured in the APK, so microphone transcription is unavailable. The transcript editor remains usable. Native browser verification covers account creation, lock/unlock, persistence across reload, zero server API requests and mobile layout; release signing and manifest checks verify the actual APK. No Android emulator or physical-device installation test was performed.

### Rebuild a signed APK

Prerequisites: Node 22.12+, JDK 21 with compiler, Android SDK platform 36, build-tools 36.0.0 and platform-tools. `android/gradle/wrapper/gradle-wrapper.properties` pins Gradle and its official SHA-256. First-time builds need npm/Google Maven/Maven Central/Gradle repositories and SDK downloads. Keep package-signature/TLS/checksum verification enabled.

```sh
npm ci
export ANDROID_HOME=/path/to/android-sdk
export JAVA_HOME=/path/to/jdk-21
npm run android:sync
# Set these from your private signing key/secure environment, never commit them:
export APP_RELEASE_STORE_FILE=/absolute/path/to/release.keystore
export APP_RELEASE_STORE_PASSWORD='your-private-keystore-password'
npm run android:apk
node scripts/package-apk.mjs
```

The alias is `personal-os`. The first release was signed with a generated private key held in the ignored `.android-signing/` directory of the build workspace. **Back up that directory securely** if you own/manage this build environment. It is never uploaded to GitHub, included in the APK, or exposed on the download website. Future updates must retain that key, application ID and an increased versionCode to update existing installations without uninstalling. Losing the private key requires a separately signed installation and a manual data backup/restore. Do not publish private signing keys or passwords.

APK source: `capacitor.config.ts`, `android/`, `src/platform.ts`; builds use `VITE_NATIVE=true` and `dist-native/`. Web builds remain server-backed and use `dist/`; they are not switched into standalone mode. `npm run build:android:web` prepares bundled assets, `npm run android:sync` syncs plugins/assets, and `npm run android:apk` assembles the signed release when signing variables are set. `node tests/native-browser.mjs` validates the built native web assets in a mobile Chromium viewport.

### Download website

The static website in `site/` uses local artwork/fonts, responsive layouts, installation instructions, limitations, source/license links and the release checksum. The existing Express app serves it publicly at `/download/` on port **8002**, with the actual APK at `/download/personal-os.apk`; Docker copies both `site/` and `downloads/`.

The public website is **https://bibacau.github.io/tools/**. Its Download button links directly to **personal-os.apk on the same website**, so a phone starts the APK download without opening GitHub's file view. The APK and release metadata are deployed alongside the HTML/CSS/assets.

GitHub Pages now publishes from `gh-pages`. After committing updates to `site/` or `downloads/`, publish with:

```sh
node scripts/publish-download-site.mjs
```

This uses your existing Git credentials, builds a static deployment commit without changing your checkout, and pushes it to `gh-pages` without force-pushing. GitHub's native **pages build and deployment** workflow deploys that branch. Do not use the default Actions token to push a publishing branch: those commits may not trigger a Pages build. `.github/workflows/download-site.yml` validates the main-branch APK checksum and prepares a downloadable website artifact; publishing uses the script above.

The earlier API-based Pages activation failed with “Resource not accessible by integration”. Publishing the dedicated branch resolved activation; [the first Pages deployment succeeded](https://github.com/bibacau/tools/actions/runs/42827693025). Repository-owner settings changes are no longer needed for this site. Mobile browser checks verify a direct APK download and checksum; the published APK has the same SHA-256 recorded in `downloads/release.json`.

### Back/Return navigation (Android 1.0.1)

The Android hardware/gesture Back control now uses the Capacitor App plugin instead of closing the Activity. It closes an open sidebar/search first, then returns through previous app pages. A direct tool entry has a dashboard fallback; Back at the native dashboard remains there (Android Home can still leave the app). The website also has a visible Back arrow and supports browser Back/Forward. A directly opened tool URL gets a dashboard history entry, so its first Back returns home. Intentionally navigating away from the browser's root remains possible; this does not install an infinite browser-history trap.

APK 1.0.1 has versionCode 2 and the same signing key/application ID as 1.0.0. Install it over the old version; do not uninstall if you want to keep local data. Browser tests exercise deep entry, prior tool pages, Back/Forward, reload, dashboard fallback and mobile layout. Android release compilation/plugin registration and signature are checked; hardware/predictive Back has not been physically tested on a device.

### Whiteboard, Playground and Typing Race (1.1.0)

Whiteboard and HTML/CSS Playground are searchable, favoritable catalog tools. Typing Race is inside **Typing Test → Typing race**; the original timed typing test remains available. All editor libraries, race passages, templates and application chunks are bundled and precached by the installed PWA. Finish the initial installation/cache download before going offline. Chromium, Firefox and Safari with current Canvas, IndexedDB, Blob, Pointer Events and service-worker support are recommended; HTTPS or localhost is required for PWA installation. LAN HTTP can serve the application and races but cannot install a PWA on most phones.

**Races:** Solo needs no network. Choose a computer speed, random bundled passage or custom passage, then start a three-second countdown. Ctrl/Cmd+Enter starts/rematches; Escape releases typing focus. A signed-in owner creates a room on the self-hosted server; friends open the copied `/race?room=CODE` invite and join without access to private account APIs. Up to eight participants share server-timed starts, live progress, accuracy, WPM and finishing order. Hosts return to the lobby for rematches. Room codes are twelve random hex characters; treat invitations as access credentials. Guests may see the room's passage and player names. Rooms are ephemeral, expire after thirty minutes, and are lost on server restart. Races end after two minutes. This is friendly competition, with server validation of submitted text rather than anti-cheat verification of physical keystrokes. Solo results save locally; signed-in race results use existing record synchronization.

Multiplayer requires connection to the same running server, through LAN or the internet; it does not require an external service. Reverse proxies must forward `/api/races` WebSocket upgrades. Use WSS with HTTPS. Standalone Android can join a hosted room using its HTTPS server address, but cannot host without a server; browser guests on LAN can use the server's HTTP address. Native draft data remains local, consistent with the standalone edition.

**Whiteboards:** Draw with mouse, touch or stylus; choose Pan or hold Space/Alt to pan, use wheel or zoom buttons, and select objects for Fabric resize/rotate handles or numeric transforms. Polygons finish with Enter, double click or Finish polygon. Eraser removes whole objects/strokes. Select all/group/ungroup, Delete, arrows and Ctrl/Cmd+Z/Y are supported. Images are embedded locally (not linked), resized to at most 1600 pixels and encoded as WebP. Editable project import validates object types, embedded image sources and geometry. Limits: 2500 objects, 3 MB per embedded image, about 9 MB image content, 10 MB editable project JSON, bounded undo history (60 states/24 MB). Export PNG is capped at 4096 pixels per edge; PDF contains a raster rendering, SVG and project JSON retain vector objects. Available fonts are local browser/system fonts, so rendering can vary by device. Export backups for important work; browser storage can be cleared by the OS/user. No concurrent collaborative drawing is provided.

**Playground:** HTML/CSS/JS tabs use bundled CodeMirror syntax highlighting, completion, bracket matching, indentation and line numbers. Formatting uses bundled Prettier loaded on demand. Split controls resize panels; preview sizes and full-screen editing work on mobile. Projects support templates, rename/duplicate/delete, importing code files or exported project JSON, ZIP and standalone HTML export. File imports are limited to 2 MB per file. External assets in user code still require connectivity; relative paths require proper hosting or embedding. Standalone exports embed CSS/JS but do not download external dependencies. ZIP exports contain index.html, style.css, script.js and editable project.json.

Preview JavaScript runs in an opaque-origin iframe with only `allow-scripts`, not `allow-same-origin`; cookies, private app DOM, local storage and IndexedDB are inaccessible. Production preview responses also enforce sandboxing through CSP. Console/error messages are restricted to the current iframe and an unpredictable run token. Offline preview uses an exact CSP-hash-approved bootstrap that runs only inside an opaque child, converts inline scripts/event handlers to child-created Blob scripts and preserves the parent application's strict CSP. Browser CSP inheritance can restrict eval-based libraries and external scripts in the offline fallback. The preview is not a resource quota: an infinite loop can freeze a browser tab; reload it and edit before running again. Preview code may make network requests to explicitly referenced external hosts, so only run code you trust with information you type into that preview.

**Persistence and conflicts:** Whiteboards and Playground projects autosave into existing IndexedDB records and synchronize through the authenticated server's existing revision-based API whenever available. Disconnected edits remain dirty locally. A stale server revision creates a conflict copy; if background sync replaces an editor's loaded revision, its next draft save forks another local copy rather than overwriting the remote document. Reopen/export both copies and merge manually. Keep the tab open until Saved is shown and periodically export editable backups. Private documents are never exposed to public race guests. Server access logs do not include document contents.

Added bundled libraries: Fabric.js (MIT), CodeMirror and react-codemirror (MIT), jsPDF (MIT), ws (MIT), and Prettier (MIT). Third-party license files are retained under node_modules in development; corresponding notices are in `licenses/new-tools.txt`. No paid APIs or remote CDNs are required. The existing AGPL-3.0 application license remains unchanged.

Verification for 1.1.0: 25 unit tests and all 13 existing/new Playwright scenarios pass. Additional export checks decode whiteboard PNG pixels, round-trip editable board JSON and check response-level preview sandboxing. Tests cover offline saves/reloads, PNG/SVG/PDF/HTML downloads, mobile widths, guest API isolation, solo racing and a two-browser WebSocket race/rematch. The native build passes a mobile Chromium harness for local unlock, persistence, Back navigation, whiteboard editing and Playground execution without private API requests. Release APK compilation and signature verification pass; physical Android hardware/emulator, other browser engines and hostile-script CPU exhaustion are not verified.

Docker image build and runtime smoke checks also pass: automatic migrations, authenticated SQLite document writes/reads, sandbox CSP and WebSocket room creation on the application's port 8002. Both editors restore the last selected document after reload, including imported boards. Document IDs and preview tokens use cryptographic random values on plain HTTP LAN origins as well as HTTPS.

### Wi-Fi Speed Test and IP Explorer (source prepared for 1.2.0)

These two catalog tools participate in Utilities, search, favorites and the dynamic tool count. As clarified in the request, they use the internet directly without a custom backend. The installed standalone app and previously authorized cached PWA can contact public providers without the local server. The web edition retains its existing server authentication/storage architecture; no new speed-test or lookup API is added to Express.

**Wi-Fi Speed Test:** Start explicitly to transfer generated bytes to `https://speed.cloudflare.com/__down` and `__up`. It warms up, measures seven small HTTP round trips, and performs three adaptive samples in each transfer direction. Completed payload bytes divided by elapsed time give download/upload Mbps; latency is the median round trip and HTTP jitter is mean absolute consecutive variation. The payload budget is under 40 MB per completed test, excluding protocol overhead. Cancellation aborts active requests; partially sent uploads may not appear in the completed-payload count. No personal file is uploaded. This measures the complete path through the current network, ISP, device and any VPN, rather than isolating Wi-Fi radio speed. Public-service limits, congestion and short samples affect estimates. It does not measure ICMP ping or packet loss. Internet is required; an entirely offline throughput test would need a second local device.

**IP Explorer:** My IP contacts `https://ipapi.co/json/` from the user's device so it reflects that connection's public exit, including a VPN where applicable. Search another IP validates IPv4/IPv6 locally before contacting `https://ipapi.co/<address>/json/`. Invalid and special-use addresses are not sent to the provider. IPv4-mapped IPv6 is classified using the embedded IPv4 address. The provider receives the queried IP and the requester's public IP. Results stay in component memory unless explicitly copied/exported; the application does not save a lookup history or cache provider responses. The map is bundled local country geometry, without external map tiles or GPS access. VPN split tunneling may make this app and Chrome report different exit addresses.

| Information                                                                                | Available method / limits                                                                                      |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| IP version, normalization, expanded form, integer, hexadecimal, binary                     | Calculated locally, including offline                                                                          |
| Public/private, loopback, documentation, multicast, CGNAT and other special-use ranges     | Local range classification; not a reachability or live-allocation check                                        |
| Current public IP                                                                          | Online request from this device; cannot discover NAT/VPN exit IPv4 while entirely disconnected                 |
| Country, region, city, postal area and coordinates                                         | Provider-reported approximation when available                                                                 |
| Timezone, UTC offset, ASN, network and organization                                        | Provider-reported when available; organization is not a person's identity                                      |
| Country metadata and other supplied fields                                                 | Additional details and raw JSON are shown when provided                                                        |
| Error distance and error percentage                                                        | Unknown: this provider does not publish them; no radius, confidence percentage or distance bound is fabricated |
| Exact home/GPS location, identity, device MAC, phone number, passwords or browsing history | Not inferable from the IP                                                                                      |
| Live reverse DNS, WHOIS or reliable VPN/proxy detection                                    | Not implemented; these require other online services/data                                                      |

Country borders use public-domain Natural Earth data via world-atlas 2.0.2. Build-only topojson-client and d3-geo generate local SVG paths. Notices are in `licenses/network-tools.txt`; regenerate with `node scripts/prepare-network-map.mjs` after installing development dependencies. The map and address-analysis code work offline after PWA caching, while live public-IP/geolocation and speed checks need internet. Missing or invalid coordinates produce no marker; zero coordinates remain valid. The marker is not a GPS fix. Lookup time is the request time, not the unknown age of the provider's underlying database.

Public services have their own terms, privacy practices and quotas; neither an API key nor paid dependency is bundled. The UI reports failures/rate limits without manufacturing results. Automated tests use explicit provider fixtures and generated transfer bodies, not a fake production fallback. Current Chromium is exercised; other browser engines and physical Android hardware remain unverified.

**APK status:** The user subsequently authorized a new, separately signed application. Personal OS Next 1.2.0 uses `com.bibacau.personalos.next` and a new release key, so it installs alongside the original app. The original app/data are preserved; Next starts with separate storage. Transfer saved records through Settings → Export data in the original and Settings → Import backup in Next. The original signed 1.1.0 APK is retained under `downloads/legacy/`. Packaging checks the new public certificate fingerprint and the APK's actual package/version before publishing. Physical-device installation remains unverified.

Network-tool verification: lint, TypeScript/Vite production build, 36 unit tests and all 16 Playwright scenarios pass. The standalone Android web bundle and mobile Chromium harness pass, including provider-fixture IP lookup, map rendering and zero private backend API calls. The unchanged 1.1.0 APK's ZIP integrity, size and SHA-256 match its release metadata. Live calls to ipapi.co and speed.cloudflare.com were blocked by the Cloud environment's egress policy; the two required domains were proposed in the environment draft, and live-provider behavior remains unverified until access is applied. The newly authorized Personal OS Next release is now built and signed with a separate identity; its manifest, certificate, bundled tools/map, ZIP integrity and download checksum are verified. Physical-device installation remains unverified.

### Personal OS Next signing identity

A new application and key were explicitly authorized after the original key was unavailable in the replacement workspace. The Android application ID and Capacitor appId are `com.bibacau.personalos.next`; the launcher label is Tools (renamed in 1.5.0). The Java namespace remains `com.bibacau.personalos` for the existing Activity implementation. Android isolates storage and FileProvider authorities by the new application ID. Do not uninstall the original app to install Next.

For release builds, use the Next private key (`.android-signing/next-release.keystore`, password stored privately in `next-password`) and alias `personal-os`. These files are ignored and are not uploaded. Keep a secure external backup. The public fingerprint is `android/next-signing-certificate.sha256`; the release packaging script rejects an unexpected certificate, original package ID, wrong version or debuggable APK. Do not use this new key to claim compatibility with the original app. The legacy release and its original certificate remain documented in `downloads/legacy/release-1.1.0.json`.

Personal OS Next 1.2.0 release verification: the actual signed APK has package ID `com.bibacau.personalos.next`, launcher label Personal OS Next, versionCode 4 and the certificate pinned in `android/next-signing-certificate.sha256`. Its FileProvider authority uses the new package ID, the bundled Capacitor config agrees, and the world map contains 177 country paths. Release compilation used JDK 21.0.13+9, SDK 36 and Gradle 8.14.3 with their official artifact checksums and TLS verification enabled. Private signing material is excluded from the APK, Git and website. The original `downloads/personal-os.apk` remains byte-for-byte identical to 1.1.0; the new primary artifact is `downloads/personal-os-next.apk`. Both the old direct URL and the explicit legacy download remain available.

## Personal OS Next 1.3.0

This release keeps the existing Next package, certificate and local database. It adds main **Tools / Automation / Web** sections, an editable rule engine and native Android services, **Notes-only biometric encryption**, Web Shortcut management, local MP4-to-MP3 conversion, and the selectable original **Pocket Post** theme. Other tools remain open without locks. The web version uses an explicitly labelled Notes passphrase; it cannot monitor other apps or promise background execution.

- [Every requested item and verification status](docs/NEXT-FEATURE-TRACKER.md)
- [Android versus website support, privacy, migration and recovery](docs/NEXT-CAPABILITIES.md)
- [FFmpeg licenses and corresponding source](docs/MEDIA-LICENSES.md)

The release is versionCode 5. Do not generate another key for an update. Physical Android biometric, reply, Spotify and background checks are still required; browser mocks are not device verification.

Next 1.3.0 automated verification: 42 unit tests, 22 browser scenarios, ESLint, production/native web builds, the native-boundary mobile harness, Android release assembly/lint and pinned-certificate/manifest/ZIP/asset/checksum checks. Hardware biometric, third-party reply, Spotify and background-service behavior remain unverified. See the tracker for the precise test scope.

## Sunday Picnic theme — Personal OS Next 1.4.0

Five ChatGPT-generated design images guide a new applied theme across every app page, including the guest race. It uses buttercream, forest ink, sage/coral accents and a local transparent picnic illustration. Existing themes, functions and saved records remain available. Explicit subsequent theme choices persist.

[Five concepts and actual screenshot gallery](https://bibacau.github.io/tools/theme-review/) · [Every-page review and verification](docs/SUNDAY-PICNIC-REVIEW.md).

The review covers 26 routes and 79 desktop/mobile page states, with full-page screenshots, viewport captures, contrast/layout/runtime measurements and manual visual inspection. The updated APK keeps the existing Next package and signing key. Physical Android verification remains separate from browser testing.

## Tools 1.5.0 — name, icon and home refresh

Tools is the new name for Personal OS Next, with the same `com.bibacau.personalos.next` package and pinned signing certificate. Install the update over Next; do not uninstall it. Database names, encryption keys, preferences, backup format and PWA start URL remain unchanged. Existing themes and tools are retained.

The home screen now puts search and four working quick actions first, adds compact website shortcuts, and provides Home / Tools / Automation / Web navigation at the bottom of phone screens. The green toolbox icon has scalable source, Android adaptive and monochrome variants, and a maskable PWA version. See [branding sources](docs/branding/README.md) and [release verification](docs/TOOLS-REBRAND-REVIEW.md). The canonical download is `tools.apk`; `personal-os-next.apk` remains an identical compatibility alias.

## Tools 1.5.1 — automation diagnostics and IP fallback

Adds notification match/skip/failure history, per-notification reply detection, Instagram Lite selection, floating automation editing with discard confirmation, persistent collapsible results, native device-side IP requests and an `ipwho.is` fallback. Fixes premature browser schedule/countdown dispatch, manual cooldown/Pause All behavior, stale native alarms after editing, alarm timeout reuse and revoked-permission configuration problems. [Investigation, privacy details, test coverage and physical-device limits](docs/AUTOMATION-IP-FIXES.md).

## Tools 1.6.0 — whiteboard, wheel and Voice Record

Adds a full-screen whiteboard toolbar, saved white/grid backgrounds, one-finger ink, two-finger grab/pinch zoom, expandable pen/text settings and normal phone text entry. Fixes background/grid movement and redraws Lucky Wheel as responsive weighted SVG wedges. New **Voice Record** saves clips locally after an explicit keep/discard choice, with default numbering, waveforms, playback/seeking, rename/delete and downloads. Android microphone permission and screen-awake requests occur in the tool; no global lock is added. [Release details, browser support, audio backup behavior, screenshots and hardware-test limits](docs/WHITEBOARD-VOICE-RELEASE.md).

## Tools 1.7.0 — Sketchbook and Web Garden

Whiteboard controls now form compact icon groups and expandable panels; full screen fills the canvas without management text or background selectors. Voice Record adds review before saving, a visible clip library, large playback dialogs and paused seeking. The Web tab has a customizable bubble garden, backed by a real resizable Android home-screen widget with Chrome/browser opening. Existing local data, themes, package ID and signing identity are preserved.

[Changes, screenshots, widget setup and verification limits](docs/SKETCHBOOK-WEB-GARDEN.md). The release is versionCode 10. Install over the existing Tools/Next app; do not uninstall it. Physical-device launcher, microphone, status-bar and touch checks remain necessary.
