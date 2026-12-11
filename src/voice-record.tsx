import { PlayCircle, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState, useMemo } from "react";
import { nativeApp } from "./platform";
import { PersonalOS } from "./native";
import { download } from "./utils";
import {
  audioFileExtension,
  deleteClip,
  keepClip,
  listClips,
  renameClip,
  voiceTime,
  waveformPeaks,
  type VoiceClip,
} from "./voice-storage";

type Phase =
  "idle" | "requesting" | "recording" | "paused" | "stopping" | "review";
type Pending = Omit<VoiceClip, "id" | "name" | "sequence">;
function drawSpectrum(canvas: HTMLCanvasElement, analyser: AnalyserNode) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const wave = new Float32Array(analyser.fftSize),
    freq = new Uint8Array(analyser.frequencyBinCount);
  analyser.getFloatTimeDomainData(wave);
  analyser.getByteFrequencyData(freq);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#263e35";
  ctx.strokeStyle = "#b55341";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < wave.length; i++) {
    const x = (i / wave.length) * canvas.width,
      y = 40 + wave[i] * 35;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.stroke();
  for (let i = 0; i < 48; i++) {
    const v = freq[Math.floor((i * freq.length) / 48)] / 255;
    ctx.fillRect(
      (i * canvas.width) / 48,
      150 - v * 60,
      canvas.width / 48 - 2,
      v * 60,
    );
  }
  return Math.max(...wave.map(Math.abs));
}
function VoicePlayer({ clip }: { clip: VoiceClip }) {
  const audio = useRef<HTMLAudioElement>(null),
    meter = useRef<HTMLCanvasElement>(null),
    wave = useRef<HTMLCanvasElement>(null),
    context = useRef<AudioContext | null>(null),
    analyser = useRef<AnalyserNode | null>(null),
    raf = useRef(0);
  const [url, setUrl] = useState(""),
    [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [error, setError] = useState("");
  useEffect(() => {
    const value = URL.createObjectURL(clip.blob);
    const element = audio.current;
    setUrl(value);
    setTime(0);
    setPlaying(false);
    setError("");
    return () => {
      element?.pause();
      element?.removeAttribute("src");
      element?.load();
      URL.revokeObjectURL(value);
      cancelAnimationFrame(raf.current);
      void context.current?.close();
      context.current = null;
      analyser.current = null;
    };
  }, [clip]);
  useEffect(() => {
    const c = wave.current,
      ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const values = clip.peaks,
      width = c.width / Math.max(1, values.length);
    values.forEach((p, i) => {
      ctx.fillStyle =
        i / values.length <= time / Math.max(0.01, clip.duration)
          ? "#b55341"
          : "#5b7662";
      const h = Math.max(2, p * 100);
      ctx.fillRect(i * width, 60 - h / 2, Math.max(1, width - 1), h);
    });
  }, [clip, time]);
  function seek(value: number) {
    const element = audio.current;
    if (!element) return;
    element.pause(); // Scrubbing is silent; playback resumes only when Play is pressed.
    const target = Math.min(clip.duration, Math.max(0, value));
    element.currentTime = target;
    setTime(target);
  }
  function seekPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * clip.duration);
  }
  async function play() {
    const element = audio.current;
    if (!element) return;
    try {
      if (!element.paused) {
        element.pause();
        return;
      }
      if (!context.current) {
        const ctx = new AudioContext(),
          node = ctx.createAnalyser();
        node.fftSize = 1024;
        ctx.createMediaElementSource(element).connect(node);
        node.connect(ctx.destination);
        context.current = ctx;
        analyser.current = node;
      }
      await context.current.resume();
      await element.play();
      setError("");
      cancelAnimationFrame(raf.current);
      const tick = () => {
        if (meter.current && analyser.current)
          drawSpectrum(meter.current, analyser.current);
        if (!element.paused) raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {
      setError(
        "Playback unavailable: " +
          (e as Error).message +
          ". Try downloading the original audio file.",
      );
    }
  }
  return (
    <div className="voice-player">
      <audio
        ref={audio}
        src={url || undefined}
        preload="metadata"
        onTimeUpdate={() => {
          if (!audio.current?.seeking) setTime(audio.current?.currentTime || 0);
        }}
        onPause={() => {
          setPlaying(false);
          cancelAnimationFrame(raf.current);
        }}
        onPlay={() => setPlaying(true)}
        onEnded={() => setPlaying(false)}
        onError={() =>
          setError(
            "This browser cannot play this audio format. Download it to open in another player.",
          )
        }
      />
      <canvas
        ref={wave}
        width={800}
        height={120}
        className="voice-waveform"
        aria-label="Recording amplitude waveform; use playback position to seek"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          seekPoint(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) seekPoint(e);
        }}
      />
      <div className="action-row">
        <button className="primary" onClick={() => void play()}>
          {playing ? "Pause playback" : "Play recording"}
        </button>
        <span>
          {voiceTime(time)} / {voiceTime(clip.duration)}
        </span>
        <label>
          Playback speed
          <select
            aria-label="Playback speed"
            defaultValue="1"
            onChange={(e) => {
              if (audio.current) audio.current.playbackRate = +e.target.value;
            }}
          >
            {[0.75, 1, 1.25, 1.5, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Playback position
        <input
          aria-label="Playback position"
          type="range"
          min="0"
          max={clip.duration || 1}
          step=".01"
          value={Math.min(time, clip.duration)}
          onPointerDown={() => audio.current?.pause()}
          onKeyDown={() => audio.current?.pause()}
          onChange={(e) => seek(+e.target.value)}
        />
      </label>
      <details>
        <summary>Live waveform & frequency spectrum during playback</summary>
        <canvas
          ref={meter}
          width={600}
          height={160}
          aria-label="Live playback waveform and frequency spectrum"
        />
        <small>
          Amplitude above; frequency energy below (low to high). This is a
          visualizer, not a calibrated frequency measurement.
        </small>
      </details>
      <p className="subtle">
        {voiceTime(clip.duration)} · {(clip.blob.size / 1024).toFixed(1)} KB ·{" "}
        {clip.mime} · {new Date(clip.createdAt).toLocaleString()}
      </p>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export default function VoiceRecord() {
  const [phase, setPhase] = useState<Phase>("idle"),
    [elapsed, setElapsed] = useState(0),
    [clips, setClips] = useState<VoiceClip[]>([]),
    [selected, setSelected] = useState(""),
    [pending, setPending] = useState<Pending | null>(null),
    [name, setName] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [awake, setAwake] = useState("Not recording"),
    [saving, setSaving] = useState(false),
    [reviewing, setReviewing] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    context = useRef<AudioContext | null>(null),
    meter = useRef<HTMLCanvasElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    playerDialog = useRef<HTMLDialogElement>(null),
    wake = useRef<WakeLockSentinel | null>(null),
    raf = useRef(0),
    alive = useRef(true),
    phaseRef = useRef<Phase>(phase),
    chunks = useRef<Blob[]>([]),
    peaks = useRef<number[]>([]),
    clock = useRef({ total: 0, start: 0 }),
    duration = useRef(0);
  phaseRef.current = phase;
  const refresh = async () => {
    const values = await listClips();
    if (alive.current) {
      setClips(values);
      setSelected((id) => (values.some((c) => c.id === id) ? id : ""));
    }
  };
  useEffect(() => {
    alive.current = true;
    void refresh().catch((e) =>
      setError("Cannot open local recordings: " + e.message),
    );
    return () => {
      alive.current = false;
      cancelAnimationFrame(raf.current);
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        r.ondataavailable = null;
        if (r.state !== "inactive") r.stop();
      }
      stream.current?.getTracks().forEach((t) => t.stop());
      void context.current?.close();
      void wake.current?.release();
      if (nativeApp)
        void PersonalOS.recordingScreen({ active: false }).catch(() => {});
    };
  }, []);
  useEffect(() => {
    if (phase === "review") dialog.current?.showModal();
  }, [phase]);
  const recorded = () =>
    clock.current.total +
    (phaseRef.current === "recording"
      ? performance.now() - clock.current.start
      : 0);
  async function releaseAwake() {
    try {
      await wake.current?.release();
    } catch {
      /* Already released by OS. */
    }
    wake.current = null;
    if (nativeApp)
      await PersonalOS.recordingScreen({ active: false }).catch(() => {});
    if (alive.current) setAwake("Not recording");
  }
  async function keepAwake() {
    try {
      if (nativeApp) await PersonalOS.recordingScreen({ active: true });
      else if (wake.current && !wake.current.released) {
        setAwake("Screen kept awake while this tool is visible");
        return;
      } else if (navigator.wakeLock) {
        const lock = await navigator.wakeLock.request("screen");
        await wake.current?.release();
        wake.current = lock;
        lock.addEventListener?.("release", () => {
          if (
            alive.current &&
            ["recording", "paused"].includes(phaseRef.current)
          )
            setAwake(
              "The system released the screen wake lock. Keep this tool visible and check power settings.",
            );
        });
      } else throw Error("Screen Wake Lock is unavailable");
      if (
        !alive.current ||
        !["recording", "paused"].includes(phaseRef.current)
      ) {
        await releaseAwake();
        return;
      }
      setAwake("Screen kept awake while this tool is visible");
    } catch {
      if (alive.current)
        setAwake(
          "Keep-awake unavailable. Keep this tool visible; your device may sleep.",
        );
    }
  }
  function stop() {
    const r = recorder.current;
    if (!r || r.state === "inactive") return;
    duration.current = recorded() / 1000;
    phaseRef.current = "stopping";
    setPhase("stopping");
    r.stop();
  }
  useEffect(() => {
    if (
      !["recording", "paused", "requesting", "stopping", "review"].includes(
        phase,
      )
    )
      return;
    const guard = (e: Event) => {
      if (!confirm("Leave Voice Record and discard this unsaved recording?"))
        e.preventDefault();
    };
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("tools:before-navigation", guard);
    window.addEventListener("tools:before-back", guard);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("tools:before-navigation", guard);
      window.removeEventListener("tools:before-back", guard);
      window.removeEventListener("beforeunload", unload);
    };
  }, [phase]);
  useEffect(() => {
    if (!["recording", "paused"].includes(phase)) return;
    const timer = setInterval(() => {
      const n = recorded() / 1000;
      setElapsed(n);
      if (n >= 1800) {
        setNotice(
          "The 30-minute recording limit was reached. Choose whether to keep this recording.",
        );
        stop();
      }
    }, 250);
    const visibility = () => {
      if (document.hidden && recorder.current?.state === "recording") {
        clock.current.total = recorded();
        recorder.current.pause();
        phaseRef.current = "paused";
        setPhase("paused");
        setNotice(
          "Paused when this app was hidden. Press Resume recording to continue.",
        );
        void releaseAwake();
      } else if (!document.hidden && phaseRef.current === "paused")
        void keepAwake();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [phase]);
  async function start() {
    if (phaseRef.current !== "idle") return;
    setError("");
    setNotice("");
    setPhase("requesting");
    setElapsed(0);
    phaseRef.current = "requesting";
    try {
      if (!window.isSecureContext)
        throw Error(
          "Microphone access needs HTTPS (or localhost). Open the Android app or a secure website.",
        );
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error(
          "Recording is unavailable in this browser. Update Android System WebView or use a recent Chrome/Safari/Firefox browser.",
        );
      if (nativeApp) await PersonalOS.permission({ kind: "microphone" });
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (!alive.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const mime = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ].find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(media, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: 96000,
      });
      recorder.current = r;
      chunks.current = [];
      peaks.current = [];
      clock.current = { total: 0, start: performance.now() };
      setElapsed(0);
      r.ondataavailable = (e) => {
        if (e.data.size) {
          chunks.current.push(e.data);
          if (
            chunks.current.reduce((n, b) => n + b.size, 0) >=
              64 * 1024 * 1024 &&
            r.state !== "inactive"
          ) {
            setNotice("The 64 MB recording limit was reached.");
            stop();
          }
        }
      };
      r.onerror = () => {
        if (alive.current)
          setError(
            "Recording was interrupted by the browser or microphone. Keep any captured audio below.",
          );
        if (r.state !== "inactive") stop();
      };
      r.onstop = () => {
        cancelAnimationFrame(raf.current);
        media.getTracks().forEach((t) => t.stop());
        void context.current?.close();
        context.current = null;
        void releaseAwake();
        const blob = new Blob(chunks.current, {
          type: r.mimeType || mime || "audio/webm",
        });
        chunks.current = [];
        recorder.current = null;
        if (!alive.current) return;
        if (!blob.size) {
          setError(
            "No audio was captured. Check your microphone and try again.",
          );
          setPhase("idle");
          return;
        }
        setPending({
          blob,
          duration: duration.current,
          createdAt: Date.now(),
          mime: blob.type,
          peaks: waveformPeaks(new Float32Array(peaks.current)),
        });
        setName("");
        setReviewing(false);
        setPhase("review");
        phaseRef.current = "review";
      };
      r.start(500);
      phaseRef.current = "recording";
      setPhase("recording");
      void keepAwake();
      try {
        const ctx = new AudioContext(),
          analyser = ctx.createAnalyser();
        context.current = ctx;
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(media).connect(analyser);
        await ctx.resume();
        let sampleAt = 0;
        const tick = () => {
          if (!alive.current || !context.current) return;
          if (phaseRef.current === "recording" && meter.current) {
            const peak = drawSpectrum(meter.current, analyser) || 0;
            if (performance.now() - sampleAt >= 80) {
              peaks.current.push(peak);
              sampleAt = performance.now();
            }
          }
          raf.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setNotice(
          "Recording audio; the live waveform is unavailable on this browser.",
        );
      }
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      void releaseAwake();
      setPhase("idle");
      phaseRef.current = "idle";
      const err = e as Error;
      setError(
        err.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow microphone access in your browser or Android app settings, then press Record again."
          : err.name === "NotFoundError"
            ? "No microphone was found. Connect a microphone and try again."
            : err.message,
      );
    }
  }
  function pause() {
    const r = recorder.current;
    if (!r) return;
    if (r.state === "recording") {
      clock.current.total = recorded();
      r.pause();
      phaseRef.current = "paused";
      setPhase("paused");
    } else if (r.state === "paused") {
      clock.current.start = performance.now();
      r.resume();
      phaseRef.current = "recording";
      setPhase("recording");
      void keepAwake();
    }
  }
  async function save(skip = false) {
    if (!pending || saving) return;
    setSaving(true);
    try {
      await keepClip(pending, skip ? "" : name);
      void navigator.storage?.persist?.().catch(() => {});
      setPending(null);
      setPhase("idle");
      phaseRef.current = "idle";
      setSelected("");
      await refresh();
      setNotice("Recording saved on this device.");
      setError("");
    } catch (e) {
      setError(
        "Could not save: " +
          (e as Error).message +
          ". Download the unsaved audio below or free device storage, then retry.",
      );
    } finally {
      setSaving(false);
    }
  }
  const selectedClip = clips.find((c) => c.id === selected);
  const pendingClip = useMemo(
    () =>
      pending
        ? { ...pending, id: "unsaved", sequence: 0, name: "Unsaved recording" }
        : null,
    [pending],
  );
  useEffect(() => {
    if (selectedClip && playerDialog.current && !playerDialog.current.open)
      playerDialog.current.showModal();
  }, [selectedClip]);
  return (
    <div className="tool-stack voice-record">
      <section className="panel voice-studio">
        <h2>A little room for your voice.</h2>
        <p>
          Microphone access is requested only when you press Record. Audio stays
          on this device; nothing is uploaded.
        </p>
        <div className={"voice-session " + phase}>
          <span className="voice-dot" />
          {phase === "recording"
            ? "Recording"
            : phase === "paused"
              ? "Recording paused"
              : phase === "requesting"
                ? "Requesting microphone access…"
                : phase === "stopping"
                  ? "Finishing recording…"
                  : "Ready to record"}
          <strong>{voiceTime(elapsed)}</strong>
        </div>
        <canvas
          ref={meter}
          width={600}
          height={160}
          aria-label="Live microphone waveform and frequency spectrum"
        />
        <div className="action-row">
          {phase === "idle" ? (
            <button className="primary" onClick={() => void start()}>
              Record
            </button>
          ) : (
            <>
              <button
                disabled={!["recording", "paused"].includes(phase)}
                onClick={pause}
              >
                {phase === "paused" ? "Resume recording" : "Pause recording"}
              </button>
              <button
                className="primary"
                disabled={!["recording", "paused"].includes(phase)}
                onClick={stop}
              >
                Stop recording
              </button>
            </>
          )}
        </div>
        <p role="status">{awake}</p>
        <p className="subtle">
          Keep this tool open until you save. Up to 30 minutes or 64 MB per
          recording. Hiding the app pauses recording where supported; the OS can
          still interrupt it. Waveform shows amplitude; lower bars show live
          frequency energy.
        </p>
        {notice && <p role="status">{notice}</p>}
        {error && phase !== "review" && <p role="alert">{error}</p>}
      </section>
      <section className="panel">
        <h2>Saved recordings · {clips.length}</h2>
        <p className="subtle">
          Saved locally in IndexedDB. Download clips for backup; audio is not
          part of the app's general JSON backup. Clearing app/site data deletes
          recordings.
        </p>
        {!clips.length ? (
          <p>No saved recordings yet.</p>
        ) : (
          <div
            className="voice-library"
            role="list"
            aria-label="Saved recordings"
          >
            {clips.map((clip) => (
              <div role="listitem" key={clip.id}>
                <button
                  className="voice-list-item"
                  aria-label={"Open recording " + clip.name}
                  onClick={() => setSelected(clip.id)}
                >
                  <span className="voice-list-icon">
                    <PlayCircle size={25} />
                  </span>
                  <span>
                    <strong>{clip.name}</strong>
                    <small>
                      {Math.round(clip.duration)} seconds ·{" "}
                      {(clip.blob.size / 1048576).toFixed(2)} MB
                    </small>
                    <time dateTime={new Date(clip.createdAt).toISOString()}>
                      {new Date(clip.createdAt).toLocaleString()}
                    </time>
                  </span>
                  <ChevronRight size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      {selectedClip && (
        <dialog
          ref={playerDialog}
          className="voice-player-dialog"
          aria-labelledby="voice-player-title"
          onClose={() => setSelected("")}
          onCancel={() => setSelected("")}
        >
          <header className="voice-dialog-heading">
            <div>
              <span className="eyebrow">YOUR VOICE LIBRARY</span>
              <h2 id="voice-player-title">{selectedClip.name}</h2>
            </div>
            <button
              aria-label="Close recording"
              onClick={() => setSelected("")}
            >
              <X size={22} />
            </button>
          </header>
          <VoicePlayer
            key={selectedClip.id + selectedClip.name}
            clip={selectedClip}
          />
          <form
            className="action-row"
            onSubmit={(e) => {
              e.preventDefault();
              const value = String(
                new FormData(e.currentTarget).get("name") || "",
              );
              void renameClip(selectedClip.id, value)
                .then(refresh)
                .catch((e) => setError(e.message));
            }}
          >
            <label>
              Recording name
              <input
                key={selectedClip.id + selectedClip.name}
                name="name"
                defaultValue={selectedClip.name}
                maxLength={120}
              />
            </label>
            <button>Rename recording</button>
          </form>
          <div className="action-row">
            <button
              onClick={() =>
                download(
                  selectedClip.name +
                    "." +
                    audioFileExtension(selectedClip.mime),
                  selectedClip.blob,
                )
              }
            >
              Download recording
            </button>
            <button
              onClick={() => {
                if (confirm("Delete this recording from this device?"))
                  void deleteClip(selectedClip.id)
                    .then(refresh)
                    .catch((e) => setError(e.message));
              }}
            >
              Delete recording
            </button>
          </div>
        </dialog>
      )}
      {phase === "review" && pending && (
        <dialog
          ref={dialog}
          className="voice-save-dialog"
          aria-labelledby="voice-save-title"
          onCancel={(e) => {
            e.preventDefault();
          }}
        >
          <h2 id="voice-save-title">Keep this recording?</h2>
          <p>
            {voiceTime(pending.duration)} ·{" "}
            {(pending.blob.size / 1024).toFixed(1)} KB. It has not been saved
            yet.
          </p>
          <button
            className="voice-review-button"
            aria-expanded={reviewing}
            onClick={() => setReviewing(!reviewing)}
          >
            <PlayCircle size={20} />
            {reviewing ? "Hide recording review" : "Review recording"}
          </button>
          {reviewing && pendingClip && (
            <section aria-label="Unsaved recording review">
              <VoicePlayer clip={pendingClip} />
            </section>
          )}
          <label>
            Optional recording name
            <input
              autoFocus
              value={name}
              maxLength={120}
              placeholder="Leave blank for Recording 1, 2, 3…"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <div className="action-row">
            <button
              className="primary"
              disabled={saving}
              onClick={() => void save()}
            >
              Save recording
            </button>
            <button disabled={saving} onClick={() => void save(true)}>
              Skip name & save
            </button>
            <button
              disabled={saving}
              onClick={() => {
                setPending(null);
                setPhase("idle");
                phaseRef.current = "idle";
                setError("");
                setNotice("Unsaved recording discarded.");
              }}
            >
              Discard recording
            </button>
          </div>
          <button
            onClick={() =>
              download(
                "unsaved-recording." + audioFileExtension(pending.mime),
                pending.blob,
              )
            }
          >
            Download unsaved audio
          </button>
          {error && <p role="alert">{error}</p>}
        </dialog>
      )}
    </div>
  );
}
