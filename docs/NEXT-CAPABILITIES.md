# Personal OS Next 1.3 capabilities and limits

The update keeps package `com.bibacau.personalos.next`, its original Next certificate, the `personal-os` IndexedDB database and record IDs. Android updates install over Next 1.2; do not uninstall it first. The separate original Personal OS application is unchanged.

## Tools, Automation and Web

The three main sections are available in the sidebar and responsive section tabs. Automations are not counted as tools. Web Shortcut and MP4 to MP3 are in the catalog, search and favorites (18 tools total).

Automation rules have a trigger, optional battery/charging/time-window conditions, one action, an enable switch and a per-rule cooldown. Duplicate, delete, simulate, manual Run now, recent results and Pause All are supported. Conditions are evaluated when the trigger occurs. A countdown is one-shot; re-enable to restart. Battery-below rules fire on crossing the threshold, not on every percentage update. Schedules use device-local time and weekdays; clock/time-zone changes reschedule native rules. Android uses inexact AlarmManager scheduling: idle/power policies can delay a rule. This is not a replacement for a critical alarm clock.

| Capability | Android APK | Website/PWA |
| --- | --- | --- |
| Manual triggers | Yes | While open |
| Battery/charger triggers | Foreground service with ongoing notification | Battery API where available, while open |
| Times/weekdays/countdowns | AlarmManager, survives process loss subject to Android restrictions | Active page timers; background tabs may delay or miss times |
| Notifications | Runtime permission when enabling relevant rules | Browser permission; supported browsers only |
| Vibration | Vibration hardware, OS policy applies | Browser support and user interaction required |
| Alarms | Alarm audio, Stop action; 60-second maximum | User-enabled audio; active page; Stop alarm control |
| Message notifications | Selected apps only, explicit notification-listener access | Unavailable |
| Automatic reply | Only a notification's existing free-text RemoteInput action | Unavailable |
| Spotify track | Tries a supported active Spotify media session; otherwise tap notification | Track link opens Spotify; no automatic playback |

Notification access is powerful: Android grants access at the app level. The listener filters selected package names before reading contents. Incoming content is processed in memory, not stored or sent to a server. Results contain action status only. Duplicate guards store event hashes and timing. Replies have a per-rule cooldown and 30/day limit; group replies are off by default. Notification summaries, stale notifications and known outgoing MessagingStyle messages are ignored. Delivery depends on the source app. WeChat/Instagram notifications frequently omit reply actions; the result says no reply was sent. No chat scraping, accessibility automation or paid APIs are used.

Enabled battery or alarm rules use a visible foreground service. Message monitoring uses Android's notification-listener service. Force-stop, revoked permissions, reboot restrictions and vendor battery policies may stop monitoring. Check Automation status; opening the app can resume allowed services. No exact-alarm exemption, DND bypass or guarantee of background execution is claimed. Spotify support does not store credentials or guarantee playback.

Website rules run only while the site is open. Installing the PWA does not grant native background privileges or cross-app message access. The website cannot make another app send arbitrary notifications: notification actions are from Personal OS.

## Notes protection and migration

Only Notes is gated. Android requires an enrolled **strong biometric** and a modern Android System WebView. Each unlock uses BiometricPrompt with a cryptographic operation and an authentication-bound Android Keystore AES-GCM key. This wraps a random note data key. Note titles, rich text, tags and folders are AES-GCM encrypted with fresh random IVs before IndexedDB/server persistence. The decrypted view and data key exist only in the Notes session. Leaving Notes, hiding the document, backgrounding the native app or manually locking removes them. Dashboard previews are always hidden. Other tools and the application shell stay open.

The browser explicitly uses a Notes-only passphrase (10+ characters), PBKDF2-SHA-256/310,000 iterations and AES-GCM. It does **not** claim browser biometrics. Use HTTPS or localhost for Web Crypto and PWA support. A plain HTTP LAN origin may not support encrypted Notes. No plaintext fallback is made.

Existing local plaintext notes are hidden while locked and migrated only after a successful unlock. Migration stages encryption and verifies decryption before a single IndexedDB transaction, preserving IDs and revisions. Until that first unlock, legacy plaintext still exists on disk: authenticate once to secure it. Legacy server notes are left untouched while locked and encrypted when imported during an unlocked session. Conflicts retain separate copies. Existing server backups may still contain historical plaintext; manage those backups separately.

Settings exports encrypted notes, and blocks exporting unmigrated legacy notes. To import a legacy backup containing plaintext notes, unlock Notes and use **Import Personal OS backup** inside that page (all records import as copies). Leaving Notes for Settings relocks the vault, so the legacy import belongs inside Notes. Keep the Notes recovery key separately and privately; showing it requires an unlocked Notes session. A recovery key can decrypt exported note contents. Encrypted imports are preserved even when their key differs; unlock Notes and enter the original recovery key to import their contents into the current vault. On Android, recovery after biometric enrollment/key invalidation verifies the recovery key against stored encrypted notes before creating a new biometric wrapping key. Cancellation leaves the old wrapping metadata unchanged. Without the old recovery key/passphrase, a lost encryption key cannot be recovered. Browser forgotten-passphrase reset is not supplied. Other records in a backup are not encrypted.

The former global account verifier is not erased. The server still protects private API synchronization with its account/session. Connect through Settings when server sync is wanted; disconnecting preserves local data. The standalone APK remains local-only. Notes encryption is not an audit or protection against an already compromised OS, malicious extensions, or same-origin code injection. The native legacy all-frame Java bridge is removed; modern Capacitor's origin-limited, main-frame-only bridge is required, protecting native methods from opaque Playground iframes.

## Web Shortcut

Save/edit/delete websites, folders, home pins and ordering with accessible up/down controls. Missing schemes become HTTPS. Only HTTP/HTTPS URLs without embedded credentials are accepted. Website launches are user-initiated browser tabs; the APK explicitly tries Chrome, then the available default browser. The website cannot force Chrome. Shortcut metadata is saved in IndexedDB and uses the existing optional server sync; no favicon or website is fetched until opened.

## Local MP4 to MP3

FFmpeg WebAssembly reads files locally, maps the first audio stream, discards video and encodes MP3 at 64/128/192/256/320 kbps. Progress, cancellation, corrupt-file/no-audio errors and downloads are supported. The conversion worker is terminated on cancellation or leaving the tool; no video/audio contents are saved in app records or uploaded. Native exports use the existing Android share/save flow.

The APK bundles single-thread FFmpeg core. The web version loads approximately 32 MB of engine/WASM only on conversion and caches successful loads through the service worker. Open and convert once online before expecting offline audio conversion. Cache eviction/quota, unsupported WebAssembly, WebView versions and device memory can prevent conversion. Inputs are limited to 150 MB; actual memory use exceeds file size. This is not streaming conversion. An encrypted/DRM or unsupported codec cannot be decoded. Browser support targets modern Chromium/WebView, Firefox and Safari with workers, WebAssembly and IndexedDB; only Chromium is automated here.

## Pocket Post

Settings → Appearance → Pocket Post selects cream paper, ink blue, readable coral controls and an original local SVG snail postage stamp. Dark, light, system and Cozy forest remain available. No image model or generated remote asset is required.

See `NEXT-FEATURE-TRACKER.md` for actual checks and outstanding device verification, and `MEDIA-LICENSES.md` for the audio engine licensing/source information.
